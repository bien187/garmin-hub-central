import { afterEach, describe, expect, it, vi } from "vitest";
import { einmalNeuLaden, fehlerEintrag, istNachladeFehler } from "../client-fehler";

describe("istNachladeFehler — veraltete Programmteile nach einem Deployment", () => {
  it("erkennt Chunk-/Modul-Ladefehler (Chrome, Safari, Firefox)", () => {
    const fall = (name: string, message: string) => Object.assign(new Error(message), { name });
    expect(istNachladeFehler(fall("ChunkLoadError", "Loading chunk 123 failed."))).toBe(true);
    expect(istNachladeFehler(new Error("Failed to fetch dynamically imported module: /_next/static/x.js"))).toBe(true);
    expect(istNachladeFehler(new TypeError("Importing a module script failed."))).toBe(true);
    expect(istNachladeFehler(new Error("error loading dynamically imported module"))).toBe(true);
  });
  it("gewöhnliche Fehler nicht", () => {
    expect(istNachladeFehler(new TypeError("Cannot read properties of null (reading 'map')"))).toBe(false);
    expect(istNachladeFehler(null)).toBe(false);
  });
});

describe("einmalNeuLaden — keine Neuladen-Schleife", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function speicher() {
    const daten = new Map<string, string>();
    return { getItem: (k: string) => daten.get(k) ?? null, setItem: (k: string, v: string) => void daten.set(k, v) };
  }

  it("lädt einmal neu, innerhalb einer Minute nicht erneut, danach wieder", () => {
    const reload = vi.fn();
    vi.stubGlobal("window", { location: { reload } });
    const s = speicher();
    expect(einmalNeuLaden(1_000_000, s)).toBe(true);
    expect(einmalNeuLaden(1_030_000, s)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(einmalNeuLaden(1_070_000, s)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("ohne Speicher (privater Modus) kein automatisches Neuladen", () => {
    expect(einmalNeuLaden(1, null)).toBe(false);
  });
});

describe("fehlerEintrag — kurz und datenarm", () => {
  it("Name, Text (gekürzt), Ort, Pfad, optional Digest", () => {
    const e = Object.assign(new TypeError("x".repeat(500)), { digest: "abc" });
    const r = fehlerEintrag(e, "seite", "/activities/123");
    expect(r.nachricht.startsWith("TypeError: x")).toBe(true);
    expect(r.nachricht.length).toBe(300);
    expect(r).toMatchObject({ digest: "abc", ort: "seite", pfad: "/activities/123" });
    expect(fehlerEintrag("kaputt", "global", "/")).toEqual({ nachricht: "Error: kaputt", ort: "global", pfad: "/" });
  });
});
