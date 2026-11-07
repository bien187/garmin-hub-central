"""Aktivitäten-Sync offline: Zeitbudget pro Durchgang, keine Lücken, kein Hängenbleiben.

Aufruf: python scripts/garmin/test_aktivitaeten_sync.py (braucht requirements.txt)
"""
import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "api"))
from _lib import sync_logic as sl
uhr = [0.0]
sl.time.monotonic = lambda: uhr[0]
sl._pause = lambda: None
state = {}
sl.dbmod.get_sync_state = lambda con, k: state.get(k)
sl.dbmod.set_sync_state = lambda con, k, v: state.__setitem__(k, dict(v))
gesehen = []
def verarbeite(con, g, a):
    uhr[0] += 8  # jede Aktivität kostet 8 s
    gesehen.append(a["activityId"])
sl._verarbeite_aktivitaet = verarbeite
sl._aktivitaet_upsert = lambda con, a: None  # günstig, keine Zeit
class Con:
    def run(self, sql, **kw): return [1] if kw.get("id") in gesehen else []
class G:
    def __init__(s, n): s.ids = list(range(1000, 1000 + n))
    def get_activities(s, off, n): return [{"activityId": i} for i in s.ids[off:off+n]]
# Backfill: 30 Aktivitäten
g = G(30); laeufe = 0
for _ in range(50):
    uhr[0] = 0; r = sl.sync_activities(Con(), g); laeufe += 1
    assert uhr[0] <= 20 + 8, f"Durchgang zu lang: {uhr[0]} s"
    if not r["hasMore"]: break
assert sorted(set(gesehen)) == g.ids, "Lücke im Backfill"
print(f"Backfill ok: 30 Aktivitäten in {laeufe} Durchgängen, max. 28 s pro Durchgang")
# Inkrementell: 12 neue Aktivitäten vorne
state["activities"]["incrOffset"] = 0
g2 = G(42); g2.ids = list(range(5000, 5012)) + g.ids; gesehen_vorher = len(gesehen)
for n in range(50):
    uhr[0] = 0; r = sl.sync_activities(Con(), g2)
    assert uhr[0] <= 28, f"Durchgang zu lang: {uhr[0]} s"
    if not r["hasMore"]: break
else:
    raise AssertionError("Inkrementeller Sync kommt nicht voran")
assert all(i in gesehen for i in range(5000, 5012)), "neue Aktivität verloren"
print("Inkrementell ok: alle 12 neuen Aktivitäten geholt, obwohl Durchgänge abbrechen")
