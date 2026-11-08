import { describe, expect, it } from "vitest";
// Joëls Original-Countdown-Tests (garmin-hub-joel) gegen den gemeinsamen Countdown
import { epCountdown, restwochen as restwochenBis } from "@/lib/ep/phasen";
import { athlet } from "@/config/athlet";

const rsCountdown = (heute: string, rs: string) => {
  if (rs !== athlet.ziel.datum) throw new Error("Test erwartet den konfigurierten RS-Termin");
  const { wochen, tage, gesamtTage, vorbei } = epCountdown(heute);
  return { wochen, tage, gesamtTage, vorbei };
};
const restwochen = (heute: string, rs: string) => {
  if (rs !== athlet.ziel.datum) throw new Error("Test erwartet den konfigurierten RS-Termin");
  return restwochenBis(heute);
};

const RS_DATUM = "2027-02-15";

describe("rsCountdown", () => {
  it("zerlegt die Restzeit in Wochen und Tage", () => {
    const c = rsCountdown("2027-02-01", RS_DATUM); // 14 Tage
    expect(c).toEqual({ wochen: 2, tage: 0, gesamtTage: 14, vorbei: false });
  });

  it("zählt einzelne Resttage korrekt", () => {
    const c = rsCountdown("2027-02-05", RS_DATUM); // 10 Tage
    expect(c.wochen).toBe(1);
    expect(c.tage).toBe(3);
    expect(c.vorbei).toBe(false);
  });

  it("am RS-Start selbst: 0 Wochen, 0 Tage, nicht vorbei", () => {
    const c = rsCountdown(RS_DATUM, RS_DATUM);
    expect(c).toEqual({ wochen: 0, tage: 0, gesamtTage: 0, vorbei: false });
  });

  it("nach dem RS-Start ist der Countdown vorbei", () => {
    expect(rsCountdown("2027-02-16", RS_DATUM).vorbei).toBe(true);
  });
});

describe("restwochen", () => {
  it("rundet angebrochene Wochen auf", () => {
    expect(restwochen("2027-02-08", RS_DATUM)).toBe(1);
    expect(restwochen("2027-02-05", RS_DATUM)).toBe(2);
  });

  it("wird nie negativ", () => {
    expect(restwochen("2027-03-01", RS_DATUM)).toBe(0);
  });
});
