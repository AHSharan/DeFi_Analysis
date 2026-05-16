#!/usr/bin/env bash
# =====================================================================
# run_v2_benchmark.sh  —  one-shot driver for Uniswap V2 benchmark
# ---------------------------------------------------------------------
# Drives the full pipeline end-to-end:
#   0. Sanity-check tooling (node, npm, rust, circom)
#   1. npm install
#   2. Download Powers of Tau (pot16_final.ptau, ~528 MB) if missing
#   3. compute_inputs.js uniswap_v2  (Poseidon commitment + amountOut)
#   4. build.sh uniswap_v2          (compile + Groth16/PLONK setup)
#   5. benchmark.js uniswap_v2 ... 10  (10 runs + 1 warmup)
#   6. summarize.js                  (mean / stddev / min / max)
#   7. npm run gas                   (Hardhat on-chain gas measurement)
#
# Usage:
#   chmod +x run_v2_benchmark.sh
#   ./run_v2_benchmark.sh
#
# Env knobs:
#   NUM_RUNS   default 10
#   PTAU_URL   default https://storage.googleapis.com/zkevm/ptau/powersOfTau28_hez_final_16.ptau
#   PTAU_FILE  default build/pot16_final.ptau
#   SKIP_GAS   set to 1 to skip the Hardhat on-chain step
# =====================================================================
set -euo pipefail

NUM_RUNS="${NUM_RUNS:-10}"
PTAU_FILE="${PTAU_FILE:-build/pot16_final.ptau}"
PTAU_URL="${PTAU_URL:-https://storage.googleapis.com/zkevm/ptau/powersOfTau28_hez_final_16.ptau}"
SKIP_GAS="${SKIP_GAS:-0}"

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

log()  { printf "\n\033[1;34m[run]\033[0m %s\n" "$*"; }
warn() { printf "\n\033[1;33m[warn]\033[0m %s\n" "$*"; }
die()  { printf "\n\033[1;31m[err]\033[0m %s\n" "$*"; exit 1; }

# ---------------------------------------------------------------------
# 0. Tooling checks
# ---------------------------------------------------------------------
log "Checking tooling..."

command -v node >/dev/null 2>&1 || die "node not found. Install Node.js v18+ (https://nodejs.org)."
NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
[[ "$NODE_MAJOR" -ge 18 ]] || die "Node.js v18+ required (you have $(node -v))."
log "  node $(node -v)"

command -v npm  >/dev/null 2>&1 || die "npm not found."
log "  npm  $(npm -v)"

if ! command -v cargo >/dev/null 2>&1; then
    die "cargo not found. Install Rust:
        curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
    Then re-open your shell (or 'source \$HOME/.cargo/env') and re-run this script."
fi
log "  cargo $(cargo --version)"

if ! command -v circom >/dev/null 2>&1; then
    warn "circom not found. Installing from iden3/circom (this takes a few minutes)..."
    TMPD="$(mktemp -d)"
    git clone https://github.com/iden3/circom.git "$TMPD/circom"
    pushd "$TMPD/circom" >/dev/null
    cargo install --path circom
    popd >/dev/null
    command -v circom >/dev/null 2>&1 || die "circom install failed. Make sure ~/.cargo/bin is on your PATH."
fi
log "  circom $(circom --version 2>&1 | head -n1)"

# ---------------------------------------------------------------------
# 1. npm install
# ---------------------------------------------------------------------
if [[ ! -d node_modules ]]; then
    log "Running npm install..."
    npm install
else
    log "node_modules already present — skipping npm install."
fi

# ---------------------------------------------------------------------
# 2. Powers of Tau
# ---------------------------------------------------------------------
mkdir -p build
if [[ ! -f "$PTAU_FILE" ]]; then
    log "Downloading Powers of Tau -> $PTAU_FILE  (~528 MB)..."
    if command -v curl >/dev/null 2>&1; then
        curl -L --fail -o "$PTAU_FILE" "$PTAU_URL"
    elif command -v wget >/dev/null 2>&1; then
        wget -O "$PTAU_FILE" "$PTAU_URL"
    else
        die "Neither curl nor wget found; install one and re-run."
    fi
else
    log "ptau already present at $PTAU_FILE — skipping download."
fi

# ---------------------------------------------------------------------
# 3. Compute inputs (Poseidon commitment + expected amountOut)
# ---------------------------------------------------------------------
log "Computing inputs for uniswap_v2..."
node scripts/compute_inputs.js uniswap_v2

# ---------------------------------------------------------------------
# 4. Build (compile + Groth16/PLONK setup + Solidity verifiers)
# ---------------------------------------------------------------------
log "Building circuit + trusted setup..."
bash scripts/build.sh uniswap_v2 64 "$PTAU_FILE" 2>&1 | tee "benchmarks/uniswap_v2_build.log"

# Pull the constraint count out of the build log so it lands in the summary.
CONSTRAINTS=$(grep -E "# of (Wires|Constraints|Private|Public|Labels|Outputs)" \
              "benchmarks/uniswap_v2_build.log" || true)

# ---------------------------------------------------------------------
# 5. Benchmark (in-process, NUM_RUNS + 1 warmup)
# ---------------------------------------------------------------------
log "Running benchmark.js (NUM_RUNS=$NUM_RUNS)..."
node scripts/benchmark.js uniswap_v2 inputs/uniswap_v2_input.json "$NUM_RUNS" \
    2>&1 | tee "benchmarks/uniswap_v2_benchmark.log"

# ---------------------------------------------------------------------
# 6. Summarize
# ---------------------------------------------------------------------
log "Summarizing results..."
node scripts/summarize.js benchmarks/uniswap_v2_results.json \
    | tee "benchmarks/uniswap_v2_summary.json"

# ---------------------------------------------------------------------
# 7. On-chain gas (Hardhat)
# ---------------------------------------------------------------------
if [[ "$SKIP_GAS" != "1" ]]; then
    # gasTest.js reads proof/public JSON from disk, but benchmark.js keeps
    # them in memory only.  Dump one fresh pair to disk so the test passes.
    log "Dumping proof files to disk for gas test..."
    npx snarkjs groth16 prove \
        "build/uniswap_v2_groth16_final.zkey" \
        "build/witness.wtns" \
        "build/proof_groth16.json" \
        "build/public_groth16.json"
    npx snarkjs plonk prove \
        "build/uniswap_v2_plonk_final.zkey" \
        "build/witness.wtns" \
        "build/proof_plonk.json" \
        "build/public_plonk.json"

    log "Measuring on-chain gas via Hardhat..."
    npm run gas 2>&1 | tee "benchmarks/uniswap_v2_gas_run.log" || \
        warn "Hardhat gas step failed — check the log. (You can rerun with SKIP_GAS=1 to bypass.)"
else
    warn "SKIP_GAS=1 set, skipping Hardhat on-chain gas step."
fi

# ---------------------------------------------------------------------
# Final summary
# ---------------------------------------------------------------------
log "============================================================"
log "DONE — Uniswap V2 benchmark complete."
log "Key files to send back to Claude for analysis:"
log "  benchmarks/uniswap_v2_results.json    (raw runs)"
log "  benchmarks/uniswap_v2_summary.json    (mean/stddev)"
log "  benchmarks/uniswap_v2_build.log       (constraint count)"
log "  benchmarks/uniswap_v2_benchmark.log   (per-run console)"
log "  benchmarks/gas-report.txt             (on-chain gas, if not skipped)"
log "Constraint count snippet from build:"
echo "$CONSTRAINTS"
log "============================================================"
