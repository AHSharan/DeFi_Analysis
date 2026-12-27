// The "two worlds" compression, as in the authors' reference generator
// (RootNTwoWorld-generate-input.js, https://github.com/khovratovich/two-worlds-ref).
const crypto = require("crypto");

const P = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const M = 16; // inputs per Poseidon hash

const mod = (x) => ((x % P) + P) % P;

function alphaOf(values) {
    const bytes = Buffer.from(values.map((v) => v.toString(16).padStart(64, "0")).join(""), "hex");
    return BigInt("0x" + crypto.createHash("sha256").update(bytes).digest("hex")) % (1n << 253n);
}

// hash: async (...inputs) => bigint, the Poseidon used by the circuit.
async function betaOf(values, hash) {
    const pad = (chunk) => [...chunk, ...Array(M - chunk.length).fill(0n)];
    let carry = await hash(...pad(values.slice(0, M)));
    for (let i = M; i < values.length; i += M - 1) {
        carry = await hash(...pad([carry, ...values.slice(i, i + M - 1)]));
    }
    return carry;
}

function gammaOf(values, alpha, beta) {
    let gamma = 0n;
    for (const v of [...values].reverse()) gamma = mod(gamma * (alpha + beta) + v);
    return gamma;
}

async function compress(values, hash) {
    const alpha = alphaOf(values);
    const beta = await betaOf(values, hash);
    return { alpha, beta, gamma: gammaOf(values, alpha, beta) };
}

module.exports = { P, compress, gammaOf };
