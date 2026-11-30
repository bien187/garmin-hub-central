/**
 * Vergleicht zwei laufende Instanzen Seite für Seite: Pixel (Screenshot),
 * sichtbarer Text und DOM-Struktur (ohne <script>, deren Aufteilung vom
 * Bundler abhängt). Gedacht für den Nachweis „Bens App bleibt identisch":
 *
 *   # Referenz (z. B. letzter Stand von athlete/me) und neuer Stand bauen/starten
 *   (cd referenz && ATHLETE_ID=me pnpm build && npx next start -p 3401) &
 *   (ATHLETE_ID=me pnpm build && ATHLETE_ID=me npx next start -p 3402) &
 *   node scripts/athlet/vergleiche-seiten.mjs http://localhost:3401 http://localhost:3402 ./vergleich
 *
 * Vergleicht die öffentlichen Demo-Seiten (feste, fiktive Daten). Lokal über
 * http werden CSP und HSTS aus den Antworten entfernt (sonst stuft der Browser
 * alle Skripte auf https hoch und rendert nichts), externe Kartenkacheln
 * werden blockiert. Bekanntes Rauschen: animierte Karten/Flyover-Canvas
 * (≈ 100 Pixel) — vorher mit Referenz gegen sich selbst messen.
 * Abweichende Screenshots landen im Ausgabeordner. Braucht `npx playwright install webkit`.
 */
import { webkit } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const [a, b, aus] = process.argv.slice(2);
mkdirSync(aus, { recursive: true });
const seiten = ["/demo", "/demo/activities", "/demo/activities/9200000001", "/demo/activities/9200000003", "/demo/plan", "/demo/plan?tab=generator", "/demo/body", "/demo/schlaf/2027-03-11", "/demo/map"];
const groessen = { mobil: { width: 390, height: 3000 }, desktop: { width: 1440, height: 3000 } };
const browser = await webkit.launch();
let alleGleich = true;
const vergleiche = async (ctx, x, y) => {
  const cmp = await ctx.newPage();
  const r = await cmp.evaluate(async ([x, y]) => {
    const lade = (b64) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = "data:image/png;base64," + b64; });
    const [i1, i2] = await Promise.all([lade(x), lade(y)]);
    if (i1.width !== i2.width || i1.height !== i2.height) return { diff: -1, gesamt: 0 };
    const c = (i) => { const k = document.createElement("canvas"); k.width = i.width; k.height = i.height; const g = k.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
    const d1 = c(i1), d2 = c(i2); let diff = 0;
    for (let p = 0; p < d1.length; p += 4) if (d1[p] !== d2[p] || d1[p + 1] !== d2[p + 1] || d1[p + 2] !== d2[p + 2]) diff++;
    return { diff, gesamt: i1.width * i1.height };
  }, [x.toString("base64"), y.toString("base64")]);
  await cmp.close();
  return r;
};
for (const [gName, vp] of Object.entries(groessen)) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, reducedMotion: "reduce" });
  await ctx.route("**/*", async (route) => {
    if (!route.request().url().startsWith("http://localhost")) return route.abort();
    const r = await route.fetch();
    const h = r.headers(); delete h["content-security-policy"]; delete h["strict-transport-security"];
    await route.fulfill({ response: r, headers: h });
  });
  const page = await ctx.newPage();
  for (const s of seiten) {
    const bilder = [], texte = [];
    for (const basis of [a, b]) {
      await page.goto(basis + s, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      texte.push(await page.evaluate(() => {
        const st = (el) => el.tagName + "." + (typeof el.className === "string" ? el.className : "") + "[" + Array.from(el.children).filter((c) => c.tagName !== "SCRIPT").map(st).join(",") + "]";
        return { t: document.body.innerText, s: st(document.body) };
      }));
      bilder.push(await page.screenshot());
    }
    const r = await vergleiche(ctx, bilder[0], bilder[1]);
    const textGleich = texte[0].t === texte[1].t, strukturGleich = texte[0].s === texte[1].s;
    const gleich = r.diff === 0 && textGleich && strukturGleich;
    const name = `${gName}${s.replace(/[/?=]/g, "_")}`;
    if (!gleich) { alleGleich = false; writeFileSync(`${aus}/${name}-original.png`, bilder[0]); writeFileSync(`${aus}/${name}-zentral.png`, bilder[1]); }
    console.log(`${gleich ? "✓" : "✗"} ${gName.padEnd(7)} ${s.padEnd(30)} Pixel ${r.diff < 0 ? "Grösse verschieden" : `${r.diff}/${r.gesamt}`} · Text ${texte[0].t.length} Zeichen ${textGleich ? "gleich" : "ABWEICHEND"} · Struktur ${strukturGleich ? "gleich" : "ABWEICHEND"}`);
  }
  await ctx.close();
}
await browser.close();
process.exit(alleGleich ? 0 : 1);
