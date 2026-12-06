#!/usr/bin/env bash
# =====================================================================
# scripts/verify_gas_determinism.sh
# ---------------------------------------------------------------------
# Runs `npm run gas` THREE TIMES per circuit and confirms the verifyProof
# gas numbers are identical across runs.  EVM gas is deterministic by
# specification; this script empirically verifies it for our setup so
# the paper can claim "we verified gas determinism" rather than just
# "EVM gas is deterministic by spec."
#
# How it works:
#   gasTest.js loads proof_groth16.json + public_groth16.json from
#   build/ at test time.  Those files are SHARED between V2 and Aave
#   (snarkjs writes to the same path regardless of circuit).  So we:
#     1. Regenerate witness + proofs for V2 (overwriting build/proof_*.json)
#     2. Run npm run gas 3x — only V2 tests pass; capture V2 gas numbers
#     3. Regenerate witness + proofs for Aave
#     4. Run npm run gas 3x — only Aave tests pass; capture Aave gas numbers
#     5. Compare across runs; pass iff every set is identical.
#
# Output:
#   benchmarks/gas_determinism.json
# =====================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

mkdir -p benchmarks
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

log() { printf "\n[gas-det] %s\n" "$*"; }

regen_proofs() {
    local circuit="$1"
    log "Regenerating ${circuit} witness + proofs..."
    node "build/${circuit}_js/generate_witness.js" \
         "build/${circuit}_js/${circuit}.wasm" \
         "inputs/${circuit}_input_medium.json" \
         "build/witness.wtns" >/dev/null
    npx snarkjs groth16 prove \
         "build/${circuit}_groth16_final.zkey" \
         "build/witness.wtns" \
         "build/proof_groth16.json" \
         "build/public_groth16.json" >/dev/null 2>&1
    npx snarkjs plonk prove \
         "build/${circuit}_plonk_final.zkey" \
         "build/witness.wtns" \
         "build/proof_plonk.json" \
         "build/public_plonk.json" >/dev/null 2>&1
}

# Captures the FIRST line matching "<system> verifyProof gas:" in stdout —
# whichever circuit is currently active.
extract_gas() {
    local outfile="$1"
    local system="$2"   # "Groth16" or "PLONK"
    grep -E "${system} verifyProof gas:" "$outfile" | head -1 \
        | awk -F'gas:' '{print $2}' | tr -d ' \r'
}

declare -a V2G V2P AG AP

for CIRCUIT in uniswap_v2 aave_health; do
    log "========================================="
    log "Circuit: $CIRCUIT"
    log "========================================="
    regen_proofs "$CIRCUIT"

    for i in 1 2 3; do
        OUT="${TMP}/${CIRCUIT}_run${i}.txt"
        log "  Run $i/3 of npm run gas..."
        npm run gas > "$OUT" 2>&1 || true

        G=$(extract_gas "$OUT" "Groth16")
        P=$(extract_gas "$OUT" "PLONK")

        if [[ -z "$G" || -z "$P" ]]; then
            echo "    [warn] couldn't extract gas (G='$G' P='$P'); see $OUT"
        fi
        echo "    Groth16: ${G:-MISSING}   PLONK: ${P:-MISSING}"

        if [[ "$CIRCUIT" == "uniswap_v2" ]]; then
            V2G+=("${G:-MISSING}"); V2P+=("${P:-MISSING}")
        else
            AG+=("${G:-MISSING}");  AP+=("${P:-MISSING}")
        fi
    done
done

# Compare across the 3 runs of each {circuit, system} pair.
check_identical() {
    local label="$1"; shift
    local first="$1"
    local all_same=1
    for v in "$@"; do
        [[ "$v" == "$first" ]] || all_same=0
    done
    if [[ $all_same -eq 1 && "$first" != "MISSING" ]]; then
        echo "  [OK]  $label: deterministic at $first"
        return 0
    else
        echo "  [!!]  $label: NOT deterministic — got [$@]"
        return 1
    fi
}

log "========================================="
log "Determinism summary"
log "========================================="
PASS=0; FAIL=0
# Plain assignment, not ((PASS++)): ((x++)) returns exit status 1 when x is 0,
# which made the first pass also count as a failure.
check_identical "V2 Groth16"   "${V2G[@]}" && PASS=$((PASS+1)) || FAIL=$((FAIL+1))
check_identical "V2 PLONK"     "${V2P[@]}" && PASS=$((PASS+1)) || FAIL=$((FAIL+1))
check_identical "Aave Groth16" "${AG[@]}"  && PASS=$((PASS+1)) || FAIL=$((FAIL+1))
check_identical "Aave PLONK"   "${AP[@]}"  && PASS=$((PASS+1)) || FAIL=$((FAIL+1))

# JSON report
det() {
    [[ "$1" == "$2" && "$2" == "$3" && "$1" != "MISSING" ]] && echo true || echo false
}

cat > benchmarks/gas_determinism.json <<EOF
{
  "uniswap_v2": {
    "groth16_runs": ["${V2G[0]}", "${V2G[1]}", "${V2G[2]}"],
    "plonk_runs":   ["${V2P[0]}", "${V2P[1]}", "${V2P[2]}"],
    "groth16_deterministic": $(det "${V2G[0]}" "${V2G[1]}" "${V2G[2]}"),
    "plonk_deterministic":   $(det "${V2P[0]}" "${V2P[1]}" "${V2P[2]}")
  },
  "aave_health": {
    "groth16_runs": ["${AG[0]}", "${AG[1]}", "${AG[2]}"],
    "plonk_runs":   ["${AP[0]}", "${AP[1]}", "${AP[2]}"],
    "groth16_deterministic": $(det "${AG[0]}" "${AG[1]}" "${AG[2]}"),
    "plonk_deterministic":   $(det "${AP[0]}" "${AP[1]}" "${AP[2]}")
  },
  "summary": "${PASS}/4 deterministic, ${FAIL}/4 non-deterministic"
}
EOF

echo ""
echo "Report: benchmarks/gas_determinism.json"
[[ $FAIL -gt 0 ]] && exit 1 || exit 0
