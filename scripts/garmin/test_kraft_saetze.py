"""Kraftsätze offline (Issue #4): genaue Garmin-Namen, atomares Ersetzen,
Nachladen bei Änderungen in Garmin Connect oder fehlenden Sätzen.

Aufruf: python scripts/garmin/test_kraft_saetze.py (braucht requirements.txt)
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "api"))
from _lib import sync_logic as sl  # noqa: E402

sl._pause = lambda: None
state = {}
sl.dbmod.get_sync_state = lambda con, k: state.get(k)
sl.dbmod.set_sync_state = lambda con, k, v: state.__setitem__(k, dict(v))


class Con:
    def __init__(self, insert_fehler_ab=None, saetze_vorhanden=False):
        self.sql = []
        self.insert_fehler_ab = insert_fehler_ab
        self.saetze_vorhanden = saetze_vorhanden

    def run(self, sql, **kw):
        s = " ".join(sql.split())
        if s.startswith("INSERT INTO strength_sets"):
            if self.insert_fehler_ab is not None and len([x for x in self.sql if x[0] == "INSERT"]) >= self.insert_fehler_ab:
                raise RuntimeError("DB weg")
            self.sql.append(("INSERT", kw))
        elif s.startswith("SELECT 1 FROM strength_sets"):
            return [1] if self.saetze_vorhanden else []
        else:
            self.sql.append((s.split()[0], kw))
        return []

    def arten(self):
        return [a for a, _ in self.sql]


def satz(kat, name, prob, wdh, gramm, typ="ACTIVE"):
    return {
        "setType": typ,
        "exercises": [{"category": kat, "name": name, "probability": prob}, {"category": "PUSH_UP", "name": "PUSH_UP", "probability": 10}],
        "repetitionCount": wdh,
        "weight": gramm,
        "duration": 40,
    }


class Garmin:
    def __init__(self, saetze=None, fehler=False):
        self.saetze = saetze or []
        self.fehler = fehler

    def get_activity_exercise_sets(self, aid):
        if self.fehler:
            raise TimeoutError("Garmin langsam")
        return {"exerciseSets": self.saetze}


# 1) Genaue Namen (deine Angabe in Garmin Connect, probability 100) + Kategorie, atomar ersetzt
g = Garmin([
    satz("TRICEPS_EXTENSION", "TRICEPS_PRESSDOWN", 100, 10, 40000),
    {"setType": "REST", "duration": 90},
    satz("TRICEPS_EXTENSION", "OVERHEAD_TRICEPS_EXTENSION", 100, 10, 20000),
])
con = Con()
assert sl._lade_kraft_saetze(con, g, 7) is True
assert con.arten() == ["START", "DELETE", "INSERT", "INSERT", "COMMIT"], con.arten()
ins = [kw for a, kw in con.sql if a == "INSERT"]
assert [(i["id"], i["uebung"], i["name"], i["gewicht"]) for i in ins] == [
    ("7-0", "TRICEPS_EXTENSION", "TRICEPS_PRESSDOWN", 40.0),
    ("7-1", "TRICEPS_EXTENSION", "OVERHEAD_TRICEPS_EXTENSION", 20.0),
], ins
print("ok  genaue Garmin-Namen + Kategorie, alte Sätze in einer Transaktion ersetzt")

# 2) Abruf scheitert → nichts gelöscht, alter Stand bleibt
con = Con()
assert sl._lade_kraft_saetze(con, Garmin(fehler=True), 7) is False and con.sql == []
print("ok  gescheiterter Abruf lässt die gespeicherten Sätze unberührt")

# 3) Fehler beim Speichern → ROLLBACK, kein halber Stand
con = Con(insert_fehler_ab=1)
assert sl._lade_kraft_saetze(con, g, 7) is False
assert con.arten()[-1] == "ROLLBACK" and "COMMIT" not in con.arten(), con.arten()
print("ok  Speicherfehler → Rollback")

# 4) Ohne Sätze gemerkt (kein Dauer-Nachfragen), mit Sätzen wieder entfernt
state.clear()
assert sl._lade_kraft_saetze(Con(), Garmin([]), 8) is True
assert state["kraft_leer"]["ids"] == [8]
assert sl._lade_kraft_saetze(Con(), g, 8) is True and state["kraft_leer"]["ids"] == []
print("ok  Training ohne Sätze wird gemerkt")

# 5) Wann nachladen?
state.clear()
assert sl._kraft_nachladen_noetig(Con(saetze_vorhanden=True), "strength_training", 1, True) is True  # in Garmin geändert
assert sl._kraft_nachladen_noetig(Con(saetze_vorhanden=True), "strength_training", 1, False) is False  # aktuell
assert sl._kraft_nachladen_noetig(Con(), "strength_training", 1, False) is True  # früherer Abruf gescheitert
state["kraft_leer"] = {"ids": [1]}
assert sl._kraft_nachladen_noetig(Con(), "strength_training", 1, False) is False  # nachweislich ohne Sätze
assert sl._kraft_nachladen_noetig(Con(), "running", 1, True) is False
print("ok  Nachladen nur bei Änderung oder fehlenden Sätzen")

# 6) Inkrementeller Sync: bekanntes Krafttraining, in Garmin Connect korrigiert → Sätze neu
state.clear()
state["activities"] = {"backfillDone": True, "incrOffset": 0}
geladen = []
sl._aktivitaet_upsert = lambda con, a: True  # Zusammenfassung hat sich geändert
sl._lade_kraft_saetze = lambda con, garmin, aid: geladen.append(aid) or True


class SyncCon:
    def run(self, sql, **kw):
        s = " ".join(sql.split())
        if s.startswith("SELECT 1 FROM activities WHERE id"):
            return [1]  # bekannt
        if s.startswith("SELECT 1 FROM strength_sets"):
            return [1]
        return []


class G2:
    def get_activities(self, off, n):
        return [{"activityId": 42, "activityType": {"typeKey": "strength_training"}}, {"activityId": 43, "activityType": {"typeKey": "running"}}]


sl.sync_activities(SyncCon(), G2())
assert geladen == [42], geladen
print("ok  inkrementeller Sync holt korrigierte Sätze bekannter Krafttrainings")
print("alle Kraftsatz-Tests ok")
