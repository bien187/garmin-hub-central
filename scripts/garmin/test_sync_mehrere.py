"""Kombinierter Sync offline: mehrere Typen in einem Aufruf, gemeinsame Frist.

Aufruf: python scripts/garmin/test_sync_mehrere.py (braucht requirements.txt)
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "api"))
from _lib import sync_logic as sl  # noqa: E402

uhr = [0.0]
sl.time.monotonic = lambda: uhr[0]
aufrufe = []
budgets = []


def fake(typ, kosten_s, folgen):
    """Chunk-Funktion: kostet kosten_s Sekunden, liefert der Reihe nach `folgen`."""
    reste = list(folgen)

    def f(con, garmin):
        budget = sl._budget(40)
        budgets.append((typ, budget))
        aufrufe.append(typ)
        # wie die echten Chunk-Funktionen: hört am Budget auf (letzter Schritt darf ~2 s überziehen)
        uhr[0] += min(kosten_s, budget + 2)
        verarbeitet, has_more = reste.pop(0) if reste else (0, False)
        r = {"verarbeitet": verarbeitet, "hasMore": has_more}
        if typ == "health":
            r["schlafDaten"] = ["2026-12-08"]
        if typ == "schlaf":
            r["fortschritt"] = {"erledigt": 10, "gesamt": 366}
        return r

    return f


def setze(funktionen, zonen_aktuell=False, schlaf_fertig=False):
    aufrufe.clear()
    budgets.clear()
    uhr[0] = 0.0
    sl._sync_funktion = lambda typ: funktionen[typ]
    sl.zonen_aktuell = lambda con: zonen_aktuell
    sl.schlaf_backfill_fertig = lambda con: (
        {"verarbeitet": 0, "hasMore": False, "fortschritt": {"erledigt": 366, "gesamt": 366}} if schlaf_fertig else None
    )


ALLE = ["activities", "health", "gewicht", "zonen", "schlaf"]

# 1) Alles passt in die Frist: Reihenfolge, Aktivitäten in mehreren Chunks, Zonen frisch → übersprungen
setze(
    {
        "activities": fake("activities", 5, [(12, True), (3, False)]),
        "health": fake("health", 4, [(2, False)]),
        "gewicht": fake("gewicht", 2, [(1, False)]),
        "zonen": fake("zonen", 1, [(1, False)]),
        "schlaf": fake("schlaf", 3, [(5, True)] * 20),
    },
    zonen_aktuell=True,
)
r = sl.sync_mehrere(None, None, ALLE, frist_s=38)
assert aufrufe[:4] == ["activities", "activities", "health", "gewicht"], aufrufe
assert "zonen" not in aufrufe, "frische Zonen trotzdem geholt"
assert r["ergebnisse"]["activities"] == {"verarbeitet": 15, "hasMore": False}
assert r["ergebnisse"]["zonen"]["aktuell"] is True
assert r["hasMore"] is False and r["backfillOffen"] is True, r  # nur Schlaf-Historie offen
assert r["schlafDaten"] == ["2026-12-08"] and r["verarbeitet"] >= 20
assert sl._frist_ts is None
print("ok  ein Aufruf: Reihenfolge, mehrere Chunks, frische Zonen übersprungen, Historie hält nicht auf")

# 2) Frist knapp: spätere Typen bleiben offen; offene aktuelle Daten → hasMore
setze(
    {
        "activities": fake("activities", 25, [(12, True), (12, True), (12, True)]),
        "health": fake("health", 4, [(2, False)]),
        "gewicht": fake("gewicht", 2, [(1, False)]),
        "zonen": fake("zonen", 1, [(1, False)]),
        "schlaf": fake("schlaf", 3, [(5, True)]),
    }
)
r = sl.sync_mehrere(None, None, ALLE, frist_s=38)
assert aufrufe == ["activities", "activities"], aufrufe  # zweiter Chunk nur noch mit 13 s Budget
assert uhr[0] <= 38 + 2, f"Frist überschritten: {uhr[0]} s"
assert r["offen"] == ["health", "gewicht", "zonen", "schlaf"], r
assert r["hasMore"] is True
print("ok  Frist: spätere Typen bleiben offen, der Knopf ruft erneut")

# 3) Chunk-Funktionen sehen nie mehr Budget als die Restfrist
assert all(b <= 38 for _, b in budgets), budgets
setze({"activities": fake("activities", 30, [(1, True), (1, True)]), "health": fake("health", 1, [(1, False)])})
sl.sync_mehrere(None, None, ["activities", "health"], frist_s=38)
assert budgets[0] == ("activities", 38), budgets
assert all(b <= 38 for _, b in budgets)
print("ok  Budget je Chunk ≤ Restfrist")

# 4) Kein Fortschritt (Garmin langsam): nicht im Kreis drehen
setze({"activities": fake("activities", 1, [(0, True)] * 50)})
r = sl.sync_mehrere(None, None, ["activities"], frist_s=38)
assert aufrufe == ["activities"] and r["hasMore"] is True
print("ok  ohne Fortschritt kein Leerlauf in derselben Function")

# 5) Schlaf-Historie fertig: kein Garmin-Aufruf; Gewicht-Backfill offen → nur backfillOffen
setze({"gewicht": fake("gewicht", 2, [(0, True)]), "schlaf": fake("schlaf", 1, [(1, True)])}, schlaf_fertig=True)
r = sl.sync_mehrere(None, None, ["gewicht", "schlaf"], frist_s=38)
assert aufrufe == ["gewicht"] and r["hasMore"] is False and r["backfillOffen"] is True, (aufrufe, r)
assert r["ergebnisse"]["schlaf"]["fortschritt"] == {"erledigt": 366, "gesamt": 366}
print("ok  fertige Historie ohne Garmin-Aufruf, Gewichts-Backfill blockiert nicht")

# 6) Gewicht gar nicht erreicht → neue Messungen fehlen → hasMore
setze({"activities": fake("activities", 35, [(12, False)]), "gewicht": fake("gewicht", 2, [(1, False)])})
r = sl.sync_mehrere(None, None, ["activities", "gewicht"], frist_s=38)
assert r["offen"] == ["gewicht"] and r["hasMore"] is True
print("ok  nicht erreichtes Gewicht gilt als offen (neue Messungen)")

# 7) Fehler in einem Typ: Frist wird trotzdem zurückgesetzt


def kaputt(con, garmin):
    raise RuntimeError("Garmin weg")


setze({"activities": kaputt})
try:
    sl.sync_mehrere(None, None, ["activities"], frist_s=38)
except RuntimeError:
    pass
assert sl._frist_ts is None and sl._budget(40) == 40
print("ok  Frist nach Fehler zurückgesetzt (Einzelaufrufe unverändert)")

# 8) Zonen-Alter
import datetime as dt  # noqa: E402

jetzt = dt.datetime(2026, 12, 9, 12, tzinfo=dt.timezone.utc)
sl.dbmod.get_app_setting = lambda con, k: {"aktualisiert": "2026-12-09T01:00:00Z"}
from importlib import reload  # noqa: E402

assert reload(sl).zonen_aktuell(None, jetzt) is True
sl2 = reload(sl)
sl2.dbmod.get_app_setting = lambda con, k: {"aktualisiert": "2026-12-07T01:00:00Z"}
assert sl2.zonen_aktuell(None, jetzt) is False
sl2.dbmod.get_app_setting = lambda con, k: None
assert sl2.zonen_aktuell(None, jetzt) is False
print("ok  Zonen höchstens einmal pro Tag")
print("alle Tests für den kombinierten Sync ok")
