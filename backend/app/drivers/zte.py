"""Gonilnik za ZTE mobilne (4G/5G) routerje s spletnim vmesnikom "goform".

POZOR – EKSPERIMENTALNO: ZTE med modeli in različicami firmwara spreminja način
prijave. Ta gonilnik podpira dva pogosta načina:
  * novejši (npr. MC801A, MC888, MF289F): geslo = SHA256(SHA256(geslo) + LD)
  * starejši (npr. MF286, MF920): geslo = Base64(geslo)
Za ukaze, ki nekaj spremenijo (ponovni zagon), novejši firmware zahteva še žeton
AD = MD5(MD5(wa_inner_version + cr_version) + RD) – preverjeno na MC801A (BD_MC801AV1.0.0B01).

Podprto: prijava, podatki o napravi, seznam povezanih naprav, ponovni zagon.
Blokiranje in preusmeritev vrat dodamo, ko bo znan točen model in preizkušen na pravem routerju.
"""
import base64
import hashlib

import httpx

from .base import ClientInfo, DeviceDriver, DeviceError, DeviceInfo


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest().upper()


def _md5(text: str) -> str:
    return hashlib.md5(text.encode()).hexdigest()


class ZteDriver(DeviceDriver):
    name = "zte"
    supports_reboot = True
    supports_clients = True
    supports_block = False
    supports_port_forwarding = False

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.base = f"http://{self.creds.ip_address}"
        self.http = httpx.Client(
            timeout=self.timeout,
            headers={"Referer": self.base + "/index.html", "X-Requested-With": "XMLHttpRequest"},
        )
        self._logged_in = False

    # ---------- pomožne funkcije ----------

    def _get(self, cmd: str, multi: bool = False) -> dict:
        params = {"isTest": "false", "cmd": cmd}
        if multi:
            params["multi_data"] = "1"
        try:
            r = self.http.get(self.base + "/goform/goform_get_cmd_process", params=params)
            r.raise_for_status()
            return r.json()
        except httpx.HTTPError as e:
            raise DeviceError(f"Router na {self.creds.ip_address} ni dosegljiv ({e.__class__.__name__}).")
        except ValueError:
            raise DeviceError("Router je vrnil nepričakovan odgovor – ta model morda ni podprt.")

    def _set(self, goform_id: str, **data) -> dict:
        payload = {"isTest": "false", "goformId": goform_id, **data}
        ad = self._ad_token()
        if ad:
            payload["AD"] = ad
        try:
            r = self.http.post(self.base + "/goform/goform_set_cmd_process", data=payload)
            r.raise_for_status()
            return r.json()
        except httpx.HTTPError as e:
            raise DeviceError(f"Router na {self.creds.ip_address} ni dosegljiv ({e.__class__.__name__}).")
        except ValueError:
            raise DeviceError("Router je vrnil nepričakovan odgovor – ta model morda ni podprt.")

    def _ad_token(self) -> str | None:
        """Žeton AD za novejše firmware (brez njega router ukaz zavrne)."""
        try:
            ver = self._get("wa_inner_version,cr_version", multi=True)
            rd = self._get("RD").get("RD")
        except DeviceError:
            return None
        if not rd:
            return None
        return _md5(_md5(ver.get("wa_inner_version", "") + ver.get("cr_version", "")) + rd)

    def _login(self) -> None:
        if self._logged_in:
            return
        password = self.creds.password or ""
        ld = self._get("LD").get("LD")
        hashed = _sha(_sha(password) + ld) if ld else base64.b64encode(password.encode()).decode()
        try:
            r = self.http.post(self.base + "/goform/goform_set_cmd_process",
                               data={"isTest": "false", "goformId": "LOGIN", "password": hashed})
            result = str(r.json().get("result"))
        except (httpx.HTTPError, ValueError):
            raise DeviceError(f"Prijava v router na {self.creds.ip_address} ni uspela.")
        if result in ("0", "4"):     # 0 = uspeh, 4 = že prijavljen (nekateri modeli)
            self._logged_in = True
            return
        if result == "3":
            raise DeviceError("Napačno geslo routerja.")
        if result in ("1", "5"):
            raise DeviceError("Router je začasno zaklenil prijavo (preveč poskusov). Poskusi čez nekaj minut.")
        raise DeviceError(f"Prijava v router ni uspela (koda {result}). Ta model morda ni podprt.")

    # ---------- funkcije gonilnika ----------

    def test_connection(self) -> DeviceInfo:
        self._login()
        info = self._get("model_name,wa_inner_version,hardware_version,network_provider,network_type,signalbar,mac_address", multi=True)
        model = info.get("model_name") or info.get("hardware_version") or info.get("wa_inner_version") or "router"
        return DeviceInfo(model=f"ZTE {model}".strip(), mac_address=(info.get("mac_address") or None),
                          extra={k: info.get(k) for k in ("network_provider", "network_type", "signalbar")})

    def get_clients(self) -> list[ClientInfo]:
        self._login()
        found: dict[str, ClientInfo] = {}
        for cmd, kind in (("station_list", "Wi-Fi"), ("lan_station_list", "Kabel")):
            try:
                data = self._get(cmd)
            except DeviceError:
                continue
            for s in data.get(cmd, []) or []:
                mac = (s.get("mac_addr") or s.get("mac") or "").upper()
                if not mac:
                    continue
                found[mac] = ClientInfo(mac_address=mac, name=s.get("hostname") or "Neznana naprava",
                                        ip_address=s.get("ip_addr") or s.get("ip"), type=kind)
        return list(found.values())

    def reboot(self) -> None:
        self._login()
        result = str(self._set("REBOOT_DEVICE").get("result", ""))
        if result not in ("success", "0"):
            raise DeviceError(f"Router je zavrnil ponovni zagon (odgovor: {result or 'prazen'}).")
