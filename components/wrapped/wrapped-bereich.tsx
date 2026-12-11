"use client";

/**
 * Garmin Wrapped auf dem Dashboard (keine eigene Seite, kein Menüpunkt):
 *  - `WrappedTeaser`: grosse Kachel direkt unter Readiness/Gesundheit,
 *    nur solange das Wrapped dieses Jahres noch nie geöffnet wurde.
 *  - `WrappedArchiv`: schmale Kachel ganz unten, sobald es geöffnet wurde.
 *  - `WrappedProvider`: gemeinsamer Zustand beider Kacheln und der Player.
 *
 * Der erste Klick auf „Jetzt starten" speichert den Öffnungsstatus
 * (POST /api/wrapped/status, je Athlet und Jahr in der DB). Erneutes Ansehen
 * über die Archiv-Kachel ändert nichts daran. Audio wird synchron im Klick
 * gestartet (Autoplay-Regeln der Browser).
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ChevronRight, Play, Sparkles } from "lucide-react";
import type { WrappedKachel } from "@/lib/server/wrapped-service";
import { SPORT_NAME } from "@/lib/engine/wrapped/typen";
import { WrappedAudio } from "@/lib/wrapped/audio";
import { ladeTon } from "@/lib/wrapped/einstellungen";
import dynamic from "next/dynamic";
import { SPORT_ICON, v } from "./elemente";

// Der Player (Karten, Gesten, Teilen) lädt erst beim Öffnen — das Dashboard bleibt schlank
const StoryPlayer = dynamic(() => import("./story-player").then((m) => m.StoryPlayer), { ssr: false });

interface WrappedKontext {
  kachel: WrappedKachel;
  geoeffnet: boolean;
  oeffne: (quelle: "teaser" | "archiv") => void;
}

const Kontext = createContext<WrappedKontext | null>(null);
const ARCHIV_ID = "wrapped-archiv";

export function WrappedProvider({ kachel, name, children }: { kachel: WrappedKachel; name: string; children: React.ReactNode }) {
  // Server-Status (auch von einem anderen Gerät) oder gerade eben hier geöffnet
  const [lokalGeoeffnet, setGeoeffnet] = useState(false);
  const geoeffnet = kachel.geoeffnet || lokalGeoeffnet;
  const [player, setPlayer] = useState<{ audio: WrappedAudio; nr: number } | null>(null);
  const oeffner = useRef<HTMLElement | null>(null);
  // Verlässt man das Dashboard bei offenem Player (Zurück-Taste), stoppt die Musik trotzdem
  const aktuell = useRef(player);
  aktuell.current = player;
  useEffect(() => () => aktuell.current?.audio.stoppen(), []);

  const oeffne = useCallback(
    (quelle: "teaser" | "archiv") => {
      oeffner.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      // Synchron im Klick: nur so erlauben Safari und Chrome die Wiedergabe
      const ton = ladeTon();
      const audio = new WrappedAudio();
      if (ton.musik || ton.effekte) void audio.starten(ton, "intro");
      setPlayer((alt) => {
        alt?.audio.stoppen();
        return { audio, nr: (alt?.nr ?? 0) + 1 };
      });
      if (quelle === "teaser" && !geoeffnet) {
        // Zählt als geöffnet, auch wenn die Story vorzeitig geschlossen wird
        setGeoeffnet(true);
        void fetch("/api/wrapped/status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jahr: kachel.jahr }),
          keepalive: true,
        }).catch(() => {});
      }
    },
    [geoeffnet, kachel.jahr]
  );

  const schliesse = useCallback(() => {
    setPlayer((alt) => {
      alt?.audio.stoppen();
      return null;
    });
    // Fokus zurück: der Teaser ist inzwischen weg, die Archiv-Kachel da
    requestAnimationFrame(() => {
      const ziel = oeffner.current?.isConnected ? oeffner.current : document.getElementById(ARCHIV_ID);
      ziel?.focus({ preventScroll: true });
    });
  }, []);

  return (
    <Kontext.Provider value={{ kachel, geoeffnet, oeffne }}>
      {children}
      {player && <StoryPlayer key={player.nr} jahr={kachel.jahr} name={name} audio={player.audio} onClose={schliesse} />}
    </Kontext.Provider>
  );
}

function useWrapped(): WrappedKontext | null {
  return useContext(Kontext);
}

/** Grosse Teaser-Kachel — nur vor dem ersten Öffnen */
export function WrappedTeaser() {
  const w = useWrapped();
  if (!w || w.geoeffnet) return null;
  const { kachel } = w;
  return (
    <section aria-labelledby="wrapped-titel" className="wrapped-teaser relative isolate overflow-hidden rounded-xl border border-white/10 px-5 py-6 md:px-8 md:py-8">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="wrapped-blob" style={{ background: "var(--primary)", width: "45%", height: "80%", left: "-10%", top: "-30%", opacity: 0.35 }} />
        <div className="wrapped-blob" style={{ background: "var(--coral)", width: "40%", height: "70%", right: "-8%", bottom: "-35%", opacity: 0.3, ["--dx" as string]: "-30px", ["--dauer" as string]: "22s" }} />
        <div className="wrapped-blob" style={{ background: "var(--blau)", width: "30%", height: "60%", left: "45%", top: "-20%", opacity: 0.22, ["--dauer" as string]: "26s" }} />
        <span className="wrapped-jahreszahl stat-display absolute -right-3 -bottom-8 text-[150px] leading-none font-semibold tracking-tighter select-none md:text-[200px]">
          {kachel.jahr}
        </span>
      </div>

      <p className="wrapped-auf text-[11px] font-medium tracking-[0.2em] text-foreground/70">DEIN JAHRESRÜCKBLICK</p>
      <h2 id="wrapped-titel" className="wrapped-auf mt-2 text-[30px] leading-[1.05] font-semibold tracking-tight md:text-[40px]" style={v(80)}>
        Garmin Wrapped {kachel.jahr}
      </h2>
      <p className="wrapped-auf mt-3 max-w-md text-[15px] leading-snug text-foreground/80" style={v(160)}>
        Ein Jahr voller Bewegung.
        <br />
        Deine Highlights, Rekorde und gemeinsamen Erfolge.
      </p>

      {kachel.sportarten.length > 0 && (
        <ul className="wrapped-auf mt-4 flex items-center gap-2" style={v(240)} aria-label={`Mit dabei: ${kachel.sportarten.map((s) => SPORT_NAME[s]).join(", ")}`}>
          {kachel.sportarten.map((s) => {
            const Icon = SPORT_ICON[s];
            return (
              <li key={s} className="flex size-8 items-center justify-center rounded-full bg-white/8 text-foreground/80" aria-hidden>
                <Icon className="size-4" strokeWidth={1.8} />
              </li>
            );
          })}
        </ul>
      )}

      <div className="wrapped-auf mt-6 flex flex-wrap items-center gap-x-4 gap-y-2" style={v(320)}>
        <button
          type="button"
          onClick={() => w.oeffne("teaser")}
          className="wrapped-knopf inline-flex h-12 items-center gap-2 rounded-full bg-foreground px-6 text-[15px] font-medium text-background focus-visible:ring-2 focus-visible:ring-foreground/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
        >
          <Play className="size-4 fill-current" aria-hidden />
          Jetzt starten
        </button>
        {kachel.vorlaeufig && <span className="text-xs text-foreground/60">Vorläufig — das Jahr läuft noch</span>}
      </div>
    </section>
  );
}

/** Schmale Archiv-Kachel ganz unten — nach dem ersten Öffnen */
export function WrappedArchiv() {
  const w = useWrapped();
  if (!w || !w.geoeffnet) return null;
  return (
    <section className="border-t border-border pt-4" aria-label="Garmin Wrapped">
      <button
        id={ARCHIV_ID}
        type="button"
        onClick={() => w.oeffne("archiv")}
        className="group flex min-h-14 w-full items-center gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="wrapped-mini flex size-9 shrink-0 items-center justify-center rounded-lg text-background" aria-hidden>
          <Sparkles className="size-4" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">Garmin Wrapped {w.kachel.jahr}</span>
          <span className="block truncate text-xs text-muted-foreground group-hover:text-foreground">Deinen Jahresrückblick nochmals ansehen</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
      </button>
    </section>
  );
}
