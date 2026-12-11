/**
 * Testhilfen für Garmin Wrapped: fiktive Aktivitäten und Gesundheitstage.
 * (Kein Test selbst — wird von den wrapped-*.test.ts importiert.)
 */
import type { RohAktivitaet, RohGesundheitsTag } from "@/lib/engine/wrapped/typen";
import type { WrappedEingabe } from "@/lib/engine/wrapped";

let naechsteId = 1;

/** Aktivität mit Start in UTC (ISO) */
export function akt(p: Partial<RohAktivitaet> & { start: string; typ?: string }): RohAktivitaet {
  return {
    id: p.id ?? naechsteId++,
    typ: p.typ ?? "running",
    name: p.name ?? null,
    startZeit: new Date(p.start),
    dauerS: p.dauerS ?? 3600,
    distanzM: p.distanzM !== undefined ? p.distanzM : 10_000,
    hmAuf: p.hmAuf !== undefined ? p.hmAuf : 100,
    vo2max: p.vo2max ?? null,
    teAnaerob: p.teAnaerob ?? null,
  };
}

/** Eine Aktivität pro Tag über `tage` Tage ab `von` (07:00 UTC) */
export function serie(von: string, tage: number, p: Partial<RohAktivitaet> & { typ?: string } = {}, jedeNTage = 1): RohAktivitaet[] {
  const out: RohAktivitaet[] = [];
  for (let i = 0; i < tage; i += jedeNTage) {
    const d = new Date(von + "T07:00:00Z");
    d.setUTCDate(d.getUTCDate() + i);
    out.push(akt({ ...p, id: undefined, start: d.toISOString() }));
  }
  return out;
}

export function gesundheitsTage(von: string, tage: number, f: (i: number) => Partial<RohGesundheitsTag>): RohGesundheitsTag[] {
  return Array.from({ length: tage }, (_, i) => {
    const d = new Date(von + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + i);
    return {
      datum: d.toISOString().slice(0, 10),
      ruhepuls: null,
      hrv: null,
      stress: null,
      bodyBatteryMax: null,
      readiness: null,
      schritte: null,
      schlafDauerS: null,
      schlafScore: null,
      ...f(i),
    };
  });
}

export function eingabe(p: Partial<WrappedEingabe> & { aktivitaeten: RohAktivitaet[] }): WrappedEingabe {
  return {
    jahr: 2026,
    heute: "2026-12-11",
    bestzeiten: {},
    bestzeitenUnvollstaendig: false,
    fitnessTage: [],
    aerob: null,
    gesundheitTage: [],
    naechte: [],
    ...p,
  };
}
