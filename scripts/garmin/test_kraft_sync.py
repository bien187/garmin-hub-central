"""Gym-Bereich, Ebene 1 offline: Rohantworten sichern, Kraft-Backfill.

Aufruf: python scripts/garmin/test_kraft_sync.py (braucht requirements.txt)
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "api"))
from _lib import sync_logic as sl  # noqa: E402

sl._pause = lambda: None

# ---- Hash: kanonisch, unabhängig von der Schlüsselreihenfolge
a = {"exerciseSets": [{"setType": "ACTIVE", "weight": 50000, "repetitionCount": 8}]}
b = {"exerciseSets": [{"repetitionCount": 8, "weight": 50000, "setType": "ACTIVE"}]}
assert sl.kraft_roh_hash(a) == sl.kraft_roh_hash(b), "Hash hängt von der Reihenfolge ab"
assert sl.kraft_roh_hash(a) != sl.kraft_roh_hash({"exerciseSets": []}), "verschiedene Daten, gleicher Hash"
print("Hash ok: kanonisch und eindeutig")


# ---- _lade_kraft_saetze: Original zuerst sichern, strength_sets unverändert weiter
class ProtokollCon:
    def __init__(self, gym_fehlt=False):
        self.sql = []
        self.gym_fehlt = gym_fehlt

    def run(self, sql, **kw):
        kurz = " ".join(sql.split())[:40]
        if self.gym_fehlt and "gym_garmin_roh" in sql:
            raise RuntimeError('relation "gym_garmin_roh" does not exist')
        self.sql.append((kurz, kw))
        return []


class G:
    def get_activity_exercise_sets(self, aid):
        return {
            "activityId": aid,
            "exerciseSets": [
                {"setType": "ACTIVE", "exercises": [{"category": "CURL", "probability": 90}], "repetitionCount": 10, "weight": 14000, "duration": 30},
                {"setType": "REST", "duration": 90},
                {"setType": "ACTIVE", "exercises": [{"category": "CURL", "probability": 80}], "repetitionCount": 9, "weight": 14000, "duration": 28},
            ],
        }


con = ProtokollCon()
sl._lade_kraft_saetze(con, G(), 7)
assert con.sql[0][0].startswith("INSERT INTO gym_garmin_roh"), con.sql[0]
assert con.sql[0][1]["id"] == 7 and '"REST"' in con.sql[0][1]["a"], "Rohantwort unvollständig (REST fehlt)"
strength = [k for s, k in con.sql if s.startswith("INSERT INTO strength_sets")]
assert [k["id"] for k in strength] == ["7-0", "7-1"], "strength_sets verändert"
assert strength[0]["gewicht"] == 14.0
print("Rohspeicher ok: Original vor der Auswertung gesichert, strength_sets wie bisher")

con = ProtokollCon(gym_fehlt=True)
sl._lade_kraft_saetze(con, G(), 8)
assert len([s for s, _ in con.sql if s.startswith("INSERT INTO strength_sets")]) == 2, "fehlende Gym-Tabelle stört den Sync"
print("Ohne Gym-Tabelle ok: übriger Sync läuft weiter")

# ---- sync_kraft: Backfill in Chunks, Zeitbudget, Fehlversuche
uhr = [0.0]
sl.time.monotonic = lambda: uhr[0]
state = {}
sl.dbmod.get_sync_state = lambda con, k: state.get(k)
sl.dbmod.set_sync_state = lambda con, k, v: state.__setitem__(k, dict(v))
alle = list(range(100, 125))  # 25 historische Krafttrainings, neueste zuerst
mit_roh = set()


def offen(con, gesperrt, limit):
    return [i for i in alle if i not in mit_roh and str(i) not in gesperrt][:limit]


sl._kraft_offen = offen
sl._kraft_fortschritt = lambda con: {"erledigt": len(mit_roh), "gesamt": len(alle)}


def speichere(con, aid, data):
    mit_roh.add(aid)
    return True


sl._speichere_kraft_roh = speichere


class Garmin:
    def __init__(self, kaputt=()):
        self.kaputt = set(kaputt)

    def get_activity_exercise_sets(self, aid):
        uhr[0] += 3  # jeder Request kostet 3 s
        if aid in self.kaputt:
            raise TimeoutError("Garmin langsam")
        return {"exerciseSets": []}


g = Garmin(kaputt={110})
durchgaenge = 0
for _ in range(40):
    uhr[0] = 0
    r = sl.sync_kraft(None, g)
    durchgaenge += 1
    assert uhr[0] <= sl.AKTIVITAET_START_BIS_S + 3, f"Durchgang zu lang: {uhr[0]} s"
    if not r["hasMore"]:
        break
else:
    raise AssertionError("Kraft-Backfill kommt nicht zum Ende")
assert mit_roh == set(alle) - {110}, "Lücke im Backfill"
assert state["kraft"]["fehlversuche"] == {"110": sl.KRAFT_MAX_VERSUCHE}, state["kraft"]
assert r["uebersprungen"] == 1 and r["fortschritt"] == {"erledigt": 24, "gesamt": 25}
assert state["kraft"]["letzterFehler"]["fehler"] == "TimeoutError"
print(f"Backfill ok: 24 von 25 in {durchgaenge} Durchgängen, 1 nach {sl.KRAFT_MAX_VERSUCHE} Fehlversuchen übersprungen")

# Fertig → kein Garmin-Login nötig
sl._gym_tabelle_da = lambda con: True
assert sl.kraft_backfill_fertig(None)["hasMore"] is False
sl._gym_tabelle_da = lambda con: False
assert "Migration" in sl.kraft_backfill_fertig(None)["hinweis"]
print("Abschluss ok: ohne offene Aktivitäten sofort fertig")
