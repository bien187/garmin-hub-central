/**
 * Anzeige-Helfer der Gym-Seiten. Uhrzeiten ausdrücklich in Europe/Zurich —
 * die Seiten werden auf dem Server (UTC) gerendert.
 */
const ZEIT_ZUERICH = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit" });

export function startZeitZuerich(iso: string): string {
  return ZEIT_ZUERICH.format(new Date(iso));
}

/** Trainingsdauer in Minuten, z. B. „62 Min"; null → null */
export function dauerMinuten(s: number | null): string | null {
  return s != null && s > 0 ? `${Math.round(s / 60)} Min` : null;
}

export function mehrzahl(n: number, eins: string, viele: string): string {
  return `${n} ${n === 1 ? eins : viele}`;
}
