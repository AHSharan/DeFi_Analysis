#!/usr/bin/env bash
# =====================================================================
# run_aave_benchmark.sh  —  one-shot driver for Aave health factor
# ---------------------------------------------------------------------
# Same shape as run_v2_benchmark.sh, just with CIRCUIT=aave_health.
# Assumes the V2 run already succeeded so node_modules + ptau are cached.
#
# Usage:
#   chmod +x run_aave_benchmark.sh
#   ./run_aave_benchmark.sh
#
# Env knobs:
#   NUM_RUNS   default 10
#   PTAU_FILE  default build/pot16_final.ptau
#   SKIP_GAS   set to 1 to skip the Hardhat on-chain step
# =====================================================================
set -euo pipefail

CIRCUIT="aave_health"
NUM_RUNS="${NUM_RUNS:-10}"
PTAU_FILE="${PTAU_FILE:-build/pot16_final.ptau}"
SKIP_GAS="${SKIP_GAS:-0}"

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

log()  { printf "\n\033[1;34m[run]\033[0m %s\n" "$*"; }
warn() { printf "\n\033[1;33m[warn]\033[0m %s\n" "$*"; }
die()  { printf "\n\033[1;31m[err]\033[0m %s\n" "$*"; exit 1; }

# Quick sanity checks (V2 run should already have set everything up).
[[ -d node_modules ]] || die "node_modules missing — run ./run_v2_benchmark.sh first."
[[ -f "$PTAU_FILE"  ]] || die "$PTAU_FILE missing — run ./run_v2_benchmark.sh first."
command -v circom >/dev/null 2>&1 || die "circom not on PATH."

mkdir -p contracts benchmarks build

# ---------------------------------------------------------------------
# 1. Compute inputs (Poseidon commitment + healthFactor + isHealthy flag)
# ---------------------------------------------------------------------
log "Computing inputs for ${CIRCUIT}..."
node scripts/compute_inputs.js "$CIRCUIT"

# ---------------------------------------------------------------------
# 2. Build (compile + Groth16 + PLONK setup + Solidity verifiers)
# ---------------------------------------------------------------------
log "Building circuit + trusted setup..."
bash scripts/build.sh "$CIRCUIT" 64 "$PTAU_FILE" 2>&1 | tee "benchmarks/${CIRCUIT}_build.log"

# ---------------------------------------------------------------------
# 3. Off-chain benchmark
# ---------------------------------------------------------------------
log "Running benchmark.js (NUM_RUNS=$NUM_RUNS)..."
node scripts/benchmark.js "$CIRCUIT" "inputs/${CIRCUIT}_input.json" "$NUM_RUNS" \
    2>&1 | tee "benchmarks/${CIRCUIT}_benchmark.log"

# ---------------------------------------------------------------------
# 4. Summarize
# ---------------------------------------------------------------------
log "Summarizing results..."
node scripts/summarize.js "benchmarks/${CIRCUIT}_results.json" \
    | tee "benchmarks/${CIRCUIT}_summary.json"

# ---------------------------------------------------------------------
# 5. On-chain gas (Hardhat)
# ---------------------------------------------------------------------
if [[ "$SKIP_GAS" != "1" ]]; then
    # gasTest.js reads proof/public JSON from disk; benchmark.js keeps
    # them in memory only.  Dump fresh proofs to disk for the test.
    log "Dumping ${CIRCUIT} proof files to disk for gas test..."
    npx snarkjs groth16 prove \
        "build/${CIRCUIT}_groth16_final.zkey" \
        "build/witness.wtns" \
        "build/proof_groth16.json" \
        "build/public_groth16.json"
    npx snarkjs plonk prove \
        "build/${CIRCUIT}_plonk_final.zkey" \
        "build/witness.wtns" \
        "build/proof_plonk.json" \
        "build/public_plonk.json"

    log "Measuring on-chain gas via Hardhat..."
    npm run gas 2>&1 | tee "benchmarks/${CIRCUIT}_gas_run.log" || \
        warn "Hardhat gas step failed — check the log. (Rerun with SKIP_GAS=1 to bypass.)"
else
    warn "SKIP_GAS=1 set, skipping Hardhat on-chain gas step."
fi

# ---------------------------------------------------------------------
# Final summary
# ---------------------------------------------------------------------
log "============================================================"
log "DONE — ${CIRCUIT} benchmark complete."
log "Key files:"
log "  benchmarks/${CIRCUIT}_results.json    (raw runs)"
log "  benchmarks/${CIRCUIT}_summary.json    (mean/stddev)"
log "  benchmarks/${CIRCUIT}_build.log       (constraint count)"
log "  benchmarks/${CIRCUIT}_benchmark.log   (per-run console)"
log "  benchmarks/${CIRCUIT}_gas_run.log     (gas test console)"
log "  benchmarks/gas-report.txt             (deployment gas table)"
log "============================================================"
