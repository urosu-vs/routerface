import os
import tempfile

os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["REBOOT_SECONDS"] = "0"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

client = TestClient(app)


def register(email="ana@primer.si", password="12345678"):
    r = client.post("/api/v1/auth/register", json={"name": "Ana", "email": email, "password": password})
    assert r.status_code == 201, r.text
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def add_router(h, name="Glavni router", ip="192.168.1.1"):
    r = client.post("/api/v1/devices", headers=h, json={
        "name": name, "type": "Router", "driver": "simulated", "ip_address": ip, "password": "x"})
    assert r.status_code == 201, r.text
    return r.json()


def test_auth_flow():
    h = register("auth@primer.si")
    assert client.get("/api/v1/auth/me", headers=h).json()["email"] == "auth@primer.si"
    # isti e-naslov drugič
    assert client.post("/api/v1/auth/register", json={"name": "X", "email": "auth@primer.si", "password": "12345678"}).status_code == 409
    # napačno geslo / pravilno geslo
    assert client.post("/api/v1/auth/login", json={"email": "auth@primer.si", "password": "napacno1"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": "AUTH@primer.si", "password": "12345678"}).status_code == 200
    # brez žetona
    assert client.get("/api/v1/devices").status_code == 401
    # prekratko geslo
    assert client.post("/api/v1/auth/register", json={"name": "X", "email": "k@primer.si", "password": "123"}).status_code == 422


def test_device_flow():
    h = register("dev@primer.si")
    dev = add_router(h)
    assert dev["status"] == "online" and len(dev["clients"]) == 4
    unknown = next(c for c in dev["clients"] if c["name"] == "Neznana naprava")

    # blokiraj / odblokiraj
    r = client.post(f"/api/v1/devices/{dev['id']}/clients/{unknown['id']}/block", headers=h)
    assert r.status_code == 200 and r.json()["blocked_count"] == 1
    assert client.get("/api/v1/stats", headers=h).json() == {"total": 1, "online": 1, "clients": 4, "blocked": 1}
    r = client.delete(f"/api/v1/devices/{dev['id']}/clients/{unknown['id']}/block", headers=h)
    assert r.json()["blocked_count"] == 0

    # preusmeritev vrat
    r = client.post(f"/api/v1/devices/{dev['id']}/ports", headers=h,
                    json={"name": "Strežnik", "port": 27015, "protocol": "UDP", "target_ip": "192.168.1.20"})
    assert r.status_code == 201
    rid = r.json()["id"]
    assert client.post(f"/api/v1/devices/{dev['id']}/ports", headers=h,
                       json={"name": "Dvojnik", "port": 27015, "protocol": "UDP", "target_ip": "192.168.1.21"}).status_code == 409
    assert client.post(f"/api/v1/devices/{dev['id']}/ports", headers=h,
                       json={"name": "X", "port": 70000, "protocol": "UDP", "target_ip": "192.168.1.21"}).status_code == 422
    assert client.patch(f"/api/v1/devices/{dev['id']}/ports/{rid}", headers=h, json={"enabled": False}).json()["enabled"] is False
    assert client.delete(f"/api/v1/devices/{dev['id']}/ports/{rid}", headers=h).status_code == 204

    # ponovni zagon (REBOOT_SECONDS=0 -> takoj spet online)
    r = client.post(f"/api/v1/devices/{dev['id']}/reboot", headers=h)
    assert r.json()["status"] == "rebooting"
    assert client.get(f"/api/v1/devices/{dev['id']}", headers=h).json()["status"] == "online"

    # odstrani
    assert client.delete(f"/api/v1/devices/{dev['id']}", headers=h).status_code == 204
    assert client.get("/api/v1/devices", headers=h).json() == []


def test_users_are_isolated():
    h1 = register("a1@primer.si")
    h2 = register("a2@primer.si")
    dev = add_router(h1)
    assert client.get("/api/v1/devices", headers=h2).json() == []
    assert client.get(f"/api/v1/devices/{dev['id']}", headers=h2).status_code == 404
    assert client.delete(f"/api/v1/devices/{dev['id']}", headers=h2).status_code == 404


def test_validation():
    h = register("val@primer.si")
    r = client.post("/api/v1/devices", headers=h, json={"name": "X", "type": "Router", "driver": "simulated", "ip_address": "999.1.1.1"})
    assert r.status_code == 422
    sw = client.post("/api/v1/devices", headers=h, json={"name": "SW", "type": "Switch", "driver": "simulated", "ip_address": "192.168.1.2"}).json()
    r = client.post(f"/api/v1/devices/{sw['id']}/ports", headers=h, json={"name": "X", "port": 80, "protocol": "TCP", "target_ip": "192.168.1.5"})
    assert r.status_code == 400


def test_zte_unreachable_gives_clear_error():
    h = register("zte@primer.si")
    r = client.post("/api/v1/devices", headers=h, json={
        "name": "ZTE", "type": "Router", "driver": "zte", "ip_address": "127.0.0.1", "password": "x"})
    assert r.status_code == 502
    assert "ni dosegljiv" in r.json()["detail"]
