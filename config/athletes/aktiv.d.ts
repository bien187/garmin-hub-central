/**
 * `@athlet/aktiv` ist ein Build-Alias auf GENAU EINE Datei
 * `config/athletes/<ATHLETE_ID>.ts` (next.config.ts, vitest.config.ts).
 * Diese Deklaration liefert nur den Typ.
 */
declare module "@athlet/aktiv" {
  const athlet: Readonly<import("@/config/athletes/schema").AthletenKonfiguration>;
  export default athlet;
}
