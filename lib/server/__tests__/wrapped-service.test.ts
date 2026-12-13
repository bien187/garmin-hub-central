/**
 * Garmin Wrapped gegen echtes Postgres (PGlite, in-memory) mit den echten
 * Migrationen: Öffnungsstatus, Cache/Idempotenz, Korrekturen, Löschungen,
 * Laufbestzeiten, Dashboard-Kachel, Vergleichsschnittstelle.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { and, eq } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import { athlet } from "@/config/athlet";
import { migrationsplan } from "@/scripts/db/migrationsplan.mjs";
import { fuehreAus } from "@/scripts/db/schema-werkzeug.mjs";
import {
  ladeKachel,
  ladeKachelSicher,
  ladeStatus,
  ladeWrapped,
  markiereGeoeffnet,
  setzeFreigabe,
  type WrappedDb,
} from "@/lib/server/wrapped-service";
import { exportFuerPartner, ladeVergleich, partnerUrls, schluesselGueltig } from "@/lib/server/wrapped-vergleich";
import { VERGLEICH_FELDER, type VergleichExport } from "@/lib/engine/wrapped/vergleich";

const drizzleOrdner = path.resolve(__dirname, "../../../drizzle");
const ohneAerob = { aerob: async () => null };

let pg: PGlite;
let db: WrappedDb;

async function neueDb() {
  pg = new PGlite();
  for (const f of migrationsplan(false) as string[]) await fuehreAus(pg, path.join(drizzleOrdner, f));
  db = drizzle(pg, { schema }) as unknown as WrappedDb;
}

let id = 1000;
function aktivitaet(start: string, p: Partial<typeof schema.activities.$inferInsert> = {}) {
  return {
    id: id++,
    typ: "running",
    name: null,
    startZeit: new Date(start),
    dauerS: 3600,
    distanzM: 10_000,
    hmAuf: 100,
    syncedAt: new Date("2026-12-01T00:00:00Z"),
    ...p,
  } satisfies typeof schema.activities.$inferInsert;
}

/** n Läufe, alle 3 Tage ab dem 5. Januar */
async function laeufe(n: number, p: Partial<typeof schema.activities.$inferInsert> = {}) {
  const zeilen = Array.from({ length: n }, (_, i) => aktivitaet(new Date(Date.UTC(2026, 0, 5 + i * 3, 7)).toISOString(), p));
  await db.insert(schema.activities).values(zeilen);
  return zeilen;
}

const zeilenAnzahl = async () => (await db.select().from(schema.wrappedJahre)).length;

beforeEach(async () => {
  await neueDb();
}, 60_000);

describe("Öffnungsstatus", () => {
  it("erster Klick speichert, erneutes Ansehen ändert nichts", async () => {
    expect((await ladeStatus(2026, db)).geoeffnetAm).toBeNull();
    expect(await markiereGeoeffnet(2026, db)).toBe(true);
    const erst = (await ladeStatus(2026, db)).geoeffnetAm;
    expect(erst).not.toBeNull();
    await new Promise((r) => setTimeout(r, 5));
    expect(await markiereGeoeffnet(2026, db)).toBe(false);
    expect((await ladeStatus(2026, db)).geoeffnetAm).toBe(erst);
  });

  it("pro Kalenderjahr getrennt", async () => {
    await markiereGeoeffnet(2025, db);
    expect((await ladeStatus(2025, db)).geoeffnetAm).not.toBeNull();
    expect((await ladeStatus(2026, db)).geoeffnetAm).toBeNull();
  });

  it("pro Athlet getrennt: der Status eines anderen Athleten zählt nie", async () => {
    await db.insert(schema.wrappedStatus).values({ athletId: "jemand-anderes", jahr: 2026 });
    expect((await ladeStatus(2026, db)).geoeffnetAm).toBeNull();
    expect(await markiereGeoeffnet(2026, db)).toBe(true);
  });

  it("bleibt nach Logout und auf anderen Geräten erhalten (liegt in der Datenbank, nicht in der Sitzung)", async () => {
    await markiereGeoeffnet(2026, db);
    const neueVerbindung = drizzle(pg, { schema }) as unknown as WrappedDb;
    expect((await ladeStatus(2026, neueVerbindung)).geoeffnetAm).not.toBeNull();
  });

  it("Freigabe setzen und zurückziehen", async () => {
    await setzeFreigabe(2026, true, db);
    expect((await ladeStatus(2026, db)).vergleichFreigegebenAm).not.toBeNull();
    await setzeFreigabe(2026, false, db);
    expect((await ladeStatus(2026, db)).vergleichFreigegebenAm).toBeNull();
  });
});

describe("Berechnung und Cache", () => {
  it("zu wenige Aktivitäten → kein Wrapped", async () => {
    await laeufe(3);
    expect(await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob })).toBeNull();
  });

  it("idempotent: zweiter Aufruf nutzt den Cache, keine doppelten Zeilen", async () => {
    await laeufe(20);
    const a = await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob });
    expect(a?.neuBerechnet).toBe(true);
    expect(a?.daten.zahlen.aktivitaeten).toBe(20);
    const b = await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob });
    expect(b?.neuBerechnet).toBe(false);
    expect(b?.daten).toEqual(a?.daten);
    await ladeWrapped(2026, { db, heute: "2026-12-11", erzwingen: true, ...ohneAerob });
    expect(await zeilenAnzahl()).toBe(1);
  });

  it("neue, korrigierte und gelöschte Aktivitäten aktualisieren das Wrapped", async () => {
    const zeilen = await laeufe(20);
    await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob });

    await db.insert(schema.activities).values(aktivitaet("2026-11-20T07:00:00Z"));
    expect((await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob }))?.daten.zahlen.aktivitaeten).toBe(21);

    // Korrektur in Garmin Connect: der Sync schreibt Distanz und synced_at neu
    await db
      .update(schema.activities)
      .set({ distanzM: 30_000, syncedAt: new Date("2026-12-10T00:00:00Z") })
      .where(eq(schema.activities.id, zeilen[0].id));
    const korr = await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob });
    expect(korr?.neuBerechnet).toBe(true);
    expect(korr?.daten.zahlen.distanzM).toBe(21 * 10_000 + 20_000);

    // Soft-Delete im Hub
    await db.update(schema.activities).set({ deletedAt: new Date() }).where(eq(schema.activities.id, zeilen[1].id));
    expect((await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob }))?.daten.zahlen.aktivitaeten).toBe(20);
    expect(await zeilenAnzahl()).toBe(1);
  });

  it("fällt das Jahr unter die Mindestzahl, verschwindet auch der Cache", async () => {
    const zeilen = await laeufe(6);
    await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob });
    await db.update(schema.activities).set({ deletedAt: new Date() }).where(eq(schema.activities.id, zeilen[0].id));
    await db.update(schema.activities).set({ deletedAt: new Date() }).where(eq(schema.activities.id, zeilen[1].id));
    expect(await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob })).toBeNull();
    expect(await zeilenAnzahl()).toBe(0);
  });

  it("neuer Tag im laufenden Jahr: neu berechnet, Export und sein Stand bleiben gleich", async () => {
    await laeufe(20);
    const a = (await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob }))!;
    const b = (await ladeWrapped(2026, { db, heute: "2026-12-12", ...ohneAerob }))!;
    expect(b.neuBerechnet).toBe(true);
    expect(b.exportHash).toBe(a.exportHash);
    expect(b.vergleichExport?.stand).toBe(a.vergleichExport?.stand);
  });

  it("Gesundheit liegt getrennt; der gespeicherte Export enthält nur die Whitelist", async () => {
    await laeufe(20);
    await db.insert(schema.dailyHealth).values(
      Array.from({ length: 30 }, (_, i) => ({ datum: `2026-03-${String(i + 1).padStart(2, "0")}`, ruhepuls: 50, hrvLetzteNacht: 70, schlafScore: 80, schlafDauerS: 27_000 }))
    );
    const w = (await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob }))!;
    expect(w.gesundheit?.ruhepuls?.mittel).toBe(50);
    expect(Object.keys(w.vergleichExport!).sort()).toEqual([...VERGLEICH_FELDER].sort());
    expect(JSON.stringify(w.vergleichExport)).not.toMatch(/ruhepuls|hrv|schlaf|stress|battery|readiness/i);
  });

  it("Laufbestzeiten aus der Zeitreihe, inkrementell gepuffert", async () => {
    const zeilen = await laeufe(6);
    // 10 km in 50 min, gleichmässig; erster Kilometer in 4:00
    const zeit = Array.from({ length: 101 }, (_, i) => (i <= 10 ? i * 24 : 240 + (i - 10) * 30.6));
    const dist = Array.from({ length: 101 }, (_, i) => i * 100);
    await db.insert(schema.activityStreams).values({ activityId: zeilen[0].id, zeitS: zeit, distanzM: dist });
    const w = (await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob }))!;
    expect(w.daten.rekorde.find((r) => r.id === "schnellster1km")).toMatchObject({ wert: 240, aktivitaetId: zeilen[0].id });
    expect(w.daten.hinweise.bestzeitenUnvollstaendig).toBe(false);
    const [cache] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "wrapped_bestzeiten"));
    expect(Object.keys((cache.value as { laeufe: object }).laeufe)).toHaveLength(6);
  });
});

describe("Dashboard-Kachel", () => {
  it("erst ab 5 Aktivitäten im Saisonjahr; Status und Sportarten ohne Berechnung", async () => {
    await laeufe(4);
    expect(await ladeKachel({ db, heute: "2026-12-11" })).toBeNull();
    await db.insert(schema.activities).values(aktivitaet("2026-06-01T07:00:00Z", { typ: "strength_training", distanzM: null }));
    const k = (await ladeKachel({ db, heute: "2026-12-11" }))!;
    expect(k).toMatchObject({ jahr: 2026, vorlaeufig: true, geoeffnet: false, sportarten: ["lauf", "kraft"] });
    await markiereGeoeffnet(2026, db);
    expect((await ladeKachel({ db, heute: "2026-12-11" }))?.geoeffnet).toBe(true);
    // Januar 2027: weiterhin das (abgeschlossene) Wrapped 2026, Status bleibt
    expect(await ladeKachel({ db, heute: "2027-01-03" })).toMatchObject({ jahr: 2026, vorlaeufig: false, geoeffnet: true });
    // November 2026: Wrapped 2025 — ohne Daten keine Kachel
    expect(await ladeKachel({ db, heute: "2026-11-30" })).toBeNull();
  });

  it("Jahreswechsel nach Zürcher Zeit: Silvesterlauf um 23:30 zählt zum alten Jahr", async () => {
    await laeufe(4);
    await db.insert(schema.activities).values(aktivitaet("2026-12-31T22:30:00Z")); // 23:30 in Zürich
    expect((await ladeKachel({ db, heute: "2027-01-02" }))?.jahr).toBe(2026);
  });
});

describe("Kachel hält das Dashboard nie auf", () => {
  const kachel = { jahr: 2026, vorlaeufig: true, geoeffnet: false, sportarten: ["lauf" as const] };

  it("liefert die Kachel, wenn sie rechtzeitig da ist", async () => {
    expect(await ladeKachelSicher({ laden: async () => kachel })).toEqual(kachel);
  });

  it("Fehler: keine Kachel, nur die Meldung im Log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await ladeKachelSicher({ laden: async () => { throw new Error("relation fehlt"); } })).toBeNull();
    expect(log).toHaveBeenCalledWith("Wrapped-Kachel nicht geladen:", "relation fehlt");
    log.mockRestore();
  });

  it("hängt das Laden, gibt es nach der Frist keine Kachel statt eines Timeouts", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const start = Date.now();
    expect(await ladeKachelSicher({ fristMs: 50, laden: () => new Promise(() => {}) })).toBeNull();
    expect(Date.now() - start).toBeLessThan(1000);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

describe("Vergleichsschnittstelle", () => {
  const SCHLUESSEL = "x".repeat(40);
  const env = { WRAPPED_VERGLEICH_SCHLUESSEL: SCHLUESSEL, WRAPPED_PARTNER: "https://partner.example", NODE_ENV: "test" } as unknown as NodeJS.ProcessEnv;
  const fremd = (p: Partial<VergleichExport> = {}): VergleichExport => ({
    schema: 1,
    athletId: "partner",
    anzeigename: "Partner",
    jahr: 2026,
    vorlaeufig: true,
    stand: "2026-12-10T06:00:00.000Z",
    aktivitaeten: 50,
    dauerS: 200_000,
    hoehenmeter: 3000,
    aktiveTage: 50,
    aktiveWochen: 30,
    wochenImZeitraum: 50,
    sportarten: [{ sport: "lauf", aktivitaeten: 50, dauerS: 200_000, distanzM: 500_000 }],
    topSport: "lauf",
    vielfalt: 1,
    serieWochen: 8,
    rekorde: [],
    neueBestwerte: 0,
    entwicklung: { vo2maxDelta: null, aerobProzent: null },
    persona: null,
    ...p,
  });

  it("Partner-URLs: nur https (localhost nur ausserhalb der Produktion), ohne Zugangsdaten", () => {
    expect(partnerUrls({ WRAPPED_PARTNER: "https://a.example/pfad, http://b.example ,https://u:p@c.example,http://localhost:3001", NODE_ENV: "development" } as unknown as NodeJS.ProcessEnv)).toEqual([
      "https://a.example",
      "http://localhost:3001",
    ]);
    expect(partnerUrls({ WRAPPED_PARTNER: "http://localhost:3001", NODE_ENV: "production" } as unknown as NodeJS.ProcessEnv)).toEqual([]);
  });

  it("Schlüssel: zu kurz gilt als nicht eingerichtet, Vergleich zeitkonstant", () => {
    expect(schluesselGueltig(`Bearer ${SCHLUESSEL}`, env)).toBe(true);
    expect(schluesselGueltig(`Bearer ${SCHLUESSEL}y`, env)).toBe(false);
    expect(schluesselGueltig(null, env)).toBe(false);
    expect(schluesselGueltig("Bearer kurz", { WRAPPED_VERGLEICH_SCHLUESSEL: "kurz" } as unknown as NodeJS.ProcessEnv)).toBe(false);
  });

  it("ohne eigene Freigabe wird nichts abgerufen", async () => {
    await laeufe(20);
    const w = (await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob }))!;
    const f = vi.fn();
    const v = await ladeVergleich(2026, w.vergleichExport, false, { db, env, fetch: f as unknown as typeof fetch });
    expect(f).not.toHaveBeenCalled();
    expect(v).toMatchObject({ konfiguriert: true, freigegeben: false, ranglisten: [] });
    expect((await ladeVergleich(2026, w.vergleichExport, true, { db, env: {} as NodeJS.ProcessEnv })).konfiguriert).toBe(false);
  });

  it("holt freigegebene Exporte, verwirft fremde Felder, puffert mit ETag und löscht bei zurückgezogener Freigabe", async () => {
    await laeufe(20);
    const w = (await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob }))!;
    const antwort = { ...fremd(), schlaf: { mittel: 7.5 }, ruhepuls: 48, token: "geheim" };
    const f = vi.fn(async (_url: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>).authorization).toBe(`Bearer ${SCHLUESSEL}`);
      return new Response(JSON.stringify(antwort), { status: 200 });
    });
    const jetzt = Date.parse("2026-12-11T10:00:00Z");
    const v = await ladeVergleich(2026, w.vergleichExport, true, { db, env, fetch: f as unknown as typeof fetch, jetzt });
    expect(f).toHaveBeenCalledWith("https://partner.example/api/wrapped/export?jahr=2026", expect.anything());
    expect(v.partner).toEqual([{ name: "Partner", status: "ok" }]);
    expect(v.ranglisten.find((r) => r.id === "dauer")?.eintraege).toHaveLength(2);
    const [puffer] = await db.select().from(schema.wrappedVergleich);
    expect(JSON.stringify(puffer.daten)).not.toMatch(/schlaf|ruhepuls|token|geheim/);

    // innerhalb von 15 Minuten: kein neuer Abruf
    await ladeVergleich(2026, w.vergleichExport, true, { db, env, fetch: f as unknown as typeof fetch, jetzt: jetzt + 60_000 });
    expect(f).toHaveBeenCalledTimes(1);

    // später: Abruf mit If-None-Match, 304 → Puffer gilt weiter
    const f304 = vi.fn(async (_url: string, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>)["if-none-match"]).toBe(`"${puffer.exportHash}"`);
      return new Response(null, { status: 304 });
    });
    const v304 = await ladeVergleich(2026, w.vergleichExport, true, { db, env, fetch: f304 as unknown as typeof fetch, jetzt: jetzt + 20 * 60_000 });
    expect(v304.partner[0].status).toBe("ok");

    // Partner zieht die Freigabe zurück → Puffer weg, keine Daten mehr
    const f403 = vi.fn(async () => new Response(null, { status: 403 }));
    const v403 = await ladeVergleich(2026, w.vergleichExport, true, { db, env, fetch: f403 as unknown as typeof fetch, jetzt: jetzt + 40 * 60_000 });
    expect(v403.partner).toEqual([{ name: "Partner", status: "nicht_freigegeben" }]);
    expect(v403.ranglisten).toEqual([]);
    expect(await db.select().from(schema.wrappedVergleich)).toHaveLength(0);
  });

  it("ungültige oder eigene Exporte werden nicht übernommen", async () => {
    await laeufe(20);
    const w = (await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob }))!;
    for (const kaputt of [{ ...fremd(), aktivitaeten: -5 }, fremd({ athletId: athlet.id }), fremd({ jahr: 2025 })]) {
      const f = vi.fn(async () => new Response(JSON.stringify(kaputt), { status: 200 }));
      const v = await ladeVergleich(2026, w.vergleichExport, true, { db, env, fetch: f as unknown as typeof fetch, jetzt: Date.now() + Math.random() * 1e9 });
      expect(v.partner[0].status).toBe("ungueltig");
    }
    expect(await db.select().from(schema.wrappedVergleich)).toHaveLength(0);
  });

  it("Export-Endpunkt: Schlüssel → Freigabe → nur Whitelist, ETag/304", async () => {
    await laeufe(20);
    await db.insert(schema.dailyHealth).values(Array.from({ length: 20 }, (_, i) => ({ datum: `2026-04-${String(i + 1).padStart(2, "0")}`, ruhepuls: 45 })));
    const deps = {
      env,
      freigabe: async (j: number) => (await ladeStatus(j, db)).vergleichFreigegebenAm != null,
      wrapped: (j: number) => ladeWrapped(j, { db, heute: "2026-12-11", ...ohneAerob }),
    };
    expect((await exportFuerPartner(2026, `Bearer ${SCHLUESSEL}`, null, { ...deps, env: {} as NodeJS.ProcessEnv })).status).toBe(404);
    expect((await exportFuerPartner(2026, "Bearer falsch", null, deps)).status).toBe(401);
    expect((await exportFuerPartner(2026, null, null, deps)).status).toBe(401);
    expect((await exportFuerPartner(2026, `Bearer ${SCHLUESSEL}`, null, deps)).status).toBe(403);
    await setzeFreigabe(2026, true, db);
    const ok = await exportFuerPartner(2026, `Bearer ${SCHLUESSEL}`, null, deps);
    expect(ok.status).toBe(200);
    if (ok.status !== 200) return;
    expect(Object.keys(ok.daten).sort()).toEqual([...VERGLEICH_FELDER].sort());
    expect(JSON.stringify(ok.daten)).not.toMatch(/ruhepuls|schlaf|hrv/i);
    expect((await exportFuerPartner(2026, `Bearer ${SCHLUESSEL}`, `"${ok.etag}"`, deps)).status).toBe(304);
    expect((await exportFuerPartner(2025, `Bearer ${SCHLUESSEL}`, null, deps)).status).toBe(403);
  });
});

describe("Isolation", () => {
  it("Status und Cache tragen die eigene Athleten-ID", async () => {
    await laeufe(20);
    await ladeWrapped(2026, { db, heute: "2026-12-11", ...ohneAerob });
    await markiereGeoeffnet(2026, db);
    const [w] = await db.select().from(schema.wrappedJahre);
    const [s] = await db.select().from(schema.wrappedStatus).where(and(eq(schema.wrappedStatus.jahr, 2026)));
    expect(w.athletId).toBe(athlet.id);
    expect(s.athletId).toBe(athlet.id);
  });
});
