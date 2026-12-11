"use client";

/**
 * Garmin Wrapped — Vollbild-Story-Player als Overlay über dem Dashboard
 * (kein eigener Seitenpfad). Radix-Dialog liefert Fokusfalle, Esc und
 * Scroll-Sperre; die Ablauflogik steckt rein in lib/wrapped/player.ts.
 *
 * Bedienung: Tippen links/rechts, Wischen, Pfeile unten bzw. seitlich,
 * Tastatur (←/→, Leertaste, M, Esc), Gedrückthalten pausiert. Auto-Play nach
 * Kartendauer; angehalten bei Pause, Halten, verborgenem Tab, offenem Menü.
 * Die Story wird erst beim Öffnen geladen; bis dahin läuft das Intro.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ChevronLeft, ChevronRight, Pause, Play, Share2, Volume2, VolumeX, X } from "lucide-react";
import type { StoryKarte } from "@/lib/engine/wrapped/story";
import { WrappedAudio, type AudioEinstellungen } from "@/lib/wrapped/audio";
import { ladeTon, speichereTon } from "@/lib/wrapped/einstellungen";
import { GESTEN, klassifiziereGeste, playerReducer, schritt, startZustand, tastenAktion, type PlayerZustand } from "@/lib/wrapped/player";
import { karteTeilbar, teileBild, teilZeilen, verfuegbareBereiche, zeichneTeilbild, TEIL_BEREICH_NAME, type TeilBereich } from "@/lib/wrapped/teilen";
import { datumKurz } from "@/lib/engine/wrapped/format";
import { cn } from "@/lib/utils";
import { KAPITEL_FARBEN, Lichter } from "./elemente";
import { karteKurztext, StoryKarteAnsicht, type KartenAktionen } from "./karten";

interface Story {
  jahr: number;
  vorlaeufig: boolean;
  bis: string;
  karten: StoryKarte[];
}

const knopf =
  "inline-flex size-11 items-center justify-center rounded-full text-foreground/85 transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none";

export function StoryPlayer({ jahr, name, audio, onClose }: { jahr: number; name: string; audio: WrappedAudio; onClose: () => void }) {
  const [story, setStory] = useState<Story | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [freigabeLaeuft, setFreigabeLaeuft] = useState(false);
  const [menue, setMenue] = useState<"ton" | "teilen" | null>(null);
  const [ton, setTon] = useState<AudioEinstellungen>(() => ladeTon());
  const [, neuZeichnen] = useReducer((x: number) => x + 1, 0);

  // Ablaufzustand in einem Ref (Zeit läuft pro Frame, gerendert wird nur bei Kartenwechsel)
  const zRef = useRef<PlayerZustand>(startZustand(1));
  const gehalten = useRef(false);
  const verborgen = useRef(false);
  const fuellung = useRef<HTMLDivElement | null>(null);

  // Intro ohne Daten, bis die Story geladen ist
  const intro: StoryKarte = useMemo(
    () => ({ id: "intro-laden", kapitel: "intro", dauerMs: 5000, musik: "intro", effekt: null, privat: false, teilen: null, typ: "intro", jahr, vorlaeufig: false, name }),
    [jahr, name]
  );
  const karten = useMemo(() => story?.karten ?? [intro], [story, intro]);
  const z = zRef.current;
  const karte = karten[Math.min(z.index, karten.length - 1)];
  const farben = KAPITEL_FARBEN[karte.kapitel];

  const aktion = useCallback((a: Parameters<typeof playerReducer>[1]) => {
    zRef.current = playerReducer(zRef.current, a);
    neuZeichnen();
  }, []);

  /* ---- Story laden ---- */
  const lade = useCallback(async () => {
    setFehler(null);
    try {
      const res = await fetch(`/api/wrapped?jahr=${jahr}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.karten) throw new Error(json?.error ?? "Der Jahresrückblick konnte nicht geladen werden.");
      return json as Story;
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Der Jahresrückblick konnte nicht geladen werden.");
      return null;
    }
  }, [jahr]);

  useEffect(() => {
    let aktiv = true;
    lade().then((s) => {
      if (!aktiv || !s) return;
      setStory(s);
      zRef.current = { ...startZustand(s.karten.length), pausiert: zRef.current.pausiert };
      neuZeichnen();
    });
    return () => {
      aktiv = false;
    };
  }, [lade]);

  /* ---- Musikabschnitt und Effekte je Karte ---- */
  useEffect(() => {
    audio.setAbschnitt(karte.musik);
    if (karte.effekt && story) audio.effekt(karte.effekt);
  }, [audio, karte.id, karte.musik, karte.effekt, story]);

  /* ---- Pause wirkt auch auf die Musik ---- */
  const pausiert = z.pausiert;
  useEffect(() => {
    if (pausiert) audio.pausieren();
    else if (!verborgen.current) audio.fortsetzen();
  }, [audio, pausiert]);

  /* ---- verborgener Tab hält alles an ---- */
  useEffect(() => {
    const pruefe = () => {
      verborgen.current = document.visibilityState === "hidden";
      if (verborgen.current) audio.pausieren();
      else if (!zRef.current.pausiert) audio.fortsetzen();
    };
    document.addEventListener("visibilitychange", pruefe);
    return () => document.removeEventListener("visibilitychange", pruefe);
  }, [audio]);

  /* ---- Zeitschleife (requestAnimationFrame) ---- */
  const laedt = story == null;
  const angehalten = useRef(false);
  angehalten.current = laedt || menue != null || fehler != null;
  useEffect(() => {
    let raf = 0;
    let letzt = performance.now();
    const tick = (jetzt: number) => {
      const dt = jetzt - letzt;
      letzt = jetzt;
      const vorher = zRef.current;
      const k = karten[Math.min(vorher.index, karten.length - 1)];
      const neu = schritt(vorher, dt, k.dauerMs, angehalten.current || gehalten.current || verborgen.current);
      zRef.current = neu;
      if (fuellung.current) {
        const p = neu.beendet ? 1 : Math.min(1, neu.vergangenMs / k.dauerMs);
        fuellung.current.style.transform = `scaleX(${p})`;
      }
      if (neu.index !== vorher.index || neu.beendet !== vorher.beendet) neuZeichnen();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [karten]);

  /* ---- Ton ---- */
  const setzeTon = (neu: AudioEinstellungen) => {
    setTon(neu);
    speichereTon(neu);
    // Im Klick: falls Audio noch nicht lief (z. B. vorher blockiert), jetzt starten
    if ((neu.musik || neu.effekte) && audio.status !== "laeuft" && audio.status !== "pausiert") {
      void audio.starten(neu, karte.musik);
    }
    audio.einstellungen(neu);
  };
  const stumm = !ton.musik && !ton.effekte;

  /* ---- Gesten ---- */
  const zeiger = useRef<{ x: number; y: number; t: number; haltTimer: ReturnType<typeof setTimeout> | null } | null>(null);
  const flaeche = useRef<HTMLDivElement | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, a, input, [data-kein-tipp]")) return;
    const haltTimer = setTimeout(() => {
      gehalten.current = true;
      audio.pausieren();
    }, GESTEN.haltenMs);
    zeiger.current = { x: e.clientX, y: e.clientY, t: performance.now(), haltTimer };
  };
  const zeigerEnde = (e: React.PointerEvent, abbruch = false) => {
    const s = zeiger.current;
    zeiger.current = null;
    if (!s) return;
    if (s.haltTimer) clearTimeout(s.haltTimer);
    const warGehalten = gehalten.current;
    if (warGehalten) {
      gehalten.current = false;
      if (!zRef.current.pausiert && !verborgen.current) audio.fortsetzen();
    }
    if (abbruch) return;
    const rect = flaeche.current?.getBoundingClientRect();
    const geste = klassifiziereGeste({
      dx: e.clientX - s.x,
      dy: e.clientY - s.y,
      dauerMs: warGehalten ? GESTEN.haltenMs + 1 : performance.now() - s.t,
      x: e.clientX - (rect?.left ?? 0),
      breite: rect?.width ?? window.innerWidth,
    });
    if (geste === "schliessen") onClose();
    else if (geste) aktion({ typ: geste });
  };

  /* ---- Tastatur ---- */
  const onKeyDown = (e: React.KeyboardEvent) => {
    const ziel = e.target as HTMLElement;
    if (ziel.closest("input, [role=dialog][data-menue]")) return;
    const a = tastenAktion(e.key);
    if (!a || a === "schliessen") return; // Esc übernimmt Radix
    if (a === "umschalten" && ziel.closest("button")) return; // Leertaste auf Knopf = Knopf
    e.preventDefault();
    if (a === "ton") setzeTon({ ...ton, musik: !ton.musik });
    else aktion({ typ: a });
  };

  /* ---- Aktionen der Karten ---- */
  const kartenAktionen: KartenAktionen = {
    freigabeLaeuft,
    freigabe: async (an) => {
      setFreigabeLaeuft(true);
      try {
        const res = await fetch("/api/wrapped/freigabe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jahr, freigegeben: an }),
        });
        if (!res.ok) throw new Error();
        if (an) audio.effekt("bestaetigung");
        const s = await lade();
        if (s) {
          const index = Math.max(0, s.karten.findIndex((k) => k.typ === "vergleich-freigabe"));
          setStory(s);
          zRef.current = { ...startZustand(s.karten.length, index), pausiert: zRef.current.pausiert };
          neuZeichnen();
        }
      } catch {
        setFehler("Die Freigabe konnte nicht gespeichert werden.");
      } finally {
        setFreigabeLaeuft(false);
      }
    },
    nochmal: () => {
      aktion({ typ: "neustart" });
      audio.setAbschnitt("intro");
      if (audio.status === "pausiert") audio.fortsetzen();
    },
    schliessen: onClose,
    teilen: () => setMenue("teilen"),
  };

  const ansage = laedt ? "Wird geladen" : `Karte ${z.index + 1} von ${karten.length}: ${karteKurztext(karte)}`;
  const teilbar = !laedt && karte.typ !== "schluss" ? karteTeilbar(karte) : null;

  return (
    <DialogPrimitive.Root open onOpenChange={(offen) => !offen && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="wrapped-buehne fixed inset-x-0 top-0 z-[80] flex items-stretch justify-center outline-none md:items-center"
          style={{ height: "var(--app-h, 100dvh)", ["--w1" as string]: farben[0], ["--w2" as string]: farben[1] }}
          onKeyDown={onKeyDown}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).querySelector<HTMLElement>("[data-start-fokus]")?.focus();
          }}
        >
          <DialogPrimitive.Title className="sr-only">Garmin Wrapped {jahr}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Jahresrückblick als Story. Rechts tippen oder Pfeil rechts: weiter. Links: zurück. Leertaste: Pause. M: Musik. Escape: schliessen.
          </DialogPrimitive.Description>
          <p className="sr-only" aria-live="polite">
            {ansage}
          </p>

          {/* Desktop: Lichter um den Story-Rahmen */}
          <Lichter farben={farben} className="hidden opacity-60 md:block" />

          <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#121823] md:h-[min(92vh,880px)] md:w-auto md:max-w-[94vw] md:[aspect-ratio:9/16] md:rounded-2xl md:border md:border-white/10">
            <Lichter key={karte.kapitel} farben={farben} />

            {/* Kopf: Fortschritt und Steuerung */}
            <header className="pt-safe relative z-20 px-3 pt-2">
              <div className="mt-2 flex gap-1" aria-hidden>
                {karten.map((k, i) => (
                  <div key={k.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20">
                    <div
                      ref={i === z.index ? fuellung : undefined}
                      className="wrapped-fortschritt h-full bg-white"
                      style={{ transform: `scaleX(${i < z.index || (i === z.index && z.beendet) ? 1 : i === z.index ? Math.min(1, z.vergangenMs / k.dauerMs) : 0})` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex items-center gap-1">
                <div className="min-w-0 flex-1 pl-2">
                  <p className="truncate text-[13px] font-medium">Garmin Wrapped {jahr}</p>
                  {story?.vorlaeufig && <p className="truncate text-[11px] text-foreground/55">Vorläufig · Stand {datumKurz(story.bis)}</p>}
                </div>
                <button type="button" className={knopf} aria-label="Ton und Musik" aria-expanded={menue === "ton"} onClick={() => setMenue(menue === "ton" ? null : "ton")}>
                  {stumm ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
                </button>
                <button type="button" data-start-fokus className={knopf} aria-label={z.pausiert ? "Fortsetzen" : "Pause"} aria-pressed={z.pausiert} onClick={() => aktion({ typ: "umschalten" })}>
                  {z.pausiert ? <Play className="size-5" /> : <Pause className="size-5" />}
                </button>
                <DialogPrimitive.Close className={knopf} aria-label="Schliessen">
                  <X className="size-5" />
                </DialogPrimitive.Close>
              </div>
            </header>

            {/* Karte mit Tippflächen */}
            <div
              ref={flaeche}
              className="wrapped-tipp relative z-10 min-h-0 flex-1"
              onPointerDown={onPointerDown}
              onPointerUp={(e) => zeigerEnde(e)}
              onPointerCancel={(e) => zeigerEnde(e, true)}
              onPointerLeave={(e) => zeiger.current && zeigerEnde(e, true)}
              onContextMenu={(e) => e.preventDefault()}
            >
              {fehler ? (
                <div className="flex h-full flex-col items-start justify-center gap-4 px-6">
                  <p className="text-[17px]">{fehler}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      data-kein-tipp
                      className="h-11 rounded-full bg-foreground px-5 text-sm font-medium text-background"
                      onClick={() => {
                        setFehler(null);
                        lade().then((s) => {
                          if (s) {
                            setStory(s);
                            zRef.current = startZustand(s.karten.length);
                            neuZeichnen();
                          }
                        });
                      }}
                    >
                      Erneut versuchen
                    </button>
                    <button type="button" data-kein-tipp className="h-11 rounded-full border border-white/20 px-5 text-sm" onClick={onClose}>
                      Schliessen
                    </button>
                  </div>
                </div>
              ) : (
                <div key={karte.id} className="wrapped-karte h-full">
                  <StoryKarteAnsicht k={karte} a={kartenAktionen} laedt={laedt} />
                </div>
              )}
            </div>

            {/* Fuss: Pfeile (Alternative zu Tippen und Wischen) */}
            <footer className="pb-safe relative z-20 flex items-center justify-between px-3 pb-3">
              <button type="button" className={knopf} aria-label="Vorherige Karte" onClick={() => aktion({ typ: "zurueck" })} disabled={laedt}>
                <ChevronLeft className="size-6" />
              </button>
              <div className="flex items-center gap-2 text-xs text-foreground/55 tabular-nums">
                {!laedt && (
                  <span>
                    {z.index + 1} / {karten.length}
                  </span>
                )}
                {teilbar && (
                  <button type="button" className={knopf} aria-label="Diese Karte als Bild teilen" onClick={() => setMenue("teilen")}>
                    <Share2 className="size-[18px]" />
                  </button>
                )}
              </div>
              <button type="button" className={knopf} aria-label="Nächste Karte" onClick={() => aktion({ typ: "weiter" })} disabled={laedt}>
                <ChevronRight className="size-6" />
              </button>
            </footer>

            {menue === "ton" && <TonMenue ton={ton} setzen={setzeTon} schliessen={() => setMenue(null)} />}
            {menue === "teilen" && story && (
              <TeilenMenue story={story} karte={teilbar ? karte : null} effekt={() => audio.effekt("bestaetigung")} schliessen={() => setMenue(null)} />
            )}
          </div>

          {/* Desktop: grosse Pfeile neben dem Rahmen */}
          <button type="button" aria-hidden tabIndex={-1} className="absolute top-1/2 left-[max(1rem,calc(50%-min(26vh,250px)-5rem))] hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/8 text-foreground/80 hover:bg-white/15 md:flex" onClick={() => aktion({ typ: "zurueck" })}>
            <ChevronLeft className="size-7" />
          </button>
          <button type="button" aria-hidden tabIndex={-1} className="absolute top-1/2 right-[max(1rem,calc(50%-min(26vh,250px)-5rem))] hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/8 text-foreground/80 hover:bg-white/15 md:flex" onClick={() => aktion({ typ: "weiter" })}>
            <ChevronRight className="size-7" />
          </button>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Menüs im Player                                                     */
/* ------------------------------------------------------------------ */

function Menue({ titel, schliessen, children }: { titel: string; schliessen: () => void; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex items-end bg-black/40" onClick={schliessen} data-kein-tipp>
      <div
        role="dialog"
        data-menue
        aria-label={titel}
        className="pb-safe w-full rounded-t-2xl border-t border-white/10 bg-[#1c2532] px-5 pt-4 pb-5"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            schliessen();
          }
        }}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[15px] font-medium">{titel}</h3>
          <button type="button" className={knopf} aria-label="Menü schliessen" onClick={schliessen} autoFocus>
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Schalter({ an, label, onChange }: { an: boolean; label: string; onChange: (an: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={an} onClick={() => onChange(!an)} className="flex min-h-11 w-full items-center justify-between rounded-lg px-1 text-left text-sm focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none">
      {label}
      <span className={cn("relative h-6 w-10 rounded-full transition-colors", an ? "bg-primary" : "bg-white/20")} aria-hidden>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white transition-transform", an ? "translate-x-[18px]" : "translate-x-0.5")} />
      </span>
    </button>
  );
}

function TonMenue({ ton, setzen, schliessen }: { ton: AudioEinstellungen; setzen: (t: AudioEinstellungen) => void; schliessen: () => void }) {
  return (
    <Menue titel="Ton" schliessen={schliessen}>
      <Schalter an={ton.musik} label="Musik" onChange={(musik) => setzen({ ...ton, musik })} />
      <Schalter an={ton.effekte} label="Soundeffekte" onChange={(effekte) => setzen({ ...ton, effekte })} />
      <label className="mt-2 block text-sm">
        <span className="mb-2 flex justify-between">
          Lautstärke <span className="text-foreground/55 tabular-nums">{Math.round(ton.lautstaerke * 100)} %</span>
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(ton.lautstaerke * 100)}
          onChange={(e) => setzen({ ...ton, lautstaerke: Number(e.target.value) / 100 })}
          className="h-11 w-full accent-[var(--primary)]"
        />
      </label>
      <p className="mt-1 text-[11px] text-foreground/50">Musik und Effekte entstehen im Browser — ohne Audiodateien. Die Einstellung gilt für dieses Gerät.</p>
    </Menue>
  );
}

function TeilenMenue({ story, karte, effekt, schliessen }: { story: Story; karte: StoryKarte | null; effekt: () => void; schliessen: () => void }) {
  const bereiche = verfuegbareBereiche(story.karten);
  const [auswahl, setAuswahl] = useState<Partial<Record<TeilBereich, boolean>>>(() => Object.fromEntries(bereiche.map((b) => [b, b === "zahlen"])));
  const [nurKarte, setNurKarte] = useState(karte != null);
  const [status, setStatus] = useState<string | null>(null);

  const erstellen = async () => {
    const einzel = nurKarte && karte ? karteTeilbar(karte) : null;
    const zeilen = einzel ? [einzel] : teilZeilen(story.karten, auswahl);
    if (!zeilen.length) {
      setStatus("Bitte mindestens einen Bereich wählen.");
      return;
    }
    setStatus("Bild wird erstellt …");
    const blob = await zeichneTeilbild({ jahr: story.jahr, titel: einzel ? "Mein Highlight" : "Mein Jahr in Bewegung", zeilen, vorlaeufig: story.vorlaeufig });
    if (!blob) {
      setStatus("Das Bild konnte nicht erstellt werden.");
      return;
    }
    const r = await teileBild(blob, `garmin-wrapped-${story.jahr}.png`);
    if (r !== "abgebrochen") effekt();
    setStatus(r === "geteilt" ? "Geteilt." : r === "heruntergeladen" ? "Bild gespeichert." : null);
  };

  return (
    <Menue titel="Als Bild teilen" schliessen={schliessen}>
      {karte && (
        <div className="mb-2 flex gap-2" role="radiogroup" aria-label="Was teilen?">
          {[
            [true, "Diese Karte"],
            [false, "Auswahl"],
          ].map(([w, l]) => (
            <button
              key={String(w)}
              type="button"
              role="radio"
              aria-checked={nurKarte === w}
              onClick={() => setNurKarte(w as boolean)}
              className={cn("h-10 flex-1 rounded-full border text-sm", nurKarte === w ? "border-white/60 bg-white/10" : "border-white/15 text-foreground/70")}
            >
              {l as string}
            </button>
          ))}
        </div>
      )}
      {!(nurKarte && karte) && (
        <fieldset>
          <legend className="mb-1 text-xs text-foreground/60">Du entscheidest, was aufs Bild kommt:</legend>
          {bereiche.map((b) => (
            <Schalter key={b} an={!!auswahl[b]} label={TEIL_BEREICH_NAME[b]} onChange={(an) => setAuswahl({ ...auswahl, [b]: an })} />
          ))}
        </fieldset>
      )}
      <p className="mt-2 text-[11px] text-foreground/50">Gesundheitsdaten (Schlaf, Puls, HRV, Stress …) sind nie teilbar. Das Bild entsteht nur auf diesem Gerät, es gibt keinen öffentlichen Link.</p>
      <button type="button" onClick={erstellen} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground text-[15px] font-medium text-background">
        <Share2 className="size-4" aria-hidden /> Bild erstellen
      </button>
      {status && (
        <p className="mt-2 text-center text-xs text-foreground/65" aria-live="polite">
          {status}
        </p>
      )}
    </Menue>
  );
}
