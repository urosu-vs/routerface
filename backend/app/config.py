"""Nastavitve aplikacije. Vrednosti se preberejo iz datoteke .env ali okoljskih spremenljivk."""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Baza: za razvoj SQLite (ena datoteka), za produkcijo PostgreSQL, npr.
    # postgresql+psycopg2://routerface:geslo@localhost:5432/routerface
    database_url: str = "sqlite:///./routerface.db"

    # Skrivnost za podpisovanje JWT žetonov – v produkciji OBVEZNO zamenjaj.
    secret_key: str = "spremeni-me-v-produkciji-to-je-samo-za-razvoj"
    token_minutes: int = 60 * 24

    # Ključ za šifriranje gesel naprav (Fernet). Če je prazen, se izpelje iz secret_key.
    device_key: str = ""

    # Od kod sme frontend klicati API (med razvojem Vite teče na 5173).
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Koliko sekund traja simuliran ponovni zagon.
    reboot_seconds: int = 8

    # Časovna omejitev za klice na prave naprave.
    device_timeout: float = 6.0


settings = Settings()

# Supabase/Render dajo naslov "postgres://" ali "postgresql://". SQLAlchemy 2.1 za to privzeto
# išče gonilnik psycopg (v3), nameščen pa je psycopg2 – zato gonilnik določimo izrecno.
for _pre in ("postgres://", "postgresql://"):
    if settings.database_url.startswith(_pre):
        settings.database_url = "postgresql+psycopg2://" + settings.database_url[len(_pre):]
        break
