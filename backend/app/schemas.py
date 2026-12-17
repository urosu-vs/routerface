"""Oblika podatkov, ki jih API sprejema in vrača (validacija vnosa)."""
import ipaddress
from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, field_validator

DeviceType = Literal["Router", "Switch", "Dostopna točka"]
DriverName = Literal["simulated", "zte", "generic"]

# Vsi časi so shranjeni v UTC. SQLite vrne čas brez časovnega pasu, zato ga
# označimo kot UTC – sicer bi ga brskalnik prebral kot lokalni čas (zamik 1 h).
UtcDatetime = Annotated[datetime, AfterValidator(lambda d: d.replace(tzinfo=timezone.utc) if d.tzinfo is None else d)]


def _check_ip(v: str) -> str:
    v = v.strip()
    try:
        ipaddress.IPv4Address(v)
    except ValueError:
        raise ValueError("Vpiši veljaven IPv4 naslov, npr. 192.168.1.1.")
    return v


# ---------- prijava ----------

class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------- naprave ----------

class DeviceIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    type: DeviceType
    driver: DriverName = "simulated"
    ip_address: str
    location: str | None = Field(default=None, max_length=100)
    username: str | None = Field(default=None, max_length=100)
    password: str | None = Field(default=None, max_length=200)

    _ip = field_validator("ip_address")(_check_ip)


class DeviceUpdate(BaseModel):
    """Urejanje naprave – pošlješ samo polja, ki jih spreminjaš."""
    name: str | None = Field(default=None, min_length=1, max_length=100)
    location: str | None = Field(default=None, max_length=100)
    password: str | None = Field(default=None, min_length=1, max_length=200)


class ClientRename(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    kind: str
    message: str
    device_id: int | None
    device_name: str | None
    created_at: UtcDatetime


class ClientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    type: str | None
    ip_address: str | None
    mac_address: str
    is_blocked: bool


class PortRuleIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    port: int = Field(ge=1, le=65535)
    protocol: Literal["TCP", "UDP"]
    target_ip: str

    _ip = field_validator("target_ip")(_check_ip)


class PortRulePatch(BaseModel):
    enabled: bool


class PortRuleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    port: int
    protocol: str
    target_ip: str
    enabled: bool


class Capabilities(BaseModel):
    reboot: bool
    clients: bool
    block: bool
    port_forwarding: bool


class DeviceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    type: str
    driver: str
    model: str | None
    ip_address: str
    mac_address: str | None
    location: str | None
    status: str
    last_seen: UtcDatetime | None
    created_at: UtcDatetime
    client_count: int = 0
    blocked_count: int = 0
    capabilities: Capabilities


class DeviceDetailOut(DeviceOut):
    clients: list[ClientOut]
    port_rules: list[PortRuleOut]


class StatsOut(BaseModel):
    total: int
    online: int
    clients: int
    blocked: int
