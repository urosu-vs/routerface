"""Simulirana naprava – za razvoj, predstavitev in teste brez prave opreme."""
import hashlib

from .base import ClientInfo, DeviceDriver, DeviceInfo

SIM_MODELS = {
    "Router": "Simuliran router",
    "Switch": "Simuliran switch",
    "Dostopna točka": "Simulirana dostopna točka",
}

SIM_CLIENTS = {
    "Router": [("Telefon", "Telefon"), ("Televizor", "TV"), ("Tiskalnik HP", "Tiskalnik"), ("Neznana naprava", "Neznano")],
    "Switch": [("Namizni PC", "PC"), ("Službeni prenosnik", "Prenosnik")],
    "Dostopna točka": [("Telefon", "Telefon"), ("Tablica", "Tablica")],
}


def _mac(seed: str) -> str:
    h = hashlib.sha256(seed.encode()).hexdigest()
    return ":".join(h[i:i + 2] for i in range(0, 12, 2)).upper()


class SimulatedDriver(DeviceDriver):
    name = "simulated"
    supports_reboot = True
    supports_clients = True
    supports_block = True
    supports_port_forwarding = True

    def test_connection(self) -> DeviceInfo:
        return DeviceInfo(model=SIM_MODELS.get(self.device_type, "Simulirana naprava"),
                          mac_address=_mac("dev:" + self.creds.ip_address))

    def get_clients(self) -> list[ClientInfo]:
        base = ".".join(self.creds.ip_address.split(".")[:3])
        return [
            ClientInfo(mac_address=_mac(f"{self.creds.ip_address}:{i}"), name=name, type=kind,
                       ip_address=f"{base}.{20 + i * 7}")
            for i, (name, kind) in enumerate(SIM_CLIENTS.get(self.device_type, []))
        ]

    # Simulirana naprava vse ukaze "izvede" brez napake.
    def reboot(self) -> None: ...
    def block(self, mac: str) -> None: ...
    def unblock(self, mac: str) -> None: ...
    def add_port_rule(self, name, port, protocol, target_ip) -> None: ...
    def remove_port_rule(self, name, port, protocol, target_ip) -> None: ...
