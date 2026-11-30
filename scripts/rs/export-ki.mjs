// Exportiert alle fitnessrelevanten Daten als eine Markdown-Datei, die man
// direkt an eine KI weitergeben kann (z. B. für die Trainingsplanung).
//
// RS-Trainingssystem (aus garmin-hub-joel 2b0cf79). Keine Personendaten im Skript:
// Name und Profil kommen aus der eigenen Datenbank (app_settings.profil), Zieltermin
// und Zielbeschreibung aus der Umgebung.
//
// Aufruf:  set -a; source .env.local; set +a; \
//          ZIEL_DATUM=2027-02-15 ZIEL_TEXT="Rekrutenschule (Schweizer Armee)" \
//          node scripts/rs/export-ki.mjs [ziel.md]
// Die Datei enthält Gesundheitsdaten: nur lokal ablegen, nie ins Repository.
import { writeFileSync } from "node:fs";
import postgres from "postgres";

const ziel = process.argv[2] ?? `fitness-export-${new Date().toISOString().slice(0, 10)}.md`;
const sql = postgres(process.env.DATABASE_URL, { prepare: false });

// ---------- Helfer ----------
const d = (x) => (x ? new Date(x).toISOString().slice(0, 10) : "");
const r = (x, n = 0) => (x == null || Number.isNaN(x) ? "" : Number(x).toFixed(n));
const min = (s) => (s == null ? "" : Math.round(s / 60));
const h = (s) => (s == null ? "" : (s / 3600).toFixed(1));
const pace = (sKm) => {
  if (!sKm || !Number.isFinite(sKm) || sKm > 1800) return "";
  const m = Math.floor(sKm / 60), s = Math.round(sKm % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};
const dauer = (s) => {
  if (s == null) return "";
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = Math.round(s % 60);
  return hh ? `${hh}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}` : `${mm}:${String(ss).padStart(2, "0")}`;
};
const tabelle = (kopf, zeilen) =>
  zeilen.length === 0
    ? "_keine Daten_\n"
    : [`| ${kopf.join(" | ")} |`, `|${kopf.map(() => "---").join("|")}|`, ...zeilen.map((z) => `| ${z.map((v) => String(v ?? "").replace(/\|/g, "/")).join(" | ")} |`)].join("\n") + "\n";
const avg = (arr) => {
  const v = arr.filter((x) => x != null && Number.isFinite(Number(x))).map(Number);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const wocheVon = (datum) => {
  const t = new Date(datum);
  const tag = (t.getUTCDay() + 6) % 7; // 0 = Montag
  t.setUTCDate(t.getUTCDate() - tag);
  return d(t);
};
const WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

// ---------- Daten laden ----------
const settings = Object.fromEntries((await sql`select key, value from app_settings`).map((x) => [x.key, x.value]));
const gespeichert = settings.profil ?? {};
const profil = {
  name: "Athlet", gewichtKg: null, groesseCm: null, ruhepuls: 60, hfMax: 190,
  gymTage: [0, 3], coreTag: 2,
  ...gespeichert,
  // gemeinsame Codebasis: Wochenbudget in Stunden (wochenBudgetH)
  wochenBudgetMin: gespeichert.wochenBudgetMin ?? (gespeichert.wochenBudgetH != null ? Math.round(gespeichert.wochenBudgetH * 60) : null),
  rsDatum: process.env.ZIEL_DATUM ?? gespeichert.rsDatum ?? "",
};
const zielText = process.env.ZIEL_TEXT ?? "Ziel";
const res = profil.hfMax - profil.ruhepuls;
const k = (f) => Math.round(profil.ruhepuls + f * res);
const zonen = [
  ["Z1", k(0.5), k(0.6)], ["Z2", k(0.6), k(0.7)], ["Z3", k(0.7), k(0.8)], ["Z4", k(0.8), k(0.9)], ["Z5", k(0.9), profil.hfMax],
];

// activity_metrics gibt es nur in älteren Datenbanken (garmin-hub-joel); sonst ohne diese Spalten
const mitMetriken = (await sql`select to_regclass('public.activity_metrics') as t`)[0]?.t != null;
const acts = mitMetriken
  ? await sql`
  select a.*, m.pace_bei_ref_hf, m.ref_hf, m.anteil_ueber_z2
  from activities a left join activity_metrics m on m.activity_id = a.id
  where a.deleted_at is null order by a.start_zeit`
  : await sql`select a.* from activities a where a.deleted_at is null order by a.start_zeit`;
const streams = Object.fromEntries((await sql`select activity_id, zeit_s, hr, distanz_m from activity_streams`).map((s) => [String(s.activity_id), s]));
const sets = await sql`select * from strength_sets order by activity_id, id`;
const health = await sql`select * from daily_health order by datum`;
const computed = await sql`select * from computed_daily order by datum`;
const plan = await sql`select * from planned_workouts order by datum`;
const muskelDatum = (await sql`select max(datum) d from muscle_state`)[0]?.d;
const muskeln = muskelDatum
  ? await sql`select muskel_id, restbelastung_prozent from muscle_state where datum = ${muskelDatum} order by restbelastung_prozent desc`
  : [];
const benchmarks = await sql`select * from benchmarks order by datum`;
await sql.end();

// ---------- Auswertungen aus Streams ----------
function zonenAusStream(s) {
  if (!s?.hr || !s?.zeit_s) return null;
  const acc = [0, 0, 0, 0, 0, 0]; // unter Z1, Z1..Z5
  for (let i = 1; i < s.hr.length; i++) {
    const hr = s.hr[i]; const dt = s.zeit_s[i] - s.zeit_s[i - 1];
    if (hr == null || !(dt > 0) || dt > 30) continue;
    let idx = 0;
    if (hr >= zonen[4][1]) idx = 5; else if (hr >= zonen[3][1]) idx = 4; else if (hr >= zonen[2][1]) idx = 3;
    else if (hr >= zonen[1][1]) idx = 2; else if (hr >= zonen[0][1]) idx = 1;
    acc[idx] += dt;
  }
  return acc;
}
function kmSplits(s) {
  if (!s?.distanz_m || !s?.zeit_s) return [];
  const out = []; let startI = 0, naechsterKm = 1000;
  for (let i = 0; i < s.distanz_m.length; i++) {
    const dist = s.distanz_m[i]; if (dist == null) continue;
    if (dist >= naechsterKm) {
      const hrs = (s.hr ?? []).slice(startI, i + 1);
      out.push({ km: naechsterKm / 1000, zeit: s.zeit_s[i] - s.zeit_s[startI], hr: avg(hrs) });
      startI = i; naechsterKm += 1000;
    }
  }
  return out;
}

// ---------- Markdown aufbauen ----------
const L = [];
const p = (...x) => L.push(...x);
const heute = new Date().toISOString().slice(0, 10);
const gesundheit = health.filter((x) => x.ruhepuls != null || x.schlaf_dauer_s != null || x.schritte != null);
const laeufe = acts.filter((a) => a.typ.includes("run"));
const kraft = acts.filter((a) => a.typ === "strength_training");

p(`# Fitness-Export ${profil.name} (Garmin) – Stand ${heute}`, "");
p(
  `> **Hinweis für die KI:** Dieser Export enthält alle Trainings-, Herz-, Schlaf- und Körperdaten von ${profil.name} aus Garmin Connect sowie die Auswertungen der eigenen Trainings-App.`,
  "> Ziel: Vorbereitung auf **" + zielText + "**" + (profil.rsDatum ? ". Termin: **" + profil.rsDatum + "**." : "."),
  "> Bitte erstelle daraus einen genaueren, realistischen Trainingsplan. Fehlende Werte sind leer, nicht 0. Zeiten sind in Lokalzeit (Europe/Zurich) bzw. als Datum angegeben.",
  ""
);

// Profil
p("## 1. Profil & Rahmenbedingungen", "");
p(tabelle(["Feld", "Wert"], [
  ["Grösse", `${profil.groesseCm} cm`],
  ["Gewicht", `${profil.gewichtKg} kg (BMI ${r(profil.gewichtKg / (profil.groesseCm / 100) ** 2, 1)})`],
  ["Ruhepuls (7-Tage-Median aus Garmin)", `${profil.ruhepuls} bpm`],
  ["HFmax", `${profil.hfMax} bpm (geschätzt, noch kein Max-Puls-Test)`],
  ["Einrückung RS", profil.rsDatum],
  ["Tage bis RS", Math.round((new Date(profil.rsDatum) - new Date(heute)) / 864e5)],
  ["Gym-Tage", profil.gymTage.map((i) => WT[i]).join(", ")],
  ["Rumpf/Core-Tag (zuhause)", WT[profil.coreTag]],
  ["Wochenbudget Training", `${profil.wochenBudgetMin} min (~${r(profil.wochenBudgetMin / 60, 1)} h)`],
  ["Zuschlag Lauf mit Zusatzlast", `${profil.lastZuschlagSproKmPro10kg} s/km pro 10 kg`],
  ...(settings.lauf_modell ? [["Geschätzte 5-km-Zeit (aus " + settings.lauf_modell.anzahlEfforts + " Läufen)", dauer(settings.lauf_modell.fuenfKmS)]] : []),
]));
p("");

// Zonen
p("## 2. Herzfrequenz-Zonen (Karvonen, Herzfrequenzreserve)", "");
p(tabelle(["Zone", "von bpm", "bis bpm", "% HFR"], zonen.map(([z, v, b], i) => [z, v, b, `${50 + i * 10}–${60 + i * 10} %`])));
p("", "Die App plant Grundlagenläufe in **Z2** (Puls unter " + zonen[1][2] + "). Die Spalten „Garmin Z1–Z5“ in den Aktivitäten stammen aus Garmins eigenen Zonen und können leicht abweichen; die Spalten „App“ sind mit den Zonen oben aus der Pulskurve berechnet.", "");

// Übersicht pro Woche
p("## 3. Wochenübersicht", "");
const wochen = new Map();
const w = (key) => { if (!wochen.has(key)) wochen.set(key, { laeufe: 0, km: 0, laufMin: 0, kraft: 0, sonst: 0, gesamtMin: 0, trimp: 0, schlaf: [], rp: [], hrv: [], ready: [] }); return wochen.get(key); };
for (const a of acts) {
  const x = w(wocheVon(a.start_zeit));
  x.gesamtMin += a.dauer_s / 60;
  if (a.typ.includes("run")) { x.laeufe++; x.km += (a.distanz_m ?? 0) / 1000; x.laufMin += a.dauer_s / 60; }
  else if (a.typ === "strength_training") x.kraft++; else x.sonst++;
}
for (const c of computed) w(wocheVon(c.datum)).trimp += c.trimp_gesamt ?? 0;
for (const g of gesundheit) {
  const x = w(wocheVon(g.datum));
  x.schlaf.push(g.schlaf_dauer_s); x.rp.push(g.ruhepuls); x.hrv.push(g.hrv_letzte_nacht); x.ready.push(g.training_readiness);
}
const ersteAktivitaet = acts[0] ? wocheVon(acts[0].start_zeit) : heute;
p(tabelle(
  ["Woche ab", "Läufe", "Lauf-km", "Lauf-min", "Kraft", "Sonstige", "Training gesamt min", "TRIMP", "Ø Schlaf h", "Ø Ruhepuls", "Ø HRV ms", "Ø Readiness"],
  [...wochen.entries()].filter(([k]) => k >= ersteAktivitaet).sort().map(([k, x]) => [
    k, x.laeufe, r(x.km, 1), r(x.laufMin), x.kraft, x.sonst, r(x.gesamtMin), r(x.trimp), r(avg(x.schlaf) / 3600, 1), r(avg(x.rp)), r(avg(x.hrv)), r(avg(x.ready)),
  ])
));
p("");

// Aktivitäten
p(`## 4. Alle Aktivitäten (${acts.length})`, "");
p(tabelle(
  ["Datum", "Wtag", "Typ", "Name", "Dauer", "km", "Pace /km", "Hm auf", "Ø HF", "Max HF", "Kadenz", "TE aerob", "TE anaerob", "Training Load", "VO2max", "kcal", "Garmin Z1–Z5 min", "App Z1–Z5 min", "% über Z2", "Pace @ Ref-HF"],
  acts.map((a) => {
    const raw = a.raw ?? {};
    const gz = [1, 2, 3, 4, 5].map((i) => raw[`hrTimeInZone_${i}`]);
    const az = zonenAusStream(streams[String(a.id)]);
    const tag = (new Date(a.start_zeit).getUTCDay() + 6) % 7;
    return [
      d(a.start_zeit), WT[tag], a.typ, a.name, dauer(a.dauer_s), r((a.distanz_m ?? 0) / 1000, 2) || "", a.typ.includes("run") ? pace(a.avg_pace) : "",
      r(a.hm_auf), r(a.avg_hr), r(a.max_hr), r(a.avg_kadenz), r(a.trainingseffekt_aerob, 1), r(a.trainingseffekt_anaerob, 1),
      r(raw.activityTrainingLoad), r(a.vo2max_wert), r(a.kalorien),
      gz.some((x) => x != null) ? gz.map((x) => min(x ?? 0)).join("/") : "",
      az ? az.slice(1).map((x) => Math.round(x / 60)).join("/") : "",
      a.anteil_ueber_z2 != null ? r(a.anteil_ueber_z2 * 100) : "",
      a.pace_bei_ref_hf ? `${pace(a.pace_bei_ref_hf)} @${a.ref_hf}` : "",
    ];
  })
));
p("", "_TE = Garmin Training Effect (0–5). Pace @ Ref-HF = Median-Pace bei Referenzpuls (Mitte Z2), der wichtigste Fortschrittsindikator für die Grundlagenausdauer._", "");

// km-Splits
p("## 5. Kilometer-Splits der Läufe", "");
for (const a of laeufe) {
  const sp = kmSplits(streams[String(a.id)]);
  if (!sp.length) continue;
  p(`- **${d(a.start_zeit)} ${a.name ?? ""}** (${r(a.distanz_m / 1000, 2)} km): ` + sp.map((s) => `km${s.km} ${pace(s.zeit)}${s.hr ? `@${r(s.hr)}` : ""}`).join(", "));
}
p("", "_Format: km-Nr. Pace@Ø-Puls. Gehpausen (Run-Walk) sind in der Pace enthalten._", "");

// Kraft
p(`## 6. Krafttrainings (${kraft.length}) – Sätze`, "");
const setsProAkt = new Map();
for (const s of sets) { const key = String(s.activity_id); if (!setsProAkt.has(key)) setsProAkt.set(key, []); setsProAkt.get(key).push(s); }
for (const a of kraft) {
  const ss = setsProAkt.get(String(a.id)) ?? [];
  p(`### ${d(a.start_zeit)} – ${a.name ?? "Krafttraining"} (${dauer(a.dauer_s)}, Ø HF ${r(a.avg_hr)}${a.manual_muscle_template ? `, Vorlage: ${a.manual_muscle_template}` : ""})`);
  if (!ss.length) { p("_keine Satzdetails erfasst_", ""); continue; }
  p(ss.map((s) => `${s.uebung_name === "UNKNOWN" ? "Übung unbekannt" : s.uebung_name}: ${s.saetze}×${s.wdh ?? "?"}${s.gewicht_kg ? ` @ ${r(s.gewicht_kg, 1)} kg` : ""}`).join("; "), "");
}
p("_Übungsnamen sind Garmin-Kategorien und von der Uhr automatisch erkannt, daher nicht immer exakt._", "");

// Tägliche Gesundheit
p(`## 7. Tägliche Gesundheits- und Schlafdaten (${gesundheit.length} Tage)`, "");
p(tabelle(
  ["Datum", "Ruhepuls", "7T-Ø RP", "HRV ms", "HRV-Status", "Schlaf h", "Sleep Score", "Tief min", "REM min", "Readiness", "BB min", "BB max", "BB geladen", "Ø Stress", "Schritte", "Intensitätsmin (mod/vig)", "Ø SpO2", "Min SpO2", "Atemfreq. min–max", "Aktiv-kcal"],
  gesundheit.map((g) => {
    const s = g.raw?.stats ?? {};
    return [
      d(g.datum), r(g.ruhepuls), r(s.lastSevenDaysAvgRestingHeartRate), r(g.hrv_letzte_nacht), g.hrv_status ?? "",
      h(g.schlaf_dauer_s), r(g.schlaf_score), min(g.tiefschlaf_s), min(g.rem_s), r(g.training_readiness),
      r(g.body_battery_min), r(g.body_battery_max), r(s.bodyBatteryChargedValue), r(g.stress_avg), g.schritte ?? "",
      s.moderateIntensityMinutes != null ? `${s.moderateIntensityMinutes}/${s.vigorousIntensityMinutes ?? 0}` : "",
      r(s.averageSpo2), r(s.lowestSpo2),
      s.lowestRespirationValue != null ? `${r(s.lowestRespirationValue)}–${r(s.highestRespirationValue)}` : "", r(s.activeKilocalories),
    ];
  })
));
p("", "_Readiness = Garmin Training Readiness (0–100). BB = Body Battery. Schlafwerte gehören zur Nacht vor dem Datum._", "");

// Belastung
p("## 8. Trainingsbelastung (Fitness/Ermüdung, täglich)", "");
p("CTL = Fitness (42-Tage-Schnitt TRIMP), ATL = Ermüdung (7 Tage), TSB = Form (CTL − ATL), ACWR = akute/chronische Belastung (Sweet-Spot 0.8–1.3, > 1.5 = Verletzungsrisiko).", "");
p(tabelle(["Datum", "TRIMP", "CTL", "ATL", "TSB", "ACWR", "Lauf-km", "Hm", "Effizienz-Index"],
  computed.filter((c) => c.trimp_gesamt > 0 || c.ctl > 0).map((c) => [d(c.datum), r(c.trimp_gesamt), r(c.ctl, 1), r(c.atl, 1), r(c.tsb, 1), r(c.acwr, 2), r(c.lauf_km, 1), r(c.hm), r(c.effizienz_index, 3)])));
p("");

// Muskeln
if (muskeln.length) {
  p(`## 9. Aktuelle Muskel-Restbelastung (${d(muskelDatum)})`, "");
  p(muskeln.map((m) => `${m.muskel_id}: ${r(m.restbelastung_prozent)} %`).join(", "), "");
}

// Plan
p(`## 10. Bisheriger Trainingsplan der App (${plan.length} Einheiten) und Umsetzung`, "");
const st = plan.reduce((acc, x) => ((acc[x.status] = (acc[x.status] ?? 0) + 1), acc), {});
p("Status-Verteilung: " + Object.entries(st).map(([k2, v]) => `${k2} ${v}`).join(", "), "");
p(tabelle(["Datum", "Wtag", "Typ", "Titel", "Dauer min", "Status", "Beschreibung"],
  plan.map((x) => [d(x.datum), WT[(new Date(x.datum).getUTCDay() + 6) % 7], x.typ, x.titel, x.dauer_min, x.status, (x.beschreibung ?? "").replace(/\n/g, " ")])));
p("");
const hinweise = Object.entries(settings).filter(([k2, v]) => k2.startsWith("plan_hinweise_") && v?.length).sort();
if (hinweise.length) {
  p("### Wochenhinweise der App", "");
  for (const [k2, v] of hinweise) p(`- Woche ab ${k2.replace("plan_hinweise_", "")}: ${v.join(" ")}`);
  p("");
}

// Benchmarks
p("## 11. Manuelle Messwerte (Liegestütze, Plank, Gewicht, Befinden …)", "");
p(tabelle(["Datum", "Typ", "Wert", "Notiz"], benchmarks.map((b) => [d(b.datum), b.typ, b.wert, b.notiz ?? ""])));

writeFileSync(ziel, L.join("\n"));
console.log(`Export geschrieben: ${ziel} (${(L.join("\n").length / 1024).toFixed(0)} KB)`);
