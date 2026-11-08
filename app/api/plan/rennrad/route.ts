import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, requireSession } from "@/lib/api";
import { nurMitFeature } from "@/lib/feature-route";
import { ladeRennrad, speichereRennradAktiv } from "@/lib/server/plan-service";

const Schema = z.object({ aktiv: z.boolean() });

/** POST /api/plan/rennrad — Schalter „Rennrad einplanen" (Woche danach neu generieren) */
export async function POST(req: Request) {
  const aus = nurMitFeature("rennrad");
  if (aus) return aus;
  const nichtAuth = await requireSession();
  if (nichtAuth) return nichtAuth;
  const { data, error } = await parseBody(req, Schema);
  if (error) return error;
  await speichereRennradAktiv(data.aktiv);
  return NextResponse.json({ ok: true, rennrad: await ladeRennrad() });
}
