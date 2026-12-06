// =====================================================================
// scripts/verify_test_vectors.js
// ---------------------------------------------------------------------
// Independent re-derivation of the expected outputs in every regime
// input file.  This defends against the criticism that
// `compute_inputs.js` and the circuit were written together and could
// be tautologically circular (i.e. the input file just hardcodes
// whatever the circuit will accept).
//
// We re-derive `amountOut` (V2) and `healthFactor` / `isHealthy` (Aave)
// using pure native BigInt arithmetic, with NO dependency on circomlib,
// snarkjs, or the original compute_inputs script.  If the formula in
// the circuit is correct, our independent computation must match the
// stored value byte-for-byte.
//
// Note: we deliberately do NOT re-derive the Poseidon commitment here,
// because that requires a Poseidon implementation and circomlibjs is
// the only one we have on hand.  The Poseidon binding is verified
// indirectly by the circuit itself: at witness generation time the
// circuit asserts `commitment === Poseidon(private_inputs)`, and every
// one of our 110+ runs produced a valid witness, so the Poseidon
// commitments in our input files are mutually consistent with the
// circuit's Poseidon component.
//
// Output:
//   benchmarks/test_vector_verification.json
// =====================================================================

const fs   = require("fs");
const path = require("path");

const ROOT    = path.join(__dirname, "..");
const REGIMES = ["small", "medium", "large", "boundary", "worst_case"];

// Uniswap V2 constant-product-with-fee — independently from
// UniswapV2Library.getAmountOut, recomputed in BigInt.
function v2AmountOut(p) {
    const amountIn   = BigInt(p.amountIn);
    const reserveIn  = BigInt(p.reserveIn);
    const reserveOut = BigInt(p.reserveOut);
    const numerator   = amountIn * 997n * reserveOut;
    const denominator = reserveIn * 1000n + amountIn * 997n;
    return numerator / denominator;
}

// Aave health factor — independently from LendingPool.getUserAccountData
// (basis-points form).
function aaveHealth(p) {
    const c = BigInt(p.totalCollateralETH);
    const d = BigInt(p.totalDebtETH);
    const t = BigInt(p.liquidationThreshold);
    const hf = (c * t) / d;
    const ih = hf >= 10000n ? 1n : 0n;
    return { healthFactor: hf, isHealthy: ih };
}

const results = [];
let matched = 0;
let mismatched = 0;

function record(circuit, regime, field, expected, stored) {
    const ok = expected === stored;
    results.push({ circuit, regime, field, expected, stored, match: ok });
    if (ok) {
        matched++;
        console.log(`[32m[OK][0m  ${circuit} / ${regime} / ${field}: ${stored}`);
    } else {
        mismatched++;
        console.error(
            `[31m[!!][0m  ${circuit} / ${regime} / ${field}: ` +
            `stored=${stored} expected=${expected}`
        );
    }
}

for (const regime of REGIMES) {
    // V2
    const v2Path = path.join(ROOT, "inputs", `uniswap_v2_input_${regime}.json`);
    if (fs.existsSync(v2Path)) {
        const j = JSON.parse(fs.readFileSync(v2Path, "utf8"));
        record("uniswap_v2", regime, "amountOut",
               v2AmountOut(j).toString(), j.amountOut);
    } else {
        console.log(`[skip] ${v2Path} (not found)`);
    }

    // Aave
    const aPath = path.join(ROOT, "inputs", `aave_health_input_${regime}.json`);
    if (fs.existsSync(aPath)) {
        const j = JSON.parse(fs.readFileSync(aPath, "utf8"));
        const { healthFactor, isHealthy } = aaveHealth(j);
        record("aave_health", regime, "healthFactor",
               healthFactor.toString(), j.healthFactor);
        record("aave_health", regime, "isHealthy",
               isHealthy.toString(), j.isHealthy);
    } else {
        console.log(`[skip] ${aPath} (not found)`);
    }
}

console.log("");
console.log(`=== Summary: ${matched} matched, ${mismatched} mismatched ===`);

fs.mkdirSync(path.join(ROOT, "benchmarks"), { recursive: true });
const reportPath = path.join(ROOT, "benchmarks", "test_vector_verification.json");
fs.writeFileSync(reportPath, JSON.stringify({
    total: results.length,
    matched,
    mismatched,
    independent_recomputation_passed: mismatched === 0,
    results,
}, null, 2));
console.log(`Report: ${reportPath}`);

process.exit(mismatched > 0 ? 1 : 0);
