/**
 * Parser für die Garmin-Antwort `get_activity_exercise_sets`
 * (Ebene 1 → strukturierte Rohsätze). Rein und deterministisch.
 *
 * Gesicherte Feldnamen (seit Bens Original produktiv in
 * api/_lib/sync_logic.py `_lade_kraft_saetze`): `exerciseSets[]`, `setType`
 * ("ACTIVE"/"REST"), `exercises[]` mit `category`, `name`, `probability`,
 * `repetitionCount`, `weight` (Gramm), `duration` (Sekunden).
 *
 * Noch NICHT an echten Fixtures geprüft (tests/fixtures/garmin/kraft/ fehlt,
 * docs/GYM.md → „Garmin-Fixtures"): `startTime` und dessen Format. Der Parser
 * liest es tolerant (ISO mit/ohne Zone = UTC, oder Epoch-ms) und liefert
 * sonst null — nie geraten.
 */

export interface GarminKandidat {
  /** z. B. "BENCH_PRESS"; null, wenn Garmin keine Kategorie liefert */
  kategorie: string | null;
  /** z. B. "BARBELL_BENCH_PRESS" */
  name: string | null;
  /** Garmins Erkennungssicherheit 0–100; null = nicht geliefert */
  wahrscheinlichkeit: number | null;
}

export interface RohSatz {
  /** Position unter den aktiven Sätzen (wie strength_sets): stabil je Rohdaten-Version */
  aktivIndex: number;
  /** ISO-Zeitpunkt (UTC) oder null */
  startZeit: string | null;
  dauerS: number | null;
  /** null = nicht erfasst (nie 0) */
  wdh: number | null;
  /** null = kein Gewicht erfasst (nie 0) */
  gewichtKg: number | null;
  /** absteigend nach Wahrscheinlichkeit, unbekannte Einträge ohne Namen entfernt */
  kandidaten: GarminKandidat[];
  /** Summe der Pausen (REST-Sätze) direkt vor diesem Satz; null = keine Angabe */
  pauseDavorS: number | null;
}

export interface GeparsteKraftdaten {
  saetze: RohSatz[];
  /** technische Hinweise (keine Werte), z. B. unbekanntes Format */
  warnungen: string[];
}

const zahl = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const textOderNull = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim().toUpperCase() : null);

/** Garmin-Zeitangabe → ISO (UTC). Ohne Zonenangabe gilt UTC (wie bei den Schlafdaten). */
export function parseGarminZeit(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v) && v > 1e11) return new Date(v).toISOString();
  if (typeof v !== "string" || v.trim() === "") return null;
  const s = v.trim().replace(" ", "T");
  const mitZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s}Z`;
  const d = new Date(mitZone);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function kandidaten(roh: unknown): GarminKandidat[] {
  if (!Array.isArray(roh)) return [];
  return roh
    .map((e): GarminKandidat | null => {
      if (!e || typeof e !== "object") return null;
      const o = e as Record<string, unknown>;
      const kategorie = textOderNull(o.category);
      const name = textOderNull(o.name);
      if (!kategorie && !name) return null;
      return { kategorie: kategorie === "UNKNOWN" ? null : kategorie, name, wahrscheinlichkeit: zahl(o.probability) };
    })
    .filter((k): k is GarminKandidat => k != null && (k.kategorie != null || k.name != null))
    .sort((a, b) => (b.wahrscheinlichkeit ?? -1) - (a.wahrscheinlichkeit ?? -1));
}

/** Parst die Antwort; fehlende oder unplausible Werte werden null, nie 0. */
export function parseExerciseSets(antwort: unknown): GeparsteKraftdaten {
  const warnungen: string[] = [];
  let liste: unknown;
  if (Array.isArray(antwort)) liste = antwort;
  else if (antwort && typeof antwort === "object") liste = (antwort as Record<string, unknown>).exerciseSets;
  if (liste == null) return { saetze: [], warnungen: antwort == null ? [] : ["exerciseSets fehlt"] };
  if (!Array.isArray(liste)) return { saetze: [], warnungen: ["exerciseSets ist keine Liste"] };

  const saetze: RohSatz[] = [];
  let pause: number | null = null;
  for (const roh of liste) {
    if (!roh || typeof roh !== "object") continue;
    const s = roh as Record<string, unknown>;
    const typ = typeof s.setType === "string" ? s.setType.toUpperCase() : "";
    const dauer = zahl(s.duration);
    if (typ !== "ACTIVE") {
      if (typ === "REST" && dauer != null && dauer >= 0) pause = (pause ?? 0) + dauer;
      continue;
    }
    const wdhRoh = zahl(s.repetitionCount);
    const gewichtG = zahl(s.weight);
    saetze.push({
      aktivIndex: saetze.length,
      startZeit: parseGarminZeit(s.startTime),
      dauerS: dauer != null && dauer > 0 ? dauer : null,
      wdh: wdhRoh != null && wdhRoh > 0 ? Math.round(wdhRoh) : null,
      gewichtKg: gewichtG != null && gewichtG > 0 ? Math.round(gewichtG) / 1000 : null,
      kandidaten: kandidaten(s.exercises),
      pauseDavorS: saetze.length === 0 ? null : pause,
    });
    pause = null;
  }
  return { saetze, warnungen };
}

/** Normalisierter Schlüssel einer Erkennung, z. B. `BENCH_PRESS/BARBELL_BENCH_PRESS` (Alias-Tabelle) */
export function garminSchluessel(k: Pick<GarminKandidat, "kategorie" | "name"> | null | undefined): string | null {
  if (!k || (!k.kategorie && !k.name)) return null;
  return `${k.kategorie ?? ""}/${k.name ?? ""}`;
}
