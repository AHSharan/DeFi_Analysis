#!/usr/bin/env bash
# =====================================================================
# scripts/benchmark.sh
# ---------------------------------------------------------------------
# Off-chain timing benchmark: prove + verify, both proof systems,
# repeated NUM_RUNS times so you can compute mean / stddev / min / max.
#
# Usage:
#   ./scripts/benchmark.sh <circuit_name> <input_json> [num_runs=10]
#
# Example:
#   ./scripts/benchmark.sh uniswap_v2 inputs/uniswap_v2_input.json 10
#
# Output:
#   benchmarks/<circuit>_results.json   <-- the raw run-by-run numbers
#   stdout: a per-run summary
#
# What this DOES NOT measure: on-chain gas.  For that, run `npm run gas`
# (which calls hardhat-gas-reporter via test/gasTest.js).
# =====================================================================
set -euo pipefail

CIRCUIT_NAME="${1:?circuit name required}"
INPUT_FILE="${2:?input json path required}"
NUM_RUNS="${3:-10}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

mkdir -p benchmarks
RESULTS_FILE="benchmarks/${CIRCUIT_NAME}_results.json"

echo "========================================="
echo "Benchmarking: $CIRCUIT_NAME"
echo "Input file:    $INPUT_FILE"
echo "Runs:          $NUM_RUNS"
echo "Output JSON:   $RESULTS_FILE"
echo "========================================="

# Start a fresh JSON results file.  We append entries with a tiny inline
# Node helper so we don't need jq.
cat > "$RESULTS_FILE" <<EOF
{
  "circuit": "$CIRCUIT_NAME",
  "input_file": "$INPUT_FILE",
  "num_runs": $NUM_RUNS,
  "runs": []
}
EOF

append_run() {
    node -e "
        const fs = require('fs');
        const f = '$RESULTS_FILE';
        const j = JSON.parse(fs.readFileSync(f));
        j.runs.push($1);
        fs.writeFileSync(f, JSON.stringify(j, null, 2));
    "
}

ms_since() {
    # arg: nanosecond start time; prints elapsed ms.
    local start="$1"
    local end
    end=$(date +%s%N)
    echo $(( (end - start) / 1000000 ))
}

for i in $(seq 1 "$NUM_RUNS"); do
    echo "--- Run $i / $NUM_RUNS ---"

    # 1. Witness generation (we time this once per loop, even though it's
    #    technically a prerequisite for both proof systems — the witness
    #    file is shared between Groth16 and PLONK).
    WIT_START=$(date +%s%N)
    node "build/${CIRCUIT_NAME}_js/generate_witness.js" \
        "build/${CIRCUIT_NAME}_js/${CIRCUIT_NAME}.wasm" \
        "$INPUT_FILE" \
        "build/witness.wtns"
    WIT_MS=$(ms_since "$WIT_START")

    # 2. Groth16 prove
    G_START=$(date +%s%N)
    npx snarkjs groth16 prove \
        "build/${CIRCUIT_NAME}_groth16_final.zkey" \
        "build/witness.wtns" \
        "build/proof_groth16.json" \
        "build/public_groth16.json"
    G_PROVE_MS=$(ms_since "$G_START")

    # 3. PLONK prove
    P_START=$(date +%s%N)
    npx snarkjs plonk prove \
        "build/${CIRCUIT_NAME}_plonk_final.zkey" \
        "build/witness.wtns" \
        "build/proof_plonk.json" \
        "build/public_plonk.json"
    P_PROVE_MS=$(ms_since "$P_START")

    # 4. Proof sizes (bytes of the JSON encoding)
    G_SIZE=$(wc -c < "build/proof_groth16.json")
    P_SIZE=$(wc -c < "build/proof_plonk.json")

    # 5. Groth16 verify
    GV_START=$(date +%s%N)
    npx snarkjs groth16 verify \
        "build/${CIRCUIT_NAME}_groth16_vkey.json" \
        "build/public_groth16.json" \
        "build/proof_groth16.json"
    G_VERIFY_MS=$(ms_since "$GV_START")

    # 6. PLONK verify
    PV_START=$(date +%s%N)
    npx snarkjs plonk verify \
        "build/${CIRCUIT_NAME}_plonk_vkey.json" \
        "build/public_plonk.json" \
        "build/proof_plonk.json"
    P_VERIFY_MS=$(ms_since "$PV_START")

    echo "  witness:       ${WIT_MS} ms"
    echo "  groth16 prove: ${G_PROVE_MS} ms,   verify ${G_VERIFY_MS} ms,   size ${G_SIZE} B"
    echo "  plonk   prove: ${P_PROVE_MS} ms,   verify ${P_VERIFY_MS} ms,   size ${P_SIZE} B"

    append_run "{
        run: $i,
        witness_ms: $WIT_MS,
        groth16: { prove_ms: $G_PROVE_MS, verify_ms: $G_VERIFY_MS, size_bytes: $G_SIZE },
        plonk:   { prove_ms: $P_PROVE_MS, verify_ms: $P_VERIFY_MS, size_bytes: $P_SIZE }
    }"
done

echo "========================================="
echo "Benchmarks complete. Raw runs in:"
echo "  $RESULTS_FILE"
echo "Compute mean/stddev with: node scripts/summarize.js $RESULTS_FILE"
echo "========================================="
