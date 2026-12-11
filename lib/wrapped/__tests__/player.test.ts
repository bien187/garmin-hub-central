import { afterEach, describe, expect, it, vi } from "vitest";
import {
  klassifiziereGeste,
  playerReducer,
  schritt,
  segmentFortschritt,
  startZustand,
  tastenAktion,
  type PlayerZustand,
} from "@/lib/wrapped/player";
import { STANDARD_TON, WrappedAudio, type Kontext } from "@/lib/wrapped/audio";
import { leseTon } from "@/lib/wrapped/einstellungen";
import { karteTeilbar, teilZeilen, verfuegbareBereiche } from "@/lib/wrapped/teilen";
import type { StoryKarte } from "@/lib/engine/wrapped/story";

const DAUER = 5000;

describe("Story-Player: Navigation", () => {
  it("weiter und zurück, Grenzen am Anfang und Ende", () => {
    let z = startZustand(3);
    z = playerReducer(z, { typ: "zurueck" });
    expect(z.index).toBe(0);
    z = playerReducer(z, { typ: "weiter" });
    z = playerReducer(z, { typ: "weiter" });
    expect(z.index).toBe(2);
    z = playerReducer(z, { typ: "weiter" });
    expect(z).toMatchObject({ index: 2, beendet: true });
    z = playerReducer(z, { typ: "zurueck" });
    expect(z).toMatchObject({ index: 1, beendet: false, vergangenMs: 0 });
  });

  it("zurück zeigt die vorherige Karte wieder von vorn", () => {
    let z: PlayerZustand = { ...startZustand(4), index: 2, vergangenMs: 3000 };
    z = playerReducer(z, { typ: "zurueck" });
    expect(z).toMatchObject({ index: 1, vergangenMs: 0 });
  });

  it("manuelle Navigation behält eine bewusste Pause", () => {
    let z = playerReducer(startZustand(3), { typ: "pause" });
    z = playerReducer(z, { typ: "weiter" });
    expect(z).toMatchObject({ index: 1, pausiert: true });
    expect(playerReducer(z, { typ: "umschalten" }).pausiert).toBe(false);
  });

  it("„Nochmal ansehen“ beginnt beim Intro und spielt wieder", () => {
    const z = playerReducer({ ...startZustand(5), index: 4, beendet: true, pausiert: true }, { typ: "neustart" });
    expect(z).toEqual(startZustand(5));
  });

  it("wächst die Story (Vergleich freigegeben), bleibt der Index gültig", () => {
    const z = playerReducer({ ...startZustand(8), index: 7 }, { typ: "anzahl", anzahl: 5 });
    expect(z.index).toBe(4);
  });
});

describe("Story-Player: Auto-Play und Pause", () => {
  it("läuft weiter, bis die Dauer erreicht ist, dann nächste Karte", () => {
    let z = startZustand(3);
    z = schritt(z, 1000, DAUER, false);
    z = schritt(z, 1000, DAUER, false);
    expect(z).toMatchObject({ index: 0, vergangenMs: 2000 });
    z = schritt(z, 1000, DAUER, false);
    z = schritt(z, 1000, DAUER, false);
    z = schritt(z, 1000, DAUER, false);
    expect(z).toMatchObject({ index: 1, vergangenMs: 0 });
  });

  it("pausiert oder angehalten (Halten, verborgener Tab, Dialog) bleibt die Zeit stehen", () => {
    const z = { ...startZustand(3), vergangenMs: 1200 };
    expect(schritt(playerReducer(z, { typ: "pause" }), 800, DAUER, false).vergangenMs).toBe(1200);
    expect(schritt(z, 800, DAUER, true).vergangenMs).toBe(1200);
    expect(schritt(playerReducer(playerReducer(z, { typ: "pause" }), { typ: "fortsetzen" }), 800, DAUER, false).vergangenMs).toBe(2000);
  });

  it("auf der letzten Karte endet der Player (kein Loop, kein Schliessen)", () => {
    let z: PlayerZustand = { ...startZustand(2), index: 1, vergangenMs: 4900 };
    z = schritt(z, 500, DAUER, false);
    expect(z).toMatchObject({ index: 1, beendet: true, vergangenMs: DAUER });
    expect(schritt(z, 500, DAUER, false)).toBe(z);
  });

  it("ein grosser Zeitsprung überspringt höchstens eine Karte", () => {
    const z = schritt(startZustand(5), 60_000, DAUER, false);
    expect(z.index).toBe(0);
    expect(z.vergangenMs).toBe(1000);
  });
});

describe("Story-Player: Fortschrittsanzeige", () => {
  it("frühere Segmente voll, aktuelles anteilig, spätere leer", () => {
    const z: PlayerZustand = { ...startZustand(4), index: 2, vergangenMs: 2500 };
    expect([0, 1, 2, 3].map((i) => segmentFortschritt(i, z, DAUER))).toEqual([1, 1, 0.5, 0]);
  });

  it("nach manuellem Wechsel stimmt der Fortschritt sofort", () => {
    let z: PlayerZustand = { ...startZustand(4), index: 1, vergangenMs: 4000 };
    z = playerReducer(z, { typ: "weiter" });
    expect([0, 1, 2, 3].map((i) => segmentFortschritt(i, z, DAUER))).toEqual([1, 1, 0, 0]);
    z = playerReducer(z, { typ: "zurueck" });
    z = playerReducer(z, { typ: "zurueck" });
    expect([0, 1, 2, 3].map((i) => segmentFortschritt(i, z, DAUER))).toEqual([0, 0, 0, 0]);
  });

  it("Schlusskarte: Segment voll, sobald sie abgelaufen ist", () => {
    const z: PlayerZustand = { ...startZustand(2), index: 1, beendet: true, vergangenMs: 0 };
    expect(segmentFortschritt(1, z, DAUER)).toBe(1);
  });
});

describe("Story-Player: Gesten und Tastatur", () => {
  const g = (dx: number, dy: number, x = 300, dauerMs = 120) => klassifiziereGeste({ dx, dy, dauerMs, x, breite: 400 });

  it("Tippen: linke Hälfte zurück, rechte Hälfte weiter", () => {
    expect(g(0, 0, 100)).toBe("zurueck");
    expect(g(2, -3, 300)).toBe("weiter");
  });

  it("Wischen: links = weiter, rechts = zurück, runter = schliessen", () => {
    expect(g(-80, 10)).toBe("weiter");
    expect(g(90, -20)).toBe("zurueck");
    expect(g(10, 140)).toBe("schliessen");
  });

  it("Halten oder unklare Bewegung navigiert nicht", () => {
    expect(g(0, 0, 300, 600)).toBeNull();
    expect(g(30, 30)).toBeNull();
  });

  it("Tastatur", () => {
    expect(tastenAktion("ArrowRight")).toBe("weiter");
    expect(tastenAktion("ArrowLeft")).toBe("zurueck");
    expect(tastenAktion(" ")).toBe("umschalten");
    expect(tastenAktion("Escape")).toBe("schliessen");
    expect(tastenAktion("m")).toBe("ton");
    expect(tastenAktion("a")).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* Audio mit nachgebautem AudioContext                                 */
/* ------------------------------------------------------------------ */

function parameter() {
  return { value: 0, setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
}
function knoten() {
  return { connect: vi.fn(), disconnect: vi.fn() };
}
function falscherKontext(o: { resume?: () => Promise<void>; zustandNachResume?: AudioContextState } = {}) {
  const k = {
    currentTime: 0,
    state: "suspended" as AudioContextState,
    sampleRate: 8000,
    destination: knoten(),
    erzeugt: 0,
    geschlossen: false,
    createGain: () => ({ ...knoten(), gain: parameter() }),
    createOscillator: () => {
      k.erzeugt++;
      return { ...knoten(), type: "sine", frequency: parameter(), detune: parameter(), start: vi.fn(), stop: vi.fn() };
    },
    createBiquadFilter: () => ({ ...knoten(), type: "lowpass", frequency: parameter(), Q: parameter() }),
    createBufferSource: () => ({ ...knoten(), buffer: null, start: vi.fn(), stop: vi.fn() }),
    createBuffer: (_k: number, laenge: number) => ({ getChannelData: () => new Float32Array(laenge) }),
    resume: vi.fn(async () => {
      if (o.resume) await o.resume();
      k.state = o.zustandNachResume ?? "running";
    }),
    suspend: vi.fn(async () => {
      k.state = "suspended";
    }),
    close: vi.fn(async () => {
      k.geschlossen = true;
      k.state = "closed";
    }),
  };
  return k;
}
const fabrik = (k: ReturnType<typeof falscherKontext>) => () => k as unknown as Kontext;

describe("Audio", () => {
  afterEach(() => {
    WrappedAudio.aktiveInstanz?.stoppen();
    vi.useRealTimers();
  });

  it("startet im Klick, plant Musik und stoppt beim Schliessen sofort", async () => {
    vi.useFakeTimers();
    const k = falscherKontext();
    const a = new WrappedAudio(fabrik(k));
    expect(await a.starten(STANDARD_TON)).toBe(true);
    expect(a.status).toBe("laeuft");
    expect(k.erzeugt).toBeGreaterThan(0); // Flächen/Plucks geplant
    a.stoppen();
    expect(k.close).toHaveBeenCalledTimes(1);
    expect(a.status).toBe("aus");
    expect(WrappedAudio.aktiveInstanz).toBeNull();
    const vorher = k.erzeugt;
    k.currentTime = 10;
    vi.advanceTimersByTime(2000);
    expect(k.erzeugt).toBe(vorher); // Sequenzer läuft nicht weiter
  });

  it("erneutes Öffnen: nie zwei Instanzen gleichzeitig", async () => {
    const k1 = falscherKontext();
    const k2 = falscherKontext();
    const a = new WrappedAudio(fabrik(k1));
    await a.starten();
    const b = new WrappedAudio(fabrik(k2));
    await b.starten();
    expect(k1.close).toHaveBeenCalled();
    expect(WrappedAudio.aktiveInstanz).toBe(b);
    expect(await b.starten()).toBe(true); // zweiter Start derselben Instanz erzeugt keinen neuen Kontext
    expect(k2.close).not.toHaveBeenCalled();
  });

  it("ohne Audio-Unterstützung: stumm, ohne Fehler", async () => {
    const a = new WrappedAudio(() => null);
    expect(await a.starten()).toBe(false);
    expect(a.status).toBe("nicht_unterstuetzt");
    expect(() => a.effekt("whoosh")).not.toThrow();
    expect(() => a.stoppen()).not.toThrow();
  });

  it("vom Browser blockiert: stumm, Kontext freigegeben", async () => {
    const k = falscherKontext({ resume: () => Promise.reject(new Error("NotAllowedError")) });
    const a = new WrappedAudio(fabrik(k));
    expect(await a.starten()).toBe(false);
    expect(a.status).toBe("blockiert");
    expect(k.close).toHaveBeenCalled();
    const k2 = falscherKontext({ zustandNachResume: "suspended" });
    const b = new WrappedAudio(fabrik(k2));
    expect(await b.starten()).toBe(false);
    expect(b.status).toBe("blockiert");
  });

  it("Pause hält die Musik an, Fortsetzen nimmt sie wieder auf", async () => {
    const k = falscherKontext();
    const a = new WrappedAudio(fabrik(k));
    await a.starten();
    a.pausieren();
    expect(k.suspend).toHaveBeenCalled();
    expect(a.status).toBe("pausiert");
    a.fortsetzen();
    expect(a.status).toBe("laeuft");
  });

  it("Effekte nur, wenn eingeschaltet; Abschnitt wechselt auf der Taktgrenze", async () => {
    vi.useFakeTimers();
    const k = falscherKontext();
    const a = new WrappedAudio(fabrik(k));
    await a.starten({ musik: true, effekte: false, lautstaerke: 0.5 });
    const vorher = k.erzeugt;
    a.effekt("bestaetigung");
    expect(k.erzeugt).toBe(vorher);
    a.einstellungen({ musik: true, effekte: true, lautstaerke: 0.5 });
    a.effekt("bestaetigung");
    expect(k.erzeugt).toBe(vorher + 2);
    a.setAbschnitt("hoehepunkt");
    expect(a.aktuellerAbschnitt).toBe("intro");
    k.currentTime = 2.5; // > 1 Takt
    vi.advanceTimersByTime(100);
    expect(a.aktuellerAbschnitt).toBe("hoehepunkt");
  });
});

describe("Toneinstellungen", () => {
  it("prüft gespeicherte Werte und fällt auf den Standard zurück", () => {
    expect(leseTon(null)).toEqual(STANDARD_TON);
    expect(leseTon("kaputt")).toEqual(STANDARD_TON);
    expect(leseTon(JSON.stringify({ musik: false, effekte: true, lautstaerke: 3 }))).toEqual({ musik: false, effekte: true, lautstaerke: 1 });
    expect(leseTon(JSON.stringify({ musik: "ja" }))).toEqual(STANDARD_TON);
  });
});

describe("Teilen", () => {
  const karte = (p: Partial<StoryKarte>): StoryKarte =>
    ({ id: Math.random().toString(), kapitel: "zahlen", dauerMs: 4500, musik: "zahlen", effekt: null, privat: false, teilen: null, typ: "zahl", eyebrow: "", titel: "", wert: 1, format: "anzahl", text: null, ...p }) as StoryKarte;
  const karten = [
    karte({ kapitel: "zahlen", teilen: { titel: "Aktivitäten 2026", wert: "180", zusatz: null } }),
    karte({ kapitel: "sport", teilen: { titel: "Meine Sportart", wert: "Laufen", zusatz: null } }),
    karte({ kapitel: "gesundheit", privat: true, teilen: { titel: "Ruhepuls", wert: "48 bpm", zusatz: null } }),
    // auch eine falsch markierte Gesundheitskarte darf nie hinein
    karte({ kapitel: "gesundheit", privat: false, teilen: { titel: "Schlaf", wert: "7:30 h", zusatz: null } }),
    karte({ kapitel: "persona", teilen: { titel: "Persona", wert: "Allrounder", zusatz: null } }),
  ];

  it("nur gewählte Bereiche", () => {
    expect(teilZeilen(karten, { zahlen: true }).map((z) => z.titel)).toEqual(["Aktivitäten 2026"]);
    expect(teilZeilen(karten, {})).toEqual([]);
  });

  it("Gesundheitsdaten gelangen nie in ein Teilbild", () => {
    const alles = teilZeilen(karten, { zahlen: true, sport: true, rekorde: true, konstanz: true, persona: true });
    expect(JSON.stringify(alles)).not.toMatch(/Ruhepuls|Schlaf|bpm/);
    expect(karteTeilbar(karten[2])).toBeNull();
    expect(karteTeilbar(karten[3])).toBeNull();
    expect(verfuegbareBereiche(karten)).toEqual(["zahlen", "sport", "persona"]);
  });
});
