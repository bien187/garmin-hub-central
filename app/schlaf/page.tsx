import { redirect } from "next/navigation";
import { heuteIso } from "@/lib/format";
import { letzteSchlafNacht } from "@/lib/server/sleep-service";

export const dynamic = "force-dynamic";

/** /schlaf → letzte Nacht mit Daten (sonst heute, dort erscheint der Leerzustand) */
export default async function SchlafEinstieg() {
  const heute = heuteIso();
  const datum = await letzteSchlafNacht(heute).catch(() => null);
  redirect(`/schlaf/${datum ?? heute}`);
}
