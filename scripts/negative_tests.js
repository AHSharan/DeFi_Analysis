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
// Output:
//   benchmarks/negative_test_results.json
//   exit 0 if all rejected (good); exit 1 if any passed (bad).
// =====================================================================

const fs      = require("fs");
const path    = require("path");
const snarkjs = require("snarkjs");

const ROOT  = path.join(__dirname, "..");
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
    let rejected = 0;
    let acceptedInvalid = 0;

    for (const tc of cases) {
        const wasm = path.join(BUILD, `${tc.circuit}_js`, `${tc.circuit}.wasm`);
        if (!fs.existsSync(wasm)) {
            console.error(
                `[skip] ${tc.circuit}: wasm not found at ${wasm} — ` +
                `run ./run_${tc.circuit.split("_")[0]}_benchmark.sh first.`
            );
            continue;
        }
        const validRaw  = fs.readFileSync(path.join(ROOT, tc.valid_input), "utf8");
        const validJson = JSON.parse(validRaw);

        for (const c of tc.corruptions) {
            const corruptedInput = c.mutate(validJson);
            const wtnsPath = path.join(BUILD, "witness_neg.wtns");
            let didFail = false;
            let errMsg  = "";

            try {
                await snarkjs.wtns.calculate(corruptedInput, wasm, wtnsPath);
            } catch (e) {
                didFail = true;
                errMsg = (e.message || "").split("\n")[0].slice(0, 100);
            }

            const passed = didFail;
            results.push({
                circuit: tc.circuit,
                corruption: c.name,
                expected: "rejected",
                actual: didFail ? "rejected" : "ACCEPTED-INVALID",
                error_excerpt: errMsg,
                passed,
            });

            if (passed) {
                rejected++;
                console.log(
                    `[32m[OK][0m  ${tc.circuit} / ${c.name}: ` +
                    `rejected (${errMsg.slice(0, 70)})`
                );
            } else {
                acceptedInvalid++;
                console.error(
                    `[31m[!!][0m  ${tc.circuit} / ${c.name}: ` +
                    `ACCEPTED INVALID INPUT — soundness bug!`
                );
            }
        }
    }

    console.log("");
    console.log(
        `=== Summary: ${rejected} rejected as expected, ` +
        `${acceptedInvalid} ACCEPTED INVALID ===`
    );

    fs.mkdirSync(path.join(ROOT, "benchmarks"), { recursive: true });
    const reportPath = path.join(ROOT, "benchmarks", "negative_test_results.json");
    fs.writeFileSync(reportPath, JSON.stringify({
        total: results.length,
        rejected,
        accepted_invalid: acceptedInvalid,
        soundness_check_passed: acceptedInvalid === 0,
        results,
    }, null, 2));
    console.log(`Report: ${reportPath}`);

    setTimeout(() => process.exit(acceptedInvalid > 0 ? 1 : 0), 100);
})().catch((err) => {
    console.error("negative_tests crashed:", err);
    process.exit(2);
});
