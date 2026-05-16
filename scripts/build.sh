#!/usr/bin/env bash
# =====================================================================
# scripts/build.sh
# ---------------------------------------------------------------------
# One-shot build for a single circuit:
#   1. compile .circom -> .r1cs / .wasm / .sym
#   2. print constraint count
#   3. Groth16 trusted setup + zkey contribute
#   4. PLONK setup
#   5. export verification keys (json)
#   6. export Solidity verifiers, patched to ^0.8.20
#
# Usage:
#   ./scripts/build.sh <circuit_name> [bit_width=64] [ptau=build/pot16_final.ptau]
#
# Example:
#   ./scripts/build.sh uniswap_v2
#
# Prereqs (one-time):
#   - circom 2.x in $PATH  (cargo install --path circom from iden3/circom)
#   - npm install   (snarkjs + circomlib + circomlibjs)
#   - Powers of Tau file downloaded into build/  (see README.md §"ptau")
# =====================================================================
set -euo pipefail

CIRCUIT_NAME="${1:?circuit name required, e.g. uniswap_v2}"
BIT_WIDTH="${2:-64}"
PTAU_FILE="${3:-build/pot16_final.ptau}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ ! -f "$PTAU_FILE" ]]; then
    echo "ERROR: Powers of Tau file '$PTAU_FILE' not found."
    echo "       See README.md §'Powers of Tau' for download URL."
    exit 1
fi

echo "========================================="
echo "Building circuit: $CIRCUIT_NAME"
echo "PTAU file:        $PTAU_FILE"
echo "========================================="

# ---------------------------------------------------------------------
# Step 1 — compile circom
# ---------------------------------------------------------------------
echo "[1/6] Compiling circuit..."
circom "circuits/${CIRCUIT_NAME}.circom" \
    --r1cs --wasm --sym \
    --output "build/" \
    -l node_modules

# ---------------------------------------------------------------------
# Step 2 — constraint count (this is THE number for the paper)
# ---------------------------------------------------------------------
echo "[2/6] Circuit info:"
npx snarkjs r1cs info "build/${CIRCUIT_NAME}.r1cs"

# ---------------------------------------------------------------------
# Step 3 — Groth16 trusted setup
# ---------------------------------------------------------------------
echo "[3/6] Groth16 trusted setup..."
npx snarkjs groth16 setup \
    "build/${CIRCUIT_NAME}.r1cs" \
    "$PTAU_FILE" \
    "build/${CIRCUIT_NAME}_groth16.zkey"

# Phase-2 contribution.  Entropy here is for benchmarking only; for a
# REAL deployment, run a multi-party ceremony.
npx snarkjs zkey contribute \
    "build/${CIRCUIT_NAME}_groth16.zkey" \
    "build/${CIRCUIT_NAME}_groth16_final.zkey" \
    --name="benchmark contribution" \
    -v -e="benchmark-only entropy — DO NOT USE IN PRODUCTION"

# ---------------------------------------------------------------------
# Step 4 — PLONK setup (universal: no per-circuit ceremony)
# ---------------------------------------------------------------------
echo "[4/6] PLONK setup..."
npx snarkjs plonk setup \
    "build/${CIRCUIT_NAME}.r1cs" \
    "$PTAU_FILE" \
    "build/${CIRCUIT_NAME}_plonk_final.zkey"

# ---------------------------------------------------------------------
# Step 5 — export verification keys (json)
# ---------------------------------------------------------------------
echo "[5/6] Exporting verification keys..."
npx snarkjs zkey export verificationkey \
    "build/${CIRCUIT_NAME}_groth16_final.zkey" \
    "build/${CIRCUIT_NAME}_groth16_vkey.json"

npx snarkjs zkey export verificationkey \
    "build/${CIRCUIT_NAME}_plonk_final.zkey" \
    "build/${CIRCUIT_NAME}_plonk_vkey.json"

# ---------------------------------------------------------------------
# Step 6 — export Solidity verifiers, patched to ^0.8.20
# ---------------------------------------------------------------------
echo "[6/6] Exporting Solidity verifiers..."
mkdir -p contracts
GROTH_SOL="contracts/${CIRCUIT_NAME}_Groth16Verifier.sol"
PLONK_SOL="contracts/${CIRCUIT_NAME}_PlonkVerifier.sol"

npx snarkjs zkey export solidityverifier \
    "build/${CIRCUIT_NAME}_groth16_final.zkey" \
    "$GROTH_SOL"

npx snarkjs zkey export solidityverifier \
    "build/${CIRCUIT_NAME}_plonk_final.zkey" \
    "$PLONK_SOL"

# Patch pragma so it compiles with the rest of the project (0.8.20).
# Also rename the contract to match the file name so getContractFactory
# can find it from the gas test.
patch_pragma() {
    local f="$1"
    local cls="$2"
    # snarkjs writes ^0.6.11 (or sometimes >=0.7.0 <0.9.0); force to ^0.8.20
    sed -i.bak -E 's/pragma solidity[^;]+;/pragma solidity ^0.8.20;/' "$f"
    # rename "contract Groth16Verifier" / "contract PlonkVerifier" -> our class
    sed -i.bak -E "s/contract Groth16Verifier/contract ${cls}/" "$f"
    sed -i.bak -E "s/contract PlonkVerifier/contract ${cls}/"   "$f"
    rm -f "${f}.bak"
}
patch_pragma "$GROTH_SOL" "${CIRCUIT_NAME}_Groth16Verifier"
patch_pragma "$PLONK_SOL" "${CIRCUIT_NAME}_PlonkVerifier"

echo "========================================="
echo "Build complete for $CIRCUIT_NAME"
echo "  - build/${CIRCUIT_NAME}.r1cs"
echo "  - build/${CIRCUIT_NAME}_groth16_final.zkey"
echo "  - build/${CIRCUIT_NAME}_plonk_final.zkey"
echo "  - $GROTH_SOL"
echo "  - $PLONK_SOL"
echo "========================================="
