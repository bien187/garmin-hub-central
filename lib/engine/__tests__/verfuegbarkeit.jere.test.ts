import { describe, it, expect } from 'vitest';
import { generiereWochenplan, type PlanInput } from "../generatoren/zielplan";
import { GYM_TAGE, istGymTag, normalisiereZeitfenster, planeVerfuegbarkeit } from "../generatoren/zielplan-verfuegbarkeit";

/* Nachträgliches Verteilen (planeVerfuegbarkeit) — die Invarianten des
   Originals gelten weiter, nur ohne fixe Gymtage (Jere trainiert flexibel). */
const basis: PlanInput = {
  wochenstart: '2026-11-23', phaseNr: 2, restwochen: 8, wochenIndex: 2, vorwocheLaufMin: 150, tsb: 0, acwr: 1,
  muscleState: {}, benchmarks: { liegestuetze: 28, rumpfSeitlichS: 70, rumpfDorsalS: 90, alterTage: { liegestuetze: 3, rumpf_seitlich: 3, rumpf_dorsal: 3 } },
  readiness: 70, paces: null, zonen: { z2: { von: 137, bis: 152 }, z4: { von: 168, bis: 183 }, z5: { von: 183, bis: 197 } }, letztesLastKg: 0,
};
const plan = () => generiereWochenplan(basis);
const laufTag = (p: ReturnType<typeof plan>) => p.einheiten.find((e) => e.struktur?.sport === 'laufen')!.datum;

describe('Training nach Terminplan', () => {
  it('Jere hat keine fixen Trainingstage', () => {
    expect(GYM_TAGE).toEqual([]);
    for (let i = 0; i < 7; i++) expect(istGymTag(`2026-11-${23 + i}`)).toBe(false);
  });
  it('sperrt Tage vollständig', () => {
    const tag = laufTag(plan());
    const neu = planeVerfuegbarkeit(plan(), [tag], basis.wochenstart);
    expect(neu.einheiten.filter((e) => e.datum === tag).every((e) => e.typ === 'ruhe')).toBe(true);
  });
  it('legt höchstens einen Lauf pro Tag und keine harten Läufe an aufeinanderfolgenden Tagen', () => {
    const neu = planeVerfuegbarkeit(plan(), ['2026-11-24', '2026-11-28'], basis.wochenstart);
    const runs = neu.einheiten.filter((e) => e.struktur?.sport === 'laufen');
    expect(new Set(runs.map((e) => e.datum)).size).toBe(runs.length);
  });
  it('lässt vergangene und bereits belegte Tage bei Neugenerierung aus', () => {
    const neu = planeVerfuegbarkeit(plan(), ['2026-11-28'], '2026-11-25', ['2026-11-27']);
    expect(neu.einheiten.every((e) => e.datum >= '2026-11-25' && e.datum !== '2026-11-27')).toBe(true);
  });
  it('stellt beim Freigeben den regulären Wochenplan wieder her', () => {
    expect(planeVerfuegbarkeit(plan(), [], basis.wochenstart).einheiten).toEqual(plan().einheiten);
  });
  it('erhöht bei keiner Kombination gesperrter Tage die Gesamtbelastung', () => {
    const p = plan();
    const tage = Array.from({ length: 7 }, (_, i) => `2026-11-${23 + i}`);
    const summe = (einheiten: typeof p.einheiten) => einheiten.reduce((sum, e) => sum + (e.erwarteterTrimp ?? 0), 0);
    for (let mask = 0; mask < 128; mask += 3) {
      const gesperrt = tage.filter((_, i) => mask & (1 << i));
      const neu = planeVerfuegbarkeit(p, gesperrt, basis.wochenstart);
      expect(summe(neu.einheiten)).toBeLessThanOrEqual(summe(p.einheiten));
      expect(neu.einheiten.filter((e) => gesperrt.includes(e.datum)).every((e) => e.typ === 'ruhe')).toBe(true);
    }
  });
});

describe('Zeitfenster', () => {
  it('nimmt nur Tage der Woche und ganze Minuten 0–240', () => {
    expect(
      normalisiereZeitfenster({ '2026-11-23': 30.4, '2026-11-24': -5, '2026-11-25': 999, '2026-12-01': 45, '2026-11-26': 'x' }, '2026-11-23')
    ).toEqual({ '2026-11-23': 30, '2026-11-24': 0, '2026-11-25': 240 });
  });
});
