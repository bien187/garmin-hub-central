#!/usr/bin/env bash
# Lokaler Schutz: Der Gym-Bereich (persönliche Erweiterung, docs/GYM.md) darf
# nur auf die Branch `ben` gepusht werden — nie auf main, athlete/* oder
# feature/*. Ergänzt den Leckschutz der CI (der greift erst beim Pull Request).
#
# Installation (einmalig, auf jeder Arbeitskopie):
#   install -m 755 scripts/git/pre-push-gym-schutz.sh .git/hooks/pre-push
# (Kopie statt Symlink: schützt auch, wenn main ausgecheckt ist und die
# Datei im Arbeitsordner fehlt.)
#
# Git ruft den Hook mit Zeilen "<lokale-ref> <lokale-sha> <remote-ref> <remote-sha>"
# auf stdin auf. Ein Exit-Code ≠ 0 bricht den Push ab.

set -euo pipefail

ERLAUBT="refs/heads/ben"
GYM_PFADE=(docs/GYM.md lib/gym app/gym app/api/gym components/gym drizzle/gym lib/db/schema-gym.ts)
NULL_SHA="0000000000000000000000000000000000000000"

fehler=0
while read -r lokal_ref lokal_sha remote_ref _remote_sha; do
  [[ "$lokal_sha" == "$NULL_SHA" ]] && continue # Löschen einer Remote-Branch
  [[ "$remote_ref" == "$ERLAUBT" ]] && continue
  for p in "${GYM_PFADE[@]}"; do
    if git cat-file -e "${lokal_sha}:${p}" 2>/dev/null; then
      echo "✗ Push abgebrochen: ${lokal_ref} → ${remote_ref} enthält den Gym-Bereich (${p})." >&2
      echo "  Der Gym-Bereich gehört nur auf ${ERLAUBT#refs/heads/} (docs/GYM.md)." >&2
      fehler=1
      break
    fi
  done
done

exit "$fehler"
