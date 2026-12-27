// Soundness tests for the division gadget and the input range checks.
//
// 1. Forged (quotient, remainder) pairs go straight into the constraints.
//    The old constraints must ACCEPT them (this reproduces the bug) and
//    SafeDivCheck must REJECT them.  The true pair must pass both.
// 2. Inputs just outside the allowed ranges, with an otherwise correct
//    commitment and output, must be rejected by the full circuits; inputs
//    exactly at the limit must be accepted.
//
// Exit codes: 0 all as expected, 1 a wrong verdict, 2 the test could not run.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { buildPoseidon } = require("circomlibjs");
const { ROOT, writeResult } = require("./lib/results");
const { tryWitness } = require("./lib/witness");

const OUT = path.join(ROOT, "build", "test");

function compile(source) {
    const name = path.basename(source, ".circom");
    execFileSync("circom", [source, "--r1cs", "--wasm", "--O1", "-o", OUT, "-l", "node_modules"],
        { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });
    return {
        r1cs: path.join(OUT, `${name}.r1cs`),
        wasm: path.join(OUT, `${name}_js`, `${name}.wasm`),
    };
}

const strings = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.toString()]));

async function main() {
    fs.mkdirSync(OUT, { recursive: true });
    const poseidon = await buildPoseidon();
    const p = poseidon.F.p;
    const hash = (...xs) => poseidon.F.toObject(poseidon(xs));

    const E15 = 10n ** 15n, E18 = 10n ** 18n;
    const divisions = [
        { name: "uniswap_v2", n: 128, trueQ: 996006981039903n, forgedQ: 340939450289000329n,
          num: E15 * 997n * E18, den: E18 * 1000n + E15 * 997n },
        { name: "aave_health", n: 64, trueQ: 8000n, forgedQ: 11000n,
          num: 5n * E15 * 8000n, den: 5n * E15 },
    ];

    const results = [];
    const expect = async (test, circuit, input, wantAccepted) => {
        const got = await tryWitness(circuit, strings(input));
        const passed = got.accepted === wantAccepted;
        results.push({ test, expected: wantAccepted ? "accepted" : "rejected",
            actual: got.accepted ? "accepted" : "rejected", reason: got.reason, passed });
        console.log(`[${passed ? "OK" : "!!"}] ${test}: ${got.accepted ? "accepted" : "rejected"}`);
    };

    for (const d of divisions) {
        if (d.num / d.den !== d.trueQ) throw new Error(`${d.name}: true quotient does not match BigInt division`);
        const legacy = compile(`circuits/test/safediv_legacy_${d.n}.circom`);
        const fixed = compile(`circuits/test/safediv_check_${d.n}.circom`);
        const pair = (q) => ({
            numerator: d.num, denominator: d.den, quotient: q,
            remainder: (((d.num - q * d.den) % p) + p) % p,
        });
        await expect(`${d.name} division: old constraints, true quotient`, legacy, pair(d.trueQ), true);
        await expect(`${d.name} division: old constraints, forged quotient`, legacy, pair(d.forgedQ), true);
        await expect(`${d.name} division: new constraints, true quotient`, fixed, pair(d.trueQ), true);
        await expect(`${d.name} division: new constraints, forged quotient`, fixed, pair(d.forgedQ), false);
        await expect(`${d.name} division: new constraints, quotient one too small`, fixed, pair(d.trueQ - 1n), false);
    }

    const v2 = compile("circuits/uniswap_v2.circom");
    const v2Input = (amountIn, reserveIn, reserveOut) => ({
        amountIn, reserveIn, reserveOut,
        amountOut: (amountIn * 997n * reserveOut) / (reserveIn * 1000n + amountIn * 997n),
        commitment: hash(amountIn, reserveIn, reserveOut),
    });
    const max112 = 2n ** 112n - 1n;
    await expect("uniswap_v2: all inputs at 2^112 - 1", v2, v2Input(max112, max112, max112), true);
    await expect("uniswap_v2: amountIn = 2^112", v2, v2Input(max112 + 1n, E18, E18), false);
    await expect("uniswap_v2: reserveIn = 2^112", v2, v2Input(E15, max112 + 1n, E18), false);
    await expect("uniswap_v2: reserveOut = 2^112", v2, v2Input(E15, E18, max112 + 1n), false);

    const aave = compile("circuits/aave_health.circom");
    const aaveInput = (c, d, t) => ({
        totalCollateralETH: c, totalDebtETH: d, liquidationThreshold: t,
        healthFactor: (c * t) / d, isHealthy: (c * t) / d >= 10000n ? 1n : 0n,
        commitment: hash(c, d, t),
    });
    const max64 = 2n ** 64n - 1n;
    await expect("aave_health: collateral and debt at 2^64 - 1, threshold 10000", aave, aaveInput(max64, max64, 10000n), true);
    await expect("aave_health: collateral = 2^64", aave, aaveInput(max64 + 1n, E18, 8000n), false);
    await expect("aave_health: debt = 2^64", aave, aaveInput(E18, max64 + 1n, 8000n), false);
    await expect("aave_health: threshold = 10001", aave, aaveInput(E18, E18, 10001n), false);

    const failed = results.filter((r) => !r.passed).length;
    const file = writeResult("soundness_tests.json", { total: results.length, failed, results });
    console.log(`\n${results.length - failed}/${results.length} as expected. Report: ${path.relative(ROOT, file)}`);
    return failed ? 1 : 0;
}

main().then((code) => process.exit(code), (err) => {
    console.error("soundness tests could not run:", err);
    process.exit(2);
});
