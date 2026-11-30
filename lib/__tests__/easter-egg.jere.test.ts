import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CountdownHero } from "@/components/dashboard/countdown-hero";
import { athlet } from "@/config/athlet";

const DASHBOARD_EASTER_EGG = athlet.design.easterEgg ?? undefined;

/** Easter Egg „Jere du Sigma": klein im Header, nur auf der Dashboard-Seite */
const hero = (titelZusatz?: string) =>
  renderToStaticMarkup(
    createElement(CountdownHero, {
      wochen: 9,
      tage: 5,
      vorbei: false,
      phaseNr: 1,
      phaseName: "Grundlage",
      epDatumLang: "Do., 14. Jan. 2027",
      titelZusatz,
    })
  );

function dateien(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? dateien(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

describe("Dashboard-Easter-Egg", () => {
  it("lautet genau «Jere du Sigma»", () => {
    expect(DASHBOARD_EASTER_EGG).toBe("Jere du Sigma");
  });

  it("steht klein direkt neben dem Titel, ohne Animation und ohne eigene Karte", () => {
    const html = hero(DASHBOARD_EASTER_EGG);
    const titel = html.indexOf("Eignungsprüfung Grenadier");
    const egg = html.indexOf("Jere du Sigma");
    expect(titel).toBeGreaterThan(-1);
    expect(egg).toBeGreaterThan(titel);
    // gleiche Zeile (flex-wrap → bricht auf schmalen Geräten sichtbar um)
    expect(html.slice(0, egg)).toContain("flex flex-wrap items-baseline");
    const span = html.slice(html.lastIndexOf("<span", egg), egg);
    expect(span).toContain("text-[10px]");
    expect(span).not.toMatch(/animate|motion|transition/);
    expect(span).not.toMatch(/hidden|sm:inline|md:/); // auch mobil sichtbar
  });

  it("steht auch in der Rennrad-Kopfzeile direkt neben dem Titel „Trainingswoche“", () => {
    const html = renderToStaticMarkup(
      createElement(CountdownHero, {
        wochen: 9,
        tage: 4,
        vorbei: false,
        phaseNr: 1,
        phaseName: "x",
        epDatumLang: "Do., 14. Jan. 2027",
        titelZusatz: DASHBOARD_EASTER_EGG,
        trainingsWoche: { stunden: 4.7, block: "Block-Woche 1/4 · Aufbau 1/3" },
      })
    );
    const titel = html.indexOf("Trainingswoche");
    const egg = html.indexOf("Jere du Sigma");
    expect(titel).toBeGreaterThan(-1);
    expect(egg).toBeGreaterThan(titel);
    expect(html.slice(0, egg)).toContain("flex flex-wrap items-baseline");
  });

  it("fehlt ohne Prop — die Komponente zeigt es nicht von selbst", () => {
    expect(hero()).not.toContain("Jere du Sigma");
  });

  it("nur die Dashboard-Seite setzt es — keine andere Seite, auch nicht die Demo", () => {
    const wurzel = path.resolve(__dirname, "../..");
    const nutzer = [...dateien(path.join(wurzel, "app")), ...dateien(path.join(wurzel, "components"))]
      .filter((f) => /design\.easterEgg|Jere du Sigma/.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(wurzel, f));
    expect(nutzer).toEqual(["app/page.tsx"]);
  });
});
