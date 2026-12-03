"""Debug-Dump roher Garmin-Krafttrainings als Test-Fixtures (Gym-Bereich).

Holt fuer die letzten N Krafttrainings aus der eigenen Datenbank die echten
Antworten von get_activity_exercise_sets (Saetze mit erkannten Uebungen,
Wiederholungen, Gewicht, Zeitstempeln) und schreibt sie zusammen mit der
gespeicherten Aktivitaets-Zusammenfassung nach

    tests/fixtures/garmin/kraft/<nr>/exercise_sets.json
    tests/fixtures/garmin/kraft/<nr>/aktivitaet.json

Entfernt werden: Activity-IDs (ersetzt durch 900000000 + nr), Profil-,
Geraete- und Personen-IDs, Aktivitaetsnamen und Standortangaben. Uebungen,
Saetze, Wiederholungen, Gewichte und Zeitstempel bleiben unveraendert —
genau die braucht der Parser.

Liegt bewusst NICHT unter api/: Vercel wuerde jede .py-Datei dort als
Serverless-Function deployen.

Aufruf (lokal, nutzt die Token aus der DB, kein frischer Login noetig):
    python scripts/garmin/dump_kraft.py [anzahl=3]
Voraussetzung: .env.local mit DATABASE_URL (bzw. DATABASE_URL_UNPOOLED) und
TOKEN_ENC_KEY der eigenen Instanz (docs/GYM.md → „Garmin-Fixtures").
"""
import atexit
import json
import os
import sys
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "api"))


def _lade_env():
    pfad = os.path.join(ROOT, ".env.local")
    if not os.path.exists(pfad):
        return
    with open(pfad, encoding="utf-8") as f:
        for zeile in f:
            zeile = zeile.strip()
            if not zeile or zeile.startswith("#") or "=" not in zeile:
                continue
            k, v = zeile.split("=", 1)
            v = v.strip().strip('"').strip("'")
            os.environ.setdefault(k.strip(), v)


_lade_env()

from _lib import db as dbmod  # noqa: E402
from _lib.garmin_client import get_client, token_sichern  # noqa: E402


def _token_zurueckschreiben(garmin):
    """Unterwegs erneuerte Garmin-Token sichern — sonst veraltet das Token der App."""
    con = dbmod.connect()
    try:
        token_sichern(con, garmin)
    finally:
        con.close()

# Schluessel, deren Werte Personen, Geraete oder Orte identifizieren
PII_SCHLUESSEL = {
    "userprofilepk", "userprofileid", "userprofilenumber", "userid",
    "displayname", "fullname", "username", "email", "emailaddress",
    "deviceid", "unitid", "serialnumber", "profileimageurllarge",
    "profileimageurlmedium", "profileimageurlsmall", "ownerid",
    "ownerdisplayname", "ownerfullname", "deviceidlist", "uuid",
    "activityname", "locationname", "description",
    "startlatitude", "startlongitude", "endlatitude", "endlongitude",
}
KRAFT_TYPEN = ("strength_training",)


def _scrub(obj, alte_id, neue_id):
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            kl = k.lower()
            if kl in PII_SCHLUESSEL:
                out[k] = 0 if isinstance(v, (int, float)) and not isinstance(v, bool) else "redacted"
            elif kl == "activityid" and v == alte_id:
                out[k] = neue_id
            else:
                out[k] = _scrub(v, alte_id, neue_id)
        return out
    if isinstance(obj, list):
        return [_scrub(v, alte_id, neue_id) for v in obj]
    return obj


def main(anzahl):
    con = dbmod.connect()
    try:
        rows = con.run(
            """
            SELECT id, raw FROM activities
            WHERE typ = ANY(:typen) AND deleted_at IS NULL
            ORDER BY start_zeit DESC LIMIT :n
            """,
            typen=list(KRAFT_TYPEN),
            n=anzahl,
        )
        garmin = get_client(con)
        atexit.register(_token_zurueckschreiben, garmin)
    finally:
        con.close()
    if not rows:
        print("Keine Krafttrainings in der Datenbank gefunden.")
        return
    for nr, (aid, raw) in enumerate(rows, start=1):
        neue_id = 900000000 + nr
        ziel = os.path.join(ROOT, "tests", "fixtures", "garmin", "kraft", f"{nr:02d}")
        os.makedirs(ziel, exist_ok=True)
        try:
            saetze = garmin.get_activity_exercise_sets(aid)
            status = "ok" if saetze else "leer"
        except Exception as e:  # noqa: BLE001
            saetze = {"__fehler__": type(e).__name__}
            status = f"fehler {type(e).__name__}"
        aktivitaet = raw if isinstance(raw, dict) else json.loads(raw or "null")
        for name, daten in (("exercise_sets", saetze), ("aktivitaet", aktivitaet)):
            with open(os.path.join(ziel, f"{name}.json"), "w", encoding="utf-8") as f:
                json.dump(_scrub(daten, aid, neue_id), f, ensure_ascii=False, indent=1)
        anzahl_saetze = len((saetze or {}).get("exerciseSets") or []) if isinstance(saetze, dict) else 0
        # Nur Status und Anzahl, keine Werte ausgeben
        print(f"{nr:02d}: {status}, {anzahl_saetze} Saetze → tests/fixtures/garmin/kraft/{nr:02d}/")
        time.sleep(0.4)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 3)
