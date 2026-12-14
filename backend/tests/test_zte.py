import hashlib
"""Preizkus ZTE gonilnika na lažnem routerju (brez prave naprave)."""
import json
from urllib.parse import parse_qs

import httpx

from app.drivers import zte
from app.drivers.base import Credentials


def fake_router(password="admin123", ld="ABC123"):
    state = {"logged": False, "rebooted": False}

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("goform_get_cmd_process"):
            cmd = request.url.params["cmd"]
            if cmd == "LD":
                return httpx.Response(200, json={"LD": ld})
            if cmd == "RD":
                return httpx.Response(200, json={"RD": "RDTOKEN"})
            if cmd == "station_list":
                return httpx.Response(200, json={"station_list": [
                    {"mac_addr": "aa:bb:cc:dd:ee:01", "hostname": "Telefon", "ip_addr": "192.168.0.100"}]})
            if cmd == "lan_station_list":
                return httpx.Response(200, json={"lan_station_list": []})
            return httpx.Response(200, json={"model_name": "MC801A", "hardware_version": "MC801AHW-1.0.0",
                                             "mac_address": "11:22:33:44:55:66",
                                             "wa_inner_version": "BD_MC801AV1.0.0B01", "cr_version": ""})
        form = {k: v[0] for k, v in parse_qs(request.content.decode()).items()}
        if form["goformId"] == "LOGIN":
            ok = form["password"] == zte._sha(zte._sha(password) + ld)
            state["logged"] = ok
            return httpx.Response(200, json={"result": "0" if ok else "3"})
        if form["goformId"] == "REBOOT_DEVICE":
            # kot v service.js na MC801A: AD = hex_md5(hex_md5(rd0 + rd1) + RD)
            md5 = lambda t: hashlib.md5(t.encode()).hexdigest()
            expected_ad = md5(md5("BD_MC801AV1.0.0B01") + "RDTOKEN")
            state["rebooted"] = state["logged"] and form.get("AD") == expected_ad
            return httpx.Response(200, json={"result": "success" if state["rebooted"] else "failure"})
        return httpx.Response(404)

    return handler, state


def make(monkeypatch, password):
    handler, state = fake_router()
    real = httpx.Client
    monkeypatch.setattr(zte.httpx, "Client", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    return zte.ZteDriver(Credentials("192.168.0.1", None, password), "Router"), state


def test_zte_login_info_clients_reboot(monkeypatch):
    drv, state = make(monkeypatch, "admin123")
    info = drv.test_connection()
    assert info.model == "ZTE MC801A"
    clients = drv.get_clients()
    assert clients[0].name == "Telefon" and clients[0].mac_address == "AA:BB:CC:DD:EE:01"
    drv.reboot()
    assert state["rebooted"]


def test_zte_wrong_password(monkeypatch):
    drv, _ = make(monkeypatch, "napacno")
    try:
        drv.test_connection()
        assert False, "morala bi biti napaka"
    except zte.DeviceError as e:
        assert "Napačno geslo" in str(e)
