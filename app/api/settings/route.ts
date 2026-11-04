import { NextRequest, NextResponse } from "next/server";
import { ladeProfil, speichereProfil, Profil } from "@/lib/profile";
import { ladeGarminZonen } from "@/lib/server/zonen-service";
import {
  ladePaceKonfiguration,
  speicherePaceKonfiguration,
  type PaceKonfiguration,
} from "@/lib/server/pace-config";
import { aktiveZonen } from "@/lib/hr-zonen";

export async function GET() {
  const profil = await ladeProfil();
  const garmin = await ladeGarminZonen();
  const pace = await ladePaceKonfiguration();
  return NextResponse.json({
    profil,
    pace,
    zonen: aktiveZonen(profil, garmin, "running"),
    zonenAktualisiert: garmin?.aktualisiert ?? null,
    zonenSportarten: garmin?.sportarten?.map((s) => s.sport) ?? [],
  });
}

interface SettingsBody extends Partial<Profil> {
  paceRefHr?: number | null;
  paceToleranzBpm?: number;
  paceQuelle?: "auto" | "manuell";
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as SettingsBody | null;
  if (!body) return NextResponse.json({ error: "Ungültiger Body" }, { status: 400 });

  const patch: Partial<Profil> = {};
  if (typeof body.hfMax === "number" && body.hfMax > 140 && body.hfMax < 230) {
    patch.hfMax = body.hfMax;
  }
  if (typeof body.ruhepuls === "number" && body.ruhepuls > 25 && body.ruhepuls < 100) {
    patch.ruhepuls = body.ruhepuls;
  }
  if (typeof body.gewichtKg === "number" && body.gewichtKg > 40 && body.gewichtKg < 160) {
    patch.gewichtKg = body.gewichtKg;
  }
  if (
    typeof body.lastZuschlagSproKmPro10kg === "number" &&
    body.lastZuschlagSproKmPro10kg >= 3 &&
    body.lastZuschlagSproKmPro10kg <= 20
  ) {
    patch.lastZuschlagSproKmPro10kg = body.lastZuschlagSproKmPro10kg;
  }

  const profil = await speichereProfil(patch);

  /* Pace-Referenz: null/auto = aus den Läufen ableiten, Zahl = manuell. */
  const pacePatch: Partial<PaceKonfiguration> = {};
  if (body.paceQuelle === "auto") {
    pacePatch.quelle = "auto";
    pacePatch.refHr = null;
  } else if (body.paceQuelle === "manuell") {
    if (
      typeof body.paceRefHr === "number" &&
      body.paceRefHr > 80 &&
      body.paceRefHr < 220
    ) {
      pacePatch.quelle = "manuell";
      pacePatch.refHr = Math.round(body.paceRefHr);
    }
  }
  if (
    typeof body.paceToleranzBpm === "number" &&
    body.paceToleranzBpm >= 1 &&
    body.paceToleranzBpm <= 12
  ) {
    pacePatch.toleranzBpm = Math.round(body.paceToleranzBpm);
  }
  const pace =
    Object.keys(pacePatch).length > 0
      ? await speicherePaceKonfiguration(pacePatch)
      : await ladePaceKonfiguration();

  return NextResponse.json({ ok: true, profil, pace });
}
