#!/usr/bin/env bash
# Full pipeline for one circuit: inputs, build, off-chain benchmark.
#   scripts/run_circuit.sh <uniswap_v2|aave_health>
# Env: NUM_RUNS (default 30), RESULTS_DIR (default results/<date>).
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -x node_modules/.bin/node ]] || npm ci
export PATH="$PWD/node_modules/.bin:$PATH"

CIRCUIT="${1:?circuit name required}"
node scripts/compute_inputs.js "$CIRCUIT"
node scripts/build.js "$CIRCUIT"
node scripts/benchmark.js "$CIRCUIT" "inputs/${CIRCUIT}_input.json" "${NUM_RUNS:-30}"
