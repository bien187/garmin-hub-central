/**
 * RS-Trainingssystem (Joël, features.rsTrainingssystem) — übernommen aus
 * bien187/garmin-hub-joel (lib/engine/uebungen.ts, Stand 2b0cf79), inhaltlich unverändert.
 */
/**
 * Zentrale Übungsbibliothek — client-sicher, im Code versioniert.
 *
 * Jede Übung hat eine eindeutige ID und kann in mehreren Einheiten
 * wiederverwendet werden (`KraftUebung.uebungId`). Mobility-/Stabilitäts-
 * übungen tragen eine Animation (Strichfigur, Start- und Endpose), damit alle
 * Anleitungen gleich aussehen und offline funktionieren. Keine aggressiven
 * Dehnungen in Gelenkendstellungen — Joël ist teilweise überbeweglich.
 */

import { MuskelId } from "../muscle";
import { Animation, Pose, STAND, pose, verschiebe } from "./figur";
import { KraftUebung } from "@/lib/garmin/workout-types";

export type UebungKategorie = "mobility" | "stabilitaet" | "rumpf" | "beine" | "bestehend";

export interface Dosis {
  saetze: number;
  wdh?: number;
  wdhVon?: number;
  wdhBis?: number;
  dauerS?: number;
  /** Beide Seiten nacheinander */
  proSeite?: boolean;
}

export interface Uebung {
  id: string;
  name: string;
  kategorie: UebungKategorie;
  /** Standarddosis; bei bestehenden Übungen leer („wie gewohnt") */
  dosis?: Dosis;
  /** Zeitbedarf inkl. Pausen, für die Planung in Minuten */
  dauerMinCa: number;
  startposition: string;
  bewegungsablauf: string;
  endposition: string;
  technik: string[];
  haeufigeFehler: string[];
  sicherheit: string;
  muskelgruppen: MuskelId[];
  /**
   * Muskel-Last für die Body-Map (Haupt 1.0 / Neben 0.4). Ohne Angabe zählt
   * die Übung dort nicht (Mobility, Dehnen); Rumpf- und Stabilitätsübungen
   * zählen mit halber Last (Halten, nicht bis zum Versagen).
   */
  muskeln?: { haupt: MuskelId[]; neben: MuskelId[] };
  /** Bestehende Übungen: gewohnte Arbeitssätze (Selbstauskunft) — nur für die Body-Map */
  gewohnteSaetze?: number;
  /** Bestehende Übung, die Joël nicht mehr macht (ältere Pläne enthalten sie noch) */
  abgesetzt?: boolean;
  equipment?: string;
  animation?: Animation;
}

/* ------------------------------------------------------------------ */
/* Posen                                                               */
/* ------------------------------------------------------------------ */

/** Rückenlage, Kopf links, Beine gestreckt */
const RUECKENLAGE: Pose = {
  K: [38, 112],
  N: [46, 113],
  S: [54, 114],
  H: [96, 114],
  KN1: [116, 115],
  F1: [136, 116],
  Z1: [138, 109],
  KN2: [114, 116],
  F2: [134, 117],
  Z2: [136, 110],
  E1: [68, 116],
  HA1: [82, 118],
  E2: [66, 117],
  HA2: [80, 119],
};

/** Vierfüsslerstand, Kopf links */
const VIERFUESSLER: Pose = {
  K: [46, 66],
  N: [54, 70],
  S: [62, 74],
  H: [118, 80],
  KN1: [118, 122],
  F1: [144, 122],
  Z1: [152, 120],
  KN2: [120, 122],
  F2: [146, 122],
  Z2: [154, 120],
  E1: [62, 98],
  HA1: [62, 122],
  E2: [64, 98],
  HA2: [64, 122],
};

function anim(
  start: Pose,
  ende: Pose,
  pfeile: Animation["pfeile"],
  requisiten: Animation["requisiten"] = [{ art: "boden" }],
  dauerMs = 1300,
  pauseMs = 700
): Animation {
  return { posen: [start, ende], dauerMs, pauseMs, pfeile, requisiten };
}

/* ------------------------------------------------------------------ */
/* Bibliothek                                                          */
/* ------------------------------------------------------------------ */

const MOBILITY: Uebung[] = [
  {
    id: "kurzer_fuss",
    name: "Kurzer Fuss (Fussgewölbe aktivieren)",
    kategorie: "stabilitaet",
    dosis: { saetze: 2, dauerS: 20, proSeite: true },
    dauerMinCa: 2,
    startposition: "Barfuss stehen, Füsse hüftbreit, Gewicht gleichmässig auf Ferse, Grosszehen- und Kleinzehenballen.",
    bewegungsablauf:
      "Zehen entspannt am Boden lassen und den Fussballen leicht Richtung Ferse ziehen, sodass sich das Längsgewölbe anhebt. Spannung 20 Sekunden halten, dann lösen.",
    endposition: "Fussgewölbe sichtbar angehoben, Zehen flach, Knie zeigt über den zweiten Zeh.",
    technik: [
      "Zehen nicht krallen — die Arbeit kommt aus dem Fussgewölbe, nicht aus den Zehen.",
      "Knie leicht nach aussen denken, damit der Fuss nicht nach innen kippt (Plattfuss!).",
      "Erst beidbeinig, später einbeinig.",
    ],
    haeufigeFehler: ["Zehen krallen", "Gewicht auf die Fussaussenkante kippen", "Luft anhalten"],
    sicherheit: "Spannung sanft aufbauen. Bei Krämpfen in der Fusssohle kürzer halten, mehr Wiederholungen.",
    muskelgruppen: ["schienbeine", "waden"],
    animation: anim(
      STAND,
      pose(STAND, { KN1: [103, 100], KN2: [101, 100] }),
      [{ von: [107, 121], bis: [107, 112] }],
      [{ art: "boden" }],
      1000,
      1200
    ),
  },
  {
    id: "zehen_greifen",
    name: "Handtuch greifen mit den Zehen",
    kategorie: "stabilitaet",
    dosis: { saetze: 2, wdhVon: 10, wdhBis: 15, proSeite: true },
    dauerMinCa: 2,
    startposition: "Auf einem Stuhl sitzen, ein Handtuch flach vor dem Fuss am Boden, Ferse bleibt am Boden.",
    bewegungsablauf: "Mit den Zehen das Handtuch greifen und Stück für Stück unter den Fuss ziehen. Zehen wieder spreizen und lösen.",
    endposition: "Handtuch unter dem Fussgewölbe zusammengezogen, Ferse unverändert am Boden.",
    technik: [
      "Ferse bleibt stabil, nur Zehen und Vorfuss arbeiten.",
      "Zwischen den Griffen die Zehen bewusst spreizen.",
    ],
    haeufigeFehler: ["Ferse hebt ab", "Fuss rollt nach innen"],
    sicherheit: "Unkritisch. Bei Krämpfen Pause und Fuss ausschütteln.",
    muskelgruppen: ["schienbeine"],
    equipment: "Stuhl, Handtuch",
    animation: anim(
      {
        K: [84, 44], N: [84, 52], S: [85, 60], H: [90, 88],
        KN1: [112, 90], F1: [112, 122], Z1: [123, 122],
        KN2: [110, 90], F2: [110, 122], Z2: [121, 122],
        E1: [94, 74], HA1: [104, 88], E2: [92, 74], HA2: [102, 88],
      },
      {
        K: [84, 44], N: [84, 52], S: [85, 60], H: [90, 88],
        KN1: [112, 90], F1: [112, 122], Z1: [117, 119],
        KN2: [110, 90], F2: [110, 122], Z2: [115, 119],
        E1: [94, 74], HA1: [104, 88], E2: [92, 74], HA2: [102, 88],
      },
      [{ von: [134, 120], bis: [120, 120] }],
      [{ art: "boden" }, { art: "stuhl", x: 86 }, { art: "handtuch", von: 110, bis: 150 }],
      1100,
      500
    ),
  },
  {
    id: "tibialis_raise",
    name: "Fussheber an der Wand (Tibialis Raise)",
    kategorie: "stabilitaet",
    dosis: { saetze: 2, wdhVon: 12, wdhBis: 15 },
    dauerMinCa: 2,
    startposition: "Mit dem Rücken an die Wand lehnen, Füsse etwa 30 cm vor der Wand, Beine gestreckt.",
    bewegungsablauf: "Beide Vorfüsse so weit wie möglich anheben, Fersen bleiben am Boden. Oben kurz halten, langsam senken.",
    endposition: "Zehen zeigen Richtung Decke, Schienbeinmuskel spürbar angespannt.",
    technik: [
      "Langsam senken (3 Sekunden) — das ist der Teil, der die Schienbeine kräftigt.",
      "Füsse parallel, Knie gestreckt aber nicht durchgedrückt.",
    ],
    haeufigeFehler: ["Mit Schwung arbeiten", "Hüfte von der Wand lösen", "Zu weit von der Wand stehen"],
    sicherheit: "Direkte Kräftigung gegen Schienbein-Beschwerden. Bei stechendem Schmerz am Knochen abbrechen.",
    muskelgruppen: ["schienbeine"],
    equipment: "Wand",
    animation: anim(
      {
        K: [78, 32], N: [79, 40], S: [80, 48], H: [84, 82],
        KN1: [96, 102], F1: [104, 122], Z1: [114, 122],
        KN2: [94, 102], F2: [102, 122], Z2: [112, 122],
        E1: [84, 66], HA1: [90, 82], E2: [82, 66], HA2: [88, 82],
      },
      {
        K: [78, 32], N: [79, 40], S: [80, 48], H: [84, 82],
        KN1: [96, 102], F1: [104, 122], Z1: [113, 113],
        KN2: [94, 102], F2: [102, 122], Z2: [111, 113],
        E1: [84, 66], HA1: [90, 82], E2: [82, 66], HA2: [88, 82],
      },
      [{ von: [120, 121], bis: [120, 110] }],
      [{ art: "boden" }, { art: "wand", x: 72 }]
    ),
  },
  {
    id: "wadenheben_einbeinig",
    name: "Wadenheben einbeinig, langsam senken",
    kategorie: "stabilitaet",
    dosis: { saetze: 2, wdhVon: 8, wdhBis: 12, proSeite: true },
    dauerMinCa: 2,
    startposition: "Auf einer Stufe stehen, Vorfuss auf der Kante, eine Hand an der Wand. Das andere Bein leicht angewinkelt hinten.",
    bewegungsablauf: "Zügig auf den Fussballen hochdrücken, dann die Ferse in 3–4 Sekunden kontrolliert unter die Stufenkante senken.",
    endposition: "Ferse unterhalb der Kante, Wade spürbar gedehnt, Knie gestreckt.",
    technik: [
      "Druck über Grosszehenballen, der Knöchel kippt nicht nach aussen.",
      "Die langsame Abwärtsbewegung ist der Reiz — nicht die Höhe.",
      "Hand nur zur Balance, nicht zum Hochziehen.",
    ],
    haeufigeFehler: ["Knöchel knickt nach innen (Plattfuss)", "Zu schnell senken", "Knie beugen"],
    sicherheit: "Bei Schmerzen an der Achillessehne nur bis Bodenhöhe senken, nicht darunter.",
    muskelgruppen: ["waden"],
    equipment: "Stufe, Wand",
    animation: (() => {
      const basis = pose(verschiebe(STAND, 0, -10), {
        KN2: [94, 92], F2: [90, 104], Z2: [97, 106],
        E1: [112, 54], HA1: [128, 50], E2: [99, 53], HA2: [98, 69],
      });
      const oben = pose(verschiebe(basis, 0, -7), { Z1: [110, 112], F1: [102, 104] });
      return anim(
        basis,
        oben,
        [{ von: [94, 112], bis: [94, 100] }],
        [{ art: "boden" }, { art: "stufe", von: 82, bis: 124, hoehe: 10 }, { art: "wand", x: 130 }],
        1000,
        400
      );
    })(),
  },
  {
    id: "einbeinstand",
    name: "Einbeinstand mit Kniehub",
    kategorie: "stabilitaet",
    dosis: { saetze: 2, dauerS: 30, proSeite: true },
    dauerMinCa: 2,
    startposition: "Aufrecht stehen, Blick geradeaus, Fussgewölbe aktiv (kurzer Fuss).",
    bewegungsablauf: "Ein Knie langsam auf Hüfthöhe heben, 30 Sekunden halten. Arme locker seitlich zum Ausgleich. Später mit geschlossenen Augen.",
    endposition: "Standbein stabil, Becken waagrecht, Knöchel ruhig.",
    technik: [
      "Standknie zeigt über den zweiten Zeh, nicht nach innen.",
      "Kleine Wackler sind gewollt — grosse Ausgleichsbewegungen vermeiden.",
    ],
    haeufigeFehler: ["Becken kippt zur Spielbeinseite", "Standfuss rollt nach innen", "Blick auf den Boden"],
    sicherheit: "In Reichweite einer Wand üben. Bei Knöchelschmerz Standzeit halbieren.",
    muskelgruppen: ["gesaess", "waden", "schienbeine"],
    animation: anim(
      STAND,
      pose(STAND, {
        KN2: [112, 86], F2: [104, 100], Z2: [112, 100],
        E1: [114, 56], HA1: [126, 62], E2: [86, 56], HA2: [74, 62],
      }),
      [{ von: [106, 102], bis: [112, 88] }],
      [{ art: "boden" }],
      1200,
      1000
    ),
  },
  {
    id: "sprunggelenk_wand",
    name: "Sprunggelenk mobilisieren (Knie zur Wand)",
    kategorie: "mobility",
    dosis: { saetze: 2, wdhVon: 10, wdhBis: 12, proSeite: true },
    dauerMinCa: 2,
    startposition: "Schrittstellung vor einer Wand, vorderer Fuss eine Handbreit von der Wand, Ferse fest am Boden.",
    bewegungsablauf: "Vorderes Knie langsam Richtung Wand schieben, Ferse bleibt unten. Knie berührt die Wand, zurück.",
    endposition: "Knie an der Wand, Ferse am Boden, Fussgewölbe nicht eingesunken.",
    technik: [
      "Knie zeigt gerade nach vorne über den zweiten Zeh.",
      "Abstand zur Wand vergrössern, wenn es leicht geht — nicht erzwingen.",
    ],
    haeufigeFehler: ["Ferse hebt ab", "Fuss kippt nach innen", "Knie weicht nach innen"],
    sicherheit: "Kein Schmerz vorne im Knöchel — dann Abstand verkleinern. Keine Endstellung erzwingen.",
    muskelgruppen: ["waden", "schienbeine"],
    equipment: "Wand",
    animation: anim(
      {
        K: [108, 36], N: [108, 44], S: [108, 52], H: [106, 84],
        KN1: [128, 100], F1: [130, 122], Z1: [140, 122],
        KN2: [92, 104], F2: [82, 122], Z2: [90, 122],
        E1: [128, 58], HA1: [148, 56], E2: [126, 58], HA2: [148, 58],
      },
      {
        K: [114, 36], N: [114, 44], S: [114, 52], H: [114, 84],
        KN1: [140, 98], F1: [130, 122], Z1: [140, 122],
        KN2: [96, 104], F2: [82, 122], Z2: [90, 122],
        E1: [132, 58], HA1: [148, 56], E2: [130, 58], HA2: [148, 58],
      },
      [{ von: [128, 100], bis: [142, 98] }],
      [{ art: "boden" }, { art: "wand", x: 150 }]
    ),
  },
  {
    id: "clamshell",
    name: "Clamshell (Hüftabduktion in Seitlage)",
    kategorie: "stabilitaet",
    dosis: { saetze: 2, wdhVon: 12, wdhBis: 15, proSeite: true },
    dauerMinCa: 2,
    startposition: "Seitlage, Knie etwa 90° gebeugt, Füsse übereinander, Kopf auf dem unteren Arm.",
    bewegungsablauf: "Oberes Knie langsam nach oben öffnen, Füsse bleiben zusammen. Oben kurz halten, langsam schliessen.",
    endposition: "Knie geöffnet, Becken bleibt senkrecht gestapelt, Oberkörper ruhig.",
    technik: [
      "Becken nicht nach hinten rollen — die Hüfte macht die Arbeit, nicht der Rücken.",
      "Bewegung klein und kontrolliert, Spannung im seitlichen Gesäss spüren.",
    ],
    haeufigeFehler: ["Becken kippt nach hinten", "Zu grosser Bewegungsumfang", "Füsse trennen sich"],
    sicherheit: "Unkritisch. Bei Krämpfen im Gesäss kürzere Sätze.",
    muskelgruppen: ["gesaess"],
    animation: anim(
      {
        K: [40, 104], N: [48, 105], S: [56, 106], H: [96, 108],
        KN1: [122, 104], F1: [116, 122], Z1: [124, 122],
        KN2: [122, 102], F2: [116, 120], Z2: [124, 120],
        E1: [44, 116], HA1: [36, 104], E2: [74, 98], HA2: [92, 104],
      },
      {
        K: [40, 104], N: [48, 105], S: [56, 106], H: [96, 108],
        KN1: [122, 104], F1: [116, 122], Z1: [124, 122],
        KN2: [118, 80], F2: [116, 102], Z2: [124, 102],
        E1: [44, 116], HA1: [36, 104], E2: [74, 98], HA2: [92, 104],
      },
      [{ von: [124, 98], bis: [120, 82] }]
    ),
  },
  {
    id: "glute_bridge",
    name: "Beckenheben (Glute Bridge)",
    kategorie: "rumpf",
    dosis: { saetze: 2, wdhVon: 12, wdhBis: 15 },
    dauerMinCa: 2,
    startposition: "Rückenlage, Füsse hüftbreit aufgestellt, Fersen nah am Gesäss, Arme neben dem Körper.",
    bewegungsablauf: "Fersen in den Boden drücken, Becken anheben bis Knie, Hüfte und Schulter eine Linie bilden. Oben Gesäss anspannen, langsam senken.",
    endposition: "Hüfte gestreckt, Rumpf gerade, Knie zeigen geradeaus.",
    technik: [
      "Hüfte strecken, nicht den unteren Rücken überstrecken.",
      "Druck über die ganze Fusssohle, Knie nicht nach aussen fallen lassen.",
    ],
    haeufigeFehler: ["Hohlkreuz oben", "Zu hoch heben", "Knie fallen auseinander"],
    sicherheit: "Bei Krämpfen in der Oberschenkelrückseite Füsse näher zum Gesäss.",
    muskelgruppen: ["gesaess", "hamstrings", "unterer_ruecken"],
    animation: anim(
      pose(RUECKENLAGE, {
        KN1: [116, 98], F1: [124, 122], Z1: [132, 122],
        KN2: [114, 98], F2: [122, 122], Z2: [130, 122],
      }),
      pose(RUECKENLAGE, {
        H: [96, 98], KN1: [118, 92], F1: [124, 122], Z1: [132, 122],
        KN2: [116, 92], F2: [122, 122], Z2: [130, 122],
      }),
      [{ von: [96, 110], bis: [96, 98] }]
    ),
  },
  {
    id: "dead_bug",
    name: "Dead Bug",
    kategorie: "rumpf",
    dosis: { saetze: 2, wdhVon: 8, wdhBis: 10, proSeite: true },
    dauerMinCa: 2,
    startposition: "Rückenlage, Hüfte und Knie 90°, Arme senkrecht nach oben, unterer Rücken flach am Boden.",
    bewegungsablauf: "Ausatmen, ein Bein langsam strecken und absenken, gleichzeitig den gegenüberliegenden Arm über den Kopf führen. Zurück, Seite wechseln.",
    endposition: "Bein knapp über dem Boden gestreckt, Arm hinter dem Kopf, Rücken bleibt flach.",
    technik: [
      "Der untere Rücken darf nicht vom Boden abheben — sonst Bewegung kleiner.",
      "Langsam, mit der Ausatmung bewegen.",
    ],
    haeufigeFehler: ["Hohlkreuz beim Absenken", "Luft anhalten", "Bein zu tief"],
    sicherheit: "Rumpfkontrolle statt Wiederholungszahl. Bei Rückenschmerz Bewegungsumfang halbieren.",
    muskelgruppen: ["bauch", "seitlicher_rumpf"],
    animation: anim(
      pose(RUECKENLAGE, {
        KN1: [96, 90], F1: [116, 90], Z1: [118, 84],
        KN2: [94, 92], F2: [114, 92], Z2: [116, 86],
        E1: [54, 92], HA1: [54, 72], E2: [56, 94], HA2: [56, 74],
      }),
      pose(RUECKENLAGE, {
        KN1: [116, 100], F1: [136, 108], Z1: [142, 104],
        KN2: [94, 92], F2: [114, 92], Z2: [116, 86],
        E1: [54, 92], HA1: [54, 72], E2: [38, 100], HA2: [22, 106],
      }),
      [
        { von: [118, 90], bis: [136, 106] },
        { von: [52, 78], bis: [28, 102] },
      ]
    ),
  },
  {
    id: "bird_dog",
    name: "Bird Dog",
    kategorie: "rumpf",
    dosis: { saetze: 2, wdhVon: 8, wdhBis: 10, proSeite: true },
    dauerMinCa: 2,
    startposition: "Vierfüsslerstand, Hände unter den Schultern, Knie unter der Hüfte, Rücken neutral.",
    bewegungsablauf: "Gegenüberliegenden Arm und Bein gleichzeitig ausstrecken, bis sie eine Linie mit dem Rumpf bilden. 2 Sekunden halten, kontrolliert zurück.",
    endposition: "Arm und Bein waagrecht, Becken bleibt waagrecht, Blick zum Boden.",
    technik: [
      "Becken nicht zur Seite drehen — ein Glas Wasser auf dem Rücken dürfte nicht kippen.",
      "Bein nur bis Hüfthöhe, nicht höher (Hohlkreuz).",
    ],
    haeufigeFehler: ["Becken rotiert", "Bein zu hoch", "Kopf in den Nacken"],
    sicherheit: "Unkritisch. Bei Handgelenkschmerz auf die Fäuste stützen.",
    muskelgruppen: ["bauch", "unterer_ruecken", "gesaess"],
    animation: anim(
      VIERFUESSLER,
      pose(VIERFUESSLER, {
        E2: [38, 70], HA2: [14, 66],
        KN2: [146, 80], F2: [174, 80], Z2: [180, 86],
      }),
      [
        { von: [60, 94], bis: [24, 70] },
        { von: [124, 116], bis: [168, 84] },
      ]
    ),
  },
  {
    id: "pallof_press",
    name: "Pallof Press (Anti-Rotation)",
    kategorie: "rumpf",
    dosis: { saetze: 2, wdhVon: 8, wdhBis: 10, proSeite: true },
    dauerMinCa: 2,
    startposition: "Seitlich zum Band-Anker stehen, Band mit beiden Händen vor der Brust, Füsse hüftbreit, Knie leicht gebeugt.",
    bewegungsablauf: "Arme langsam nach vorne strecken, der Rumpf hält gegen den Zug und bleibt gerade. 2 Sekunden halten, zurück zur Brust.",
    endposition: "Arme gestreckt vor der Brustmitte, Schultern und Becken zeigen unverändert nach vorne.",
    technik: [
      "Der Rumpf dreht sich keinen Millimeter mit — das ist die Übung.",
      "Schultern tief, Hände auf Brusthöhe.",
    ],
    haeufigeFehler: ["Oberkörper dreht zum Anker", "Hohlkreuz", "Zu starkes Band"],
    sicherheit: "Band so wählen, dass 10 saubere Wiederholungen möglich sind.",
    muskelgruppen: ["seitlicher_rumpf", "bauch"],
    equipment: "Gummiband mit Anker",
    animation: anim(
      pose(STAND, { E1: [94, 62], HA1: [110, 58], E2: [92, 64], HA2: [108, 60] }),
      pose(STAND, { E1: [120, 58], HA1: [138, 56], E2: [118, 60], HA2: [136, 58] }),
      [{ von: [112, 50], bis: [136, 50] }],
      [{ art: "boden" }, { art: "band", von: [8, 56], zu: "HA1" }]
    ),
  },
  {
    id: "seitstuetz",
    name: "Seitstütz (Side Plank)",
    kategorie: "rumpf",
    dosis: { saetze: 2, dauerS: 25, proSeite: true },
    dauerMinCa: 2,
    startposition: "Seitlage auf dem Unterarm, Ellbogen unter der Schulter, Beine gestreckt übereinander.",
    bewegungsablauf: "Hüfte anheben, bis Kopf, Hüfte und Füsse eine Linie bilden. Halten, dann kontrolliert senken.",
    endposition: "Gerade Linie, Hüfte oben, Schulter stabil über dem Ellbogen.",
    technik: [
      "Hüfte nach oben und leicht nach vorne schieben — nicht nach hinten absinken.",
      "Schulter aktiv wegdrücken, nicht in den Ellbogen hängen.",
    ],
    haeufigeFehler: ["Hüfte sinkt ab", "Oberkörper dreht nach vorne", "Schulter nach oben gezogen"],
    sicherheit: "Bei Schulterschmerz auf die Knie gehen (kurze Variante).",
    muskelgruppen: ["seitlicher_rumpf", "bauch", "schultern"],
    animation: anim(
      {
        K: [50, 83], N: [56, 90], S: [62, 96], H: [100, 112],
        KN1: [122, 118], F1: [144, 122], Z1: [150, 118],
        KN2: [122, 116], F2: [144, 120], Z2: [150, 116],
        E1: [62, 122], HA1: [82, 122], E2: [84, 92], HA2: [96, 104],
      },
      {
        K: [50, 83], N: [56, 90], S: [62, 96], H: [100, 100],
        KN1: [122, 110], F1: [144, 122], Z1: [150, 118],
        KN2: [122, 108], F2: [144, 120], Z2: [150, 116],
        E1: [62, 122], HA1: [82, 122], E2: [84, 92], HA2: [96, 96],
      },
      [{ von: [100, 114], bis: [100, 100] }],
      [{ art: "boden" }],
      1200,
      1200
    ),
  },
  {
    id: "hueftbeuger_kniend",
    name: "Hüftbeuger aktiv mobilisieren (halbkniend)",
    kategorie: "mobility",
    dosis: { saetze: 2, wdhVon: 8, wdhBis: 10, proSeite: true },
    dauerMinCa: 2,
    startposition: "Halbkniend, hinteres Knie am Boden (Matte), vorderer Fuss flach, Oberkörper aufrecht, Gesäss angespannt.",
    bewegungsablauf: "Becken leicht nach vorne schieben, bis vorne an der Hüfte des hinteren Beins eine sanfte Dehnung spürbar ist. 2 Sekunden halten, zurück. Rhythmisch wiederholen.",
    endposition: "Hüfte des hinteren Beins gestreckt, Oberkörper aufrecht, kein Hohlkreuz.",
    technik: [
      "Gesäss des hinteren Beins anspannen — das schützt den unteren Rücken.",
      "Nur so weit, wie der Oberkörper aufrecht bleibt.",
    ],
    haeufigeFehler: ["Hohlkreuz statt Hüftstreckung", "Oberkörper kippt nach vorne", "Zu lange in der Endstellung hängen"],
    sicherheit: "Aktiv und rhythmisch, kein passives Hängen in der Endstellung (Überbeweglichkeit).",
    muskelgruppen: ["adduktoren", "gesaess"],
    equipment: "Matte oder Kissen",
    animation: anim(
      {
        K: [92, 36], N: [92, 44], S: [92, 52], H: [92, 86],
        KN1: [120, 96], F1: [120, 122], Z1: [130, 122],
        KN2: [90, 122], F2: [64, 122], Z2: [58, 118],
        E1: [104, 68], HA1: [118, 88], E2: [102, 70], HA2: [116, 90],
      },
      {
        K: [102, 36], N: [102, 44], S: [102, 52], H: [104, 86],
        KN1: [128, 96], F1: [120, 122], Z1: [130, 122],
        KN2: [90, 122], F2: [64, 122], Z2: [58, 118],
        E1: [112, 68], HA1: [126, 88], E2: [110, 70], HA2: [124, 90],
      },
      [{ von: [92, 86], bis: [106, 86] }]
    ),
  },
  {
    id: "plank",
    name: "Unterarmstütz (Plank)",
    kategorie: "rumpf",
    dosis: { saetze: 2, dauerS: 30 },
    dauerMinCa: 2,
    startposition: "Auf Unterarmen und Knien, Ellbogen unter den Schultern, Blick zum Boden.",
    bewegungsablauf: "Knie anheben, Körper in eine gerade Linie bringen. Bauch und Gesäss angespannt halten, ruhig atmen.",
    endposition: "Gerade Linie Kopf–Ferse, Becken leicht eingerollt, Schultern weg von den Ohren.",
    technik: [
      "Lieber 20 Sekunden sauber als 60 Sekunden im Hohlkreuz.",
      "Unterarme aktiv in den Boden drücken, Schulterblätter breit.",
    ],
    haeufigeFehler: ["Hüfte sinkt ab", "Gesäss zu hoch", "Kopf hängt"],
    sicherheit: "Bei Schmerzen im unteren Rücken sofort auf die Knie.",
    muskelgruppen: ["bauch", "seitlicher_rumpf", "schultern"],
    animation: anim(
      {
        K: [46, 86], N: [54, 90], S: [62, 94], H: [110, 98],
        KN1: [120, 122], F1: [146, 122], Z1: [154, 120],
        KN2: [122, 122], F2: [148, 122], Z2: [156, 120],
        E1: [62, 122], HA1: [84, 122], E2: [64, 122], HA2: [86, 122],
      },
      {
        K: [46, 86], N: [54, 90], S: [62, 94], H: [104, 104],
        KN1: [128, 112], F1: [148, 116], Z1: [152, 122],
        KN2: [130, 112], F2: [150, 116], Z2: [154, 122],
        E1: [62, 122], HA1: [84, 122], E2: [64, 122], HA2: [86, 122],
      },
      [{ von: [120, 118], bis: [128, 110] }],
      [{ art: "boden" }],
      1200,
      1400
    ),
  },
];

const BEINE: Uebung[] = [
  {
    id: "beinpresse",
    name: "Beinpresse",
    kategorie: "beine",
    dosis: { saetze: 3, wdhVon: 8, wdhBis: 12 },
    dauerMinCa: 6,
    startposition: "Rücken und Becken fest am Polster, Füsse hüftbreit mittig auf der Platte, Knie etwa 90°.",
    bewegungsablauf: "Platte kontrolliert wegdrücken, Beine fast strecken (nicht durchdrücken). Langsam zurück, bis die Knie wieder 90° erreichen.",
    endposition: "Beine fast gestreckt, Knie weich, Gesäss bleibt am Polster.",
    technik: [
      "Druck gleichmässig über Ferse und Fussballen — nicht nur Zehen.",
      "Knie folgen der Richtung der Füsse, nicht nach innen.",
      "2–3 Wiederholungen in Reserve lassen.",
    ],
    haeufigeFehler: ["Knie durchdrücken", "Becken rollt vom Polster", "Zu tief für die Hüfte"],
    sicherheit: "Konservativ starten; Gewicht erst erhöhen, wenn 3×12 sauber möglich.",
    muskelgruppen: ["quadrizeps", "gesaess", "hamstrings"],
    muskeln: { haupt: ["quadrizeps", "gesaess"], neben: ["hamstrings"] },
    equipment: "Beinpresse",
  },
  {
    id: "leg_curl",
    name: "Leg Curl (Beinbeuger)",
    kategorie: "beine",
    dosis: { saetze: 3, wdhVon: 10, wdhBis: 12 },
    dauerMinCa: 5,
    startposition: "Polster knapp oberhalb der Fersen, Knie auf Höhe der Drehachse, Hüfte fest am Polster.",
    bewegungsablauf: "Fersen zum Gesäss ziehen, oben kurz halten, langsam in 2–3 Sekunden zurück.",
    endposition: "Knie gebeugt, Hüfte unverändert, Oberkörper ruhig.",
    technik: ["Langsam zurücklassen — die Oberschenkelrückseite stabilisiert das Knie beim Laufen.", "Hüfte nicht abheben."],
    haeufigeFehler: ["Mit Schwung ziehen", "Gewicht fallen lassen", "Hüfte hebt ab"],
    sicherheit: "Bei Ziehen in der Kniekehle leichter.",
    muskelgruppen: ["hamstrings"],
    muskeln: { haupt: ["hamstrings"], neben: [] },
    equipment: "Leg-Curl-Maschine",
  },
  {
    id: "leg_extension",
    name: "Leg Extension (Beinstrecker)",
    kategorie: "beine",
    dosis: { saetze: 2, wdhVon: 10, wdhBis: 15 },
    dauerMinCa: 4,
    startposition: "Knie an der Drehachse, Polster am unteren Schienbein, Rücken angelehnt.",
    bewegungsablauf: "Beine kontrolliert strecken, oben 1 Sekunde halten, langsam senken ohne das Gewicht abzusetzen.",
    endposition: "Knie gestreckt, Fussspitzen angezogen, Oberkörper ruhig.",
    technik: ["Leichtes Gewicht, saubere Streckung — stabilisiert die Kniescheibe.", "Nicht ruckartig in die Streckung."],
    haeufigeFehler: ["Zu schwer, Schwung aus der Hüfte", "Knie überstrecken mit Schwung"],
    sicherheit: "Bei Schmerz hinter der Kniescheibe Bewegungsumfang oben begrenzen.",
    muskelgruppen: ["quadrizeps"],
    muskeln: { haupt: ["quadrizeps"], neben: [] },
    equipment: "Leg-Extension-Maschine",
  },
  {
    id: "wadenheben",
    name: "Wadenheben (Maschine oder Stufe)",
    kategorie: "beine",
    dosis: { saetze: 2, wdhVon: 12, wdhBis: 15 },
    dauerMinCa: 4,
    startposition: "Vorfüsse auf der Kante, Fersen frei, Beine gestreckt, Rumpf aufrecht.",
    bewegungsablauf: "Auf die Fussballen hochdrücken, oben kurz halten, Fersen langsam unter die Kante senken.",
    endposition: "Ferse unter Kantenhöhe, Wade gedehnt, Knöchel stabil.",
    technik: ["Druck über den Grosszehenballen, Knöchel nicht nach aussen kippen.", "Vollständiger Bewegungsumfang, langsam senken."],
    haeufigeFehler: ["Knöchel knickt ein", "Wippen mit Schwung", "Knie gebeugt"],
    sicherheit: "Achillessehne: Dehnung angenehm, nie stechend.",
    muskelgruppen: ["waden"],
    muskeln: { haupt: ["waden"], neben: [] },
    equipment: "Wadenmaschine oder Stufe",
  },
];

/**
 * Bestehende Übungen von Joël — ohne Dosis, nie vom Generator verändert.
 * Gewohnte Arbeitssätze und aktuelle Routine aus Joëls Fragebogen
 * (14.12.2026); sie dienen nur der Body-Map, im Plan steht weiter „wie gewohnt".
 */
const BESTEHEND: Uebung[] = (
  [
    // id, Name, Haupt, Neben, Gerät, gewohnte Arbeitssätze, abgesetzt
    ["brustpresse", "Brustpresse", ["brust"], ["trizeps", "schultern"], "Brustpresse-Maschine", 2],
    ["obere_brust_multipresse", "Obere Brust an der Multipresse", ["brust", "schultern"], ["trizeps"], "Multipresse", 2],
    ["schulterpresse_maschine", "Schulterpresse an der Maschine", ["schultern"], ["trizeps"], "Schulterpresse", 3],
    ["preacher_curls", "Preacher Curls", ["bizeps"], ["unterarme"], "Preacher-Bank", 2],
    ["hammercurls", "Hammercurls", ["bizeps", "unterarme"], [], "Kurzhanteln", 2],
    ["bizepscurl_einarmig_kabel", "Einarmige Bizepscurls am Kabelturm", ["bizeps"], ["unterarme"], "Kabelturm", 2],
    ["lower_back_extension", "Lower Back Extension (Eigengewicht)", ["unterer_ruecken"], ["gesaess", "hamstrings"], "Rückenstrecker-Bank", 2],
    ["reverse_fly_maschine", "Reverse Fly an der Maschine", ["hintere_schulter", "ruecken_mitte"], ["nacken_trapez"], "Reverse-Fly-Maschine", 2, true],
    ["klimmzuege_band", "Unterstützte Klimmzüge mit Gummiband", ["oberer_ruecken_lat", "bizeps"], ["unterarme", "ruecken_mitte"], "Klimmzugstange, Gummiband", 2, true],
    ["latzug_kabel", "Latzug am Kabelturm", ["oberer_ruecken_lat"], ["bizeps", "ruecken_mitte", "hintere_schulter"], "Kabelturm", 2],
    ["rudern_eng", "Rudern, enger Griff", ["oberer_ruecken_lat", "ruecken_mitte"], ["bizeps", "hintere_schulter", "nacken_trapez"], "Rudermaschine oder Kabel", 2],
    ["rudern_breit", "Rudern, breiter Griff", ["ruecken_mitte", "hintere_schulter"], ["oberer_ruecken_lat", "bizeps", "nacken_trapez"], "Rudermaschine oder Kabel", 2],
    ["trizeps_overhead_kabel", "Trizeps Overhead am Kabelturm", ["trizeps"], [], "Kabelturm", 2],
    ["trizeps_pushdown_kabel", "Trizeps Pushdown am Kabelturm", ["trizeps"], [], "Kabelturm", 3],
  ] as [string, string, MuskelId[], MuskelId[], string, number, boolean?][]
).map(([id, name, haupt, neben, equipment, gewohnteSaetze, abgesetzt]) => ({
  id,
  name,
  kategorie: "bestehend" as const,
  dauerMinCa: 6,
  startposition: "Wie gewohnt.",
  bewegungsablauf: "Bestehende Übung aus Joëls Routine — Reihenfolge, Gewichte, Sätze und Wiederholungen bleiben unverändert.",
  endposition: "Wie gewohnt.",
  technik: ["Gewohnte Ausführung beibehalten.", "Letzte Wiederholung sauber, nicht bis zum Versagen."],
  haeufigeFehler: [],
  sicherheit: "Bei neuen Gelenkschmerzen Gewicht reduzieren und im Tagebuch notieren.",
  muskelgruppen: [...haupt, ...neben],
  muskeln: { haupt, neben },
  gewohnteSaetze,
  ...(abgesetzt ? { abgesetzt: true } : {}),
  equipment,
}));

export const UEBUNGEN: Uebung[] = [...MOBILITY, ...BEINE, ...BESTEHEND];

const INDEX: Record<string, Uebung> = Object.fromEntries(UEBUNGEN.map((u) => [u.id, u]));

export function uebung(id: string): Uebung | undefined {
  return INDEX[id];
}

/**
 * Mobility-Block Dienstag: Fuss, Sprunggelenk, Schienbein, Balance + Dead Bug.
 * Die Reihenfolge ist die Priorität: Bei 10 Minuten kommen nur die ersten
 * fünf zum Zug. Dead Bug gehört zur Rumpf-Vorgabe und muss von Anfang an
 * dabei sein; einbeiniges Wadenheben kommt erst mit mehr Zeit dazu (die
 * Waden sind am Montag im Beinmodul bereits abgedeckt).
 */
export const MOBILITY_FUSS: string[] = [
  "kurzer_fuss",
  "tibialis_raise",
  "sprunggelenk_wand",
  "einbeinstand",
  "dead_bug",
  "wadenheben_einbeinig",
  "zehen_greifen",
];

/** Mobility-Block Freitag: Hüfte, Rumpf, Kontrolle */
export const MOBILITY_HUEFTE: string[] = [
  "glute_bridge",
  "clamshell",
  "bird_dog",
  "pallof_press",
  "seitstuetz",
  "hueftbeuger_kniend",
  "plank",
];

/** Beinmodul Montag (Ergänzung zum bestehenden Oberkörpertraining) */
export const BEINMODUL: string[] = ["beinpresse", "leg_curl", "leg_extension", "wadenheben"];

/** Bestehendes Montagstraining — unverändert übernehmen */
export const BESTEHEND_MONTAG: string[] = [
  "brustpresse",
  "obere_brust_multipresse",
  "schulterpresse_maschine",
  "preacher_curls",
  "hammercurls",
  "bizepscurl_einarmig_kabel",
];

/** Bestehendes Donnerstagstraining — unverändert übernehmen */
export const BESTEHEND_DONNERSTAG: string[] = [
  "latzug_kabel",
  "rudern_eng",
  "rudern_breit",
  "trizeps_overhead_kabel",
  "trizeps_pushdown_kabel",
  "lower_back_extension",
];

/** Übung aus der Bibliothek in eine Einheits-Übung übersetzen */
export function alsKraftUebung(id: string, patch: Partial<Dosis> = {}): KraftUebung {
  const u = INDEX[id];
  if (!u) throw new Error(`Unbekannte Übung: ${id}`);
  const d = { ...(u.dosis ?? { saetze: 1 }), ...patch };
  const notizTeile: string[] = [];
  if (d.proSeite) notizTeile.push("pro Seite");
  if (u.kategorie === "bestehend") notizTeile.push("wie gewohnt");
  return {
    name: u.name,
    uebungId: u.id,
    saetze: u.kategorie === "bestehend" ? 0 : d.saetze,
    wdh: d.wdh,
    wdhVon: d.wdhVon,
    wdhBis: d.wdhBis,
    dauerS: d.dauerS,
    bestehend: u.kategorie === "bestehend",
    notiz: notizTeile.length ? notizTeile.join(" · ") : undefined,
  };
}

/** Kurzform der Dosis für Listen („3 × 8–12", „2 × 30 s/Seite") */
export function dosisText(u: Pick<KraftUebung, "saetze" | "wdh" | "wdhVon" | "wdhBis" | "dauerS" | "notiz" | "bestehend">): string {
  if (u.bestehend) return "wie gewohnt";
  const seite = u.notiz?.includes("pro Seite") ? "/Seite" : "";
  if (u.dauerS) return `${u.saetze} × ${u.dauerS} s${seite}`;
  if (u.wdhVon && u.wdhBis) return `${u.saetze} × ${u.wdhVon}–${u.wdhBis}${seite}`;
  if (u.wdh) return `${u.saetze} × ${u.wdh}${seite}`;
  return `${u.saetze} Sätze`;
}
