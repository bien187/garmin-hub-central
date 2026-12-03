"""Garmin-Login (garminconnect ≥ 0.3) offline: Token, MFA in zwei Schritten.

Geprüft wird gegen eine Attrappe von garminconnect.Garmin: ein Code pro
Login, Sperre gegen weitere Logins, Fortsetzen genau dieses Logins, falscher
Code, Ablauf, alte garth-Token, Rate-Limit, Sichern erneuerter Token und die
Hilfen für POST/DELETE.

Aufruf: python scripts/garmin/test_garmin_mfa.py (braucht requirements.txt)
"""
import json
import os
import sys

os.environ["TOKEN_ENC_KEY"] = "ab" * 32
os.environ["GARMIN_EMAIL"] = "test@beispiel.ch"
os.environ["GARMIN_PASSWORD"] = "geheim"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "api"))
from garminconnect import GarminConnectAuthenticationError, GarminConnectTooManyRequestsError  # noqa: E402

from _lib import crypto  # noqa: E402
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

    def token(self):
        return json.loads(crypto.decrypt(self.zeilen["default"])) if "default" in self.zeilen else None


class Welt:
    mfa = True
    richtig = "111111"
    gesperrt = False
    logins = 0
    fortsetzungen = []
    aufrufe = []


class FakeClient:
    def __init__(self):
        self.di_token = None
        self.di_refresh_token = None
        self._mfa_pending = False
        self.state = None

    def dumps(self):
        return json.dumps({"di_token": self.di_token, "di_refresh_token": self.di_refresh_token})

    def _mfa_client_state(self):
        return self.state

    def post(self, domain, path, **kw):
        Welt.aufrufe.append(("POST", domain, path, kw))
        return {"workoutId": 7}

    def delete(self, domain, path, **kw):
        Welt.aufrufe.append(("DELETE", domain, path, kw))
        return {}


class FakeGarmin:
    def __init__(self, email=None, password=None, return_on_mfa=False, **kw):
        self.client = FakeClient()
        self.zugang = (email, password, return_on_mfa)

    def login(self, tokenstore=None):
        if tokenstore is not None:
            d = json.loads(tokenstore)
            if not d.get("di_token"):
                raise GarminConnectAuthenticationError("abgelehnt")
            # Garmin erneuert ein bald ablaufendes Token beim Laden
            self.client.di_token = d["di_token"] + "+erneuert" if d["di_token"].endswith("alt") else d["di_token"]
            self.client.di_refresh_token = d.get("di_refresh_token")
            return None, None
        assert self.zugang[2], "Login muss an der MFA-Stelle anhalten (return_on_mfa)"
        if Welt.gesperrt:
            raise GarminConnectTooManyRequestsError("Too many login attempts")
        Welt.logins += 1
        if not Welt.mfa:
            self.client.di_token, self.client.di_refresh_token = "direkt", "r"
            return None, None
        state = {"cookies": [{"name": "SESSION", "value": f"sitzung-{Welt.logins}"}], "csrf_token": "c1"}
        self.client._mfa_pending, self.client.state = True, state
        return "needs_mfa", state

    def resume_login(self, state, code):
        Welt.fortsetzungen.append((state["cookies"][0]["value"], state["csrf_token"], code))
        if code != Welt.richtig:
            self.client._mfa_pending = True
            self.client.state = {**state, "csrf_token": "c2"}
            raise GarminConnectAuthenticationError("Invalid MFA code")
        self.client._mfa_pending = False
        self.client.di_token, self.client.di_refresh_token = "neu", "r"
        return None, None

    def connectapi(self, path, **kw):
        Welt.aufrufe.append(("GET", path, kw))
        return {"ok": True}


gc.Garmin = FakeGarmin
uhr = [1_000_000.0]
gc.time.time = lambda: uhr[0]


def erwarte(fn, typ):
    try:
        fn()
    except typ as e:
        return e
    raise AssertionError(f"{typ.__name__} erwartet")


def neue_welt(**kw):
    Welt.mfa, Welt.gesperrt, Welt.logins, Welt.fortsetzungen, Welt.aufrufe = True, False, 0, [], []
    for k, v in kw.items():
        setattr(Welt, k, v)
    return Con()


# 1) Kein Token: EIN Login, Code gesendet, Zwischenstand verschlüsselt gesichert
con = neue_welt()
erwarte(lambda: gc.get_client(con), gc.MfaRequired)
assert Welt.logins == 1 and gc.MFA_ID in con.zeilen
assert "sitzung" not in con.zeilen[gc.MFA_ID], "Zwischenstand unverschlüsselt"
for _ in range(5):  # weitere Syncs/Cron in der Sperre: kein neuer Login
    uhr[0] += 60
    erwarte(lambda: gc.get_client(con), gc.MfaRequired)
assert Welt.logins == 1, f"Code-Flut: {Welt.logins} Logins"
print("ok  ein Code pro Login, keine weiteren Logins während der Sperre")

# 2) Falscher Code: Login bleibt offen (mit aktualisiertem Zwischenstand), kein neuer Code
e = erwarte(lambda: gc.get_client(con, mfa_code="999999"), gc.MfaFalsch)
assert "nicht akzeptiert" in str(e) and Welt.logins == 1 and gc.MFA_ID in con.zeilen
print("ok  falscher Code: Login wartet weiter, kein neuer Code")

# 3) Richtiger Code setzt GENAU diesen Login fort; Token gespeichert, Zwischenstand weg
g = gc.get_client(con, mfa_code="111111")
assert Welt.fortsetzungen[-1] == ("sitzung-1", "c2", "111111"), Welt.fortsetzungen
assert Welt.logins == 1 and con.token()["di_token"] == "neu" and gc.MFA_ID not in con.zeilen
print("ok  richtiger Code setzt denselben Login fort, Token gespeichert")

# 4) Nächster Aufruf nutzt das Token — ohne Login
g = gc.get_client(con)
assert Welt.logins == 1 and g.client.di_token == "neu"
print("ok  gespeichertes Token wird wiederverwendet")

# 5) Beim Laden erneuerte Token werden sofort gesichert; unveränderte nicht erneut
con.zeilen["default"] = crypto.encrypt(json.dumps({"di_token": "tok-alt", "di_refresh_token": "r"}))
g = gc.get_client(con)
assert con.token()["di_token"] == "tok-alt+erneuert"
vorher = con.zeilen["default"]
gc.token_sichern(con, g)
assert con.zeilen["default"] == vorher, "unverändertes Token unnötig neu geschrieben"
g.client.di_token = "unterwegs-erneuert"  # z. B. während eines Sync-Chunks
gc.token_sichern(con, g)
assert con.token()["di_token"] == "unterwegs-erneuert"
gc.token_sichern(con, None)  # wirft nie
print("ok  erneuerte Token werden gesichert (beim Laden und nach dem Aufruf)")

# 6) Altes garth-Token (base64, kein JSON) → ignoriert → neuer Login
con = neue_welt()
con.zeilen["default"] = crypto.encrypt("W3sib2F1dGhfdG9rZW4iOiAiYSJ9XQ==")
erwarte(lambda: gc.get_client(con), gc.MfaRequired)
assert Welt.logins == 1
print("ok  alte garth-Token: einmal neu anmelden")

# 7) Code nach Ablauf der Sperre falsch → neuer Login, klare Meldung
uhr[0] += gc.MFA_SPERRE_S + 1
e = erwarte(lambda: gc.get_client(con, mfa_code="000000"), gc.MfaNeuerCode)
assert "neuen Code" in str(e) and Welt.logins == 2
print("ok  abgelaufen + falscher Code: neuer Code mit klarer Meldung")

# 8) Code ohne offenen Login → neuer Login und Hinweis
uhr[0] += gc.MFA_GUELTIG_S + 1
e = erwarte(lambda: gc.get_client(con, mfa_code="111111"), gc.MfaNeuerCode)
assert Welt.logins == 3 and "abgelaufen" in str(e)
print("ok  kein offener Login: neuer Code statt stiller Fehlschlag")

# 9) Garmin blockiert Logins (429) → verständliche Meldung, kein Absturz
con = neue_welt(gesperrt=True)
e = erwarte(lambda: gc.get_client(con), gc.LoginFailed)
assert "blockiert" in str(e)
print("ok  Rate-Limit beim Login: verständliche Meldung")

# 10) Konto ohne MFA: direkt angemeldet, Token gespeichert
con = neue_welt(mfa=False)
g = gc.get_client(con)
assert con.token()["di_token"] == "direkt" and gc.MFA_ID not in con.zeilen
print("ok  ohne MFA direkt angemeldet")

# 11) Rohe API-Aufrufe (Workouts, Strecken, Details)
assert gc.api_post(g, "/workout-service/workout", {"a": 1}) == {"workoutId": 7}
gc.api_delete(g, "/workout-service/workout/7")
gc.api_get(g, "/activity-service/activity/1/details", params={"maxChartSize": 2000})
assert Welt.aufrufe == [
    ("POST", "connectapi", "/workout-service/workout", {"json": {"a": 1}, "api": True}),
    ("DELETE", "connectapi", "/workout-service/workout/7", {"api": True}),
    ("GET", "/activity-service/activity/1/details", {"params": {"maxChartSize": 2000}}),
], Welt.aufrufe
print("ok  POST/DELETE/GET über garminconnect 0.3")
print("alle Garmin-Login-Tests ok")
