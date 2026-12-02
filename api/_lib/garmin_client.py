"""garth/garminconnect-Client mit Token-Persistenz in der DB.

Token werden AES-GCM-verschlüsselt in `garmin_tokens` abgelegt, damit nicht
bei jedem Cold Start neu eingeloggt wird (häufige Logins triggern Garmin-
Rate-Limits/Captchas).

MFA über zwei getrennte Serverless-Aufrufe: Jeder Garmin-Login schickt einen
NEUEN Code und entwertet den vorherigen. Deshalb hält der Login an der
MFA-Stelle an (garth `return_on_mfa`), sein Zwischenstand (Cookies, CSRF,
Referer) liegt verschlüsselt in `garmin_tokens` (id `mfa_wartet`), und der
eingegebene Code setzt GENAU diesen Login fort (garth `resume_login`).
Solange ein Code unterwegs ist, startet kein Sync einen neuen Login.
"""
import json
import os
import time
from types import SimpleNamespace

from garminconnect import Garmin
from garth import sso as garth_sso

from . import crypto

MFA_ID = "mfa_wartet"
# So lange nach einem gesendeten Code startet kein Sync/Cron einen neuen Login
MFA_SPERRE_S = 600
# So lange wird ein eingegebener Code gegen den wartenden Login geprüft
MFA_GUELTIG_S = 3600


class MfaRequired(Exception):
    """Garmin verlangt einen MFA-Code — unter /settings eingeben."""


class MfaNeuerCode(MfaRequired):
    """Der wartende Login war abgelaufen — Garmin hat einen neuen Code geschickt."""


class LoginFailed(Exception):
    pass


class MfaFalsch(LoginFailed):
    """Garmin hat den Code abgelehnt — der Login wartet weiter auf den richtigen."""


def _load_token(con):
    rows = con.run("SELECT token_enc FROM garmin_tokens WHERE id = 'default'")
    if not rows:
        return None
    try:
        return crypto.decrypt(rows[0][0])
    except Exception:
        return None


def save_token(con, garmin: Garmin):
    token = garmin.garth.dumps()
    enc = crypto.encrypt(token)
    con.run(
        """
        INSERT INTO garmin_tokens (id, token_enc, aktualisiert)
        VALUES ('default', :t, now())
        ON CONFLICT (id) DO UPDATE SET token_enc = :t, aktualisiert = now()
        """,
        t=enc,
    )


def delete_token(con):
    con.run("DELETE FROM garmin_tokens WHERE id = 'default'")


def _profil_setzen(g: Garmin):
    try:
        g.display_name = g.garth.profile["displayName"]
        g.full_name = g.garth.profile.get("fullName", "")
    except Exception:
        pass


def _resume_from_token(token: str) -> Garmin:
    g = Garmin()
    g.garth.loads(token)
    _profil_setzen(g)
    return g


def _zugang():
    email = os.environ.get("GARMIN_EMAIL")
    password = os.environ.get("GARMIN_PASSWORD")
    if not email or not password:
        raise LoginFailed("GARMIN_EMAIL/GARMIN_PASSWORD nicht gesetzt")
    return email, password


# ------------------------------------------------------------ MFA-Zwischenstand


def _mfa_zustand_speichern(con, client, csrf_token, signin_params, gesendet_am):
    """Wartenden Login sichern. CSRF bevorzugt von der MFA-Seite (wie
    garth.sso.handle_mfa), sonst der des Login-Formulars."""
    try:
        csrf = garth_sso.get_csrf_token(client.last_resp.text)
    except Exception:  # noqa: BLE001
        csrf = csrf_token
    daten = {
        "v": 1,
        "gesendetAm": gesendet_am,
        "domain": client.domain,
        "referer": getattr(client.last_resp, "url", None),
        "csrf": csrf,
        "signin_params": signin_params,
        "cookies": [
            {
                "name": c.name,
                "value": c.value,
                "domain": c.domain,
                "path": c.path,
                "secure": bool(c.secure),
                "expires": c.expires,
            }
            for c in client.sess.cookies
        ],
    }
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
    if time.time() - float(daten.get("gesendetAm") or 0) > MFA_GUELTIG_S:
        return None
    return daten


def _mfa_zustand_loeschen(con):
    con.run("DELETE FROM garmin_tokens WHERE id = :id", id=MFA_ID)


def _client_aus_zustand(daten) -> Garmin:
    g = Garmin()
    c = g.garth
    if daten.get("domain") and daten["domain"] != c.domain:
        c.configure(domain=daten["domain"])
    for k in daten.get("cookies") or []:
        c.sess.cookies.set(
            k["name"], k["value"], domain=k["domain"], path=k["path"], secure=k["secure"], expires=k["expires"]
        )
    # garth setzt den Referer aus last_resp.url (referrer=True)
    c.last_resp = SimpleNamespace(url=daten.get("referer"), text="")
    return g


def _angemeldet(con, g: Garmin, tokens) -> Garmin:
    g.garth.oauth1_token, g.garth.oauth2_token = tokens
    _profil_setzen(g)
    save_token(con, g)
    _mfa_zustand_loeschen(con)
    return g


# --------------------------------------------------------------------- Login


def _starte_login(con) -> Garmin:
    """Neuer Login. Verlangt Garmin MFA, hält er an (Zwischenstand in der DB)."""
    email, password = _zugang()
    g = Garmin(email=email, password=password)
    try:
        ergebnis = garth_sso.login(email, password, client=g.garth, return_on_mfa=True)
    except Exception as e:  # noqa: BLE001
        raise LoginFailed(f"Garmin-Login fehlgeschlagen: {e}") from e
    if isinstance(ergebnis, dict) and ergebnis.get("needs_mfa"):
        st = ergebnis["client_state"]
        _mfa_zustand_speichern(con, st["client"], st["csrf_token"], st["signin_params"], gesendet_am=time.time())
        raise MfaRequired("MFA-Code erforderlich — Garmin hat einen Code gesendet")
    return _angemeldet(con, g, ergebnis)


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
    g = _client_aus_zustand(daten)
    zustand = {"client": g.garth, "csrf_token": daten["csrf"], "signin_params": daten["signin_params"]}
    try:
        tokens = garth_sso.resume_login(zustand, code)
    except Exception as e:  # noqa: BLE001
        if time.time() - float(daten.get("gesendetAm") or 0) > MFA_SPERRE_S:
            _mfa_zustand_loeschen(con)
            return _neuer_code(
                con,
                "Der Code wurde nicht akzeptiert und der Login ist abgelaufen — Garmin hat einen "
                "neuen Code geschickt. Bitte diesen eingeben.",
            )
        # Login wartet weiter: Cookies/CSRF der aktuellen Seite sichern, Sendezeit bleibt
        _mfa_zustand_speichern(con, g.garth, daten["csrf"], daten["signin_params"], gesendet_am=daten.get("gesendetAm"))
        raise MfaFalsch(
            "Garmin hat den Code nicht akzeptiert — bitte den zuletzt erhaltenen Code prüfen und erneut eingeben."
        ) from e
    return _angemeldet(con, g, tokens)


def get_client(con, mfa_code=None) -> Garmin:
    """Client aus persistierten Token; bei Bedarf Login (mit MFA in zwei Schritten)."""
    if mfa_code:
        return _mfa_abschliessen(con, mfa_code)
    token = _load_token(con)
    if token:
        try:
            g = _resume_from_token(token)
            # Leichtgewichtiger Validitätscheck (löst ggf. OAuth2-Refresh aus)
            g.garth.connectapi("/userprofile-service/socialProfile")
            save_token(con, g)  # ggf. refreshte Token sichern
            return g
        except Exception:
            pass  # Token ungültig → Login
    wartend = _mfa_zustand_laden(con)
    if wartend and time.time() - float(wartend.get("gesendetAm") or 0) < MFA_SPERRE_S:
        # Ein Code ist unterwegs: kein neuer Login (er würde ihn entwerten)
        raise MfaRequired("MFA-Code erforderlich — Garmin hat bereits einen Code gesendet")
    return _starte_login(con)
