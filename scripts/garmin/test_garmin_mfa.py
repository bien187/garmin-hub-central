"""Garmin-Login mit MFA offline: ein Code pro Login, Fortsetzen genau dieses Logins.

Früher startete die Code-Eingabe einen NEUEN Login — Garmin schickte dabei
einen neuen Code, der eingegebene passte nie (Endlosschleife). Geprüft wird:
Code-Versand, Sperre gegen weitere Logins, Fortsetzen mit Cookies/CSRF/
Referer, falscher Code, Ablauf, Login ohne MFA.

Aufruf: python scripts/garmin/test_garmin_mfa.py (braucht requirements.txt)
"""
import os
import sys
from types import SimpleNamespace

os.environ["TOKEN_ENC_KEY"] = "ab" * 32
os.environ["GARMIN_EMAIL"] = "test@beispiel.ch"
os.environ["GARMIN_PASSWORD"] = "geheim"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "api"))
from _lib import garmin_client as gc  # noqa: E402


class Con:
    """garmin_tokens im Speicher (nur die SQL-Formen aus garmin_client.py)."""

    def __init__(self):
        self.zeilen = {}

    def run(self, sql, **kw):
        s = " ".join(sql.split())
        if s.startswith("SELECT token_enc FROM garmin_tokens WHERE id = 'default'"):
            return [[self.zeilen["default"]]] if "default" in self.zeilen else []
        if s.startswith("SELECT token_enc FROM garmin_tokens WHERE id = :id"):
            return [[self.zeilen[kw["id"]]]] if kw["id"] in self.zeilen else []
        if s.startswith("INSERT INTO garmin_tokens"):
            self.zeilen[kw.get("id", "default")] = kw["t"]
            return []
        if s.startswith("DELETE FROM garmin_tokens WHERE id = :id"):
            self.zeilen.pop(kw["id"], None)
            return []
        raise AssertionError(f"unerwartetes SQL: {s}")


uhr = [1_000_000.0]
gc.time.time = lambda: uhr[0]
gc._profil_setzen = lambda g: None
gespeichert = []
gc.save_token = lambda con, g: gespeichert.append((g.garth.oauth1_token, g.garth.oauth2_token))

MFA_SEITE = '<title>MFA</title><input type="hidden" name="_csrf" value="MFA-CSRF">'


class Sso:
    """Ersatz für garth.sso: zählt Logins, prüft das Fortsetzen."""

    def __init__(self, mfa=True, richtiger_code="111111"):
        self.logins = 0
        self.mfa = mfa
        self.richtig = richtiger_code
        self.fortsetzungen = []

    get_csrf_token = staticmethod(gc.garth_sso.get_csrf_token)

    def login(self, email, password, client=None, return_on_mfa=False):
        assert return_on_mfa, "Login muss an der MFA-Stelle anhalten"
        self.logins += 1
        if not self.mfa:
            return ("oauth1", "oauth2")
        client.sess.cookies.set("SESSIONID", f"sitzung-{self.logins}", domain="sso.garmin.com", path="/sso")
        client.last_resp = SimpleNamespace(url="https://sso.garmin.com/sso/signin?mfa", text=MFA_SEITE)
        return {"needs_mfa": True, "client_state": {"client": client, "csrf_token": "LOGIN-CSRF", "signin_params": {"id": "gauth-widget"}}}

    def resume_login(self, state, code):
        c = state["client"]
        self.fortsetzungen.append(
            {
                "cookie": c.sess.cookies.get("SESSIONID", domain="sso.garmin.com", path="/sso"),
                "referer": c.last_resp.url,
                "csrf": state["csrf_token"],
                "code": code,
            }
        )
        if code != self.richtig:
            c.last_resp = SimpleNamespace(url="https://sso.garmin.com/sso/verifyMFA", text=MFA_SEITE)
            raise RuntimeError("Unexpected title: MFA")
        return ("oauth1-neu", "oauth2-neu")


def erwarte(fn, typ):
    try:
        fn()
    except typ as e:
        return e
    raise AssertionError(f"{typ.__name__} erwartet")


# 1) Sync ohne gültiges Token: EIN Login, Code gesendet, Zwischenstand gesichert
sso = Sso()
gc.garth_sso = sso
con = Con()
erwarte(lambda: gc.get_client(con), gc.MfaRequired)
assert sso.logins == 1 and gc.MFA_ID in con.zeilen
assert "SESSIONID" not in con.zeilen[gc.MFA_ID], "Zwischenstand unverschlüsselt"
# weitere Syncs/Cron innerhalb der Sperre: KEIN neuer Login (würde den Code entwerten)
for _ in range(5):
    uhr[0] += 60
    erwarte(lambda: gc.get_client(con), gc.MfaRequired)
assert sso.logins == 1, f"Code-Flut: {sso.logins} Logins"
print("ok  ein Code pro Login, keine weiteren Logins während der Sperre")

# 2) Falscher Code: Login bleibt offen, kein neuer Code
e = erwarte(lambda: gc.get_client(con, mfa_code="999999"), gc.MfaFalsch)
assert "nicht akzeptiert" in str(e) and sso.logins == 1 and gc.MFA_ID in con.zeilen
print("ok  falscher Code: Login wartet weiter, kein neuer Code")

# 3) Richtiger Code setzt GENAU diesen Login fort (Cookies, Referer, CSRF der MFA-Seite)
g = gc.get_client(con, mfa_code="111111")
f = sso.fortsetzungen[-1]
assert f == {"cookie": "sitzung-1", "referer": "https://sso.garmin.com/sso/verifyMFA", "csrf": "MFA-CSRF", "code": "111111"}, f
assert sso.logins == 1 and g.garth.oauth1_token == "oauth1-neu"
assert gespeichert[-1] == ("oauth1-neu", "oauth2-neu") and gc.MFA_ID not in con.zeilen
print("ok  richtiger Code setzt denselben Login fort, Token gespeichert")

# 4) Code nach Ablauf der Sperre falsch → neuer Login, klare Meldung
sso = Sso()
gc.garth_sso = sso
con = Con()
erwarte(lambda: gc.get_client(con), gc.MfaRequired)
uhr[0] += gc.MFA_SPERRE_S + 1
e = erwarte(lambda: gc.get_client(con, mfa_code="000000"), gc.MfaNeuerCode)
assert "neuen Code" in str(e) and sso.logins == 2
print("ok  abgelaufen + falscher Code: neuer Code mit klarer Meldung")

# 5) Code ohne offenen Login (z. B. nach einer Stunde) → neuer Login und Hinweis
uhr[0] += gc.MFA_GUELTIG_S + 1
e = erwarte(lambda: gc.get_client(con, mfa_code="111111"), gc.MfaNeuerCode)
assert sso.logins == 3 and "abgelaufen" in str(e)
print("ok  kein offener Login: neuer Code statt stiller Fehlschlag")

# 6) Nach der Sperre darf ein Sync wieder einen Login starten
uhr[0] += gc.MFA_SPERRE_S + 1
erwarte(lambda: gc.get_client(con), gc.MfaRequired)
assert sso.logins == 4
print("ok  nach der Sperre wieder ein Login möglich")

# 7) Konto ohne MFA: direkt angemeldet, kein Zwischenstand
gc.garth_sso = Sso(mfa=False)
con = Con()
g = gc.get_client(con)
assert g.garth.oauth1_token == "oauth1" and gc.MFA_ID not in con.zeilen
print("ok  ohne MFA direkt angemeldet")
print("alle MFA-Tests ok")
