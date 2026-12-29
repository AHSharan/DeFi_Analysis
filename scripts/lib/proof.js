// Solidity call arguments for a proof, and the proof's real size in bytes.
const snarkjs = require("snarkjs");

// Groth16: [pA, pB, pC, publicSignals].  PLONK and FFLONK: [proof, publicSignals].
async function solidityArgs(system, proof, publicSignals) {
    // snarkjs takes the arguments of the fflonk version in the other order.
    const raw = system === "fflonk"
        ? await snarkjs.fflonk.exportSolidityCallData(publicSignals, proof)
        : await snarkjs[system].exportSolidityCallData(proof, publicSignals);
    // snarkjs prints the two PLONK arrays with no comma between them, and the
    // fflonk numbers without quotes.
    const json = raw.replace(/\]\s*\[/, "],[").replace(/"?(0x[0-9a-fA-F]+)"?/g, '"$1"');
    return JSON.parse(`[${json}]`);
}

// Every proof element is one 32-byte word on-chain; public signals (the last
// argument) are not part of the proof.
async function proofBytes(system, proof, publicSignals) {
    const args = await solidityArgs(system, proof, publicSignals);
    return args.slice(0, -1).flat(Infinity).length * 32;
}

module.exports = { solidityArgs, proofBytes };
