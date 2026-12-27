// The benchmark plans, and a seeded shuffle for the order of the blocks.
const crypto = require("crypto");

const CIRCUITS = ["uniswap_v2", "aave_health"];
const MODES = ["open", "hashed"];
const SYSTEMS = ["groth16", "plonk"];
const INPUT_TYPES = ["small", "medium", "large", "boundary", "worst_case"];

// "generated" inputs differ for every operation in the batch (see inputs.js).
const PLANS = {
    quick: { sizes: [1, 4], runs: () => 3, inputTypes: [] },
    full: { sizes: [1, 4, 8, 16, 64, 256], runs: (n) => (n <= 16 ? 30 : 10), inputTypes: INPUT_TYPES },
};

// Public values per operation, in the order the digest absorbs them.
const PUBLIC_VALUES = {
    uniswap_v2: ["amountOut", "commitment"],
    aave_health: ["healthFactor", "isHealthy", "commitment"],
};

const buildName = (c) => `${c.circuit}_${c.mode}_${c.n}`;
const blockName = (b) => `${buildName(b)}_${b.system}${b.input === "generated" ? "" : `_${b.input}`}`;

// Deterministic random numbers: sha256(seed, counter).
function random(seed) {
    let counter = 0;
    const next = () => BigInt("0x" + crypto.createHash("sha256").update(`${seed}:${counter++}`).digest("hex"));
    return { between: (lo, hi) => lo + (next() % (hi - lo + 1n)) };
}

function shuffled(items, seed) {
    const rng = random(`order:${seed}`);
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Number(rng.between(0n, BigInt(i)));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

// One block = one configuration, measured in one process: warmup, then runs.
function blocks(planName, seed, exclude = []) {
    const plan = PLANS[planName];
    const all = [];
    for (const circuit of CIRCUITS) for (const mode of MODES) for (const n of plan.sizes) {
        for (const system of SYSTEMS) {
            for (const input of ["generated", ...(n === 1 ? plan.inputTypes : [])]) {
                all.push({ circuit, mode, n, system, input, runs: plan.runs(n) });
            }
        }
    }
    return shuffled(all, seed).filter((b) => !exclude.includes(blockName(b)));
}

module.exports = { PLANS, PUBLIC_VALUES, buildName, blockName, blocks, random };
