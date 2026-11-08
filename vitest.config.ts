import { defineConfig } from "vitest/config";
import path from "node:path";

/**
 * Ein Vitest-Projekt pro Athlet. Gemeinsame Tests laufen für JEDE
 * Konfiguration (die gemeinsame Codebasis muss mit allen drei funktionieren).
 * Athletenspezifische Tests heissen `*.<id>.test.ts` und laufen nur im
 * Projekt dieses Athleten. `pnpm test --project me` testet nur einen.
 */
const IDS = ["me", "joel", "jere"] as const;
const wurzel = __dirname;

export default defineConfig({
  test: {
    projects: IDS.map((id) => ({
      // Komponenten-Tests (z. B. Easter Egg) rendern TSX mit dem automatischen JSX-Runtime
      oxc: { jsx: { runtime: "automatic" as const } },
      resolve: {
        alias: {
          "@athlet/aktiv": path.resolve(wurzel, `config/athletes/${id}.ts`),
          "@": path.resolve(wurzel, "."),
        },
      },
      test: {
        name: id,
        include: ["lib/**/*.test.ts", "config/**/*.test.ts", "scripts/**/*.test.ts"],
        exclude: ["**/node_modules/**", ...IDS.filter((x) => x !== id).map((x) => `**/*.${x}.test.ts`)],
        environment: "node" as const,
        env: { ATHLETE_ID: id },
      },
    })),
  },
});
