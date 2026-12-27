#!/usr/bin/env bash
# All correctness checks.  Needs built circuits and proofs in build/
# (./run_v2_benchmark.sh and ./run_aave_benchmark.sh).
#   1. forged divisions and out-of-range inputs are rejected
#   2. corrupted inputs are rejected; a missing build file is a failure
#   3. expected outputs match an independent BigInt computation
#   4. proofs verify on-chain, and gas is recorded in gas.json
# Reports go to results/<date>/.
set -uo pipefail
cd "$(dirname "$0")"
export PATH="$PWD/node_modules/.bin:$PATH"

FAILED=0
node scripts/soundness_tests.js      || FAILED=1
node scripts/negative_tests.js       || FAILED=1
node scripts/verify_test_vectors.js  || FAILED=1
hardhat test test/gasTest.js         || FAILED=1

[[ $FAILED -eq 0 ]] && echo "ALL CHECKS PASSED" || echo "ONE OR MORE CHECKS FAILED"
exit $FAILED
