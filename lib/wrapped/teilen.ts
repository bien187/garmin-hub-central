/**
 * Garmin Wrapped — Teilen als Bild, lokal im Browser.
 *
 * Kein Server, kein öffentlicher Link: Das Bild entsteht per Canvas auf dem
 * Gerät und geht über das Teilen-Menü des Systems (oder als Download) genau
 * dorthin, wo der Nutzer es selbst hinschickt. Inhalte wählt der Nutzer aus;
 * Karten mit Gesundheitsdaten (`privat`) sind nie wählbar und werden hier
 * zusätzlich herausgefiltert.
 */
import type { KapitelId, StoryKarte, TeilHighlight } from "@/lib/engine/wrapped/story";

export const TEIL_BEREICHE = ["zahlen", "sport", "rekorde", "konstanz", "persona"] as const;
export type TeilBereich = (typeof TEIL_BEREICHE)[number];

export const TEIL_BEREICH_NAME: Record<TeilBereich, string> = {
  zahlen: "Jahr in Zahlen",
  sport: "Meine Sportart",
  rekorde: "Rekorde",
  konstanz: "Konstanz",
  persona: "Garmin-Persona",
};

const BEREICH_KAPITEL: Record<TeilBereich, KapitelId> = {
  zahlen: "zahlen",
  sport: "sport",
  rekorde: "rekorde",
  konstanz: "konstanz",
  persona: "persona",
};
const MAX_JE_BEREICH: Record<TeilBereich, number> = { zahlen: 4, sport: 1, rekorde: 3, konstanz: 1, persona: 1 };

export type TeilAuswahl = Record<TeilBereich, boolean>;

/** Welche Bereiche haben überhaupt teilbare Inhalte? */
export function verfuegbareBereiche(karten: readonly StoryKarte[]): TeilBereich[] {
  return TEIL_BEREICHE.filter((b) => karten.some((k) => !k.privat && k.teilen && k.kapitel === BEREICH_KAPITEL[b]));
}

/** Zeilen für das Teilbild — nur gewählte Bereiche, nie private Karten */
export function teilZeilen(karten: readonly StoryKarte[], auswahl: Partial<TeilAuswahl>): TeilHighlight[] {
  const out: TeilHighlight[] = [];
  for (const b of TEIL_BEREICHE) {
    if (!auswahl[b]) continue;
    const passend = karten.filter((k) => !k.privat && k.kapitel !== "gesundheit" && k.teilen && k.kapitel === BEREICH_KAPITEL[b]);
    for (const k of passend.slice(0, MAX_JE_BEREICH[b])) out.push(k.teilen as TeilHighlight);
  }
  return out.slice(0, 8);
}

/** Highlight einer einzelnen Karte (Teilen-Knopf auf der Karte); privat → null */
export function karteTeilbar(k: StoryKarte): TeilHighlight | null {
  return k.privat || k.kapitel === "gesundheit" ? null : k.teilen;
}

/* ------------------------------------------------------------------ */
/* Canvas (nur im Browser)                                             */
/* ------------------------------------------------------------------ */

const BREITE = 1080;
const HOEHE = 1920;

function schriftFamilie(): string {
  try {
    return getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  } catch {
    return "system-ui, sans-serif";
  }
}

function umbrechen(ctx: CanvasRenderingContext2D, text: string, maxBreite: number): string[] {
  const woerter = text.split(" ");
  const zeilen: string[] = [];
  let zeile = "";
  for (const w of woerter) {
    const probe = zeile ? `${zeile} ${w}` : w;
    if (ctx.measureText(probe).width > maxBreite && zeile) {
      zeilen.push(zeile);
      zeile = w;
    } else zeile = probe;
  }
  if (zeile) zeilen.push(zeile);
  return zeilen;
}

/** Story-Format 1080 × 1920 im Wrapped-Stil (Farben aus dem Designsystem) */
export async function zeichneTeilbild(o: { jahr: number; titel: string; zeilen: TeilHighlight[]; vorlaeufig: boolean }): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = BREITE;
  canvas.height = HOEHE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  await document.fonts?.ready.catch(() => {});
  const schrift = schriftFamilie();

  ctx.fillStyle = "#10151e";
  ctx.fillRect(0, 0, BREITE, HOEHE);
  const leuchten = (x: number, y: number, r: number, farbe: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, farbe);
    g.addColorStop(1, "rgba(16,21,30,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, BREITE, HOEHE);
  };
  leuchten(180, 260, 760, "rgba(164,185,154,0.38)");
  leuchten(980, 1180, 820, "rgba(214,154,114,0.30)");
  leuchten(260, 1800, 700, "rgba(143,166,193,0.28)");

  ctx.fillStyle = "rgba(240,242,244,0.72)";
  ctx.font = `500 34px ${schrift}`;
  ctx.fillText("GARMIN WRAPPED", 90, 170);
  ctx.fillStyle = "#f0f2f4";
  ctx.font = `600 180px ${schrift}`;
  ctx.fillText(String(o.jahr), 82, 360);
  ctx.font = `500 50px ${schrift}`;
  let y = 450;
  for (const z of umbrechen(ctx, o.titel, BREITE - 180)) {
    ctx.fillText(z, 90, y);
    y += 62;
  }
  y += 70;

  const verfuegbar = HOEHE - 230 - y;
  const hoehe = Math.min(200, verfuegbar / Math.max(1, o.zeilen.length));
  for (const z of o.zeilen) {
    ctx.strokeStyle = "rgba(240,242,244,0.14)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(90, y);
    ctx.lineTo(BREITE - 90, y);
    ctx.stroke();
    ctx.fillStyle = "rgba(240,242,244,0.68)";
    ctx.font = `400 ${Math.round(hoehe * 0.2)}px ${schrift}`;
    ctx.fillText(z.titel, 90, y + hoehe * 0.3);
    ctx.fillStyle = "#f0f2f4";
    ctx.font = `600 ${Math.round(hoehe * 0.4)}px ${schrift}`;
    ctx.fillText(z.wert, 90, y + hoehe * 0.72);
    if (z.zusatz) {
      ctx.fillStyle = "rgba(240,242,244,0.55)";
      ctx.font = `400 ${Math.round(hoehe * 0.17)}px ${schrift}`;
      ctx.textAlign = "right";
      ctx.fillText(z.zusatz, BREITE - 90, y + hoehe * 0.72);
      ctx.textAlign = "left";
    }
    y += hoehe;
  }

  ctx.fillStyle = "rgba(240,242,244,0.5)";
  ctx.font = `400 30px ${schrift}`;
  ctx.fillText(o.vorlaeufig ? "Garmin Hub · vorläufiger Jahresrückblick" : "Garmin Hub · Jahresrückblick", 90, HOEHE - 110);

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
}

/** Über das System-Teilen-Menü teilen, sonst herunterladen. Rückgabe: was passiert ist */
export async function teileBild(blob: Blob, dateiname: string): Promise<"geteilt" | "heruntergeladen" | "abgebrochen"> {
  const datei = new File([blob], dateiname, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [datei] })) {
    try {
      await nav.share({ files: [datei], title: "Garmin Wrapped" });
      return "geteilt";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "abgebrochen";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = dateiname;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "heruntergeladen";
}
