#!/usr/bin/env bash
# Runs every test.  Takes a few minutes; exits with 1 if anything fails.
#   ./run_tests.sh [batch-dir]
# batch-dir is a finished `quick` or `night` run whose keys are still in
# build/.  Without it, a `quick` run is made first in results/<date>/test-run.
set -uo pipefail
cd "$(dirname "$0")"
export PATH="$PWD/node_modules/.bin:$PATH"

BATCH_DIR="${1:-results/$(date +%F)/test-run}"
FAILED=0
check() { echo "== $*"; "$@" || { echo "FAILED: $*"; FAILED=1; }; }

# negative_tests.js needs the two single circuits.
mkdir -p build
for CIRCUIT in uniswap_v2 aave_health; do
    check circom "circuits/$CIRCUIT.circom" --r1cs --wasm --sym --O1 -o build -l node_modules
done
[[ -f "$BATCH_DIR/finished.json" ]] || check node scripts/batch/run.js quick "$BATCH_DIR"

check node scripts/soundness_tests.js
check node scripts/negative_tests.js
check node scripts/verify_test_vectors.js
check node scripts/batch/negative_tests.js
check hardhat test test/newMethodsTest.js
BATCH_DIR="$BATCH_DIR" check hardhat test test/batchTest.js

[[ $FAILED -eq 0 ]] && echo "ALL TESTS PASSED" || echo "ONE OR MORE TESTS FAILED"
exit $FAILED
