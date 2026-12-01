import { notFound } from "next/navigation";
import { DatenAnsicht } from "@/components/daten/daten-ansicht";
import { feature } from "@/config/athlet";

export const metadata = { title: "Daten" };

/** Seite „Daten" — nur mit features.datenSeite (Jere) */
export default function DatenPage() {
  if (!feature("datenSeite")) notFound();
  return <DatenAnsicht />;
}
