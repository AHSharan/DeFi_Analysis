// Batch inputs.  "generated": every operation gets its own values, drawn from
// a seeded generator, so a batch is reproducible and never repeats itself.
const fs = require("fs");
const path = require("path");
const { buildPoseidon } = require("circomlibjs");
const { ROOT } = require("../lib/results");
const { PUBLIC_VALUES, random } = require("./config");
const { compress } = require("./hybrid");

const E15 = 10n ** 15n, E18 = 10n ** 18n;
let poseidon;

async function hash(...values) {
    poseidon ??= await buildPoseidon();
    return poseidon.F.toObject(poseidon(values));
}

async function v2Operation({ amountIn, reserveIn, reserveOut }) {
    return { amountIn, reserveIn, reserveOut,
        amountOut: (amountIn * 997n * reserveOut) / (reserveIn * 1000n + amountIn * 997n),
        commitment: await hash(amountIn, reserveIn, reserveOut) };
}

async function aaveOperation({ totalCollateralETH, totalDebtETH, liquidationThreshold }) {
    const healthFactor = (totalCollateralETH * liquidationThreshold) / totalDebtETH;
    return { totalCollateralETH, totalDebtETH, liquidationThreshold, healthFactor,
        isHealthy: healthFactor >= 10000n ? 1n : 0n,
        commitment: await hash(totalCollateralETH, totalDebtETH, liquidationThreshold) };
}

const GENERATORS = {
    // 0.001 to 100 tokens in, pools of 100 to 1,000,000 tokens.
    uniswap_v2: (r) => v2Operation({
        amountIn: r.between(E15, 100n * E18),
        reserveIn: r.between(100n * E18, 1_000_000n * E18),
        reserveOut: r.between(100n * E18, 1_000_000n * E18) }),
    // 0.01 to 18 ETH (the 64-bit cap is about 18.4), threshold 50% to 95%.
    aave_health: (r) => aaveOperation({
        totalCollateralETH: r.between(10n * E15, 18n * E18),
        totalDebtETH: r.between(10n * E15, 18n * E18),
        liquidationThreshold: r.between(5000n, 9500n) }),
};

async function operations(circuit, n, input, seed) {
    if (input !== "generated") {
        const file = path.join(ROOT, "inputs", `${circuit}_input_${input}.json`);
        const json = JSON.parse(fs.readFileSync(file, "utf8"));
        return [Object.fromEntries(Object.entries(json).map(([k, v]) => [k, BigInt(v)]))];
    }
    const rng = random(`inputs:${seed}:${circuit}`);
    const ops = [];
    for (let i = 0; i < n; i++) ops.push(await GENERATORS[circuit](rng));
    return ops;
}

// Every public value in one list, operation by operation.
const publicValues = (circuit, ops) => ops.flatMap((op) => PUBLIC_VALUES[circuit].map((k) => op[k]));

// The chained Poseidon digest of all public values.
async function digest(circuit, ops) {
    let d = 0n;
    for (const op of ops) d = await hash(d, ...PUBLIC_VALUES[circuit].map((k) => op[k]));
    return d;
}

// Circuit input: one array per signal, plus the compressed public inputs of
// the hashed and hybrid modes.
async function circuitInput(circuit, mode, ops) {
    const input = {};
    for (const key of Object.keys(ops[0])) input[key] = ops.map((op) => op[key].toString());
    if (mode === "hashed") input.digest = (await digest(circuit, ops)).toString();
    if (mode === "hybrid") {
        const c = await compress(publicValues(circuit, ops), hash);
        for (const key of ["alpha", "beta", "gamma"]) input[key] = c[key].toString();
    }
    return input;
}

module.exports = { operations, circuitInput, publicValues };
