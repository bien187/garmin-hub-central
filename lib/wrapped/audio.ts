/**
 * Garmin Wrapped — Musik und Soundeffekte, vollständig im Browser erzeugt
 * (Web Audio API). Keine Audiodateien, keine Lizenzen, keine Dienste: Die
 * Instrumentalspur entsteht zur Laufzeit aus Oszillatoren und Rauschen und
 * ist damit eigene, frei nutzbare Musik.
 *
 * Spannungsbogen (a-Moll, Am–F–C–G, 108 BPM):
 *  - intro: Flächen und leise Plucks, kein Beat (atmosphärisch)
 *  - zahlen: Four-on-the-floor, Offbeat-Hats, Bass in Achteln (motivierend)
 *  - hoehepunkt: Clap, 16tel-Hats und -Arpeggio, offener Filter (Rekorde)
 *  - vergleich: synkopierter Bass, 16tel-Hats (dynamisch)
 *  - finale: Flächen, Glockenmelodie, halbes Tempo im Beat (emotional)
 * Abschnittswechsel greifen auf der nächsten Taktgrenze.
 *
 * Browser-Regeln: Der AudioContext entsteht im Klick auf „Jetzt starten"
 * (synchron im Ereignis), sonst blockiert Safari. Ist Audio nicht verfügbar
 * oder blockiert, läuft der Player stumm weiter — `starten()` wirft nie.
 * Es gibt immer höchstens eine aktive Instanz; `stoppen()` beendet alles
 * sofort und gibt den AudioContext frei.
 */

export type MusikAbschnitt = "intro" | "zahlen" | "hoehepunkt" | "vergleich" | "finale";
export type Effekt = "whoosh" | "rekord" | "bestaetigung" | "finale";
export type AudioStatus = "aus" | "laeuft" | "pausiert" | "blockiert" | "nicht_unterstuetzt";

export interface AudioEinstellungen {
  /** Hintergrundmusik an */
  musik: boolean;
  /** Soundeffekte an */
  effekte: boolean;
  /** Gesamtlautstärke 0–1 */
  lautstaerke: number;
}

export const STANDARD_TON: AudioEinstellungen = { musik: true, effekte: true, lautstaerke: 0.7 };

/** Minimale Schnittstelle des AudioContext (für Tests ersetzbar) */
export type Kontext = Pick<
  AudioContext,
  | "currentTime"
  | "state"
  | "destination"
  | "sampleRate"
  | "createGain"
  | "createOscillator"
  | "createBiquadFilter"
  | "createBufferSource"
  | "createBuffer"
  | "resume"
  | "suspend"
  | "close"
>;

export type KontextFabrik = () => Kontext | null;

export const browserKontext: KontextFabrik = () => {
  if (typeof window === "undefined") return null;
  const K = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!K) return null;
  try {
    return new K({ latencyHint: "playback" });
  } catch {
    return null;
  }
};

const BPM = 108;
const SECHZEHNTEL = 60 / BPM / 4;
const VORLAUF_S = 0.25;
const TAKT_MS = 50;

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
/** Akkorde je Takt: Grundton (Bass) und Akkordtöne (Fläche) */
const AKKORDE = [
  { bass: 45, toene: [57, 60, 64] }, // Am
  { bass: 41, toene: [57, 60, 65] }, // F
  { bass: 48, toene: [55, 60, 64] }, // C
  { bass: 43, toene: [55, 59, 62] }, // G
];

interface Muster {
  kick: number[];
  clap: number[];
  hat: number[];
  bass: number[];
  arp: number[];
  flaeche: boolean;
  glocke: boolean;
  filter: number;
}

const MUSTER: Record<MusikAbschnitt, Muster> = {
  intro: { kick: [], clap: [], hat: [], bass: [], arp: [0, 6, 10], flaeche: true, glocke: false, filter: 900 },
  zahlen: { kick: [0, 4, 8, 12], clap: [], hat: [2, 6, 10, 14], bass: [0, 2, 4, 6, 8, 10, 12, 14], arp: [0, 3, 6, 10, 12], flaeche: true, glocke: false, filter: 1600 },
  hoehepunkt: {
    kick: [0, 4, 8, 12],
    clap: [4, 12],
    hat: [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15],
    bass: [0, 2, 4, 6, 8, 10, 12, 14],
    arp: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    flaeche: true,
    glocke: false,
    filter: 3200,
  },
  vergleich: { kick: [0, 4, 8, 12], clap: [12], hat: [2, 3, 6, 7, 10, 11, 14, 15], bass: [0, 3, 6, 8, 11, 14], arp: [0, 2, 4, 6, 8, 10, 12, 14], flaeche: true, glocke: false, filter: 2400 },
  finale: { kick: [0, 8], clap: [], hat: [4, 12], bass: [0, 8], arp: [], flaeche: true, glocke: true, filter: 1800 },
};

export class WrappedAudio {
  private static aktiv: WrappedAudio | null = null;

  /** die laufende Instanz (höchstens eine) */
  static get aktiveInstanz(): WrappedAudio | null {
    return WrappedAudio.aktiv;
  }

  private ctx: Kontext | null = null;
  private master: GainNode | null = null;
  private musikBus: GainNode | null = null;
  private effektBus: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private rauschen: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private naechsterSchritt = 0;
  private schrittNr = 0;
  private abschnitt: MusikAbschnitt = "intro";
  private gewuenscht: MusikAbschnitt = "intro";
  private einst: AudioEinstellungen = STANDARD_TON;
  status: AudioStatus = "aus";

  constructor(private readonly fabrik: KontextFabrik = browserKontext) {}

  /**
   * Im Klick-Ereignis aufrufen. Erzeugt den AudioContext synchron und
   * startet die Musik. Rückgabe: läuft Audio? (false = stumm, Player läuft weiter)
   */
  starten(einstellungen: AudioEinstellungen = STANDARD_TON, abschnitt: MusikAbschnitt = "intro"): Promise<boolean> {
    if (WrappedAudio.aktiv && WrappedAudio.aktiv !== this) WrappedAudio.aktiv.stoppen();
    if (this.ctx) return Promise.resolve(this.status === "laeuft");
    this.einst = einstellungen;
    this.abschnitt = this.gewuenscht = abschnitt;
    let ctx: Kontext | null = null;
    try {
      ctx = this.fabrik();
    } catch {
      ctx = null;
    }
    if (!ctx) {
      this.status = "nicht_unterstuetzt";
      return Promise.resolve(false);
    }
    WrappedAudio.aktiv = this;
    this.ctx = ctx;
    try {
      this.aufbauen(ctx);
    } catch {
      this.stoppen();
      this.status = "nicht_unterstuetzt";
      return Promise.resolve(false);
    }
    // resume() synchron im Ereignis anstossen (iOS), das Ergebnis kommt später
    let fortsetzen: Promise<void>;
    try {
      fortsetzen = ctx.state === "running" ? Promise.resolve() : ctx.resume();
    } catch (e) {
      fortsetzen = Promise.reject(e);
    }
    return fortsetzen.then(
      () => {
        if (this.ctx !== ctx) return false; // inzwischen gestoppt
        if (ctx.state === "suspended") {
          // Autoplay-Regel: trotz resume() nicht freigegeben → stumm weiter
          this.status = "blockiert";
          this.freigeben();
          return false;
        }
        this.status = "laeuft";
        this.naechsterSchritt = ctx.currentTime + 0.08;
        this.timer = setInterval(() => this.planen(), TAKT_MS);
        this.planen();
        return true;
      },
      () => {
        if (this.ctx === ctx) {
          this.status = "blockiert";
          this.freigeben();
        }
        return false;
      }
    );
  }

  private aufbauen(ctx: Kontext) {
    this.master = ctx.createGain();
    this.musikBus = ctx.createGain();
    this.effektBus = ctx.createGain();
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = MUSTER[this.abschnitt].filter;
    this.musikBus.connect(this.filter);
    this.filter.connect(this.master);
    this.effektBus.connect(this.master);
    this.master.connect(ctx.destination);
    // 1 s weisses Rauschen für Hats, Clap und Whoosh
    const laenge = Math.floor(ctx.sampleRate);
    this.rauschen = ctx.createBuffer(1, laenge, ctx.sampleRate);
    const daten = this.rauschen.getChannelData(0);
    let saat = 12345;
    for (let i = 0; i < laenge; i++) {
      saat = (saat * 1103515245 + 12345) & 0x7fffffff; // deterministisch
      daten[i] = (saat / 0x7fffffff) * 2 - 1;
    }
    this.pegel(true);
  }

  /** Lautstärken setzen (sanft) */
  private pegel(sofort = false) {
    if (!this.ctx || !this.master || !this.musikBus || !this.effektBus) return;
    const t = this.ctx.currentTime;
    const setze = (g: GainNode, wert: number) => {
      if (sofort) g.gain.value = wert;
      else g.gain.setTargetAtTime(wert, t, 0.08);
    };
    setze(this.master, Math.max(0, Math.min(1, this.einst.lautstaerke)) * 0.9);
    setze(this.musikBus, this.einst.musik ? 0.55 : 0);
    setze(this.effektBus, this.einst.effekte ? 0.8 : 0);
  }

  einstellungen(e: AudioEinstellungen) {
    this.einst = e;
    this.pegel();
  }

  setAbschnitt(a: MusikAbschnitt) {
    this.gewuenscht = a;
  }

  get aktuellerAbschnitt(): MusikAbschnitt {
    return this.abschnitt;
  }

  pausieren() {
    if (this.ctx && this.status === "laeuft") {
      this.status = "pausiert";
      this.ctx.suspend().catch(() => {});
    }
  }

  fortsetzen() {
    if (this.ctx && this.status === "pausiert") {
      this.status = "laeuft";
      this.ctx.resume().catch(() => {});
      this.naechsterSchritt = Math.max(this.naechsterSchritt, this.ctx.currentTime + 0.05);
    }
  }

  /** Sofort alles beenden und freigeben (idempotent) */
  stoppen() {
    this.freigeben();
    this.status = "aus";
  }

  private freigeben() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const ctx = this.ctx;
    this.ctx = null;
    this.master = this.musikBus = this.effektBus = this.filter = null;
    if (WrappedAudio.aktiv === this) WrappedAudio.aktiv = null;
    if (ctx) {
      try {
        ctx.close().catch(() => {});
      } catch {
        /* bereits geschlossen */
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* Sequenzer                                                        */
  /* ---------------------------------------------------------------- */

  private planen() {
    const ctx = this.ctx;
    if (!ctx || this.status !== "laeuft") return;
    while (this.naechsterSchritt < ctx.currentTime + VORLAUF_S) {
      const schritt = this.schrittNr % 16;
      if (schritt === 0 && this.gewuenscht !== this.abschnitt) {
        this.abschnitt = this.gewuenscht;
        this.filter?.frequency.setTargetAtTime(MUSTER[this.abschnitt].filter, this.naechsterSchritt, 0.4);
      }
      this.spieleSchritt(schritt, Math.floor(this.schrittNr / 16) % AKKORDE.length, this.naechsterSchritt);
      this.naechsterSchritt += SECHZEHNTEL;
      this.schrittNr++;
    }
  }

  private spieleSchritt(schritt: number, takt: number, t: number) {
    const m = MUSTER[this.abschnitt];
    const akkord = AKKORDE[takt];
    const bus = this.musikBus;
    if (!bus) return;
    if (schritt === 0 && m.flaeche) {
      for (const n of akkord.toene) {
        for (const verstimmung of [-6, 6]) {
          this.ton(midi(n), t, SECHZEHNTEL * 16, { form: "sawtooth", pegel: 0.035, attack: 0.5, release: 0.6, cent: verstimmung }, bus);
        }
      }
    }
    if (m.glocke && (schritt === 0 || schritt === 6 || schritt === 10)) {
      const n = akkord.toene[[0, 6, 10].indexOf(schritt)] + 24;
      this.glocke(midi(n), t, 0.12, bus);
    }
    if (m.kick.includes(schritt)) this.kick(t, bus);
    if (m.clap.includes(schritt)) this.geraeusch(t, { typ: "bandpass", frequenz: 1500, pegel: 0.32, dauer: 0.18 }, bus);
    if (m.hat.includes(schritt)) this.geraeusch(t, { typ: "highpass", frequenz: 7500, pegel: schritt % 2 ? 0.05 : 0.08, dauer: 0.05 }, bus);
    if (m.bass.includes(schritt)) this.ton(midi(akkord.bass), t, SECHZEHNTEL * 1.6, { form: "triangle", pegel: 0.32, attack: 0.005, release: 0.08, filter: 600 }, bus);
    if (m.arp.includes(schritt)) {
      const n = akkord.toene[schritt % akkord.toene.length] + 12;
      this.ton(midi(n), t, SECHZEHNTEL * 0.9, { form: "square", pegel: 0.045, attack: 0.004, release: 0.12, filter: 2600 }, bus);
    }
  }

  /* ---------------------------------------------------------------- */
  /* Klangbausteine                                                   */
  /* ---------------------------------------------------------------- */

  private ton(
    frequenz: number,
    t: number,
    dauer: number,
    o: { form: OscillatorType; pegel: number; attack: number; release: number; cent?: number; filter?: number },
    ziel: AudioNode
  ) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = o.form;
    osc.frequency.value = frequenz;
    if (o.cent) osc.detune.value = o.cent;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.pegel, t + o.attack);
    g.gain.setValueAtTime(o.pegel, t + Math.max(o.attack, dauer - o.release));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dauer + o.release);
    let kette: AudioNode = osc;
    if (o.filter) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.filter;
      osc.connect(f);
      kette = f;
    }
    kette.connect(g);
    g.connect(ziel);
    osc.start(t);
    osc.stop(t + dauer + o.release + 0.05);
  }

  private glocke(frequenz: number, t: number, pegel: number, ziel: AudioNode) {
    for (const [faktor, anteil] of [
      [1, 1],
      [2, 0.4],
      [3.01, 0.18],
    ] as const) {
      this.ton(frequenz * faktor, t, 0.05, { form: "sine", pegel: pegel * anteil, attack: 0.004, release: 1.4 }, ziel);
    }
  }

  private kick(t: number, ziel: AudioNode) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.85, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    osc.connect(g);
    g.connect(ziel);
    osc.start(t);
    osc.stop(t + 0.35);
  }

  private geraeusch(t: number, o: { typ: BiquadFilterType; frequenz: number; pegel: number; dauer: number; bisFrequenz?: number }, ziel: AudioNode) {
    const ctx = this.ctx;
    if (!ctx || !this.rauschen) return;
    const quelle = ctx.createBufferSource();
    quelle.buffer = this.rauschen;
    const f = ctx.createBiquadFilter();
    f.type = o.typ;
    f.frequency.setValueAtTime(o.frequenz, t);
    if (o.bisFrequenz) f.frequency.exponentialRampToValueAtTime(o.bisFrequenz, t + o.dauer);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.pegel, t + Math.min(0.01, o.dauer / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dauer);
    quelle.connect(f);
    f.connect(g);
    g.connect(ziel);
    quelle.start(t, Math.random() * 0.5);
    quelle.stop(t + o.dauer + 0.02);
  }

  /** Soundeffekt (sparsam: Kapitelwechsel, Rekorde, Bestätigung, Finale) */
  effekt(name: Effekt) {
    const ctx = this.ctx;
    const bus = this.effektBus;
    if (!ctx || !bus || this.status !== "laeuft" || !this.einst.effekte) return;
    const t = ctx.currentTime + 0.01;
    switch (name) {
      case "whoosh":
        this.geraeusch(t, { typ: "bandpass", frequenz: 300, bisFrequenz: 3200, pegel: 0.22, dauer: 0.38 }, bus);
        break;
      case "rekord":
        [69, 73, 76, 81].forEach((n, i) => this.glocke(midi(n + 12), t + i * 0.07, 0.16, bus));
        this.geraeusch(t + 0.25, { typ: "highpass", frequenz: 6000, pegel: 0.05, dauer: 0.6 }, bus);
        break;
      case "bestaetigung":
        this.ton(midi(76), t, 0.06, { form: "sine", pegel: 0.18, attack: 0.004, release: 0.12 }, bus);
        this.ton(midi(81), t + 0.08, 0.08, { form: "sine", pegel: 0.18, attack: 0.004, release: 0.2 }, bus);
        break;
      case "finale":
        [57, 64, 69, 73, 76].forEach((n, i) => this.glocke(midi(n + 12), t + i * 0.09, 0.14, bus));
        break;
    }
  }
}
