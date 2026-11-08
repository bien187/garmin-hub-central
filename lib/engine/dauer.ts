/**
 * Realistische Dauer einer geplanten Einheit — reine Funktionen, client-sicher.
 *
 * Kraft/Bodyweight: Arbeitszeit (Wdh × Sekunden pro Wdh bzw. Haltezeit, pro
 * Seite doppelt) + Satzpausen + Übungswechsel. Warm-up und Cool-down stehen
 * als eigene Übungen in der Struktur und zählen voll mit.
 * Lauf: Summe der Schritte; Distanz-Schritte über eine Pace geschätzt.
 *
 * Die Planung nutzt diese Werte als harte Grenze (max. 45 Min pro Einheit).
 */
import { athlet } from "@/config/athlet";
import type { KraftUebung, WorkoutSchritt, WorkoutStruktur } from "@/lib/garmin/workout-types";

/** Obergrenze jeder generierten Bodyweight-Einheit (config: training.maxEinheitMin, Standard 45) */
export const MAX_EINHEIT_MIN = athlet.training.maxEinheitMin ?? 45;
/** Bevorzugter Bereich */
export const ZIEL_EINHEIT_MIN = { von: 30, bis: 45 } as const;

export const SEK_PRO_WDH_STANDARD = 2.5;
export const UEBUNGSWECHSEL_S = 30;
export const STANDARD_PAUSE_S = 60;

/** Arbeitszeit eines Satzes in Sekunden */
export function satzArbeitS(u: KraftUebung): number {
  const basis = u.dauerS ?? (u.wdh ?? 10) * (u.sekProWdh ?? SEK_PRO_WDH_STANDARD);
  return basis * (u.proSeite ? 2 : 1);
}

/** Dauer einer Übung inkl. Satzpausen (ohne Wechsel) */
export function uebungDauerS(u: KraftUebung): number {
  const saetze = Math.max(1, u.saetze || 1);
  const pause = u.pauseS ?? (u.teil === "warmup" || u.teil === "cooldown" ? 0 : STANDARD_PAUSE_S);
  // pro Seite: kurzer Seitenwechsel zählt in die Arbeitszeit, Pause nur zwischen Sätzen
  return saetze * satzArbeitS(u) + (saetze - 1) * pause;
}

export function kraftDauerS(uebungen: KraftUebung[]): number {
  if (uebungen.length === 0) return 0;
  const summe = uebungen.reduce((s, u) => s + uebungDauerS(u), 0);
  return summe + (uebungen.length - 1) * UEBUNGSWECHSEL_S;
}

/** Laufdauer; Distanz-Schritte mit `paceSproKm` (Standard 6:00/km) */
export function laufDauerS(schritte: WorkoutSchritt[], paceSproKm = 360): number {
  let summe = 0;
  for (const s of schritte) {
    if (s.art === "wiederholung" || Array.isArray(s.schritte)) {
      summe += (s.wiederholungen ?? 1) * laufDauerS(s.schritte ?? [], paceSproKm);
    } else if (s.dauerTyp === "zeit" && typeof s.dauerWert === "number") {
      summe += s.dauerWert;
    } else if (s.dauerTyp === "distanz" && typeof s.dauerWert === "number") {
      // Zielpace des Schritts, falls vorhanden (Mitte des Bereichs)
      const pace =
        s.ziel?.typ === "pace" ? (s.ziel.vonSproKm + s.ziel.bisSproKm) / 2 : paceSproKm;
      summe += (s.dauerWert / 1000) * pace;
    }
  }
  return summe;
}

/** Gesamtdauer in Sekunden; null, wenn die Struktur keine Inhalte hat */
export function einheitDauerS(
  struktur: Pick<WorkoutStruktur, "sport" | "schritte" | "uebungen"> | null | undefined,
  paceSproKm?: number
): number | null {
  if (!struktur) return null;
  const s =
    struktur.sport === "kraft"
      ? kraftDauerS(struktur.uebungen ?? [])
      : laufDauerS(struktur.schritte ?? [], paceSproKm);
  return s > 0 ? s : null;
}

/** Gesamtdauer in ganzen Minuten (aufgerundet) */
export function einheitDauerMin(
  struktur: Pick<WorkoutStruktur, "sport" | "schritte" | "uebungen"> | null | undefined,
  paceSproKm?: number
): number | null {
  const s = einheitDauerS(struktur, paceSproKm);
  return s == null ? null : Math.ceil(s / 60);
}

/**
 * Kürzt eine Kraft-Struktur, bis sie in `maxMin` passt: zuerst fällt ein
 * optionaler Finisher weg, dann werden die Hauptübungen reihum (von hinten)
 * um einen Satz gekürzt (mind. 1 Satz). Warm-up und Cool-down bleiben, werden
 * aber im Notfall auf die Hälfte gekürzt. Lauf-Strukturen werden über
 * `kuerzeLauf` gekürzt. Gibt die (ggf. unveränderte) Struktur zurück.
 */
export function kuerzeKraft(struktur: WorkoutStruktur, maxMin: number): WorkoutStruktur {
  const grenze = maxMin * 60;
  let uebungen = (struktur.uebungen ?? []).map((u) => ({ ...u }));
  if (kraftDauerS(uebungen) <= grenze) return { ...struktur, uebungen };

  uebungen = uebungen.filter((u) => u.teil !== "finisher");
  for (let runde = 0; runde < 20 && kraftDauerS(uebungen) > grenze; runde++) {
    let gekuerzt = false;
    for (let i = uebungen.length - 1; i >= 0 && kraftDauerS(uebungen) > grenze; i--) {
      const u = uebungen[i];
      if ((u.teil ?? "haupt") === "haupt" && u.saetze > 1) {
        uebungen[i] = { ...u, saetze: u.saetze - 1 };
        gekuerzt = true;
      }
    }
    if (!gekuerzt) break;
  }
  if (kraftDauerS(uebungen) > grenze) {
    uebungen = uebungen.map((u) =>
      (u.teil === "warmup" || u.teil === "cooldown") && u.dauerS
        ? { ...u, dauerS: Math.round(u.dauerS / 2) }
        : u
    );
  }
  // Letzter Ausweg: Hauptübungen von hinten streichen (mind. eine bleibt)
  while (kraftDauerS(uebungen) > grenze && uebungen.filter((u) => (u.teil ?? "haupt") === "haupt").length > 1) {
    const idx = uebungen.map((u) => (u.teil ?? "haupt") === "haupt").lastIndexOf(true);
    uebungen.splice(idx, 1);
  }
  return { ...struktur, uebungen };
}

/**
 * Kürzt eine Lauf-Struktur auf `maxMin`: zuerst Wiederholungen von
 * Intervallblöcken, dann der längste Zeit-Schritt im Hauptteil.
 */
export function kuerzeLauf(struktur: WorkoutStruktur, maxMin: number, paceSproKm?: number): WorkoutStruktur {
  const grenze = maxMin * 60;
  const schritte = (struktur.schritte ?? []).map((s) => ({ ...s, schritte: s.schritte?.map((k) => ({ ...k })) }));
  const dauer = () => laufDauerS(schritte, paceSproKm);
  for (let i = 0; i < 30 && dauer() > grenze; i++) {
    const rep = schritte.find((s) => s.art === "wiederholung" && (s.wiederholungen ?? 1) > 2);
    if (rep) {
      rep.wiederholungen = (rep.wiederholungen ?? 1) - 1;
      continue;
    }
    const haupt = schritte
      .filter((s) => s.art === "intervall" && s.dauerTyp === "zeit" && (s.dauerWert ?? 0) > 300)
      .sort((a, b) => (b.dauerWert ?? 0) - (a.dauerWert ?? 0))[0];
    if (haupt) {
      haupt.dauerWert = Math.max(300, (haupt.dauerWert ?? 0) - Math.ceil(dauer() - grenze));
      continue;
    }
    const rand = schritte.find((s) => (s.art === "aufwaermen" || s.art === "auslaufen") && (s.dauerWert ?? 0) > 300);
    if (rand) {
      rand.dauerWert = Math.max(300, (rand.dauerWert ?? 0) - 120);
      continue;
    }
    break;
  }
  return { ...struktur, schritte };
}

/** Kürzt eine beliebige Struktur auf maxMin (Kraft oder Lauf) */
export function kuerzeAuf(struktur: WorkoutStruktur, maxMin: number, paceSproKm?: number): WorkoutStruktur {
  return struktur.sport === "kraft" ? kuerzeKraft(struktur, maxMin) : kuerzeLauf(struktur, maxMin, paceSproKm);
}
