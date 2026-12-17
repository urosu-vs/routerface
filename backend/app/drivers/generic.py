"""Splošna naprava – samo pregled (deluje s katerokoli dostopno točko ali routerjem).

Za naprave brez vmesnika za upravljanje, npr. dostopno točko na telefonu (hotspot):
  * preveri, ali je naprava dosegljiva (ping),
  * poišče povezane naprave tako, da pregleda omrežje (ping vseh naslovov /24 in tabela ARP).
Ponovnega zagona, blokiranja in preusmeritve vrat ni, ker jih naprava navzven ne ponuja.

Deluje samo, ko backend teče v istem omrežju kot naprava (lokalna namestitev, zagon.bat).
"""
import ipaddress
import platform
import re
import socket
import subprocess
import uuid
from concurrent.futures import ThreadPoolExecutor

import httpx

from .base import ClientInfo, DeviceDriver, DeviceError, DeviceInfo

WINDOWS = platform.system() == "Windows"
NO_WINDOW = 0x08000000 if WINDOWS else 0          # na Windows ne odpiraj črnih oken za vsak ping
MAC_RE = re.compile(r"((?:[0-9a-fA-F]{2}[-:]){5}[0-9a-fA-F]{2})")
IP_RE = re.compile(r"(\d{1,3}(?:\.\d{1,3}){3})")


def _run(args: list[str], timeout: float) -> str:
    try:
        out = subprocess.run(args, capture_output=True, timeout=timeout, creationflags=NO_WINDOW)
        return out.stdout.decode(errors="ignore")
    except (OSError, subprocess.TimeoutExpired):
        return ""


def ping(ip: str, wait_ms: int = 600) -> bool:
    if WINDOWS:
        out = _run(["ping", "-n", "1", "-w", str(wait_ms), ip], timeout=wait_ms / 1000 + 2)
        return "TTL=" in out.upper()          # odgovor vsebuje TTL tudi v slovenskem Windows
    out = _run(["ping", "-c", "1", "-W", str(max(1, wait_ms // 1000)), ip], timeout=wait_ms / 1000 + 2)
    return "ttl=" in out.lower()


def arp_table() -> dict[str, str]:
    """IP → MAC iz sistemske tabele ARP."""
    table: dict[str, str] = {}
    if WINDOWS:
        text = _run(["arp", "-a"], timeout=5)
    else:
        try:
            text = open("/proc/net/arp").read()
        except OSError:
            text = _run(["ip", "neigh"], timeout=5)
    for line in text.splitlines():
        ip, mac = IP_RE.search(line), MAC_RE.search(line)
        if ip and mac:
            m = mac.group(1).replace("-", ":").upper()
            if m not in ("FF:FF:FF:FF:FF:FF", "00:00:00:00:00:00") and not m.startswith("01:00:5E"):
                table[ip.group(1)] = m
    return table


def local_ip_towards(ip: str) -> str | None:
    """Naslov tega računalnika v omrežju, kjer je naprava."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect((ip, 9))
        addr = s.getsockname()[0]
        s.close()
        return addr
    except OSError:
        return None


def default_gateway() -> str | None:
    """Privzeti prehod (router ali telefon z dostopno točko), na katerega je povezan ta računalnik."""
    if WINDOWS:
        for line in _run(["route", "print", "-4", "0.0.0.0"], timeout=5).splitlines():
            parts = line.split()
            if len(parts) >= 5 and parts[0] == "0.0.0.0" and parts[1] == "0.0.0.0" and IP_RE.fullmatch(parts[2]):
                return parts[2]
        return None
    m = re.search(r"default via (\S+)", _run(["ip", "route", "show", "default"], timeout=5))
    return m.group(1) if m else None


def _hostname(ip: str) -> str | None:
    try:
        name = socket.gethostbyaddr(ip)[0]
        return None if name == ip else name.split(".")[0]
    except OSError:
        return None


class GenericDriver(DeviceDriver):
    name = "generic"
    supports_clients = True

    def _guess_model(self) -> str:
        ip = ipaddress.IPv4Address(self.creds.ip_address)
        if ip in ipaddress.IPv4Network("172.20.10.0/28"):
            return "Dostopna točka iPhone"
        try:
            r = httpx.get(f"http://{ip}/", timeout=2, follow_redirects=True)
            m = re.search(r"<title>\s*([^<]{1,60}?)\s*</title>", r.text, re.I)
            if m:
                return m.group(1)
        except httpx.HTTPError:
            pass
        if str(ip).startswith(("192.168.43.", "10.")):
            return "Dostopna točka telefona"
        return "Splošna naprava"

    def test_connection(self) -> DeviceInfo:
        ip = self.creds.ip_address
        if not ping(ip, 1000) and not ping(ip, 1500):
            raise DeviceError(f"Naprava na {ip} se ne odziva. Je ta računalnik povezan na njeno omrežje?")
        return DeviceInfo(model=self._guess_model(), mac_address=arp_table().get(ip))

    def get_clients(self) -> list[ClientInfo]:
        target = self.creds.ip_address
        net = ipaddress.IPv4Network(f"{target}/24", strict=False)
        hosts = [str(h) for h in net.hosts()]
        with ThreadPoolExecutor(max_workers=64) as pool:      # ping vseh naslovov napolni tabelo ARP
            alive = dict(zip(hosts, pool.map(ping, hosts)))
        arp = arp_table()
        found = {ip: mac for ip, mac in arp.items() if ipaddress.IPv4Address(ip) in net and ip != target}
        for ip, ok in alive.items():                           # odzvali so se, MAC pa ni znan (npr. VPN)
            if ok and ip != target and ip not in found:
                found[ip] = None
        me = local_ip_towards(target)
        with ThreadPoolExecutor(max_workers=32) as pool:
            names = dict(zip(found, pool.map(_hostname, found)))
        clients = []
        for ip, mac in sorted(found.items(), key=lambda x: ipaddress.IPv4Address(x[0])):
            if ip == me:
                own = ":".join(f"{(uuid.getnode() >> s) & 0xFF:02X}" for s in range(40, -1, -8))
                clients.append(ClientInfo(mac_address=mac or own, name="Ta računalnik", ip_address=ip, type="Računalnik"))
                continue
            if mac is None:
                continue
            clients.append(ClientInfo(mac_address=mac, name=names.get(ip) or f"Naprava {ip.rsplit('.', 1)[1]}",
                                      ip_address=ip, type=None))
        if me and ipaddress.IPv4Address(me) in net and me not in found:
            own = ":".join(f"{(uuid.getnode() >> s) & 0xFF:02X}" for s in range(40, -1, -8))
            clients.append(ClientInfo(mac_address=own, name="Ta računalnik", ip_address=me, type="Računalnik"))
        return clients
