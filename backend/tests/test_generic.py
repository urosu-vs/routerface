"""Splošna naprava (npr. dostopna točka telefona): branje izpisov Windows ukazov route in arp."""
from app.drivers import generic
from app.drivers.base import Credentials

ROUTE = """===========================================================================
Seznam vmesnikov
IPv4 Usmerjevalna tabela
===========================================================================
Aktivne poti:
Cilj omrežja       Omrežna maska        Prehod       Vmesnik  Metrika
          0.0.0.0          0.0.0.0     10.150.92.1     10.150.92.55     55
===========================================================================
"""

ARP = """
Vmesnik: 10.150.92.55 --- 0x9
  Internetni naslov     Fizični naslov        Vrsta
  10.150.92.1           6e-2f-3a-11-22-33     dinamično
  10.150.92.20          a4-83-e7-01-02-03     dinamično
  10.150.92.255         ff-ff-ff-ff-ff-ff     statično
  224.0.0.22            01-00-5e-00-00-16     statično
"""


def fake_run(args, timeout):
    if args[0] == "route":
        return ROUTE
    if args[0] == "arp":
        return ARP
    if args[0] == "ping":
        ip = args[-1]
        return "Odgovor od {}: bajtov=32 čas=4ms TTL=64".format(ip) if ip in ("10.150.92.1", "10.150.92.20", "10.150.92.55") else "Časovna omejitev zahteve je potekla."
    return ""


def test_windows_gateway_arp_and_clients(monkeypatch):
    monkeypatch.setattr(generic, "WINDOWS", True)
    monkeypatch.setattr(generic, "_run", fake_run)
    monkeypatch.setattr(generic, "local_ip_towards", lambda ip: "10.150.92.55")
    monkeypatch.setattr(generic, "_hostname", lambda ip: "Galaxy-S24" if ip == "10.150.92.20" else None)

    assert generic.default_gateway() == "10.150.92.1"
    arp = generic.arp_table()
    assert arp == {"10.150.92.1": "6E:2F:3A:11:22:33", "10.150.92.20": "A4:83:E7:01:02:03"}   # brez broadcast/multicast

    drv = generic.GenericDriver(Credentials("10.150.92.1", None, None), "Dostopna točka")
    monkeypatch.setattr(drv, "_guess_model", lambda: "Dostopna točka telefona")
    info = drv.test_connection()
    assert info.model == "Dostopna točka telefona" and info.mac_address == "6E:2F:3A:11:22:33"

    clients = {c.ip_address: c for c in drv.get_clients()}
    assert set(clients) == {"10.150.92.20", "10.150.92.55"}       # prehod sam ni na seznamu
    assert clients["10.150.92.20"].name == "Galaxy-S24"
    assert clients["10.150.92.55"].name == "Ta računalnik"
    assert not drv.supports_reboot and not drv.supports_block
