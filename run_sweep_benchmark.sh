#!/usr/bin/env bash
# =====================================================================
# run_sweep_benchmark.sh  —  input-distribution sweep
# ---------------------------------------------------------------------
# For each circuit (uniswap_v2 + aave_health) and each input regime
# (small / medium / large / boundary / worst_case), runs the off-chain
# benchmark.js with NUM_RUNS samples and saves per-regime results.
#
# Assumes V2 + Aave have already been built once (zkeys + verifiers
# already exist).  Run ./run_v2_benchmark.sh and ./run_aave_benchmark.sh
# first if not.
#
# Output files (per regime):
#   benchmarks/<circuit>_results_<regime>.json
#   benchmarks/<circuit>_summary_<regime>.json
# Plus an aggregate:
#   benchmarks/<circuit>_sweep.json   (all regimes combined)
#
# Usage:
#   chmod +x run_sweep_benchmark.sh
#   ./run_sweep_benchmark.sh                  # both circuits
#   ./run_sweep_benchmark.sh uniswap_v2       # one circuit
#   NUM_RUNS=20 ./run_sweep_benchmark.sh      # tighter stats
# =====================================================================
set -euo pipefail

NUM_RUNS="${NUM_RUNS:-10}"
TARGET="${1:-all}"
REGIMES=(small medium large boundary worst_case)

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

log()  { printf "\n\033[1;34m[sweep]\033[0m %s\n" "$*"; }
warn() { printf "\n\033[1;33m[warn]\033[0m  %s\n" "$*"; }
die()  { printf "\n\033[1;31m[err]\033[0m   %s\n" "$*"; exit 1; }

# --- prerequisites ----------------------------------------------------
[[ -d node_modules ]] || die "node_modules missing — run ./run_v2_benchmark.sh first."

# --- circuit-list selection ------------------------------------------
case "$TARGET" in
    uniswap_v2)  CIRCUITS=(uniswap_v2);;
    aave_health) CIRCUITS=(aave_health);;
    all)         CIRCUITS=(uniswap_v2 aave_health);;
    *)           die "Unknown target: $TARGET (use uniswap_v2 | aave_health | all)";;
esac

mkdir -p benchmarks

for CIRCUIT in "${CIRCUITS[@]}"; do
    log "======================================================="
    log "Circuit: $CIRCUIT"
    log "======================================================="

    # Sanity check: the build artefacts must exist.
    [[ -f "build/${CIRCUIT}_groth16_final.zkey" ]] || \
        die "build/${CIRCUIT}_groth16_final.zkey missing — run ./run_${CIRCUIT/_health/}_benchmark.sh first."

    # 1. Generate all 5 regime input files for this circuit.
    log "Generating 5 regime input files for $CIRCUIT..."
    node scripts/compute_inputs_sweep.js "$CIRCUIT"

    # 2. Run benchmark.js for each regime.
    for REGIME in "${REGIMES[@]}"; do
        INPUT="inputs/${CIRCUIT}_input_${REGIME}.json"
        [[ -f "$INPUT" ]] || die "missing input file: $INPUT"

        log "[$CIRCUIT / $REGIME]  benchmarking ($NUM_RUNS runs)..."

        # benchmark.js writes to benchmarks/<circuit>_results.json by
        # default; we move it to a regime-specific path after each run.
        node scripts/benchmark.js "$CIRCUIT" "$INPUT" "$NUM_RUNS" \
            2>&1 | tee "benchmarks/${CIRCUIT}_benchmark_${REGIME}.log"

        mv "benchmarks/${CIRCUIT}_results.json" \
           "benchmarks/${CIRCUIT}_results_${REGIME}.json"

        node scripts/summarize.js "benchmarks/${CIRCUIT}_results_${REGIME}.json" \
            > "benchmarks/${CIRCUIT}_summary_${REGIME}.json"
    done

    # 3. Aggregate all regimes into one cross-regime sweep file.
    log "Aggregating $CIRCUIT regimes..."
    node scripts/sweep_summary.js "$CIRCUIT" "$NUM_RUNS" \
        > "benchmarks/${CIRCUIT}_sweep.json"
    cat "benchmarks/${CIRCUIT}_sweep.json"
done

log "======================================================="
log "Sweep complete."
log "Per-circuit aggregates:"
for CIRCUIT in "${CIRCUITS[@]}"; do
    log "  benchmarks/${CIRCUIT}_sweep.json"
done
log "======================================================="
