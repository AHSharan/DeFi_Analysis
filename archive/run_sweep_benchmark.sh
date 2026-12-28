#!/usr/bin/env bash
# Input sweep: benchmarks each circuit on five input types.
#   ./run_sweep_benchmark.sh [uniswap_v2|aave_health|all]
# Run ./run_v2_benchmark.sh and ./run_aave_benchmark.sh first.
# Env: NUM_RUNS (default 30), RESULTS_DIR (default results/<date>).
#
# Each input type is written straight to its own file,
# <circuit>_results_<type>.json, so the baseline <circuit>_results.json is
# never renamed or replaced.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$PWD/node_modules/.bin:$PATH"

case "${1:-all}" in
    all) CIRCUITS=(uniswap_v2 aave_health) ;;
    uniswap_v2|aave_health) CIRCUITS=("$1") ;;
    *) echo "unknown circuit: $1" >&2; exit 1 ;;
esac

for CIRCUIT in "${CIRCUITS[@]}"; do
    node scripts/compute_inputs_sweep.js "$CIRCUIT"
    for TYPE in small medium large boundary worst_case; do
        node scripts/benchmark.js "$CIRCUIT" "inputs/${CIRCUIT}_input_${TYPE}.json" "${NUM_RUNS:-30}" "$TYPE"
    done
done
