# RouterFace

Spletna aplikacija za upravljanje routerjev, switchev in dostopnih točk na enem mestu.

- **Frontend:** React (Vite) – `frontend/`
- **Backend:** Python FastAPI – `backend/`
- **Baza:** SQLite za razvoj, PostgreSQL za produkcijo
- **Naprave:** simulirana naprava in ZTE mobilni (SIM) router (eksperimentalno)

**Novo v 0.3:** nov izgled »Signal« (pisavi Plus Jakarta Sans in JetBrains Mono, indigo in turkizna, zaobljene oblike), živ zemljevid omrežja z animiranimi povezavami, vrstica »V živo« s samodejnim osveževanjem, segmentni zavihki in animacije (izklopijo se, če ima sistem vklopljeno »zmanjšaj gibanje«).

**Novo v 0.2:** dnevnik dogodkov (vse spremembe se zapišejo v bazo), urejanje imena in lokacije naprave,
preimenovanje povezanih naprav (npr. »Neznana naprava« → »Sosedov telefon«).

---

## Najhitrejši zagon (Windows)

Potrebuješ **Python 3.12+** (python.org – ob namestitvi obkljukaj »Add to PATH«) in **Node.js 20+** (nodejs.org).

1. Razširi zip.
2. Dvoklikni **`zagon.bat`**.
3. Odpre se **http://localhost:8000**. Ustvari račun in dodaj napravo.

Prvi zagon traja nekaj minut (namestitev knjižnic), naslednji so hitri.
Ustaviš s `Ctrl + C` v črnem oknu.

**Če localhost ne dela:**
- poglej črno okno – če piše `[NAPAKA]`, sledi navodilu v njem;
- počakaj, da v oknu piše `Uvicorn running on http://0.0.0.0:8000`, in nato osveži stran;
- če piše, da je vrata 8000 že zasedena, zapri prejšnje okno RouterFace.

## Ročni zagon (Windows, macOS, Linux)

```bash
# backend
cd backend
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

# frontend (v drugem terminalu)
cd frontend
npm install
npm run build                   # zgradi frontend v frontend/dist

# zaženi (v mapi backend)
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Aplikacija: http://localhost:8000 · API dokumentacija (Swagger): http://localhost:8000/docs

### Razvoj s sprotnim osveževanjem

```bash
cd backend  && uvicorn app.main:app --reload        # API na :8000
cd frontend && npm run dev                          # stran na :5173 (klice na /api preusmeri na :8000)
```

## Zagon s PostgreSQL (Docker)

```bash
docker compose up --build
```

Zažene PostgreSQL in aplikacijo na http://localhost:8000. Podatki ostanejo v Docker volumnu `pgdata`.

Brez Dockerja: namesti še `pip install -r requirements-postgres.txt` in v `backend/.env` nastavi
`DATABASE_URL=postgresql+psycopg2://uporabnik:geslo@localhost:5432/routerface` – tabele se ustvarijo same.

## Uporaba z ZTE routerjem (SIM kartica)

1. Računalnik poveži na Wi-Fi ali kabel **ZTE routerja** (backend mora biti v istem omrežju).
2. Zaženi RouterFace na tem računalniku.
3. **Dodaj napravo → Router → ZTE mobilni router (SIM)**.
4. IP naslov je navadno `192.168.0.1` ali `192.168.1.1`, geslo pa je geslo za spletni vmesnik routerja (na nalepki).

Trenutno podprto: prijava, model, seznam povezanih naprav, ponovni zagon.
Blokiranje in preusmeritev vrat bosta dodana, ko gonilnik preizkusimo na tvojem modelu.

> Pri mobilnih routerjih operater pogosto uporablja **CGNAT**, zato preusmeritev vrat od zunaj ne deluje, tudi če je pravilo nastavljeno.

## Testi

```bash
cd backend
pytest
```

Testi preverijo prijavo, naprave, blokiranje, pravila za vrata, ločenost uporabnikov in ZTE gonilnik na lažnem routerju.

## Struktura

```
backend/app/
  main.py          zagon API-ja, postreže tudi zgrajen frontend
  config.py        nastavitve (.env)
  models.py        tabele: users, devices, clients, port_rules, events
  schemas.py       preverjanje vnosa (IP, vrata 1–65535 …)
  security.py      bcrypt gesla, JWT žetoni, šifriranje gesel naprav
  services.py      skupna logika naprav
  routers/         API: auth.py, devices.py
  drivers/         gonilniki: base.py (vmesnik), simulated.py, zte.py
frontend/src/
  App.jsx          zasloni, tema, obvestila
  api.js           vsi klici na API
  components/      Auth, Dashboard, AddDevice, DeviceDetail, Assistant …
```

### Nov gonilnik (npr. MikroTik)

Ustvari `backend/app/drivers/mikrotik.py` z razredom, ki deduje `DeviceDriver` in implementira
`test_connection`, `get_clients`, `reboot`, `block`, `unblock`, `add_port_rule`, `remove_port_rule`,
ter ga dodaj v `DRIVERS` v `drivers/__init__.py`.

## API (izsek)

| Metoda | Pot | Opis |
|---|---|---|
| POST | `/api/v1/auth/register` | registracija |
| POST | `/api/v1/auth/login` | prijava (vrne JWT) |
| GET | `/api/v1/devices` | seznam naprav |
| POST | `/api/v1/devices` | dodaj napravo (preveri povezavo) |
| DELETE | `/api/v1/devices/{id}` | odstrani napravo |
| POST | `/api/v1/devices/{id}/reboot` | ponovni zagon |
| POST | `/api/v1/devices/{id}/refresh` | ponovno preberi napravo |
| POST/DELETE | `/api/v1/devices/{id}/clients/{cid}/block` | blokiraj / odblokiraj |
| GET/POST | `/api/v1/devices/{id}/ports` | pravila za vrata |
| PATCH/DELETE | `/api/v1/devices/{id}/ports/{rid}` | vklopi/izklopi, izbriši |
| PATCH | `/api/v1/devices/{id}` | uredi ime, lokacijo, geslo |
| PATCH | `/api/v1/devices/{id}/clients/{cid}` | preimenuj povezano napravo |
| GET | `/api/v1/events` | dnevnik dogodkov (`?device_id=` za eno napravo) |

Celoten seznam: http://localhost:8000/docs
