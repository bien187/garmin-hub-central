import { SignJWT } from "jose";
const [port, id] = process.argv.slice(2);
const token = await new SignJWT({ sub: id }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode("smoke-secret-0123456789"));
const hol = async (p) => { const r = await fetch(`http://localhost:${port}${p}`, { headers: { cookie: `ghq_session=${token}` }, redirect: "manual" }); return [r.status, await r.text()]; };
const erwart = {
  me:   { "/": ["Eignungsprüfung Grenadier", "EP-Noten"], "/plan": ["Probe-EP", "Benchmarks"], nicht: ["Jere du Sigma", "Rekrutenschule", ">Werte<"] },
  jere: { "/": ["Eignungsprüfung Grenadier", "Jere du Sigma"], "/plan": ["Probe-EP"], nicht: ["Rekrutenschule", ">Werte<"] },
  joel: { "/": ["Rekrutenschule Stingersoldat"], "/plan": [">Werte<"], nicht: ["Jere du Sigma", "EP-Noten", "Probe-EP", "Eignungsprüfung"] },
}[id];
let ok = true;
for (const p of ["/", "/plan", "/settings", "/activities", "/body"]) {
  const [s, html] = await hol(p);
  const fehlt = (erwart[p] ?? []).filter((m) => !html.includes(m));
  const fremd = erwart.nicht.filter((m) => (p === "/" || p === "/plan") && html.includes(m));
  if (s !== 200 || fehlt.length || fremd.length) ok = false;
  console.log(`${id} ${p} ${s}${fehlt.length ? " FEHLT " + fehlt : ""}${fremd.length ? " FREMD " + fremd : ""}`);
}
const [demo] = await hol("/demo");
console.log(`${id} /demo ${demo} (erwartet ${id === "me" ? 200 : 404})`);
if ((id === "me") !== (demo === 200)) ok = false;
const [api] = await (async () => { const r = await fetch(`http://localhost:${port}/api/messwerte`); return [r.status]; })();
console.log(`${id} /api/messwerte ohne Session: ${api}`);
process.exit(ok ? 0 : 1);
