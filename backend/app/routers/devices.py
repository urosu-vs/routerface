from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..drivers import default_gateway, driver_for, local_ip_towards, make_driver
from ..models import Device, Event, PortRule, User
from ..schemas import (ClientRename, DeviceDetailOut, DeviceIn, DeviceOut, DeviceUpdate, EventOut, PortRuleIn,
                       PortRuleOut, PortRulePatch, StatsOut)
from ..security import encrypt_secret, get_current_user
from ..services import device_call, device_out, get_owned_device, log_event, sync_clients, user_devices

router = APIRouter(prefix="/api/v1", tags=["Naprave"])


# ---------- pregled ----------

@router.get("/stats", response_model=StatsOut)
def stats(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    devices = user_devices(db, user)
    clients = [c for d in devices for c in d.clients]
    return StatsOut(total=len(devices), online=sum(d.status == "online" for d in devices),
                    clients=len(clients), blocked=sum(c.is_blocked for c in clients))


@router.get("/devices", response_model=list[DeviceOut])
def list_devices(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return [device_out(d) for d in user_devices(db, user)]


@router.get("/devices/{device_id}", response_model=DeviceDetailOut)
def get_device(device_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return device_out(get_owned_device(db, user, device_id), detail=True)


@router.get("/network/gateway")
def gateway(user: User = Depends(get_current_user)):
    """Privzeti prehod računalnika, na katerem teče backend (router ali telefon z dostopno točko).

    Smiselno samo pri lokalni namestitvi – na strežniku v oblaku vrne prehod strežnika.
    """
    gw = default_gateway()
    return {"gateway": gw, "local_ip": local_ip_towards(gw) if gw else None}


# ---------- dnevnik dogodkov ----------

@router.get("/events", response_model=list[EventOut])
def events(device_id: int | None = None, limit: int = Query(default=50, ge=1, le=200),
           user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Zadnji dogodki uporabnika (najnovejši prvi), po želji samo za eno napravo."""
    q = select(Event).where(Event.owner_id == user.id)
    if device_id is not None:
        q = q.where(Event.device_id == device_id)
    return list(db.scalars(q.order_by(Event.created_at.desc(), Event.id.desc()).limit(limit)))


# ---------- dodajanje, urejanje in odstranjevanje ----------

@router.post("/devices", response_model=DeviceDetailOut, status_code=status.HTTP_201_CREATED)
def add_device(body: DeviceIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    driver = make_driver(body.driver, body.type, body.ip_address, body.username, body.password)
    info = device_call(driver.test_connection)          # najprej preveri, ali se da povezati
    found = device_call(driver.get_clients) if driver.supports_clients else []
    device = Device(owner_id=user.id, name=body.name.strip(), type=body.type, driver=body.driver,
                    model=info.model, ip_address=body.ip_address, mac_address=info.mac_address,
                    location=(body.location or "").strip() or None, username=body.username,
                    password_enc=encrypt_secret(body.password), status="online",
                    last_seen=datetime.now(timezone.utc))
    db.add(device)
    db.flush()
    sync_clients(db, device, found)
    log_event(db, user, "device_added", f"Dodana naprava {device.name} ({device.ip_address}), zaznanih {len(found)} odjemalcev.", device)
    db.commit()
    db.refresh(device)
    return device_out(device, detail=True)


@router.patch("/devices/{device_id}", response_model=DeviceDetailOut)
def edit_device(device_id: int, body: DeviceUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    device = get_owned_device(db, user, device_id)
    changes = []
    if body.password is not None:
        # novo geslo najprej preizkusi na napravi, šele nato ga shrani
        device_call(make_driver(device.driver, device.type, device.ip_address, device.username, body.password).test_connection)
        device.password_enc = encrypt_secret(body.password)
        changes.append("geslo")
    if body.name is not None and body.name.strip() != device.name:
        changes.append(f"ime »{device.name}« → »{body.name.strip()}«")
        device.name = body.name.strip()
    if body.location is not None and (body.location.strip() or None) != device.location:
        device.location = body.location.strip() or None
        changes.append("lokacija")
    if changes:
        log_event(db, user, "device_edited", "Spremenjeno: " + ", ".join(changes) + ".", device)
        db.commit()
        db.refresh(device)
    return device_out(device, detail=True)


@router.delete("/devices/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_device(device_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    device = get_owned_device(db, user, device_id)
    log_event(db, user, "device_removed", f"Odstranjena naprava {device.name} ({device.ip_address}).")
    db.delete(device)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------- ukazi ----------

@router.post("/devices/{device_id}/reboot", response_model=DeviceOut)
def reboot(device_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    device = get_owned_device(db, user, device_id)
    if device.status == "rebooting":
        raise HTTPException(status.HTTP_409_CONFLICT, "Naprava se že ponovno zaganja.")
    device_call(driver_for(device).reboot)
    wait = settings.reboot_seconds if device.driver == "simulated" else 90
    device.status = "rebooting"
    device.rebooting_until = datetime.now(timezone.utc) + timedelta(seconds=wait)
    log_event(db, user, "reboot", "Poslan ukaz za ponovni zagon.", device)
    db.commit()
    return device_out(device)


@router.post("/devices/{device_id}/refresh", response_model=DeviceDetailOut)
def refresh(device_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Ponovno se poveže na napravo in prebere seznam povezanih naprav."""
    device = get_owned_device(db, user, device_id)
    if device.status == "rebooting":
        raise HTTPException(status.HTTP_409_CONFLICT, "Počakaj, da se naprava ponovno zažene.")
    drv = driver_for(device)
    try:
        device_call(drv.test_connection)
    except HTTPException as e:
        device.status = "offline"
        log_event(db, user, "offline", "Naprava ni dosegljiva: " + str(e.detail), device)
        db.commit()
        raise
    before = {c.mac_address for c in device.clients}
    found = device_call(drv.get_clients) if drv.supports_clients else []
    sync_clients(db, device, found)
    new = [c.name for c in found if c.mac_address.upper() not in before]
    device.status = "online"
    device.last_seen = datetime.now(timezone.utc)
    if new:
        log_event(db, user, "new_client", "Nova naprava v omrežju: " + ", ".join(new) + ".", device)
    db.commit()
    db.refresh(device)
    return device_out(device, detail=True)


# ---------- odjemalci (blokiranje, preimenovanje) ----------

def _client(device: Device, client_id: int):
    client = next((c for c in device.clients if c.id == client_id), None)
    if client is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Odjemalec ne obstaja.")
    return client


def _set_block(device_id: int, client_id: int, block: bool, user: User, db: Session):
    device = get_owned_device(db, user, device_id)
    client = _client(device, client_id)
    drv = driver_for(device)
    device_call(drv.block if block else drv.unblock, client.mac_address)
    client.is_blocked = block
    log_event(db, user, "block" if block else "unblock",
              f"{'Blokirana' if block else 'Odblokirana'} naprava {client.name} ({client.mac_address}).", device)
    db.commit()
    db.refresh(device)
    return device_out(device, detail=True)


@router.post("/devices/{device_id}/clients/{client_id}/block", response_model=DeviceDetailOut)
def block(device_id: int, client_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _set_block(device_id, client_id, True, user, db)


@router.delete("/devices/{device_id}/clients/{client_id}/block", response_model=DeviceDetailOut)
def unblock(device_id: int, client_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _set_block(device_id, client_id, False, user, db)


@router.patch("/devices/{device_id}/clients/{client_id}", response_model=DeviceDetailOut)
def rename_client(device_id: int, client_id: int, body: ClientRename, user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    """Uporabnik da napravi razumljivo ime, npr. »Neznana naprava« → »Markov telefon«."""
    device = get_owned_device(db, user, device_id)
    client = _client(device, client_id)
    new = body.name.strip()
    if new != client.name:
        log_event(db, user, "client_renamed", f"»{client.name}« preimenovana v »{new}«.", device)
        client.name = new
        db.commit()
        db.refresh(device)
    return device_out(device, detail=True)


# ---------- preusmeritev vrat ----------

def _rule(device: Device, rule_id: int) -> PortRule:
    rule = next((r for r in device.port_rules if r.id == rule_id), None)
    if rule is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pravilo ne obstaja.")
    return rule


@router.post("/devices/{device_id}/ports", response_model=PortRuleOut, status_code=status.HTTP_201_CREATED)
def add_rule(device_id: int, body: PortRuleIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    device = get_owned_device(db, user, device_id)
    if device.type != "Router":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Preusmeritev vrat je na voljo samo pri routerju.")
    if any(r.port == body.port and r.protocol == body.protocol for r in device.port_rules):
        raise HTTPException(status.HTTP_409_CONFLICT, f"Pravilo za {body.protocol} {body.port} že obstaja.")
    device_call(driver_for(device).add_port_rule, body.name, body.port, body.protocol, body.target_ip)
    rule = PortRule(device_id=device.id, **body.model_dump())
    db.add(rule)
    log_event(db, user, "rule_added", f"Dodano pravilo »{body.name}«: {body.protocol} {body.port} → {body.target_ip}.", device)
    db.commit()
    return rule


@router.patch("/devices/{device_id}/ports/{rule_id}", response_model=PortRuleOut)
def toggle_rule(device_id: int, rule_id: int, body: PortRulePatch, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    device = get_owned_device(db, user, device_id)
    rule = _rule(device, rule_id)
    drv = driver_for(device)
    if body.enabled and not rule.enabled:
        device_call(drv.add_port_rule, rule.name, rule.port, rule.protocol, rule.target_ip)
    elif not body.enabled and rule.enabled:
        device_call(drv.remove_port_rule, rule.name, rule.port, rule.protocol, rule.target_ip)
    if rule.enabled != body.enabled:
        log_event(db, user, "rule_toggled", f"Pravilo »{rule.name}« {'vklopljeno' if body.enabled else 'izklopljeno'}.", device)
    rule.enabled = body.enabled
    db.commit()
    return rule


@router.delete("/devices/{device_id}/ports/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_rule(device_id: int, rule_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    device = get_owned_device(db, user, device_id)
    rule = _rule(device, rule_id)
    if rule.enabled:
        device_call(driver_for(device).remove_port_rule, rule.name, rule.port, rule.protocol, rule.target_ip)
    log_event(db, user, "rule_deleted", f"Izbrisano pravilo »{rule.name}« ({rule.protocol} {rule.port}).", device)
    db.delete(rule)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
