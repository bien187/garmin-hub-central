/**
 * Garmin Wrapped auf dem Dashboard: Platzierung und Sichtbarkeit der beiden
 * Kacheln (gerendert wie auf dem Server), Schutz der neuen Routen.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { DashboardAnsicht } from "@/components/dashboard/dashboard-ansicht";
import { WrappedArchiv, WrappedProvider, WrappedTeaser } from "@/components/wrapped/wrapped-bereich";
import type { DashboardDaten } from "@/lib/server/dashboard-service";
import type { WrappedKachel } from "@/lib/server/wrapped-service";
import { istOeffentlicherPfad } from "@/lib/oeffentliche-pfade";
import { PROFIL_DEFAULTS } from "@/lib/profile";
import { trainingsblock } from "@/lib/engine/block";
import { athlet, feature } from "@/config/athlet";

// Joëls Dashboard enthält Client-Komponenten mit useRouter (RS-Tagesempfehlung)
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, prefetch() {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const HEUTE = "2026-12-11";
const woche = { einheiten: 0, dauerS: 0, laeufe: 0, laufKm: 0, laufDauerS: 0, laufPaceSKm: null, avgHr: null };
const daten: DashboardDaten = {
  dbBereit: true,
  profil: PROFIL_DEFAULTS,
  heuteHealth: { trainingReadiness: null, bodyBatteryMax: null, hrvStatus: null, hrvLetzteNacht: null, schlafScore: null, ruhepuls: null },
  trainingsstart: null,
  fitness: [],
  tsbHeute: null,
  acwrHeute: null,
  muskelnHeute: {},
  letzteAktivitaeten: [],
  naechsteEinheit: null,
  block: trainingsblock(HEUTE),
  woche,
  vorwoche: woche,
  wochenTage: [],
  wochenFortschritt: { erledigt: 0, geplant: 0 },
  verlauf: [],
  allTime: { aktivitaeten: 0, distanzKm: 0, laufKm: 0, hm: 0, stunden: 0, kalorien: 0, laengsterLaufKm: 0, seit: null },
  aerobeLeistung: null,
  gewicht: null,
  epPrognose: null,
  gesundheitVerlauf: [],
};

const kachel = (geoeffnet: boolean): WrappedKachel => ({ jahr: 2026, vorlaeufig: true, geoeffnet, sportarten: ["lauf", "kraft"] });

function dashboard(k: WrappedKachel | null) {
  const ansicht = createElement(DashboardAnsicht, {
    d: daten,
    heute: HEUTE,
    schlafKachel: createElement("div", null, "SCHLAF-ABSCHNITT"),
    wrappedOben: k ? createElement(WrappedTeaser) : undefined,
    wrappedUnten: k ? createElement(WrappedArchiv) : undefined,
  });
  return renderToStaticMarkup(k ? createElement(WrappedProvider, { kachel: k, name: athlet.anzeigename } as Parameters<typeof WrappedProvider>[0], ansicht) : ansicht);
}

describe("Wrapped-Kacheln auf dem Dashboard", () => {
  it("ist für alle drei Athleten eingeschaltet", () => {
    expect(feature("wrapped")).toBe(true);
  });

  it("vor dem ersten Öffnen: grosse Kachel unter Readiness/Gesundheit, vor Schlaf und Aktivitäten", () => {
    const html = dashboard(kachel(false));
    const teaser = html.indexOf("Garmin Wrapped 2026");
    expect(teaser).toBeGreaterThan(-1);
    expect(html).toContain("Jetzt starten");
    expect(html).toContain("DEIN JAHRESRÜCKBLICK");
    expect(teaser).toBeGreaterThan(html.indexOf("Training Readiness und Body Battery"));
    expect(teaser).toBeGreaterThan(html.indexOf("Weitere Gesundheitswerte"));
    expect(teaser).toBeLessThan(html.indexOf("SCHLAF-ABSCHNITT"));
    expect(teaser).toBeLessThan(html.indexOf("Letzte Aktivitäten"));
    expect(html).not.toContain("nochmals ansehen");
  });

  it("nach dem ersten Öffnen: keine grosse Kachel mehr, schmale Archiv-Kachel ganz am Ende", () => {
    const html = dashboard(kachel(true));
    expect(html).not.toContain("Jetzt starten");
    expect(html).not.toContain("DEIN JAHRESRÜCKBLICK");
    const archiv = html.indexOf("Deinen Jahresrückblick nochmals ansehen");
    expect(archiv).toBeGreaterThan(-1);
    expect(archiv).toBeGreaterThan(html.indexOf("Gesamtbilanz"));
    expect(archiv).toBeGreaterThan(html.indexOf("SCHLAF-ABSCHNITT"));
    expect(html).toContain('id="wrapped-archiv"');
  });

  it("übriger Dashboard-Aufbau bleibt gleich (gleiche Abschnitte, gleiche Reihenfolge)", () => {
    const ohne = dashboard(null);
    const mit = dashboard(kachel(true));
    const reihenfolge = (h: string) => ["Training Readiness", "SCHLAF-ABSCHNITT", "Letzte Aktivitäten", "Gesamtbilanz"].map((m) => h.indexOf(m));
    const a = reihenfolge(ohne);
    const b = reihenfolge(mit);
    expect(a.every((x, i) => i === 0 || x > a[i - 1])).toBe(true);
    expect(b.every((x, i) => i === 0 || x > b[i - 1])).toBe(true);
  });

  it("ohne Wrapped-Daten (Demo, zu wenige Aktivitäten) erscheint nichts", () => {
    const html = dashboard(null);
    expect(html).not.toContain("Wrapped");
  });

  it("die Kachel verrät keine Statistiken (nur Sportarten als Symbole)", () => {
    const html = dashboard(kachel(false));
    const teaser = html.slice(html.indexOf("DEIN JAHRESRÜCKBLICK"), html.indexOf("Jetzt starten")).replace(/<[^>]*>/g, " ");
    expect(teaser).not.toMatch(/\d+\s*(km|h|Hm|Aktivitäten|Stunden)\b/);
    expect(teaser).toContain("Ein Jahr voller Bewegung.");
  });
});

describe("Wrapped-Routen und Middleware", () => {
  let middleware: (req: NextRequest) => Promise<Response>;
  beforeAll(async () => {
    process.env.SESSION_SECRET = "nur-fuer-tests";
    ({ middleware } = await import("@/middleware"));
  });
  const anfrage = (pfad: string, init: { method?: string } = {}) => new NextRequest(new URL(pfad, "https://hub.example"), init);

  it("Story, Status und Freigabe brauchen eine Sitzung", async () => {
    expect(istOeffentlicherPfad("/api/wrapped")).toBe(false);
    for (const p of ["/api/wrapped", "/api/wrapped?jahr=2026", "/api/wrapped/status", "/api/wrapped/freigabe"]) {
      expect((await middleware(anfrage(p))).status, p).toBe(401);
      expect((await middleware(anfrage(p, { method: "POST" }))).status, p).toBe(401);
    }
  });

  it("nur der Export ist ohne Sitzung erreichbar (eigene Schlüsselprüfung im Handler)", async () => {
    expect(istOeffentlicherPfad("/api/wrapped/export")).toBe(true);
    expect((await middleware(anfrage("/api/wrapped/export?jahr=2026"))).headers.get("x-middleware-next")).toBe("1");
    expect(istOeffentlicherPfad("/api/wrapped/exportieren")).toBe(false);
  });
});
