"use client";

/**
 * Garmin Wrapped — Darstellung der Story-Karten. Jede Karte hat ihr eigenes
 * Layout (grosse Zahl, Säulen, Balken, Raster, Linie, Rangliste …); Daten
 * kommen fertig berechnet aus lib/engine/wrapped/story.ts.
 */
import { Crown, Lock, Medal, Share2, ShieldCheck, Sparkles, Trophy, Users } from "lucide-react";
import { KAPITEL_NAME, type StoryKarte } from "@/lib/engine/wrapped/story";
import { SPORT_NAME, type Rekord } from "@/lib/engine/wrapped/typen";
import { datumKurz, datumText, MONATE, MONATE_KURZ, WOCHENTAGE, WOCHENTAGE_KURZ, wertMitEinheit, wertText, zahl, type WertFormat } from "@/lib/engine/wrapped/format";
import type { Rangliste } from "@/lib/engine/wrapped/vergleich";
import { cn } from "@/lib/utils";
import { Eyebrow, GrosseZahl, SPORT_FARBE, SPORT_ICON, v } from "./elemente";

export interface KartenAktionen {
  /** Vergleich freigeben / zurückziehen */
  freigabe: (an: boolean) => void;
  freigabeLaeuft: boolean;
  nochmal: () => void;
  schliessen: () => void;
  teilen: () => void;
}

const rekordFormat = (r: Rekord): WertFormat =>
  r.einheit === "m" ? "km" : r.einheit === "s" ? (r.id === "laengsteAktivitaet" ? "dauer" : "zeit") : r.einheit === "kmh" ? "kmh" : r.einheit === "hm" ? "hm" : "anzahl";

const RANG_FORMAT: Record<Rangliste["format"], WertFormat> = {
  anzahl: "anzahl",
  stunden: "stunden",
  tage: "tage",
  wochen: "wochen",
  km: "km",
  hm: "hm",
  zeit: "zeit",
  kmh: "kmh",
  vo2: "vo2",
  sportarten: "sportarten",
};

function Rahmen({ k, children, className }: { k: StoryKarte; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex h-full flex-col px-6 pt-4 pb-6 md:px-8", className)}>
      <Eyebrow className="wrapped-auf flex items-center gap-2">
        {k.privat && <Lock className="size-3" aria-hidden />}
        {KAPITEL_NAME[k.kapitel]}
        {k.privat && <span className="tracking-normal normal-case">· nur für dich</span>}
      </Eyebrow>
      <div className="flex min-h-0 flex-1 flex-col justify-center">{children}</div>
    </div>
  );
}

const Titel = ({ children, verz = 0, className }: { children: React.ReactNode; verz?: number; className?: string }) => (
  <h3 className={cn("wrapped-auf text-[26px] leading-[1.12] font-semibold tracking-tight md:text-[30px]", className)} style={v(verz)}>
    {children}
  </h3>
);
const Text = ({ children, verz = 0, className }: { children: React.ReactNode; verz?: number; className?: string }) => (
  <p className={cn("wrapped-auf text-[15px] leading-snug text-foreground/80", className)} style={v(verz)}>
    {children}
  </p>
);

/* ------------------------------------------------------------------ */

function Intro({ k, laedt }: { k: Extract<StoryKarte, { typ: "intro" }>; laedt: boolean }) {
  return (
    <div className="flex h-full flex-col justify-between px-6 pt-10 pb-10 md:px-8">
      <Eyebrow className="wrapped-auf">Dein Jahresrückblick</Eyebrow>
      <div>
        <p className="wrapped-auf stat-display wrapped-verlauf-text text-[120px] leading-[0.9] font-semibold tracking-tighter md:text-[140px]" style={v(120)}>
          {k.jahr}
        </p>
        <h3 className="wrapped-auf mt-3 text-[34px] leading-tight font-semibold tracking-tight" style={v(260)}>
          Garmin Wrapped
        </h3>
        <Text verz={420} className="mt-4 text-[17px]">
          {k.name ? `${k.name}, ` : ""}ein Jahr voller Bewegung. Deine Highlights, Rekorde und gemeinsamen Erfolge.
        </Text>
      </div>
      <p className="wrapped-auf text-[13px] text-foreground/60" style={v(600)} aria-live="polite">
        {laedt ? "Dein Jahr wird zusammengestellt …" : k.vorlaeufig ? "Vorläufig — das Jahr läuft noch. Tippe rechts oder warte." : "Tippe rechts oder warte."}
      </p>
    </div>
  );
}

/** Schriftgrösse nach Länge, damit auch „3’978’463“ auf ein 390-px-Display passt */
function zahlGroesse(text: string): string {
  if (text.length <= 5) return "text-[88px] md:text-[104px]";
  if (text.length <= 7) return "text-[72px] md:text-[84px]";
  return "text-[54px] md:text-[64px]";
}

function Zahl({ k }: { k: Extract<StoryKarte, { typ: "zahl" }> }) {
  return (
    <Rahmen k={k}>
      <Eyebrow className="wrapped-auf mb-2 text-foreground/80">{k.eyebrow}</Eyebrow>
      <div className={cn("wrapped-auf leading-none font-semibold tracking-tighter", zahlGroesse(wertText(k.wert, k.format).wert))} style={v(80)}>
        <GrosseZahl wert={k.wert} format={k.format} />
      </div>
      <Titel verz={260} className="mt-4">
        {k.titel}
      </Titel>
      {k.text && (
        <Text verz={460} className="mt-3">
          {k.text}
        </Text>
      )}
    </Rahmen>
  );
}

function Ring({ anteil, farbe, groesse = 132 }: { anteil: number; farbe: string; groesse?: number }) {
  const r = 52;
  return (
    <svg viewBox="0 0 120 120" width={groesse} height={groesse} aria-hidden className="-rotate-90">
      <circle cx="60" cy="60" r={r} fill="none" stroke="rgb(255 255 255 / 10%)" strokeWidth="10" />
      <circle
        className="wrapped-linie"
        cx="60"
        cy="60"
        r={r}
        fill="none"
        stroke={farbe}
        strokeWidth="10"
        strokeLinecap="round"
        pathLength={1}
        style={{ strokeDasharray: `${Math.max(0.001, Math.min(1, anteil))} 1` }}
      />
    </svg>
  );
}

function Aktiv({ k }: { k: Extract<StoryKarte, { typ: "aktiv" }> }) {
  return (
    <Rahmen k={k}>
      <Titel>Du warst immer wieder dabei.</Titel>
      <div className="mt-8 grid grid-cols-2 gap-6">
        {[
          { wert: k.aktiveTage, von: k.tageImZeitraum, label: "aktive Tage", farbe: "#a4b99a" },
          { wert: k.aktiveWochen, von: k.wochenImZeitraum, label: "aktive Wochen", farbe: "#8fa6c1" },
        ].map((x, i) => (
          <div key={x.label} className="wrapped-auf flex flex-col items-start gap-3" style={v(200 + i * 160)}>
            <div className="relative">
              <Ring anteil={x.wert / x.von} farbe={x.farbe} />
              <span className="absolute inset-0 flex items-center justify-center text-[34px] font-semibold">
                <GrosseZahl wert={x.wert} format="anzahl" />
              </span>
            </div>
            <p className="text-sm text-foreground/75">
              {x.label} <span className="text-foreground/50">von {zahl(x.von)}</span>
            </p>
          </div>
        ))}
      </div>
      <Text verz={600} className="mt-8">
        Im Schnitt {wertMitEinheit(k.dauerProWocheS, "dauer")} Training pro Woche.
      </Text>
    </Rahmen>
  );
}

function Monate({ k }: { k: Extract<StoryKarte, { typ: "monate" }> }) {
  const max = Math.max(...k.monate.map((m) => m.dauerS), 1);
  const top = k.monate[k.aktivster - 1];
  return (
    <Rahmen k={k}>
      <Eyebrow className="wrapped-auf mb-2 text-foreground/80">Aktivster Monat</Eyebrow>
      <Titel className="text-[40px] md:text-[44px]">{MONATE[k.aktivster - 1]}</Titel>
      <Text verz={200} className="mt-2">
        {wertMitEinheit(top.dauerS, "stunden")} in {zahl(top.aktivitaeten)} {top.aktivitaeten === 1 ? "Aktivität" : "Aktivitäten"}
      </Text>
      <div className="mt-8 flex h-44 items-end gap-1.5" role="img" aria-label="Trainingszeit je Monat">
        {k.monate.map((m, i) => (
          <div key={m.monat} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <div
              className={cn("wrapped-saeule w-full rounded-t-[4px]", m.monat === k.aktivster ? "bg-[var(--w1)]" : m.zukunft ? "bg-white/5" : "bg-white/22")}
              style={{ height: `${Math.max(2, (m.dauerS / max) * 100)}%`, ...v(150 + i * 45) }}
            />
            <span className={cn("text-[10px]", m.monat === k.aktivster ? "text-foreground" : "text-foreground/50")}>{MONATE_KURZ[i].slice(0, 1)}</span>
          </div>
        ))}
      </div>
    </Rahmen>
  );
}

function Wochentage({ k }: { k: Extract<StoryKarte, { typ: "wochentage" }> }) {
  const max = Math.max(...k.tage.map((t) => t.dauerS), 1);
  return (
    <Rahmen k={k}>
      <Eyebrow className="wrapped-auf mb-2 text-foreground/80">Dein Trainingstag</Eyebrow>
      <Titel className="text-[40px] md:text-[44px]">{WOCHENTAGE[k.aktivster]}</Titel>
      <div className="mt-8 space-y-2.5">
        {k.tage.map((t, i) => (
          <div key={t.tag} className="flex items-center gap-3">
            <span className={cn("w-6 text-xs", t.tag === k.aktivster ? "text-foreground" : "text-foreground/55")}>{WOCHENTAGE_KURZ[t.tag]}</span>
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/6">
              <div
                className={cn("wrapped-balken h-full rounded-full", t.tag === k.aktivster ? "bg-[var(--w1)]" : "bg-white/25")}
                style={{ width: `${Math.max(1, (t.dauerS / max) * 100)}%`, ...v(150 + i * 70) }}
              />
            </div>
            <span className="w-10 text-right text-xs text-foreground/60 tabular-nums">{zahl(t.aktivitaeten)}</span>
          </div>
        ))}
      </div>
    </Rahmen>
  );
}

function TopSport({ k }: { k: Extract<StoryKarte, { typ: "top-sport" }> }) {
  const Icon = SPORT_ICON[k.sport];
  return (
    <Rahmen k={k}>
      <Eyebrow className="wrapped-auf mb-4 text-foreground/80">Deine Nummer eins</Eyebrow>
      <span className="wrapped-auf mb-5 flex size-20 items-center justify-center rounded-2xl bg-white/8" style={{ color: SPORT_FARBE[k.sport], ...v(100) }} aria-hidden>
        <Icon className="size-10" strokeWidth={1.6} />
      </span>
      <Titel verz={200} className="wrapped-glow text-[52px] md:text-[60px]">
        {SPORT_NAME[k.sport]}
      </Titel>
      <div className="wrapped-auf mt-6 grid grid-cols-3 gap-3" style={v(380)}>
        {[
          ["Aktivitäten", wertText(k.aktivitaeten, "anzahl")],
          ["Zeit", wertText(k.dauerS, "stunden")],
          ...(k.distanzM != null && k.distanzM >= 1000 ? [["Distanz", wertText(k.distanzM, "km")] as const] : []),
        ].map(([label, w]) => (
          <div key={label as string}>
            <p className="text-[11px] text-foreground/60">{label as string}</p>
            <p className="stat-display text-[24px]">
              {(w as { wert: string }).wert}
              <span className="ml-1 text-xs text-foreground/60">{(w as { einheit: string }).einheit}</span>
            </p>
          </div>
        ))}
      </div>
      <Text verz={520} className="mt-6">
        {zahl(k.anteilAnzahl * 100)} % aller Aktivitäten.
      </Text>
    </Rahmen>
  );
}

function SportMix({ k }: { k: Extract<StoryKarte, { typ: "sport-mix" }> }) {
  return (
    <Rahmen k={k}>
      <Titel>
        {zahl(k.vielfalt)} Sportarten, <span className="text-foreground/60">ein Jahr.</span>
      </Titel>
      <Text verz={150} className="mt-2">
        So verteilte sich deine Trainingszeit.
      </Text>
      <ul className="mt-7 space-y-3.5">
        {k.sportarten.slice(0, 6).map((s, i) => {
          const Icon = SPORT_ICON[s.sport];
          return (
            <li key={s.sport} className="wrapped-auf" style={v(200 + i * 110)}>
              <div className="mb-1.5 flex items-center gap-2 text-sm">
                <Icon className="size-4" style={{ color: SPORT_FARBE[s.sport] }} aria-hidden />
                <span className="flex-1">{SPORT_NAME[s.sport]}</span>
                <span className="text-foreground/60 tabular-nums">{wertMitEinheit(s.dauerS, "stunden")}</span>
                <span className="w-11 text-right tabular-nums">{zahl(s.anteilDauer * 100)} %</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/6">
                <div className="wrapped-balken h-full rounded-full" style={{ width: `${Math.max(1, s.anteilDauer * 100)}%`, background: SPORT_FARBE[s.sport], ...v(260 + i * 110) }} />
              </div>
            </li>
          );
        })}
      </ul>
    </Rahmen>
  );
}

function Rekorde({ k }: { k: Extract<StoryKarte, { typ: "rekorde" }> }) {
  const neu = k.rekorde.some((r) => r.neuerBestwert);
  return (
    <Rahmen k={k}>
      <div className="wrapped-auf mb-2 flex items-center gap-2 text-[var(--w1)]">
        <Trophy className="size-5" aria-hidden />
        <span className="text-sm font-medium">{neu ? "Neue persönliche Bestwerte" : "Deine Jahresbestwerte"}</span>
      </div>
      <Titel verz={80} className="text-[38px]">
        {k.titel}
      </Titel>
      <ul className="mt-7 divide-y divide-white/10">
        {k.rekorde.map((r, i) => (
          <li key={r.id} className="wrapped-auf py-3.5" style={v(240 + i * 180)}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-foreground/75">{r.label}</span>
              {r.neuerBestwert && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--w1)]/15 px-2 py-0.5 text-[11px] font-medium text-[var(--w1)]">
                  <Medal className="size-3" aria-hidden /> Neuer Rekord
                </span>
              )}
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-3">
              <span className="stat-display wrapped-glow text-[32px] leading-none">{wertMitEinheit(r.wert, rekordFormat(r))}</span>
              {r.datum && <span className="text-xs text-foreground/55">{r.id === "kraftMonat" ? MONATE[Number(r.datum.slice(5, 7)) - 1] : datumText(r.datum)}</span>}
            </div>
            {r.quelle === "aufzeichnung" && <p className="mt-1 text-[11px] text-foreground/45">schnellstes Teilstück aus der Aufzeichnung</p>}
          </li>
        ))}
      </ul>
    </Rahmen>
  );
}

function Serie({ k }: { k: Extract<StoryKarte, { typ: "serie" }> }) {
  return (
    <Rahmen k={k}>
      <Eyebrow className="wrapped-auf mb-2 text-foreground/80">Längste Serie</Eyebrow>
      {k.serieWochen && (
        <>
          <div className="wrapped-auf text-[96px] leading-none font-semibold tracking-tighter" style={v(80)}>
            <GrosseZahl wert={k.serieWochen.wochen} format="anzahl" />
          </div>
          <Titel verz={220} className="mt-3">
            Wochen am Stück mit Training
          </Titel>
          <Text verz={360} className="mt-2">
            {datumText(k.serieWochen.von)} bis {datumText(k.serieWochen.bis)}. Ruhetage gehören dazu.
          </Text>
        </>
      )}
      <div className="wrapped-auf mt-8 grid grid-cols-2 gap-4 border-t border-white/10 pt-5" style={v(520)}>
        {k.serieTage && (
          <div>
            <p className="text-xs text-foreground/60">Tage in Folge</p>
            <p className="stat-display text-[26px]">{zahl(k.serieTage.tage)}</p>
          </div>
        )}
        {k.aktivsteWoche && (
          <div>
            <p className="text-xs text-foreground/60">Stärkste Woche</p>
            <p className="stat-display text-[26px]">{wertMitEinheit(k.aktivsteWoche.dauerS, "stunden")}</p>
            <p className="text-[11px] text-foreground/50">ab {datumText(k.aktivsteWoche.montag)}</p>
          </div>
        )}
      </div>
    </Rahmen>
  );
}

function Raster({ k }: { k: Extract<StoryKarte, { typ: "raster" }> }) {
  const max = Math.max(...k.wochen.map((w) => w.dauerS), 1);
  return (
    <Rahmen k={k}>
      <Titel>
        {zahl(k.aktiveWochen)} von {zahl(k.wochenImZeitraum)} Wochen
      </Titel>
      <Text verz={150} className="mt-2">
        Jedes Feld ist eine Woche — je heller, desto mehr Training.
      </Text>
      <div className="mt-7 grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1.5" role="img" aria-label={`${k.aktiveWochen} aktive Wochen von ${k.wochenImZeitraum}`}>
        {k.wochen.map((w, i) => (
          <div
            key={w.montag}
            className="wrapped-auf aspect-square rounded-[3px]"
            style={{
              background: w.dauerS > 0 ? `color-mix(in srgb, var(--w1) ${Math.round(25 + (w.dauerS / max) * 75)}%, transparent)` : "rgb(255 255 255 / 6%)",
              ...v(100 + i * 12),
            }}
          />
        ))}
      </div>
      <Text verz={800} className="mt-6">
        Regelmässigkeit: {zahl(k.regelmaessigkeit * 100)} % deiner Wochen.
      </Text>
    </Rahmen>
  );
}

function Linie({ punkte, farbe, invertiert }: { punkte: { monat: number; wert: number | null }[]; farbe: string; invertiert: boolean }) {
  const werte = punkte.filter((p) => p.wert != null).map((p) => p.wert as number);
  if (werte.length < 2) return null;
  const min = Math.min(...werte);
  const max = Math.max(...werte);
  const spanne = max - min || 1;
  const x = (m: number) => ((m - 1) / 11) * 300;
  // Pace wie bei Garmin mit umgekehrter Achse (schneller = oben); alles andere in echter Richtung
  const y = (w: number) => (invertiert ? 10 + ((w - min) / spanne) * 100 : 110 - ((w - min) / spanne) * 100);
  const teile: string[] = [];
  let pfad = "";
  for (const p of punkte) {
    if (p.wert == null) {
      if (pfad) teile.push(pfad);
      pfad = "";
      continue;
    }
    pfad += `${pfad ? "L" : "M"}${x(p.monat).toFixed(1)},${y(p.wert).toFixed(1)}`;
  }
  if (pfad) teile.push(pfad);
  return (
    <svg viewBox="-6 0 312 140" className="mt-6 h-40 w-full overflow-visible" aria-hidden>
      {teile.map((d, i) => (
        <path key={i} d={d} pathLength={1} className="wrapped-linie" fill="none" stroke={farbe} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {punkte.map((p) =>
        p.wert != null ? <circle key={p.monat} cx={x(p.monat)} cy={y(p.wert)} r="3.5" fill={farbe} className="wrapped-auf" style={v(900)} /> : null
      )}
      {MONATE_KURZ.map((m, i) => (i % 2 === 0 ? <text key={m} x={x(i + 1)} y="136" textAnchor="middle" fontSize="10" fill="rgb(240 242 244 / 45%)">{m}</text> : null))}
    </svg>
  );
}

function Verlauf({ k }: { k: Extract<StoryKarte, { typ: "verlauf" }> }) {
  const farbe = k.farbe === "pace" ? "#d69a72" : k.farbe === "erholung" ? "#8fa6c1" : "#a4b99a";
  return (
    <Rahmen k={k}>
      <Eyebrow className="wrapped-auf mb-2 text-foreground/80">{k.eyebrow}</Eyebrow>
      <Titel verz={80}>{k.titel}</Titel>
      <div className="wrapped-auf mt-6 flex items-end gap-5" style={v(200)}>
        <div>
          <p className="text-[11px] text-foreground/55">Jahresbeginn</p>
          <p className="stat-display text-[28px] text-foreground/75">{wertMitEinheit(k.start, k.format)}</p>
        </div>
        <span className="pb-2 text-foreground/45" aria-hidden>
          →
        </span>
        <div>
          <p className="text-[11px] text-foreground/55">Zuletzt</p>
          <p className="stat-display wrapped-glow text-[44px] leading-none">{wertMitEinheit(k.ende, k.format)}</p>
        </div>
      </div>
      <Linie punkte={k.monate} farbe={farbe} invertiert={k.format === "pace"} />
      <Text verz={700} className="mt-4">
        {k.text}
      </Text>
    </Rahmen>
  );
}

function Gesundheit({ k }: { k: Extract<StoryKarte, { typ: "gesundheit" }> }) {
  return (
    <Rahmen k={k}>
      <Titel>{k.titel}</Titel>
      {k.werte.length > 0 && (
        <dl className="mt-7 space-y-5">
          {k.werte.map((w, i) => (
            <div key={w.label} className="wrapped-auf" style={v(180 + i * 150)}>
              <dt className="text-xs text-foreground/60">{w.label}</dt>
              <dd className="mt-0.5 flex items-baseline justify-between gap-3">
                <span className="stat-display wrapped-glow text-[36px] leading-none">{w.wert}</span>
                {w.zusatz && <span className="text-right text-xs text-foreground/55">{w.zusatz}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {k.text && (
        <Text verz={300} className="mt-6 text-[17px]">
          {k.text}
        </Text>
      )}
      <p className="wrapped-auf mt-8 flex items-center gap-2 text-[11px] text-foreground/50" style={v(900)}>
        <ShieldCheck className="size-3.5" aria-hidden /> Bleibt privat: nie im Vergleich, nie in einem Teilbild. Keine medizinische Bewertung.
      </p>
    </Rahmen>
  );
}

function Lifetime({ k }: { k: Extract<StoryKarte, { typ: "lifetime" }> }) {
  const l = k.lifetime;
  const zuletzt = l.meilensteine.slice(-3).reverse();
  return (
    <Rahmen k={k}>
      <Eyebrow className="wrapped-auf mb-2 text-foreground/80">Gesamtkarriere — nicht nur {k.jahr}</Eyebrow>
      <Titel verz={80}>{l.ersteAktivitaet ? `Seit ${datumKurz(l.ersteAktivitaet.datum)}` : "Alle Jahre"}</Titel>
      <div className="wrapped-auf mt-6 grid grid-cols-2 gap-x-4 gap-y-5" style={v(220)}>
        {[
          ["Aktivitäten", l.aktivitaeten, "anzahl"],
          ["Trainingszeit", l.dauerS, "stunden"],
          ...(l.distanzM != null ? [["Distanz", l.distanzM, "km"]] : []),
          ...(l.hoehenmeter != null ? [["Höhenmeter", l.hoehenmeter, "hm"]] : []),
        ].map(([label, wert, format]) => (
          <div key={label as string}>
            <p className="text-xs text-foreground/60">{label as string}</p>
            <p className="text-[30px] leading-tight font-semibold">
              <GrosseZahl wert={wert as number} format={format as WertFormat} />
            </p>
          </div>
        ))}
      </div>
      {zuletzt.length > 0 && (
        <ul className="wrapped-auf mt-7 space-y-1.5 border-t border-white/10 pt-4 text-sm" style={v(520)}>
          {zuletzt.map((m) => (
            <li key={m.label} className="flex justify-between gap-3">
              <span>
                <Sparkles className="mr-1.5 inline size-3.5 text-[var(--w1)]" aria-hidden />
                {m.label}
              </span>
              <span className="text-foreground/55">{datumKurz(m.datum)}</span>
            </li>
          ))}
        </ul>
      )}
    </Rahmen>
  );
}

function Persona({ k }: { k: Extract<StoryKarte, { typ: "persona" }> }) {
  const p = k.persona;
  return (
    <Rahmen k={k} className="text-center">
      <h3 className="wrapped-auf wrapped-verlauf-text wrapped-glow text-[52px] leading-[1.02] font-semibold tracking-tight md:text-[60px]" style={v(250)}>
        {p.name}
      </h3>
      <Text verz={500} className="mt-4 text-[18px]">
        {p.untertitel}
      </Text>
      <ul className="mt-8 flex flex-wrap justify-center gap-2">
        {p.begruendung.map((b, i) => (
          <li key={b} className="wrapped-auf rounded-full border border-white/15 bg-white/6 px-3 py-1.5 text-[13px]" style={v(800 + i * 160)}>
            {b}
          </li>
        ))}
      </ul>
      <p className="wrapped-auf mt-8 text-[11px] text-foreground/45" style={v(1200)}>
        Ermittelt aus deinen Jahreszahlen — nicht zufällig.
      </p>
    </Rahmen>
  );
}

function Freigabe({ k, a }: { k: Extract<StoryKarte, { typ: "vergleich-freigabe" }>; a: KartenAktionen }) {
  return (
    <Rahmen k={k}>
      <span className="wrapped-auf mb-5 flex size-14 items-center justify-center rounded-2xl bg-white/8 text-[var(--w1)]" aria-hidden>
        <Users className="size-7" strokeWidth={1.7} />
      </span>
      <Titel verz={80}>{k.freigegeben ? "Ihr im Vergleich" : "Wie war dein Jahr im Vergleich?"}</Titel>
      {!k.freigegeben ? (
        <>
          <Text verz={220} className="mt-3">
            Teile deine Jahreswerte mit den anderen Athleten im Garmin Hub — dann siehst du auch ihre.
          </Text>
          <ul className="wrapped-auf mt-5 space-y-1.5 text-[13px] text-foreground/70" style={v(360)}>
            <li>✓ Geteilt: Aktivitäten, Zeit, Distanzen, Höhenmeter, aktive Tage, Rekorde, Entwicklung</li>
            <li>✗ Nie geteilt: Schlaf, Puls, HRV, Stress, Body Battery, Readiness, Gewicht, GPS</li>
          </ul>
          <button
            type="button"
            data-kein-tipp
            disabled={a.freigabeLaeuft}
            onClick={() => a.freigabe(true)}
            className="wrapped-auf mt-7 inline-flex h-12 items-center justify-center rounded-full bg-foreground px-6 text-[15px] font-medium text-background focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none disabled:opacity-60"
            style={v(480)}
          >
            {a.freigabeLaeuft ? "Wird freigegeben …" : "Meine Jahreswerte teilen"}
          </button>
        </>
      ) : (
        <>
          <ul className="mt-5 space-y-2 text-[15px]">
            <li className="wrapped-auf flex items-center justify-between" style={v(200)}>
              <span>Du</span>
              <span className="text-xs text-[var(--w1)]">freigegeben</span>
            </li>
            {k.partner.map((p, i) => (
              <li key={i} className="wrapped-auf flex items-center justify-between" style={v(300 + i * 120)}>
                <span>{p.name ?? "Weitere Instanz"}</span>
                <span className="text-xs text-foreground/55">
                  {{ ok: "dabei", nicht_freigegeben: "noch nicht freigegeben", nicht_erreichbar: "gerade nicht erreichbar", keine_daten: "noch keine Daten", ungueltig: "Daten unvollständig" }[p.status]}
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            data-kein-tipp
            disabled={a.freigabeLaeuft}
            onClick={() => a.freigabe(false)}
            className="wrapped-auf mt-8 self-start text-xs text-foreground/55 underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none"
            style={v(700)}
          >
            Freigabe zurückziehen
          </button>
        </>
      )}
    </Rahmen>
  );
}

/** Balkenlänge in %: der Beste füllt den Balken (bei Zeiten der Schnellste) */
function balkenBreite(r: Rangliste, wert: number): number {
  const werte = r.eintraege.map((e) => e.wert);
  const min = Math.min(...werte);
  const max = Math.max(...werte);
  if (r.format === "vo2") return max === min ? 100 : 20 + ((wert - min) / (max - min)) * 80;
  if (r.kleinerBesser) return wert > 0 ? Math.max(6, (min / wert) * 100) : 6;
  return max > 0 ? Math.max(6, (wert / max) * 100) : 6;
}

function RanglistenKarte({ k }: { k: Extract<StoryKarte, { typ: "vergleich-rangliste" }> }) {
  return (
    <Rahmen k={k}>
      <Titel>{k.titel}</Titel>
      <div className="mt-6 space-y-6">
        {k.ranglisten.map((r, i) => {
          return (
            <section key={r.id} className="wrapped-auf" style={v(200 + i * 260)} aria-label={r.titel}>
              <h4 className="mb-2 text-xs text-foreground/60">{r.titel}</h4>
              <ol className="space-y-1.5">
                {r.eintraege.map((e, j) => (
                  <li key={e.athletId} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-2">
                    <span className={cn("text-sm tabular-nums", e.rang === 1 ? "text-[var(--w1)]" : "text-foreground/50")}>{e.rang}.</span>
                    <div className="relative h-7 overflow-hidden rounded-md bg-white/5">
                      <div
                        className={cn("wrapped-balken absolute inset-y-0 left-0 rounded-md", e.eigen ? "bg-[var(--w1)]/45" : "bg-white/14")}
                        style={{ width: `${balkenBreite(r, e.wert)}%`, ...v(300 + i * 260 + j * 90) }}
                      />
                      <span className={cn("relative z-10 flex h-full items-center px-2.5 text-[13px]", e.eigen && "font-medium")}>{e.eigen ? `${e.name} (du)` : e.name}</span>
                    </div>
                    <span className="text-sm tabular-nums">{wertMitEinheit(e.wert, RANG_FORMAT[r.format])}</span>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </Rahmen>
  );
}

function Score({ k }: { k: Extract<StoryKarte, { typ: "vergleich-score" }> }) {
  const s = k.score;
  return (
    <Rahmen k={k}>
      <Eyebrow className="wrapped-auf mb-2 text-foreground/80">Gesamtwertung</Eyebrow>
      {s.sieger ? (
        <>
          <Titel verz={80}>
            <Crown className="mr-2 inline size-7 -translate-y-0.5 text-[var(--w1)]" aria-hidden />
            {s.sieger.map((x) => x.name).join(" & ")}
          </Titel>
          <ol className="mt-7 space-y-3">
            {s.eintraege.map((e, i) => (
              <li key={e.athletId} className="wrapped-auf" style={v(260 + i * 180)}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className={cn(e.eigen && "font-medium")}>
                    {e.rang}. {e.eigen ? `${e.name} (du)` : e.name}
                  </span>
                  <span className="tabular-nums">{zahl(e.score)} Punkte</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-white/6">
                  <div className={cn("wrapped-balken h-full rounded-full", e.eigen ? "bg-[var(--w1)]" : "bg-white/30")} style={{ width: `${Math.max(2, e.score)}%`, ...v(340 + i * 180) }} />
                </div>
              </li>
            ))}
          </ol>
          <p className="wrapped-auf mt-6 text-[11px] leading-snug text-foreground/50" style={v(900)}>
            Konstanz 25 % · Umfang 25 % · Entwicklung 25 % · Vielfalt 15 % · neue Bestwerte 10 %
            {s.kategorien.some((x) => !x.beruecksichtigt) && " (nicht für alle verfügbare Kategorien ausgelassen)"}. Ein spielerischer Vergleich, keine Bewertung.
          </p>
        </>
      ) : (
        <>
          <Titel verz={80}>Diesmal kein Gesamtsieger</Titel>
          <Text verz={200} className="mt-3">
            {s.grund ?? "Die Datenlage reicht nicht für einen fairen Gesamtvergleich."} Die einzelnen Ranglisten gelten trotzdem.
          </Text>
        </>
      )}
    </Rahmen>
  );
}

function Schluss({ k, a }: { k: Extract<StoryKarte, { typ: "schluss" }>; a: KartenAktionen }) {
  return (
    <div className="flex h-full flex-col justify-between px-6 pt-8 pb-6 md:px-8">
      <div>
        <h3 className="wrapped-auf text-[34px] leading-[1.08] font-semibold tracking-tight md:text-[38px]">
          Das war dein Garmin-Jahr <span className="wrapped-verlauf-text">{k.jahr}</span>.
        </h3>
        <div className="mt-5 space-y-1 text-[17px] text-foreground/85">
          {["Du hast dich bewegt.", "Du hast trainiert.", "Du hast Fortschritte gemacht."].map((z, i) => (
            <p key={z} className="wrapped-auf" style={v(300 + i * 350)}>
              {z}
            </p>
          ))}
          <p className="wrapped-auf pt-2 font-medium text-foreground" style={v(1400)}>
            Und das war erst der Anfang.
          </p>
        </div>
      </div>
      <div className="wrapped-auf grid grid-cols-2 gap-4 border-y border-white/10 py-4" style={v(1800)}>
        <div>
          <p className="text-[11px] text-foreground/60">{k.hauptzahl.label}</p>
          <p className="text-[30px] leading-tight font-semibold">
            <GrosseZahl wert={k.hauptzahl.wert} format={k.hauptzahl.format} />
          </p>
        </div>
        {k.persona && (
          <div>
            <p className="text-[11px] text-foreground/60">Deine Persona</p>
            <p className="text-[20px] leading-tight font-semibold">{k.persona}</p>
          </div>
        )}
        {k.vergleichsRang && (
          <div className="col-span-2 text-sm text-foreground/75">
            Platz {k.vergleichsRang.rang} von {k.vergleichsRang.von} im gemeinsamen Vergleich
          </div>
        )}
        {k.vorlaeufig && <p className="col-span-2 text-[11px] text-foreground/50">Vorläufig — bis zum 31. Dezember kann noch einiges dazukommen.</p>}
      </div>
      <div className="wrapped-auf flex flex-wrap gap-2.5" style={v(2100)}>
        <button type="button" data-kein-tipp onClick={a.nochmal} className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-foreground px-5 text-[15px] font-medium text-background focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none">
          Nochmal ansehen
        </button>
        <button type="button" data-kein-tipp onClick={a.teilen} className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/20 px-5 text-[15px] focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none">
          <Share2 className="size-4" aria-hidden /> Teilen
        </button>
        <button type="button" data-kein-tipp onClick={a.schliessen} className="inline-flex h-12 items-center justify-center rounded-full border border-white/20 px-5 text-[15px] focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none">
          Schliessen
        </button>
      </div>
    </div>
  );
}

/** Eine Karte darstellen */
export function StoryKarteAnsicht({ k, a, laedt = false }: { k: StoryKarte; a: KartenAktionen; laedt?: boolean }) {
  switch (k.typ) {
    case "intro":
      return <Intro k={k} laedt={laedt} />;
    case "zahl":
      return <Zahl k={k} />;
    case "aktiv":
      return <Aktiv k={k} />;
    case "monate":
      return <Monate k={k} />;
    case "wochentage":
      return <Wochentage k={k} />;
    case "top-sport":
      return <TopSport k={k} />;
    case "sport-mix":
      return <SportMix k={k} />;
    case "rekorde":
      return <Rekorde k={k} />;
    case "serie":
      return <Serie k={k} />;
    case "raster":
      return <Raster k={k} />;
    case "verlauf":
      return <Verlauf k={k} />;
    case "gesundheit":
      return <Gesundheit k={k} />;
    case "lifetime":
      return <Lifetime k={k} />;
    case "persona":
      return <Persona k={k} />;
    case "vergleich-freigabe":
      return <Freigabe k={k} a={a} />;
    case "vergleich-rangliste":
      return <RanglistenKarte k={k} />;
    case "vergleich-score":
      return <Score k={k} />;
    case "schluss":
      return <Schluss k={k} a={a} />;
  }
}

/** Kurztext für Screenreader beim Kartenwechsel */
export function karteKurztext(k: StoryKarte): string {
  switch (k.typ) {
    case "intro":
      return `Garmin Wrapped ${k.jahr}`;
    case "zahl":
      return `${k.eyebrow}: ${wertMitEinheit(k.wert, k.format)} ${k.titel}`;
    case "monate":
      return `Aktivster Monat: ${MONATE[k.aktivster - 1]}`;
    case "wochentage":
      return `Dein Trainingstag: ${WOCHENTAGE[k.aktivster]}`;
    case "top-sport":
      return `Deine Nummer eins: ${SPORT_NAME[k.sport]}`;
    case "rekorde":
      return `Rekorde ${k.titel}`;
    case "persona":
      return `Deine Persona: ${k.persona.name}`;
    case "schluss":
      return `Das war dein Garmin-Jahr ${k.jahr}`;
    default:
      return KAPITEL_NAME[k.kapitel];
  }
}
