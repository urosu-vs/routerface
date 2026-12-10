"""Skupna logika za naprave: stanje, sinhronizacija odjemalcev, izhodni podatki."""
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .drivers import DRIVERS, ClientInfo, DeviceError, NotSupported
from .models import Client, Device, Event, User
from .schemas import Capabilities, DeviceDetailOut, DeviceOut


def log_event(db: Session, user: User, kind: str, message: str, device: Device | None = None) -> None:
    """Zapiše dogodek v dnevnik. Shrani se skupaj z naslednjim db.commit()."""
    db.add(Event(owner_id=user.id, kind=kind, message=message[:255],
                 device_id=device.id if device else None, device_name=device.name if device else None))


def _aware(dt: datetime | None) -> datetime | None:
    if dt is not None and dt.tzinfo is None:   # SQLite vrne čas brez časovnega pasu
        return dt.replace(tzinfo=timezone.utc)
    return dt


def refresh_status(db: Session, device: Device) -> None:
    """Ko simuliran/pravi ponovni zagon poteče, je naprava spet povezana."""
    until = _aware(device.rebooting_until)
    if device.status == "rebooting" and until and until <= datetime.now(timezone.utc):
        device.status = "online"
        device.rebooting_until = None
        device.last_seen = datetime.now(timezone.utc)
        db.commit()


def get_owned_device(db: Session, user: User, device_id: int) -> Device:
    device = db.get(Device, device_id)
    if device is None or device.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Naprava ne obstaja.")
    refresh_status(db, device)
    return device


def sync_clients(db: Session, device: Device, found: list[ClientInfo]) -> None:
    """Posodobi seznam odjemalcev; blokade ostanejo shranjene po MAC naslovu."""
    existing = {c.mac_address: c for c in device.clients}
    now = datetime.now(timezone.utc)
    seen = set()
    for info in found:
        mac = info.mac_address.upper()
        seen.add(mac)
        c = existing.get(mac)
        if c is None:
            device.clients.append(Client(name=info.name, type=info.type, ip_address=info.ip_address,
                                         mac_address=mac, last_seen=now))
        else:
            c.ip_address = info.ip_address or c.ip_address
            c.last_seen = now
    # Odjemalci, ki jih ni več, ostanejo le, če so blokirani (da blokada ne izgine).
    for mac, c in existing.items():
        if mac not in seen and not c.is_blocked:
            db.delete(c)


def device_out(device: Device, detail: bool = False) -> DeviceOut | DeviceDetailOut:
    caps = Capabilities(**DRIVERS[device.driver].capabilities())
    data = dict(
        id=device.id, name=device.name, type=device.type, driver=device.driver, model=device.model,
        ip_address=device.ip_address, mac_address=device.mac_address, location=device.location,
        status=device.status, last_seen=device.last_seen, created_at=device.created_at,
        client_count=len(device.clients), blocked_count=sum(1 for c in device.clients if c.is_blocked),
        capabilities=caps,
    )
    if detail:
        return DeviceDetailOut(**data,
                               clients=sorted(device.clients, key=lambda c: c.id),
                               port_rules=sorted(device.port_rules, key=lambda r: r.id))
    return DeviceOut(**data)


def device_call(fn, *args):
    """Pokliče gonilnik in napake pretvori v razumljive odgovore API-ja."""
    try:
        return fn(*args)
    except NotSupported as e:
        raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, str(e))
    except DeviceError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e))


def user_devices(db: Session, user: User) -> list[Device]:
    devices = list(db.scalars(select(Device).where(Device.owner_id == user.id).order_by(Device.id)))
    for d in devices:
        refresh_status(db, d)
    return devices
