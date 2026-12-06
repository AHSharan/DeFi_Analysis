#!/usr/bin/env bash
# =====================================================================
# run_validation.sh  —  Tier 2 readiness validation
# ---------------------------------------------------------------------
# Runs the three soundness/sanity checks needed to push the project
# from "MSc-defensible" to "journal-defensible":
#
#   1. negative_tests.js          — corrupt inputs MUST be rejected
#   2. verify_test_vectors.js     — independent BigInt re-derivation
#                                   matches stored expected outputs
#   3. verify_gas_determinism.sh  — on-chain gas is bit-identical
#                                   across 3 runs per circuit
#
# Outputs:
#   benchmarks/negative_test_results.json
#   benchmarks/test_vector_verification.json
#   benchmarks/gas_determinism.json
#   benchmarks/validation_summary.json
#
# Total runtime ~5 minutes (the gas determinism check is the slowest:
# 6 npm run gas invocations × ~30s each).
#
# Usage:
#   chmod +x run_validation.sh scripts/verify_gas_determinism.sh
#   ./run_validation.sh
# =====================================================================
set +e   # capture exit codes; do NOT abort on the first failure

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

mkdir -p benchmarks

log() { printf "\n\033[1;34m[validate]\033[0m %s\n" "$*"; }

NEG_RC=0
VEC_RC=0
GAS_RC=0

log "============================================================"
log "1/3  Negative tests (corrupted inputs must be rejected)"
log "============================================================"
node scripts/negative_tests.js
NEG_RC=$?

log "============================================================"
log "2/3  Independent test-vector verification (BigInt recompute)"
log "============================================================"
node scripts/verify_test_vectors.js
VEC_RC=$?

log "============================================================"
log "3/3  Gas determinism (3x per circuit, must be identical)"
log "============================================================"
bash scripts/verify_gas_determinism.sh
GAS_RC=$?

# Aggregate validation summary.
NEG_PASS=$([[ $NEG_RC -eq 0 ]] && echo true || echo false)
VEC_PASS=$([[ $VEC_RC -eq 0 ]] && echo true || echo false)
GAS_PASS=$([[ $GAS_RC -eq 0 ]] && echo true || echo false)

cat > benchmarks/validation_summary.json <<EOF
{
  "negative_tests": {
    "passed": ${NEG_PASS},
    "report": "benchmarks/negative_test_results.json"
  },
  "test_vector_verification": {
    "passed": ${VEC_PASS},
    "report": "benchmarks/test_vector_verification.json"
  },
  "gas_determinism": {
    "passed": ${GAS_PASS},
    "report": "benchmarks/gas_determinism.json"
  },
  "tier2_ready": $([[ $NEG_RC -eq 0 && $VEC_RC -eq 0 && $GAS_RC -eq 0 ]] && echo true || echo false)
}
EOF

log "============================================================"
log "Validation summary  →  benchmarks/validation_summary.json"
log "============================================================"
cat benchmarks/validation_summary.json

if [[ $NEG_RC -eq 0 && $VEC_RC -eq 0 && $GAS_RC -eq 0 ]]; then
    log "ALL THREE CHECKS PASSED — Tier 2 ready."
    exit 0
else
    log "ONE OR MORE CHECKS FAILED — see individual reports."
    exit 1
fi
