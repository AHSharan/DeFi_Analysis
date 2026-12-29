// =====================================================================
// scripts/negative_tests.js
// ---------------------------------------------------------------------
// Soundness check: feed deliberately CORRUPTED inputs into each circuit
// and confirm that witness generation FAILS with "constraint not
// satisfied" (or equivalent).  If any corrupted input produces a valid
// witness, the circuit is under-constrained and the soundness claim is
// broken.
//
// We test 5 corruption modes per circuit:
//   - wrong public output (e.g. amountOut / healthFactor)
//   - wrong commitment (Poseidon mismatch)
//   - wrong private input (so the math no longer matches the output)
//   - wrong second private input
//   - logical-inversion (V2: swap reserves; Aave: flip isHealthy)
//
// All 10 cases MUST fail.  Any pass = soundness bug = the paper claim
// is invalid.
//
// The uncorrupted input is checked first and must be accepted.  A missing
// build file, or an error that is not a failed circuit assertion, makes the
// whole run fail: it is never skipped and never counted as a rejection.
//
// Output:
//   results/<date>/negative_test_results.json
//   exit 0 if all rejected; 1 if a verdict is wrong; 2 if it could not run.
// =====================================================================

const fs      = require("fs");
const path    = require("path");
const { ROOT, writeResult } = require("./lib/results");
const { tryWitness } = require("./lib/witness");

const BUILD = path.join(ROOT, "build");

const cases = [
    {
        circuit: "uniswap_v2",
        valid_input: "inputs/uniswap_v2_input_medium.json",
        corruptions: [
            { name: "wrong_amountOut",
              mutate: (j) => ({ ...j, amountOut: "12345678" }) },
            { name: "wrong_commitment",
              mutate: (j) => ({ ...j, commitment: "1" }) },
            { name: "wrong_amountIn",
              mutate: (j) => ({ ...j, amountIn: "999" }) },
            { name: "wrong_reserveIn",
              mutate: (j) => ({ ...j, reserveIn: "999" }) },
            { name: "swapped_reserves",
              mutate: (j) => ({ ...j, reserveIn: j.reserveOut, reserveOut: j.reserveIn }) },
        ],
    },
    {
        circuit: "aave_health",
        valid_input: "inputs/aave_health_input_medium.json",
        corruptions: [
            { name: "wrong_healthFactor",
              mutate: (j) => ({ ...j, healthFactor: "12345" }) },
            { name: "flipped_isHealthy",
              mutate: (j) => ({ ...j, isHealthy: j.isHealthy === "1" ? "0" : "1" }) },
            { name: "wrong_commitment",
              mutate: (j) => ({ ...j, commitment: "1" }) },
            { name: "wrong_collateral",
              mutate: (j) => ({ ...j, totalCollateralETH: "1" }) },
            { name: "wrong_threshold",
              mutate: (j) => ({ ...j, liquidationThreshold: "5000" }) },
        ],
    },
];

(async () => {
    const results = [];
    const check = async (circuit, build, name, input, wantAccepted) => {
        const got = await tryWitness(build, input);
        const passed = got.accepted === wantAccepted;
        results.push({
            circuit,
            case: name,
            expected: wantAccepted ? "accepted" : "rejected",
            actual: got.accepted ? "accepted" : "rejected",
            reason: got.reason,
            passed,
        });
        console.log(`[${passed ? "OK" : "!!"}] ${circuit} / ${name}: ` +
            `${got.accepted ? "accepted" : "rejected"} (${got.reason.slice(0, 80)})`);
    };

    for (const tc of cases) {
        const build = {
            wasm: path.join(BUILD, `${tc.circuit}_js`, `${tc.circuit}.wasm`),
            r1cs: path.join(BUILD, `${tc.circuit}.r1cs`),
        };
        const valid = JSON.parse(fs.readFileSync(path.join(ROOT, tc.valid_input), "utf8"));
        await check(tc.circuit, build, "valid_input", valid, true);
        for (const c of tc.corruptions) {
            await check(tc.circuit, build, c.name, c.mutate(valid), false);
        }
    }

    const failed = results.filter((r) => !r.passed).length;
    const file = writeResult("negative_test_results.json", {
        total: results.length,
        failed,
        soundness_check_passed: failed === 0,
        results,
    });
    console.log(`\n${results.length - failed}/${results.length} as expected. ` +
        `Report: ${path.relative(ROOT, file)}`);
    process.exit(failed ? 1 : 0);
})().catch((err) => {
    console.error("negative tests could not run:", err);
    process.exit(2);
});
