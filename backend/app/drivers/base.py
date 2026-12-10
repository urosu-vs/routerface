"""Skupni vmesnik za vse gonilnike naprav (adapter pattern).

Vsak proizvajalec ima svoj način upravljanja. Ostali del aplikacije pozna samo
spodnje funkcije in ne ve, ali govori s simulirano napravo, ZTE ali MikroTikom.
"""
from dataclasses import dataclass, field


class DeviceError(Exception):
    """Naprava ni dosegljiva ali je zavrnila ukaz (sporočilo je za uporabnika)."""


class NotSupported(DeviceError):
    """Ta funkcija za ta model (še) ni podprta."""


@dataclass
class DeviceInfo:
    model: str | None = None
    mac_address: str | None = None
    extra: dict = field(default_factory=dict)


@dataclass
class ClientInfo:
    mac_address: str
    name: str
    ip_address: str | None = None
    type: str | None = None


@dataclass
class Credentials:
    ip_address: str
    username: str | None
    password: str | None


class DeviceDriver:
    name = "base"
    supports_reboot = False
    supports_clients = False
    supports_block = False
    supports_port_forwarding = False

    def __init__(self, creds: Credentials, device_type: str, timeout: float = 6.0):
        self.creds = creds
        self.device_type = device_type
        self.timeout = timeout

    # Vsaka funkcija, ki je gonilnik ne prepiše, sporoči, da ni podprta.
    def test_connection(self) -> DeviceInfo:
        raise NotSupported("Povezava s to napravo ni podprta.")

    def get_clients(self) -> list[ClientInfo]:
        raise NotSupported("Branje povezanih naprav za ta model še ni podprto.")

    def reboot(self) -> None:
        raise NotSupported("Ponovni zagon za ta model še ni podprt.")

    def block(self, mac: str) -> None:
        raise NotSupported("Blokiranje naprav za ta model še ni podprto.")

    def unblock(self, mac: str) -> None:
        raise NotSupported("Odblokiranje naprav za ta model še ni podprto.")

    def add_port_rule(self, name: str, port: int, protocol: str, target_ip: str) -> None:
        raise NotSupported("Preusmeritev vrat za ta model še ni podprta.")

    def remove_port_rule(self, name: str, port: int, protocol: str, target_ip: str) -> None:
        raise NotSupported("Preusmeritev vrat za ta model še ni podprta.")

    @classmethod
    def capabilities(cls) -> dict:
        return {
            "reboot": cls.supports_reboot,
            "clients": cls.supports_clients,
            "block": cls.supports_block,
            "port_forwarding": cls.supports_port_forwarding,
        }
