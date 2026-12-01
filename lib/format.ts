/** Sekunden → "h:mm:ss" bzw. "m:ss" */
export function formatDauer(s: number): string {
  const sec = Math.round(s);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const rest = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  return `${m}:${String(rest).padStart(2, "0")}`;
}

/** Pace in s/km → "m:ss/km" */
export function formatPace(sProKm: number | null | undefined): string {
  if (!sProKm || !isFinite(sProKm) || sProKm <= 0) return "–";
  const m = Math.floor(sProKm / 60);
  const s = Math.round(sProKm % 60);
  if (s === 60) return `${m + 1}:00/km`;
  return `${m}:${String(s).padStart(2, "0")}/km`;
}

export function formatKm(meter: number | null | undefined, dezimal = 2): string {
  if (meter == null) return "–";
  return `${(meter / 1000).toFixed(dezimal)} km`;
}

export function formatHm(meter: number | null | undefined): string {
  if (meter == null) return "–";
  return `${Math.round(meter)} Hm`;
}

/** ISO-Datum (yyyy-mm-dd) in lokaler Zeit */
export function isoDatum(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const t = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${t}`;
}

/**
 * Versatz der App-Uhr in ms. Bleibt in der regulären App immer 0; nur die
 * öffentliche Demo (`components/demo/demo-rahmen.tsx`) setzt ihn im Browser,
 * damit „heute" dem fiktiven Datenstand entspricht. Auf dem Server nie gesetzt.
 */
let uhrVersatzMs = 0;

export function setzeUhrVersatz(ms: number): void {
  if (typeof window === "undefined") return; // Server: immer echte Zeit
  uhrVersatzMs = ms;
}

/** Aktuelle App-Zeit in ms (Date.now() + Demo-Versatz) */
export function jetztMs(): number {
  return Date.now() + uhrVersatzMs;
}

const ZURICH_DATUM = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit" });

/**
 * Kalendertag (yyyy-mm-dd) eines Zeitpunkts in Schweizer Zeit — unabhängig
 * von der Zeitzone des Servers (Vercel läuft in UTC). (RS-Trainingssystem)
 */
export function lokalDatum(d: Date): string {
  return ZURICH_DATUM.format(d);
}

export function heuteIso(): string {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(jetztMs()));
}

export function addTage(iso: string, tage: number): string {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + tage);
  return isoDatum(d);
}

/** Differenz zweier ISO-Daten in Tagen (b − a) */
export function tageDiff(a: string, b: string): number {
  const da = new Date(a + "T12:00:00").getTime();
  const db = new Date(b + "T12:00:00").getTime();
  return Math.round((db - da) / 86_400_000);
}

/** Montag der Woche eines ISO-Datums */
export function montagVon(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  const wd = (d.getDay() + 6) % 7; // Mo=0
  d.setDate(d.getDate() - wd);
  return isoDatum(d);
}

export function formatDatum(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("de-CH", { day: "numeric", month: "short" });
}

export function formatDatumLang(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("de-CH", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** „Mi 18.11.2026" — Wochentag kurz + numerisches Datum */
export function formatDatumNumerisch(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  const wt = d.toLocaleDateString("de-CH", { weekday: "short" }).replace(".", "");
  const datum = d.toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit", year: "numeric" });
  return `${wt} ${datum}`;
}

/** „Sa 7.11." — Wochentag kurz ohne Punkt + Tag.Monat (für Hinweise) */
export function formatDatumKurz(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  const wt = d.toLocaleDateString("de-CH", { weekday: "short" }).replace(".", "");
  return `${wt} ${d.getDate()}.${d.getMonth() + 1}.`;
}

export function formatZeit(d: Date): string {
  return d.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
}

/** Pace ohne Einheit („5:12") — null/ungültig → „–" */
export function formatPaceKurz(sProKm: number | null | undefined): string {
  if (!sProKm || !isFinite(sProKm) || sProKm <= 0) return "–";
  const m = Math.floor(sProKm / 60);
  const s = Math.round(sProKm % 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, "0")}`;
}

/** Sekunden → „3:45" (Stunden:Minuten) für Trainingszeiten */
export function formatStundenMinuten(s: number): string {
  const min = Math.round(s / 60);
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
}

/** „Heute", „Morgen", „Gestern" oder „Mi, 25. Nov." relativ zu `heute` */
export function relativerTag(datum: string, heute: string): string {
  const diff = tageDiff(heute, datum);
  if (diff === 0) return "Heute";
  if (diff === 1) return "Morgen";
  if (diff === -1) return "Gestern";
  const d = new Date(datum + "T12:00:00");
  return d.toLocaleDateString("de-CH", { weekday: "short", day: "numeric", month: "short" });
}

/** Stunde (0–23) eines Zeitpunkts in Europe/Zurich */
export function stundeZuerich(ms: number): number {
  const teil = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "numeric", hourCycle: "h23" })
    .formatToParts(new Date(ms))
    .find((p) => p.type === "hour");
  return teil ? Number(teil.value) : new Date(ms).getHours();
}

/** Begrüssung nach Tageszeit */
export function tageszeitGruss(stunde: number): string {
  if (stunde >= 5 && stunde < 11) return "Guten Morgen";
  if (stunde >= 11 && stunde < 17) return "Hallo";
  if (stunde >= 17 && stunde < 23) return "Guten Abend";
  return "Hallo, Nachteule";
}

const ZUERICH_DATUM = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Zurich",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const ZUERICH_ZEIT = new Intl.DateTimeFormat("de-CH", {
  timeZone: "Europe/Zurich",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * Datenstand des letzten Syncs in Europe/Zurich: „Stand 06:35" (heute),
 * „Stand gestern 19:42", sonst „Stand 28.11. 19:42".
 */
export function syncStandText(zeitpunktMs: number, jetzt: number): string {
  const tag = ZUERICH_DATUM.format(new Date(zeitpunktMs));
  const zeit = ZUERICH_ZEIT.format(new Date(zeitpunktMs));
  const diff = tageDiff(tag, ZUERICH_DATUM.format(new Date(jetzt)));
  if (diff <= 0) return `Stand ${zeit}`;
  if (diff === 1) return `Stand gestern ${zeit}`;
  const [, m, t] = tag.split("-");
  return `Stand ${Number(t)}.${Number(m)}. ${zeit}`;
}
