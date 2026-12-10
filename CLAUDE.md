# RouterFace – navodila za Claude

Šolski projekt Uroša Urnauta (Računalništvo in informatika). Spletna aplikacija za upravljanje
routerjev, switchev in dostopnih točk na enem mestu. Uporabnik komunicira v **slovenščini** –
odgovarjaj v slovenščini, kratko in neposredno. Vsa besedila v aplikaciji so v slovenščini.

## Arhitektura
- `frontend/` – React 18 + Vite (JavaScript, brez TypeScripta). Zasloni v `src/components/`,
  vsi klici API v `src/api.js`, slog v `src/styles.css` (CSS spremenljivke, svetla/temna tema).
- `backend/` – Python FastAPI. `app/models.py` (SQLAlchemy: users, devices, clients, port_rules,
  events), `app/routers/` (auth.py, devices.py), `app/drivers/` (gonilniki naprav), `app/security.py`
  (bcrypt, JWT, Fernet šifriranje gesel naprav), `app/services.py` (skupna logika, `log_event`).
- Baza: SQLite za razvoj (`backend/routerface.db`), PostgreSQL za produkcijo (`DATABASE_URL`).
  Tabele ustvari `Base.metadata.create_all` ob zagonu – migracij (Alembic) še ni.
- Backend postreže tudi zgrajen frontend (`frontend/dist`), zato lokalno vse teče na :8000.

## Zagon
- Windows: `zagon.bat` (preveri Python/Node, namesti, zgradi frontend, zažene na http://localhost:8000).
- Razvoj: `cd backend && uvicorn app.main:app --reload` in `cd frontend && npm run dev` (:5173, proxy /api).
- Testi: `cd backend && pytest` (12 testov – po vsaki spremembi backenda jih poženi).

## Gonilniki naprav (adapter pattern)
- `simulated` – izmišljene naprave in odjemalci, podpira vse.
- `zte` – ZTE mobilni (SIM) router prek `/goform/` API. **Eksperimentalno, ni preizkušeno na pravem
  routerju.** Podpira prijavo (SHA256+LD ali Base64), model, seznam naprav, ponovni zagon.
  Blokiranje in vrata za ZTE še nista narejena. Točen model Uroševega routerja še ni znan.
- SIM routerji so za CGNAT → preusmeritev vrat od zunaj ne deluje (aplikacija to pove).

## Izgled (v0.3 »Signal«)
- Pisavi Plus Jakarta Sans + JetBrains Mono, indigo (#4F46E5) za dejanja, turkizna (#0E9FB8) za
  »živo« (promet, V ŽIVO). Zaobljene (pill) oblike.
- Živ zemljevid omrežja `components/Topology.jsx` (SVG, animirane povezave).
- Prijava: zamegljen tekoči napis »routerface« v ozadju (drsi v desno).
- Animacije morajo spoštovati `prefers-reduced-motion`.
- Izgled je bil navdihnjen z ragster.xyz – NE kopiraj njihovih barv, pisave ali besedil.

## Stanje in naslednji korak
- Prototip (stara klikljiva verzija) je na https://routerface.netlify.app.
- **Naslednji korak: objava cele aplikacije**
  1. Supabase – PostgreSQL baza (povezava »Session pooler«, IPv4). Po prvem zagonu v SQL Editorju
     vklopi RLS na vseh 5 tabelah (`alter table … enable row level security;`).
  2. Render – backend iz `render.yaml` (New → Blueprint). `DATABASE_URL` prilepi uporabnik sam.
  3. Netlify – frontend iz `netlify.toml` (base `frontend`, `VITE_API_URL` = naslov Renderja).
     Če Render dodeli drug naslov kot `routerface-api.onrender.com`, popravi `netlify.toml`
     in `CORS_ORIGINS` v Renderju.
- Na internetu delujejo samo simulirane naprave; pravi ZTE potrebuje backend v domačem omrežju
  (zagon.bat) ali lokalnega agenta (še ni narejen).
- Ideje za naprej: urnik blokiranja (starševski nadzor), blokiranje za ZTE, lokalni agent.

## Pravila
- Gesel, žetonov in povezav z gesli (DATABASE_URL) ne vpisuj namesto uporabnika – naj jih prilepi sam.
- Po spremembi frontenda: `npm run build`, nato preveri v brskalniku.
- Commiti v slovenščini, kratki.
