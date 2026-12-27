// Solidity call arguments for a proof, and the proof's real size in bytes.
const snarkjs = require("snarkjs");

// Groth16: [pA, pB, pC, publicSignals].  PLONK: [proof, publicSignals].
async function solidityArgs(system, proof, publicSignals) {
    const raw = await snarkjs[system].exportSolidityCallData(proof, publicSignals);
    // snarkjs prints the two PLONK arrays with no comma between them.
    return JSON.parse(`[${raw.replace(/\]\s*\[/, "],[")}]`);
}

// Every proof element is one 32-byte word on-chain; public signals (the last
// argument) are not part of the proof.
async function proofBytes(system, proof, publicSignals) {
    const args = await solidityArgs(system, proof, publicSignals);
    return args.slice(0, -1).flat(Infinity).length * 32;
}

module.exports = { solidityArgs, proofBytes };
