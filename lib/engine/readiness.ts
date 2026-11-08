/**
 * Bereitschafts-Ampel aus Training Readiness, Body Battery, HRV, Schlaf —
 * reine Funktion (aus components/dashboard/readiness-card.tsx ausgelagert,
 * damit Dashboard und Plan-Generator dieselbe Bewertung nutzen).
 */
export interface ReadinessDaten {
  trainingReadiness: number | null;
  bodyBatteryMax: number | null;
  hrvStatus: string | null;
  hrvLetzteNacht: number | null;
  schlafScore: number | null;
  ruhepuls: number | null;
}

export type Ampel = "gruen" | "gelb" | "rot" | "unbekannt";

export function bewerteReadiness(d: ReadinessDaten): {
  gesamt: Ampel;
  satz: string;
  einzel: { label: string; wert: string; ampel: Ampel }[];
} {
  const einzel: { label: string; wert: string; ampel: Ampel }[] = [];

  const readinessAmpel: Ampel =
    d.trainingReadiness == null
      ? "unbekannt"
      : d.trainingReadiness >= 60
        ? "gruen"
        : d.trainingReadiness >= 35
          ? "gelb"
          : "rot";
  einzel.push({
    label: "Readiness",
    wert: d.trainingReadiness != null ? String(Math.round(d.trainingReadiness)) : "–",
    ampel: readinessAmpel,
  });

  const bbAmpel: Ampel =
    d.bodyBatteryMax == null
      ? "unbekannt"
      : d.bodyBatteryMax >= 70
        ? "gruen"
        : d.bodyBatteryMax >= 45
          ? "gelb"
          : "rot";
  einzel.push({
    label: "Body Battery",
    wert: d.bodyBatteryMax != null ? String(Math.round(d.bodyBatteryMax)) : "–",
    ampel: bbAmpel,
  });

  const hrvAmpel: Ampel =
    d.hrvStatus == null
      ? "unbekannt"
      : d.hrvStatus.toUpperCase() === "BALANCED"
        ? "gruen"
        : d.hrvStatus.toUpperCase() === "UNBALANCED"
          ? "gelb"
          : "rot";
  einzel.push({
    label: "HRV",
    wert: d.hrvLetzteNacht != null ? `${Math.round(d.hrvLetzteNacht)}` : "–",
    ampel: hrvAmpel,
  });

  const schlafAmpel: Ampel =
    d.schlafScore == null
      ? "unbekannt"
      : d.schlafScore >= 75
        ? "gruen"
        : d.schlafScore >= 55
          ? "gelb"
          : "rot";
  einzel.push({
    label: "Schlaf",
    wert: d.schlafScore != null ? String(Math.round(d.schlafScore)) : "–",
    ampel: schlafAmpel,
  });

  einzel.push({
    label: "Ruhepuls",
    wert: d.ruhepuls != null ? String(Math.round(d.ruhepuls)) : "–",
    ampel: "unbekannt",
  });

  const relevante = einzel.map((e) => e.ampel).filter((a) => a !== "unbekannt");
  const rot = relevante.filter((a) => a === "rot").length;
  const gelb = relevante.filter((a) => a === "gelb").length;
  let gesamt: Ampel = "unbekannt";
  let satz = "Noch keine Gesundheitsdaten — zuerst synchronisieren.";
  if (relevante.length > 0) {
    if (rot >= 2 || (rot >= 1 && gelb >= 2)) {
      gesamt = "rot";
      satz = "Rot: Heute Intervalle gegen Z2 tauschen oder Ruhetag vorziehen.";
    } else if (rot >= 1 || gelb >= 2) {
      gesamt = "gelb";
      satz = "Gelb: Locker trainieren geht — die harte Einheit besser verschieben.";
    } else {
      gesamt = "gruen";
      satz = "Grün: Heute ist der harte Tag des Plans machbar.";
    }
  }
  return { gesamt, satz, einzel };
}

