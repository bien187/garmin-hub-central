"""Garmin-Connect-Client (inoffiziell) mit Token-Persistenz in der DB.

Garmin hat im März 2026 die Anmeldung umgestellt; garth (Basis von
garminconnect 0.2.x) meldet sich seither nicht mehr an. garminconnect ≥ 0.3
meldet sich selbst an (u. a. über curl_cffi als Garmin-App) und arbeitet mit
DI-Token (JSON), die sich beim Gebrauch selbst erneuern.

Token liegen AES-GCM-verschlüsselt in `garmin_tokens` (id `default`), damit
nicht bei jedem Cold Start neu eingeloggt wird. Erneuerte Token werden nach
jedem Bridge-Aufruf zurückgeschrieben (`token_sichern`) — sonst nutzt der
nächste Aufruf einen veralteten Refresh-Token und muss neu einloggen (MFA).

MFA über zwei getrennte Serverless-Aufrufe: Jeder Login schickt einen NEUEN
Code und entwertet den vorherigen. Deshalb hält der Login an der MFA-Stelle
an (`return_on_mfa`); sein JSON-Zwischenstand (SSO-Cookies) liegt
verschlüsselt in `garmin_tokens` (id `mfa_wartet`), und der eingegebene Code
setzt mit `resume_login` GENAU diese Anmeldung fort. Solange ein Code
unterwegs ist, startet kein Sync einen neuen Login.
"""
import json
import os
import time

from garminconnect import Garmin, GarminConnectTooManyRequestsError

from . import crypto

MFA_ID = "mfa_wartet"
# So lange nach einem gesendeten Code startet kein Sync/Cron einen neuen Login
MFA_SPERRE_S = 600
# So lange wird ein eingegebener Code gegen den wartenden Login geprüft
MFA_GUELTIG_S = 3600
_ZUSTAND_VERSION = 2  # 1 = garth-Zwischenstand (nicht mehr verwendbar)


class MfaRequired(Exception):
    """Garmin verlangt einen MFA-Code — unter /settings eingeben."""


class MfaNeuerCode(MfaRequired):
    """Der wartende Login war abgelaufen — Garmin hat einen neuen Code geschickt."""


class LoginFailed(Exception):
    pass


class MfaFalsch(LoginFailed):
    """Garmin hat den Code abgelehnt — der Login wartet weiter auf den richtigen."""


# --------------------------------------------------------------------- Token


def _load_token(con):
    """Gespeicherte Token (JSON) oder None. Alte garth-Token (base64) sind mit
    garminconnect ≥ 0.3 nicht mehr nutzbar → None → einmal neu anmelden."""
    rows = con.run("SELECT token_enc FROM garmin_tokens WHERE id = 'default'")
    if not rows:
        return None
    try:
        text = crypto.decrypt(rows[0][0])
    except Exception:  # noqa: BLE001
        return None
    return text if text.lstrip().startswith("{") else None


def save_token(con, garmin: Garmin):
    token = garmin.client.dumps()
    con.run(
        """
        INSERT INTO garmin_tokens (id, token_enc, aktualisiert)
        VALUES ('default', :t, now())
        ON CONFLICT (id) DO UPDATE SET token_enc = :t, aktualisiert = now()
        """,
        t=crypto.encrypt(token),
    )
    garmin._ghq_token_stand = token


def token_sichern(con, garmin):
    """Nach einem Bridge-Aufruf: unterwegs erneuerte Token speichern. Wirft nie."""
    if garmin is None:
        return
    try:
        aktuell = garmin.client.dumps()
        if aktuell != getattr(garmin, "_ghq_token_stand", None) and json.loads(aktuell).get("di_token"):
            save_token(con, garmin)
    except Exception:  # noqa: BLE001
        pass


def delete_token(con):
    con.run("DELETE FROM garmin_tokens WHERE id = 'default'")


def _resume_from_token(token: str) -> Garmin:
    g = Garmin()
    # Lädt die Token, erneuert sie bei Bedarf und prüft sie über das Profil;
    # lehnt Garmin sie ab, wirft login() (ohne Zugangsdaten kein stiller Neu-Login)
    g.login(tokenstore=token)
    g._ghq_token_stand = token
    return g


def _zugang():
    email = os.environ.get("GARMIN_EMAIL")
    password = os.environ.get("GARMIN_PASSWORD")
    if not email or not password:
        raise LoginFailed("GARMIN_EMAIL/GARMIN_PASSWORD nicht gesetzt")
    return email, password


# ------------------------------------------------------------ MFA-Zwischenstand


def _mfa_zustand_speichern(con, state, gesendet_am):
    daten = {"v": _ZUSTAND_VERSION, "gesendetAm": gesendet_am, "state": state}
    con.run(
        """
        INSERT INTO garmin_tokens (id, token_enc, aktualisiert)
        VALUES (:id, :t, now())
        ON CONFLICT (id) DO UPDATE SET token_enc = :t, aktualisiert = now()
        """,
        id=MFA_ID,
        t=crypto.encrypt(json.dumps(daten)),
    )


def _mfa_zustand_laden(con):
    """Wartender Login (höchstens MFA_GUELTIG_S alt) oder None."""
    rows = con.run("SELECT token_enc FROM garmin_tokens WHERE id = :id", id=MFA_ID)
    if not rows:
        return None
    try:
        daten = json.loads(crypto.decrypt(rows[0][0]))
    except Exception:  # noqa: BLE001
        return None
    if daten.get("v") != _ZUSTAND_VERSION or not daten.get("state"):
        return None
    if time.time() - float(daten.get("gesendetAm") or 0) > MFA_GUELTIG_S:
        return None
    return daten


def _mfa_zustand_loeschen(con):
    con.run("DELETE FROM garmin_tokens WHERE id = :id", id=MFA_ID)


def _aktueller_mfa_zustand(g):
    """Zwischenstand nach einem abgelehnten Code (Cookies können sich ändern)."""
    try:
        if g.client._mfa_pending:
            return g.client._mfa_client_state()
    except Exception:  # noqa: BLE001
        pass
    return None


def _angemeldet(con, g: Garmin) -> Garmin:
    save_token(con, g)
    _mfa_zustand_loeschen(con)
    return g


# --------------------------------------------------------------------- Login


def _starte_login(con) -> Garmin:
    """Neuer Login. Verlangt Garmin MFA, hält er an (Zwischenstand in der DB)."""
    email, password = _zugang()
    g = Garmin(email=email, password=password, return_on_mfa=True)
    try:
        status, state = g.login()
    except GarminConnectTooManyRequestsError as e:
        raise LoginFailed(
            "Garmin blockiert gerade neue Anmeldungen (zu viele Versuche) — bitte in einigen Minuten erneut synchronisieren."
        ) from e
    except Exception as e:  # noqa: BLE001
        raise LoginFailed(f"Garmin-Login fehlgeschlagen: {e}") from e
    if status == "needs_mfa":
        _mfa_zustand_speichern(con, state, gesendet_am=time.time())
        raise MfaRequired("MFA-Code erforderlich — Garmin hat einen Code gesendet")
    return _angemeldet(con, g)


def _neuer_code(con, meldung) -> Garmin:
    """Neuen Login starten; braucht er MFA, ist ein neuer Code unterwegs."""
    try:
        return _starte_login(con)
    except MfaRequired as e:
        raise MfaNeuerCode(meldung) from e


def _mfa_abschliessen(con, code) -> Garmin:
    daten = _mfa_zustand_laden(con)
    if daten is None:
        return _neuer_code(
            con,
            "Kein offener Garmin-Login mehr (abgelaufen) — Garmin hat soeben einen neuen Code "
            "geschickt. Bitte diesen eingeben.",
        )
    email, password = _zugang()
    g = Garmin(email=email, password=password, return_on_mfa=True)
    try:
        g.resume_login(daten["state"], code)
    except GarminConnectTooManyRequestsError as e:
        raise LoginFailed("Garmin bremst gerade (zu viele Versuche) — kurz warten und den Code erneut eingeben.") from e
    except Exception as e:  # noqa: BLE001
        if time.time() - float(daten.get("gesendetAm") or 0) > MFA_SPERRE_S:
            _mfa_zustand_loeschen(con)
            return _neuer_code(
                con,
                "Der Code wurde nicht akzeptiert und der Login ist abgelaufen — Garmin hat einen "
                "neuen Code geschickt. Bitte diesen eingeben.",
            )
        # Login wartet weiter (Sendezeit bleibt); aktuellen Zwischenstand sichern
        _mfa_zustand_speichern(con, _aktueller_mfa_zustand(g) or daten["state"], gesendet_am=daten.get("gesendetAm"))
        raise MfaFalsch(
            "Garmin hat den Code nicht akzeptiert — bitte den zuletzt erhaltenen Code prüfen und erneut eingeben."
        ) from e
    return _angemeldet(con, g)


def get_client(con, mfa_code=None) -> Garmin:
    """Client aus gespeicherten Token; bei Bedarf Login (MFA in zwei Schritten).
    Nach getaner Arbeit `token_sichern(con, client)` aufrufen."""
    if mfa_code:
        return _mfa_abschliessen(con, mfa_code)
    token = _load_token(con)
    if token:
        try:
            g = _resume_from_token(token)
            token_sichern(con, g)  # ggf. beim Laden erneuerte Token sichern
            return g
        except Exception:  # noqa: BLE001
            pass  # Token ungültig → Login
    wartend = _mfa_zustand_laden(con)
    if wartend and time.time() - float(wartend.get("gesendetAm") or 0) < MFA_SPERRE_S:
        # Ein Code ist unterwegs: kein neuer Login (er würde ihn entwerten)
        raise MfaRequired("MFA-Code erforderlich — Garmin hat bereits einen Code gesendet")
    return _starte_login(con)


# ------------------------------------------------- Rohe Aufrufe der Connect-API


def api_get(garmin, path, **kwargs):
    """GET auf einen Connect-API-Pfad, JSON zurück."""
    return garmin.connectapi(path, **kwargs)


def api_post(garmin, path, daten):
    """POST mit JSON-Body, JSON zurück (204 → {})."""
    return garmin.client.post("connectapi", path, json=daten, api=True)


def api_delete(garmin, path):
    return garmin.client.delete("connectapi", path, api=True)
