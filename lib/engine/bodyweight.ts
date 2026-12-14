/**
 * Bodyweight-Training ohne Geräte — Übungsbibliothek und Einheiten-Bausteine.
 * Reine, deterministische Funktionen, client-sicher.
 *
 * Grundsätze (Generator ep-bodyweight):
 *  - Jede Übung braucht nur Boden und Körpergewicht (`braucht: "keine"`).
 *    Übungen mit Erhöhung oder Klimmzugstange erscheinen NUR, wenn diese
 *    Ausrüstung im Profil bestätigt ist.
 *  - Die beiden EP-Rumpfdisziplinen sind dynamisch im Sekundentakt
 *    (Hüfte heben/senken bzw. Oberkörper senken/heben, je 1 s) — die
 *    Bodenvarianten bilden genau diesen Rhythmus ab (Metronom 60 bpm).
 *  - Jede Einheit hat Warm-up, Hauptteil, ggf. Finisher und Cool-down und
 *    wird über `kuerzeKraft` hart auf die erlaubte Dauer gekappt.
 */
import type { KraftUebung, WorkoutStruktur } from "@/lib/garmin/workout-types";
import { REFERENZ_HARTE_SAETZE, lastenAusPlan, type Lasten, type MuskelId, type PlanUebung } from "./muscle";
import { kuerzeKraft, MAX_EINHEIT_MIN } from "./dauer";
import type { Ausruestung } from "@/lib/profil-typen";

export type Geraet = "keine" | "erhoehung" | "klimmzugstange";

export type UebungsKategorie =
  | "push"
  | "rumpf_seitlich"
  | "rumpf_dorsal"
  | "rumpf_front"
  | "beine"
  | "ruecken_schulter"
  | "zug"
  | "cardio"
  | "mobilitaet";

export interface BwUebung {
  id: string;
  name: string;
  kategorie: UebungsKategorie;
  braucht: Geraet;
  haupt: MuskelId[];
  neben: MuskelId[];
  sekProWdh?: number;
  proSeite?: boolean;
  anleitung: string;
}

/** Übungsbibliothek — alle Muskelgruppen-IDs stammen aus der Body-Map (16 Gruppen) */
export const BW_UEBUNGEN: Record<string, BwUebung> = {
  warmup_oberkoerper: {
    id: "warmup_oberkoerper",
    name: "Warm-up Oberkörper",
    kategorie: "mobilitaet",
    braucht: "keine",
    haupt: [],
    neben: ["schultern"],
    anleitung: "Armkreisen, Schulterblatt-Kreisen, 10 Scapula-Push-ups, 10 lockere Knie-Liegestütze, Jumping Jacks.",
  },
  warmup_ganzkoerper: {
    id: "warmup_ganzkoerper",
    name: "Warm-up Ganzkörper",
    kategorie: "mobilitaet",
    braucht: "keine",
    haupt: [],
    neben: ["gesaess", "quadrizeps"],
    anleitung: "Hüftkreisen, Cat-Cow, Ausfallschritte locker, Kniebeugen langsam, Jumping Jacks.",
  },
  pause_gehen: {
    id: "pause_gehen",
    name: "Pause / Erholung",
    kategorie: "mobilitaet",
    braucht: "keine",
    haupt: [],
    neben: [],
    anleitung: "Locker gehen, Arme ausschütteln, ruhig atmen.",
  },
  cooldown: {
    id: "cooldown",
    name: "Cool-down & Mobilität",
    kategorie: "mobilitaet",
    braucht: "keine",
    haupt: [],
    neben: [],
    anleitung: "Child's Pose, Brust- und Hüftbeuger-Dehnung, ruhig atmen.",
  },
  ep_liegestuetz: {
    id: "ep_liegestuetz",
    name: "EP-Liegestütze",
    kategorie: "push",
    braucht: "keine",
    haupt: ["brust", "trizeps"],
    neben: ["schultern", "bauch"],
    sekProWdh: 2.2,
    anleitung:
      "Start in Bauchlage, Füsse zusammen, Hände berühren sich auf dem Rücken. Hände neben die Schultern, Arme ganz strecken, oben mit einer Hand die andere berühren (jede Wdh. Hand wechseln), zurück in die Bauchlage. Körper bleibt eine Gerade.",
  },
  liegestuetz: {
    id: "liegestuetz",
    name: "Liegestütze",
    kategorie: "push",
    braucht: "keine",
    haupt: ["brust", "trizeps"],
    neben: ["schultern", "bauch"],
    sekProWdh: 2,
    anleitung: "Saubere Liegestütze, Brust bis knapp über den Boden, Körper gerade.",
  },
  diamond_liegestuetz: {
    id: "diamond_liegestuetz",
    name: "Diamond Push-ups",
    kategorie: "push",
    braucht: "keine",
    haupt: ["trizeps", "brust"],
    neben: ["schultern"],
    sekProWdh: 2.5,
    anleitung: "Hände unter der Brust, Daumen und Zeigefinger bilden eine Raute. Ellbogen eng am Körper.",
  },
  pike_liegestuetz: {
    id: "pike_liegestuetz",
    name: "Pike Push-ups",
    kategorie: "push",
    braucht: "keine",
    haupt: ["schultern", "trizeps"],
    neben: ["nacken_trapez"],
    sekProWdh: 2.5,
    anleitung: "Hüfte hoch (umgekehrtes V), Kopf Richtung Boden zwischen die Hände senken.",
  },
  scapula_liegestuetz: {
    id: "scapula_liegestuetz",
    name: "Scapula-Push-ups",
    kategorie: "ruecken_schulter",
    braucht: "keine",
    haupt: ["schultern"],
    neben: ["oberer_ruecken_lat", "brust"],
    sekProWdh: 2,
    anleitung: "Arme gestreckt im Stütz, nur die Schulterblätter zusammen- und auseinanderschieben.",
  },
  shoulder_taps: {
    id: "shoulder_taps",
    name: "Plank Shoulder Taps",
    kategorie: "rumpf_front",
    braucht: "keine",
    haupt: ["bauch", "schultern"],
    neben: ["seitlicher_rumpf"],
    anleitung: "Hoher Stütz, Füsse hüftbreit, abwechselnd Schulter antippen ohne Hüftrotation.",
  },
  hollow_hold: {
    id: "hollow_hold",
    name: "Hollow Body Hold",
    kategorie: "rumpf_front",
    braucht: "keine",
    haupt: ["bauch"],
    neben: ["seitlicher_rumpf"],
    anleitung: "Rückenlage, unterer Rücken am Boden, Schultern und gestreckte Beine knapp über dem Boden halten.",
  },
  dead_bug: {
    id: "dead_bug",
    name: "Dead Bugs",
    kategorie: "rumpf_front",
    braucht: "keine",
    haupt: ["bauch"],
    neben: ["seitlicher_rumpf"],
    sekProWdh: 3,
    proSeite: true,
    anleitung: "Rückenlage, Arme und Knie 90° oben, langsam diagonal Arm und Bein strecken, Rücken bleibt am Boden.",
  },
  plank: {
    id: "plank",
    name: "Plank (Unterarmstütz)",
    kategorie: "rumpf_front",
    braucht: "keine",
    haupt: ["bauch"],
    neben: ["seitlicher_rumpf", "schultern", "unterer_ruecken"],
    anleitung: "Unterarmstütz, Gesäss angespannt, Körper eine Gerade.",
  },
  ep_seitstuetz_takt: {
    id: "ep_seitstuetz_takt",
    name: "Seitstütz-Hüftheben im Sekundentakt (EP-Form)",
    kategorie: "rumpf_seitlich",
    braucht: "keine",
    haupt: ["seitlicher_rumpf"],
    neben: ["gesaess", "bauch", "schultern"],
    proSeite: true,
    anleitung:
      "Seitlage auf dem Ellbogen, zweite Hand auf der Hüfte. Hüfte 1 s heben bis gestreckt, 1 s senken bis knapp über den Boden — im Takt des 60-bpm-Metronoms. Mit dem Rücken an einer Wand wie in der EP, falls eine freie Wand da ist (keine Pflicht).",
  },
  seitstuetz: {
    id: "seitstuetz",
    name: "Side Plank (statisch)",
    kategorie: "rumpf_seitlich",
    braucht: "keine",
    haupt: ["seitlicher_rumpf"],
    neben: ["gesaess", "schultern"],
    proSeite: true,
    anleitung: "Seitstütz auf dem Ellbogen halten, Körper eine Gerade.",
  },
  ep_rueckenstrecken_takt: {
    id: "ep_rueckenstrecken_takt",
    name: "Rückenstrecken in Bauchlage im Sekundentakt (EP-Ersatz)",
    kategorie: "rumpf_dorsal",
    braucht: "keine",
    haupt: ["unterer_ruecken"],
    neben: ["gesaess", "hamstrings", "oberer_ruecken_lat"],
    anleitung:
      "Bauchlage, Arme vor der Brust gekreuzt. Oberkörper 1 s anheben, 1 s absenken (nicht ablegen) — im 60-bpm-Takt. Bodenvariante der EP-Disziplin (dort über dem Schwedenkasten mit 40° Neigung).",
  },
  superman_hold: {
    id: "superman_hold",
    name: "Superman Hold",
    kategorie: "rumpf_dorsal",
    braucht: "keine",
    haupt: ["unterer_ruecken", "gesaess"],
    neben: ["oberer_ruecken_lat", "hamstrings"],
    anleitung: "Bauchlage, Arme und Beine gestreckt knapp über dem Boden halten.",
  },
  reverse_snow_angels: {
    id: "reverse_snow_angels",
    name: "Reverse Snow Angels",
    kategorie: "ruecken_schulter",
    braucht: "keine",
    haupt: ["oberer_ruecken_lat", "schultern"],
    neben: ["nacken_trapez", "unterer_ruecken"],
    sekProWdh: 3,
    anleitung: "Bauchlage, Brust leicht angehoben, Arme in einem grossen Bogen von der Hüfte über den Kopf führen.",
  },
  ytw_raises: {
    id: "ytw_raises",
    name: "Y-T-W-Raises in Bauchlage",
    kategorie: "ruecken_schulter",
    braucht: "keine",
    haupt: ["oberer_ruecken_lat", "schultern"],
    neben: ["nacken_trapez"],
    sekProWdh: 3,
    anleitung: "Bauchlage, Daumen nach oben, Arme nacheinander als Y, T und W anheben, Schulterblätter zusammen.",
  },
  superman_zug: {
    id: "superman_zug",
    name: "Superman-Zug (Lat-Pull am Boden)",
    kategorie: "ruecken_schulter",
    braucht: "keine",
    haupt: ["oberer_ruecken_lat"],
    neben: ["bizeps", "unterer_ruecken", "nacken_trapez"],
    sekProWdh: 3,
    anleitung:
      "Bauchlage, Arme lang nach vorn, Brust leicht heben, Ellbogen kräftig zur Hüfte ziehen (wie ein Klimmzug), 1 s halten, zurück.",
  },
  bear_crawl: {
    id: "bear_crawl",
    name: "Bear Crawl (vor/zurück)",
    kategorie: "cardio",
    braucht: "keine",
    haupt: ["schultern", "bauch"],
    neben: ["quadrizeps", "trizeps"],
    anleitung: "Vierfüssler, Knie knapp über dem Boden, kleine Schritte vor und zurück.",
  },
  squat: {
    id: "squat",
    name: "Kniebeugen (Squats)",
    kategorie: "beine",
    braucht: "keine",
    haupt: ["quadrizeps", "gesaess"],
    neben: ["hamstrings", "adduktoren"],
    sekProWdh: 2.5,
    anleitung: "Hüftbreit, Fersen am Boden, so tief wie sauber möglich.",
  },
  jump_squat: {
    id: "jump_squat",
    name: "Jump Squats",
    kategorie: "beine",
    braucht: "keine",
    haupt: ["quadrizeps", "gesaess"],
    neben: ["waden"],
    sekProWdh: 2.5,
    anleitung: "Kniebeuge, explosiv abspringen, weich landen.",
  },
  reverse_lunge: {
    id: "reverse_lunge",
    name: "Reverse Lunges",
    kategorie: "beine",
    braucht: "keine",
    haupt: ["quadrizeps", "gesaess"],
    neben: ["hamstrings", "adduktoren"],
    proSeite: true,
    sekProWdh: 3,
    anleitung: "Schritt nach hinten, hinteres Knie knapp über den Boden, vorderes Knie über dem Fuss.",
  },
  lunge: {
    id: "lunge",
    name: "Ausfallschritte (Lunges)",
    kategorie: "beine",
    braucht: "keine",
    haupt: ["quadrizeps", "gesaess"],
    neben: ["hamstrings", "adduktoren", "waden"],
    proSeite: true,
    sekProWdh: 3,
    anleitung: "Schritt nach vorn, beide Knie 90°, kräftig zurückdrücken.",
  },
  single_leg_squat: {
    id: "single_leg_squat",
    name: "Single-Leg Squats (zur Stufe deiner Leistung)",
    kategorie: "beine",
    braucht: "keine",
    haupt: ["quadrizeps", "gesaess"],
    neben: ["adduktoren", "waden"],
    proSeite: true,
    sekProWdh: 3.5,
    anleitung:
      "Einbeinig so tief wie kontrolliert möglich (Skater Squat: hinteres Knie Richtung Boden). Nur so tief, wie das Knie stabil über dem Fuss bleibt.",
  },
  bulgarian_split_squat: {
    id: "bulgarian_split_squat",
    name: "Bulgarian Split Squats",
    kategorie: "beine",
    braucht: "erhoehung",
    haupt: ["quadrizeps", "gesaess"],
    neben: ["hamstrings", "adduktoren"],
    proSeite: true,
    sekProWdh: 3,
    anleitung: "Hinterer Fuss auf einer stabilen Erhöhung, vorderes Bein beugen, Oberkörper aufrecht.",
  },
  glute_bridge: {
    id: "glute_bridge",
    name: "Glute Bridges",
    kategorie: "beine",
    braucht: "keine",
    haupt: ["gesaess"],
    neben: ["hamstrings", "unterer_ruecken"],
    anleitung: "Rückenlage, Füsse aufgestellt, Hüfte heben bis Knie–Hüfte–Schulter eine Linie bilden.",
  },
  single_leg_glute_bridge: {
    id: "single_leg_glute_bridge",
    name: "Single-Leg Glute Bridges",
    kategorie: "beine",
    braucht: "keine",
    haupt: ["gesaess", "hamstrings"],
    neben: ["unterer_ruecken"],
    proSeite: true,
    anleitung: "Wie Glute Bridge, ein Bein gestreckt in der Luft.",
  },
  wadenheben_einbeinig: {
    id: "wadenheben_einbeinig",
    name: "Wadenheben einbeinig",
    kategorie: "beine",
    braucht: "keine",
    haupt: ["waden"],
    neben: ["schienbeine"],
    proSeite: true,
    sekProWdh: 2,
    anleitung: "Einbeinig auf den Ballen hoch, langsam ab. Für die Balance eine Hand an der Wand ist erlaubt.",
  },
  mountain_climbers: {
    id: "mountain_climbers",
    name: "Mountain Climbers",
    kategorie: "cardio",
    braucht: "keine",
    haupt: ["bauch", "quadrizeps"],
    neben: ["schultern", "seitlicher_rumpf"],
    anleitung: "Hoher Stütz, Knie zügig abwechselnd zur Brust.",
  },
  burpees: {
    id: "burpees",
    name: "Burpees",
    kategorie: "cardio",
    braucht: "keine",
    haupt: ["quadrizeps", "brust"],
    neben: ["bauch", "schultern", "waden"],
    sekProWdh: 4,
    anleitung: "Hocke, Stütz, Brust zum Boden, zurück in die Hocke, Strecksprung.",
  },
  klimmzug: {
    id: "klimmzug",
    name: "Klimmzüge Ristgriff",
    kategorie: "zug",
    braucht: "klimmzugstange",
    haupt: ["oberer_ruecken_lat", "bizeps"],
    neben: ["unterarme", "bauch"],
    sekProWdh: 3,
    anleitung: "Ristgriff, aus gestreckten Armen bis Kinn auf Stangenhöhe, langsam ablassen, Beine ruhig.",
  },
  negativ_klimmzug: {
    id: "negativ_klimmzug",
    name: "Negativ-Klimmzüge",
    kategorie: "zug",
    braucht: "klimmzugstange",
    haupt: ["oberer_ruecken_lat", "bizeps"],
    neben: ["unterarme"],
    sekProWdh: 6,
    anleitung: "Oben starten, 5 s kontrolliert ablassen.",
  },
};

/** Ist die Übung mit der vorhandenen Ausrüstung machbar? */
export function istMachbar(id: string, a: Ausruestung): boolean {
  const u = BW_UEBUNGEN[id];
  if (!u) return false;
  if (u.braucht === "keine") return true;
  if (u.braucht === "erhoehung") return a.erhoehung;
  return a.klimmzugstange;
}

/** Muskeln (Haupt/Neben) einer Einheit aus ihren Übungs-IDs */
export function muskelnDerEinheit(struktur: Pick<WorkoutStruktur, "uebungen"> | null | undefined): {
  haupt: MuskelId[];
  neben: MuskelId[];
} {
  const haupt = new Set<MuskelId>();
  const neben = new Set<MuskelId>();
  for (const u of struktur?.uebungen ?? []) {
    const def = u.uebungId ? BW_UEBUNGEN[u.uebungId] : undefined;
    if (!def || u.teil === "warmup" || u.teil === "cooldown") continue;
    def.haupt.forEach((m) => haupt.add(m));
    def.neben.forEach((m) => neben.add(m));
  }
  for (const m of haupt) neben.delete(m);
  return { haupt: [...haupt], neben: [...neben] };
}

/**
 * Muskel-Last einer Bodyweight-Einheit für die Body-Map — gleiche Dosis wie
 * `lastenAusKraft`: harte Sätze je Muskelgruppe (Haupt 1.0, Neben 0.4),
 * normiert auf REFERENZ_HARTE_SAETZE. Warm-up, Cool-down und Pausen zählen nicht.
 * Wird genutzt, wenn eine Garmin-Krafteinheit ohne Übungsdetails einer
 * geplanten Bodyweight-Einheit zugeordnet ist.
 */
export function lastenAusBodyweight(struktur: Pick<WorkoutStruktur, "uebungen"> | null | undefined): Lasten {
  return lastenAusPlan(planUebungenBodyweight(struktur), REFERENZ_HARTE_SAETZE);
}

/** Übungen einer Bodyweight-Einheit für die Body-Map (ohne Warm-up/Cool-down) */
export function planUebungenBodyweight(struktur: Pick<WorkoutStruktur, "uebungen"> | null | undefined): PlanUebung[] {
  const ergebnis: PlanUebung[] = [];
  for (const u of struktur?.uebungen ?? []) {
    if (u.teil === "warmup" || u.teil === "cooldown") continue;
    const def = u.uebungId ? BW_UEBUNGEN[u.uebungId] : undefined;
    if (!def) continue;
    ergebnis.push({ saetze: Math.max(1, u.saetze || 1), haupt: def.haupt, neben: def.neben });
  }
  return ergebnis;
}

/* ------------------------------------------------------------------ */
/* Bausteine                                                           */
/* ------------------------------------------------------------------ */

type Teil = NonNullable<KraftUebung["teil"]>;

function u(
  id: string,
  saetze: number,
  opt: { wdh?: number; dauerS?: number; pauseS?: number; notiz?: string; teil?: Teil; name?: string; proSeite?: boolean } = {}
): KraftUebung {
  const def = BW_UEBUNGEN[id];
  return {
    name: opt.name ?? def.name,
    uebungId: id,
    saetze,
    ...(opt.wdh != null ? { wdh: opt.wdh } : {}),
    ...(opt.dauerS != null ? { dauerS: opt.dauerS } : {}),
    pauseS: opt.pauseS ?? 60,
    ...((opt.proSeite ?? def.proSeite) ? { proSeite: true } : {}),
    ...(def.sekProWdh ? { sekProWdh: def.sekProWdh } : {}),
    notiz: opt.notiz ?? def.anleitung,
    teil: opt.teil ?? "haupt",
  };
}

const warmup = (id: "warmup_oberkoerper" | "warmup_ganzkoerper", s = 300): KraftUebung =>
  u(id, 1, { dauerS: s, pauseS: 0, teil: "warmup" });
const cooldown = (s = 180): KraftUebung => u("cooldown", 1, { dauerS: s, pauseS: 0, teil: "cooldown" });

export type Phasenstufe = 1 | 2 | 3;

export interface LiegestuetzKontext {
  /** EP-Liegestütze in 60 s (Benchmark) — null, wenn noch nie gemessen */
  epMax60s: number | null;
  /** normale Liegestütze am Stück (Selbstangabe, untere Grenze) — nur Startpunkt */
  ausgangswertNormal: number | null;
  phase: Phasenstufe;
}

/**
 * Arbeitswert für EP-Liegestütze. Ohne Benchmark wird konservativ von der
 * Selbstangabe ausgegangen (EP-Form mit Bauchlage und Handwechsel ist
 * langsamer als normale Liegestütze) — als Trainingsumfang, NICHT als Note.
 */
export function epLiegestuetzArbeitswert(k: Pick<LiegestuetzKontext, "epMax60s" | "ausgangswertNormal">): number {
  if (k.epMax60s != null && k.epMax60s > 0) return k.epMax60s;
  if (k.ausgangswertNormal != null && k.ausgangswertNormal > 0) return Math.round(k.ausgangswertNormal * 0.7);
  return 20;
}

/** EP-Liegestützen-Progression (Kraftausdauer → Dichte → prüfungsnah). Nie ein Maximaltest. */
export function liegestuetzEinheit(k: LiegestuetzKontext, maxMin = MAX_EINHEIT_MIN): WorkoutStruktur {
  const m = epLiegestuetzArbeitswert(k);
  const normal = Math.max(10, k.ausgangswertNormal ?? Math.round(m * 1.3));
  const zielTempo = Math.min(40, m + 3); // Wdh. pro 60 s, die angepeilt werden
  let haupt: KraftUebung[];
  let name: string;
  if (k.phase === 1) {
    name = "Liegestütze: EP-Technik & Kraftausdauer";
    haupt = [
      u("ep_liegestuetz", 5, { wdh: Math.max(6, Math.round(m * 0.5)), pauseS: 90, notiz: "Saubere EP-Form, ca. 50 % deines 60-s-Werts. " + BW_UEBUNGEN.ep_liegestuetz.anleitung }),
      u("diamond_liegestuetz", 3, { wdh: Math.max(6, Math.round(normal * 0.3)), pauseS: 60 }),
      u("pike_liegestuetz", 3, { wdh: 8, pauseS: 60 }),
      u("hollow_hold", 3, { dauerS: 30, pauseS: 45 }),
    ];
  } else if (k.phase === 2) {
    name = "Liegestütze: Dichte & Tempo";
    haupt = [
      u("ep_liegestuetz", 6, {
        dauerS: 30,
        pauseS: 30,
        notiz: `30 s im EP-Tempo (Ziel ca. ${Math.round(zielTempo / 2)} Wdh. pro 30 s), 30 s Pause. Form vor Tempo.`,
      }),
      u("liegestuetz", 3, { wdh: Math.max(8, Math.round(normal * 0.6)), pauseS: 75 }),
      u("diamond_liegestuetz", 3, { wdh: Math.max(6, Math.round(normal * 0.35)), pauseS: 60 }),
      u("shoulder_taps", 3, { dauerS: 30, pauseS: 30 }),
      u("burpees", 2, { wdh: 10, pauseS: 60, teil: "finisher", notiz: "Optionaler Finisher — entfällt bei Zeitmangel." }),
    ];
  } else {
    name = "Liegestütze: prüfungsnah (60-s-Format)";
    haupt = [
      u("ep_liegestuetz", 3, {
        dauerS: 40,
        pauseS: 120,
        notiz: `40 s im Zieltempo (${zielTempo} Wdh./60 s ≈ ${Math.round((zielTempo * 40) / 60)} in 40 s). Kein Maximaltest.`,
      }),
      u("ep_liegestuetz", 1, {
        dauerS: 60,
        pauseS: 0,
        notiz: "60 s submaximal (ca. 85 %) — Rhythmus und Atmung wie in der EP, nicht bis zum Versagen.",
        name: "EP-Liegestütze 60 s submaximal",
      }),
      u("diamond_liegestuetz", 2, { wdh: Math.max(6, Math.round(normal * 0.3)), pauseS: 60 }),
      u("hollow_hold", 3, { dauerS: 30, pauseS: 30 }),
    ];
  }
  return kuerzeKraft(
    { name, sport: "kraft", metronom: false, uebungen: [warmup("warmup_oberkoerper"), ...haupt, cooldown()] },
    maxMin
  );
}

export interface RumpfKontext {
  /** Zielzeit seitlich (s, pro Seite) und dorsal (s) für diese Woche */
  seitZielS: number;
  dorsalZielS: number;
  phase: Phasenstufe;
  saetze?: number;
}

/** Rumpf im EP-Sekundentakt: seitlich, dorsal + Stabilität (Body-Map: Bauch, seitl. Rumpf, unterer Rücken, Gesäss) */
export function rumpfEinheit(k: RumpfKontext, maxMin = MAX_EINHEIT_MIN): WorkoutStruktur {
  const saetze = k.saetze ?? (k.phase === 3 ? 2 : 3);
  const haupt: KraftUebung[] = [
    u("ep_seitstuetz_takt", saetze, {
      dauerS: k.seitZielS,
      pauseS: 90,
      notiz: `${k.seitZielS} s pro Seite im 60-bpm-Takt. ` + BW_UEBUNGEN.ep_seitstuetz_takt.anleitung,
    }),
    u("ep_rueckenstrecken_takt", saetze, {
      dauerS: k.dorsalZielS,
      pauseS: 90,
      notiz: `${k.dorsalZielS} s im 60-bpm-Takt. ` + BW_UEBUNGEN.ep_rueckenstrecken_takt.anleitung,
    }),
    u("superman_hold", 2, { dauerS: 30, pauseS: 30 }),
    u("dead_bug", 2, { wdh: 10, pauseS: 30 }),
    u("glute_bridge", 2, { wdh: 15, pauseS: 30 }),
    u("seitstuetz", 2, { dauerS: 30, pauseS: 30, teil: "finisher", notiz: "Optional: statischer Seitstütz pro Seite." }),
  ];
  return kuerzeKraft(
    {
      name: `Rumpf im Sekundentakt (${k.seitZielS}s/${k.dorsalZielS}s)`,
      sport: "kraft",
      metronom: true,
      uebungen: [warmup("warmup_ganzkoerper", 240), ...haupt, cooldown()],
    },
    maxMin
  );
}

/** Beine + Hüftstabilität für den Marsch (ohne Gewicht) */
export function beinEinheit(phase: Phasenstufe, a: Ausruestung, maxMin = MAX_EINHEIT_MIN): WorkoutStruktur {
  const haupt: KraftUebung[] =
    phase === 1
      ? [
          u("squat", 4, { wdh: 20, pauseS: 60 }),
          u("reverse_lunge", 3, { wdh: 12, pauseS: 60 }),
          u("glute_bridge", 3, { wdh: 15, pauseS: 45 }),
          u("wadenheben_einbeinig", 3, { wdh: 15, pauseS: 30 }),
          u("plank", 2, { dauerS: 45, pauseS: 30 }),
        ]
      : [
          u("jump_squat", 3, { wdh: 12, pauseS: 75 }),
          a.erhoehung
            ? u("bulgarian_split_squat", 3, { wdh: 10, pauseS: 75 })
            : u("single_leg_squat", 3, { wdh: 6, pauseS: 75 }),
          u("reverse_lunge", 3, { wdh: 12, pauseS: 60 }),
          u("single_leg_glute_bridge", 3, { wdh: 12, pauseS: 45 }),
          u("wadenheben_einbeinig", 3, { wdh: 20, pauseS: 30 }),
          u("mountain_climbers", 2, { dauerS: 30, pauseS: 30, teil: "finisher" }),
        ];
  return kuerzeKraft(
    {
      name: phase === 1 ? "Beine & Hüfte (Körpergewicht)" : "Beine einbeinig & Hüfte (Körpergewicht)",
      sport: "kraft",
      uebungen: [warmup("warmup_ganzkoerper"), ...haupt, cooldown()],
    },
    maxMin
  );
}

/**
 * Rücken & Schultern ohne Stange — ergänzt Rücken, Schulterstabilität und
 * dorsale Kette. Ersetzt die Zugbewegung des Klimmzugs NICHT (Trainingslücke,
 * im Plan gekennzeichnet). Mit bestätigter Klimmzugstange kommen Klimmzüge
 * zur Erhaltung dazu.
 */
export function rueckenEinheit(
  phase: Phasenstufe,
  a: Ausruestung,
  klimmzugArbeitswert: number | null,
  maxMin = MAX_EINHEIT_MIN
): WorkoutStruktur {
  const zug: KraftUebung[] = a.klimmzugstange
    ? [
        u("klimmzug", 4, {
          wdh: Math.max(3, Math.round((klimmzugArbeitswert ?? 10) * 0.5)),
          pauseS: 120,
          notiz: "Erhaltung: ca. 50 % deines Maximums, sauber, kein Versagen.",
        }),
        u("negativ_klimmzug", 2, { wdh: 4, pauseS: 90 }),
      ]
    : [];
  const haupt: KraftUebung[] = [
    ...zug,
    u("superman_zug", 3, { wdh: 12, pauseS: 45 }),
    u("ytw_raises", 3, { wdh: 8, pauseS: 45 }),
    u("reverse_snow_angels", 3, { wdh: 10, pauseS: 45 }),
    u("scapula_liegestuetz", 3, { wdh: 12, pauseS: 45 }),
    u("superman_hold", 3, { dauerS: phase === 1 ? 30 : 40, pauseS: 30 }),
    u("bear_crawl", 2, { dauerS: 40, pauseS: 40, teil: "finisher" }),
  ];
  return kuerzeKraft(
    {
      name: a.klimmzugstange ? "Klimmzüge + Rücken & Schultern" : "Rücken & Schultern (ohne Stange)",
      sport: "kraft",
      uebungen: [warmup("warmup_oberkoerper"), ...haupt, cooldown()],
    },
    maxMin
  );
}

/**
 * Benchmark-Test am Boden: Liegestütze 60 s, Rumpf seitlich, Rumpf dorsal —
 * die drei EP-Disziplinen, die ohne Geräte messbar sind. Einziger
 * Maximaltest im normalen Plan (nur wenn Werte fehlen oder > 3 Wochen alt).
 */
export function benchmarkTestEinheit(a: Ausruestung, maxMin = MAX_EINHEIT_MIN): WorkoutStruktur {
  const tests: KraftUebung[] = [
    ...(a.klimmzugstange
      ? [u("klimmzug", 1, { wdh: 15, pauseS: 240, name: "TEST Klimmzüge max.", notiz: "EP-Form, maximale Anzahl ohne Unterbruch. Wert unter Benchmarks erfassen." })]
      : []),
    u("ep_liegestuetz", 1, {
      dauerS: 60,
      pauseS: 0,
      name: "TEST EP-Liegestütze 60 s",
      notiz: "Maximal korrekte Wiederholungen in 60 s. Wert unter Benchmarks erfassen.",
    }),
    u("pause_gehen", 1, { dauerS: 240, pauseS: 0, notiz: "4 Min locker gehen, Arme ausschütteln." }),
    u("ep_seitstuetz_takt", 1, {
      dauerS: 120,
      pauseS: 0,
      name: "TEST Rumpf seitlich (max. 120 s)",
      // EP: eine Seite, frei wählbar (Sporttest KSK) — nicht pro Seite
      proSeite: false,
      notiz: "Im 60-bpm-Takt so lange wie korrekt möglich, EINE Seite (frei wählbar, wie in der EP). Zeit erfassen.",
    }),
    u("pause_gehen", 1, { dauerS: 240, pauseS: 0, notiz: "4 Min locker." }),
    u("ep_rueckenstrecken_takt", 1, {
      dauerS: 150,
      pauseS: 0,
      name: "TEST Rumpf dorsal (max. 150 s)",
      notiz: "Im 60-bpm-Takt so lange wie korrekt möglich. Bodenvariante — Wert ist ein Näherungswert für die Kasten-Form.",
    }),
  ];
  return kuerzeKraft(
    {
      name: "Benchmark-Test: Liegestütze 60 s + Rumpf",
      sport: "kraft",
      metronom: true,
      uebungen: [warmup("warmup_ganzkoerper", 480), ...tests, cooldown(240)],
    },
    maxMin
  );
}

/** Probe-EP Teil 1 (Kraftdisziplinen in EP-Reihenfolge) — Teil 2 ist der 5-km-Lauf an einem anderen Tag */
export function probeEpKraftEinheit(a: Ausruestung, maxMin = MAX_EINHEIT_MIN): WorkoutStruktur {
  const s = benchmarkTestEinheit(a, maxMin);
  return { ...s, name: "Probe-EP Teil 1: Kraftdisziplinen" };
}
