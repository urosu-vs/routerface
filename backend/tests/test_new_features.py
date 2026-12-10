"""Testi za nadgradnjo: dnevnik dogodkov, urejanje naprave, preimenovanje odjemalcev."""
from test_api import add_router, client, register


def test_event_log_records_actions():
    h = register("log@primer.si")
    dev = add_router(h)
    cid = next(c["id"] for c in dev["clients"] if c["name"] == "Neznana naprava")
    client.post(f"/api/v1/devices/{dev['id']}/clients/{cid}/block", headers=h)
    client.post(f"/api/v1/devices/{dev['id']}/reboot", headers=h)

    kinds = [e["kind"] for e in client.get("/api/v1/events", headers=h).json()]
    assert kinds[:4] == ["reboot", "block", "device_added", "account"]   # najnovejši prvi

    per_device = client.get(f"/api/v1/events?device_id={dev['id']}", headers=h).json()
    assert {e["kind"] for e in per_device} == {"reboot", "block", "device_added"}

    # zapis ostane tudi, ko napravo odstraniš
    client.delete(f"/api/v1/devices/{dev['id']}", headers=h)
    latest = client.get("/api/v1/events?limit=1", headers=h).json()[0]
    assert latest["kind"] == "device_removed" and "Glavni router" in latest["message"]


def test_events_are_private():
    h1 = register("log1@primer.si")
    h2 = register("log2@primer.si")
    add_router(h1)
    assert all(e["kind"] == "account" for e in client.get("/api/v1/events", headers=h2).json())


def test_edit_device():
    h = register("edit@primer.si")
    dev = add_router(h)
    r = client.patch(f"/api/v1/devices/{dev['id']}", headers=h, json={"name": "Router v kleti", "location": "Klet"})
    assert r.status_code == 200
    assert r.json()["name"] == "Router v kleti" and r.json()["location"] == "Klet"
    assert client.patch(f"/api/v1/devices/{dev['id']}", headers=h, json={"name": ""}).status_code == 422
    assert client.get("/api/v1/events?limit=1", headers=h).json()[0]["kind"] == "device_edited"


def test_rename_client_survives_refresh():
    h = register("rename@primer.si")
    dev = add_router(h)
    cid = next(c["id"] for c in dev["clients"] if c["name"] == "Neznana naprava")
    r = client.patch(f"/api/v1/devices/{dev['id']}/clients/{cid}", headers=h, json={"name": "Markov telefon"})
    assert any(c["name"] == "Markov telefon" for c in r.json()["clients"])
    # ponovno branje naprave ne povozi imena, ki ga je dal uporabnik
    r = client.post(f"/api/v1/devices/{dev['id']}/refresh", headers=h)
    assert any(c["name"] == "Markov telefon" for c in r.json()["clients"])


def test_times_are_utc():
    h = register("utc@primer.si")
    dev = add_router(h)
    ev = client.get("/api/v1/events?limit=1", headers=h).json()[0]
    assert ev["created_at"].endswith(("Z", "+00:00"))
    assert dev["last_seen"].endswith(("Z", "+00:00"))
