import { NextRequest, NextResponse } from "next/server";
import { ladeProfil, speichereProfil, Profil } from "@/lib/profile";
import { WochentagIndex } from "@/lib/profil-typen";

function istWochentagListe(v: unknown): v is WochentagIndex[] {
  return (
    Array.isArray(v) &&
    v.length > 0 &&
    v.length <= 7 &&
    v.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) &&
    new Set(v).size === v.length
  );
}

export async function GET() {
  const profil = await ladeProfil();
  return NextResponse.json({ profil });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Partial<Profil> | null;
  if (!body) return NextResponse.json({ error: "Ungültiger Body" }, { status: 400 });

  const patch: Partial<Profil> = {};
  if (typeof body.hfMax === "number" && body.hfMax > 140 && body.hfMax < 230) {
    patch.hfMax = body.hfMax;
  }
  if (typeof body.ruhepuls === "number" && body.ruhepuls > 25 && body.ruhepuls < 100) {
    patch.ruhepuls = body.ruhepuls;
  }
  if (typeof body.gewichtKg === "number" && body.gewichtKg > 40 && body.gewichtKg < 250) {
    patch.gewichtKg = body.gewichtKg;
  }
  if (typeof body.groesseCm === "number" && body.groesseCm > 120 && body.groesseCm < 230) {
    patch.groesseCm = body.groesseCm;
  }
  if (typeof body.rsDatum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.rsDatum)) {
    patch.rsDatum = body.rsDatum;
  }
  if (istWochentagListe(body.gymTage)) {
    patch.gymTage = [...body.gymTage].sort((a, b) => a - b);
  }
  if (
    Number.isInteger(body.coreTag) &&
    (body.coreTag as number) >= 0 &&
    (body.coreTag as number) <= 6
  ) {
    patch.coreTag = body.coreTag;
  }
  if (
    typeof body.wochenBudgetMin === "number" &&
    body.wochenBudgetMin >= 60 &&
    body.wochenBudgetMin <= 1500
  ) {
    patch.wochenBudgetMin = Math.round(body.wochenBudgetMin);
  }
  if (
    typeof body.lastZuschlagSproKmPro10kg === "number" &&
    body.lastZuschlagSproKmPro10kg >= 3 &&
    body.lastZuschlagSproKmPro10kg <= 20
  ) {
    patch.lastZuschlagSproKmPro10kg = body.lastZuschlagSproKmPro10kg;
  }

  const gewichtOk = (v: unknown): v is number => typeof v === "number" && v > 40 && v < 250;
  if (gewichtOk(body.startGewichtKg)) patch.startGewichtKg = body.startGewichtKg;
  if (gewichtOk(body.zielGewichtKg)) patch.zielGewichtKg = body.zielGewichtKg;
  if (typeof body.geburtsjahr === "number" && body.geburtsjahr > 1940 && body.geburtsjahr < 2020) {
    patch.geburtsjahr = Math.round(body.geburtsjahr);
  }

  const profil = await speichereProfil(patch);
  return NextResponse.json({ ok: true, profil });
}
