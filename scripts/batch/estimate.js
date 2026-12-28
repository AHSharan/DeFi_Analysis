// Rough time estimates, used only to decide what to cut when time runs short.
// They come from single trial proofs on a MacBook Air M4 (N = 4 to 64) and are
// never reported as results.
const ROWS = { // PLONK gates per operation
    uniswap_v2: { open: 2221, hashed: 2994, hybrid: 3452 },
    aave_health: { open: 1610, hashed: 2632, hybrid: 2842 },
};
const R1CS = {
    uniswap_v2: { open: 1340, hashed: 1945, hybrid: 1870 },
    aave_health: { open: 1038, hashed: 1774, hybrid: 1570 },
};
const PUBLICS = { uniswap_v2: 2, aave_health: 3 };

function proofSeconds({ circuit, mode, n, system }) {
    if (system === "groth16") return 0.2 + (2.7 * R1CS[circuit][mode] * n) / 124480;
    const domain = 2 ** Math.ceil(Math.log2(ROWS[circuit][mode] * n));
    const perPublic = mode === "open" ? (PUBLICS[circuit] * n * 4 * domain * 95.6) / (128 * 4 * 2 ** 18) : 0;
    return ((78.2 * domain) / 2 ** 18 + perPublic) * (system === "fflonk" ? 2 : 1);
}

// Proving plus a rough allowance for start-up, setup and gas measurement.
const configSeconds = (c) => 10 + (c.runs + 1) * proofSeconds(c) + (R1CS[c.circuit][c.mode] * c.n) / 4000;

// Disk needed for the PLONK key; Groth16 keys are small.
function keyBytes({ circuit, mode, n, system }) {
    if (system === "groth16") return R1CS[circuit][mode] * n * 460;
    const domain = 2 ** Math.ceil(Math.log2(ROWS[circuit][mode] * n));
    return ((mode === "open" ? PUBLICS[circuit] * n : 1) * 5 + 60) * domain * 32;
}

module.exports = { configSeconds, keyBytes };
