from ..config import settings
from ..models import Device
from ..security import decrypt_secret
from .base import ClientInfo, Credentials, DeviceDriver, DeviceError, DeviceInfo, NotSupported
from .generic import GenericDriver, default_gateway, local_ip_towards
from .simulated import SimulatedDriver
from .zte import ZteDriver

DRIVERS: dict[str, type[DeviceDriver]] = {
    SimulatedDriver.name: SimulatedDriver,
    ZteDriver.name: ZteDriver,
    GenericDriver.name: GenericDriver,
}


def make_driver(driver: str, device_type: str, ip: str, username: str | None, password: str | None) -> DeviceDriver:
    cls = DRIVERS[driver]
    return cls(Credentials(ip, username, password), device_type, timeout=settings.device_timeout)


def driver_for(device: Device) -> DeviceDriver:
    return make_driver(device.driver, device.type, device.ip_address, device.username,
                       decrypt_secret(device.password_enc))


__all__ = ["DRIVERS", "default_gateway", "local_ip_towards", "make_driver", "driver_for", "DeviceError", "NotSupported", "ClientInfo", "DeviceInfo"]
