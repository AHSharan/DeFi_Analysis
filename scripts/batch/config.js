// The benchmark plans, and a seeded shuffle for the order of the blocks.
const crypto = require("crypto");

const CIRCUITS = ["uniswap_v2", "aave_health"];
const OPEN = ["groth16", "plonk"].map((system) => ["open", system]);
const HASHED = ["groth16", "plonk"].map((system) => ["hashed", system]);
const HYBRID = [["hybrid", "groth16"]];
const FFLONK = [["open", "fflonk"]];
const FFLONK_HYBRID = [["hybrid", "fflonk"]];

// A plan is a list of blocks.  Blocks run in this order; the configurations
// inside a block run in a random order fixed by the seed.  "generated" inputs
// differ for every operation in the batch (see inputs.js).  A block with `parts`
// mixes several sets of sizes and methods in one random order.
const PLANS = {
    quick: [{ block: 1, sizes: [1, 4], methods: [...OPEN, ...HASHED, ...HYBRID, ...FFLONK, ...FFLONK_HYBRID], runs: 3 }],
    new_methods: [{ block: 1, sizes: [1, 4], methods: [...HYBRID, ...FFLONK, ...FFLONK_HYBRID], runs: 3 }],
    night: [
        { block: 1, sizes: [1, 4, 8, 16], methods: [...OPEN, ...HASHED, ...HYBRID], runs: 30 },
        { block: 2, sizes: [5, 6, 7], methods: OPEN, runs: 5 }, // for gas only
        { block: 3, sizes: [1], methods: OPEN, runs: 10,
            inputs: ["small", "medium", "large", "boundary", "worst_case"] },
        { block: 4, sizes: [64], methods: [...OPEN, ...HASHED, ...HYBRID], runs: 10 },
        { block: 5, sizes: [1, 4, 8, 16], methods: FFLONK, runs: 10 },
        // OPEN PLONK at N = 256 needs about 87 GB of key and 69 GB of RAM (V2).
        { block: 6, sizes: [256], methods: [["open", "groth16"], ...HASHED], runs: 10 },
    ],
    // FFLONK HYBRID, and the methods it is compared with, in one session.
    // Blocks 2 to 6 mean something else in the report, so they are not reused.
    final: [
        { block: 1, runs: 10, parts: [
            { sizes: [1, 4, 8, 16], methods: [...HYBRID, ...FFLONK, ...FFLONK_HYBRID] },
            { sizes: [64], methods: HYBRID },
            { sizes: [1], methods: [["open", "groth16"]], circuits: ["uniswap_v2"] }, // the reference proof
        ] },
        { block: 7, sizes: [256], methods: HYBRID, runs: 10 },
        { block: 8, sizes: [64], methods: FFLONK_HYBRID, runs: 10 },
    ],
};

// Public values per operation, in the order the digest absorbs them.
const PUBLIC_VALUES = {
    uniswap_v2: ["amountOut", "commitment"],
    aave_health: ["healthFactor", "isHealthy", "commitment"],
};

const buildName = (c) => `${c.circuit}_${c.mode}_${c.n}`;
const configName = (c) => `${buildName(c)}_${c.system}${c.input === "generated" ? "" : `_${c.input}`}`;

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

// Every configuration of a plan, in running order.  Each is measured in its
// own process: a warmup, then the timed runs.
function configurations(planName, seed, exclude = []) {
    return PLANS[planName].flatMap(({ block, runs, parts, ...single }) => {
        const configs = [];
        for (const { sizes, methods, inputs = ["generated"], circuits = CIRCUITS } of parts || [single]) {
            for (const circuit of circuits) for (const n of sizes) for (const [mode, system] of methods) {
                for (const input of inputs) {
                    const config = { block, circuit, mode, n, system, input, runs };
                    configs.push({ id: configName(config), ...config });
                }
            }
        }
        return shuffled(configs, `${seed}:${block}`);
    }).filter((c) => !exclude.includes(c.id));
}

module.exports = { PLANS, PUBLIC_VALUES, buildName, configName, configurations, random };
