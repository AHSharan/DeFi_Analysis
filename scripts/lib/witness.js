// Runs a circuit's witness generator and checks the result against its R1CS.
// Only a failed circuit assertion counts as "rejected".  Any other error
// (missing file, wrong signal name, crash) is thrown, so that a broken test
// setup can never look like a successful rejection.
const fs = require("fs");
const snarkjs = require("snarkjs");

const quiet = { debug() {}, info() {}, warn() {}, error() {} };

async function tryWitness({ wasm, r1cs }, input) {
    for (const f of [wasm, r1cs]) {
        if (!fs.existsSync(f)) throw new Error(`missing build file: ${f}`);
    }
    const wtns = { type: "mem" };
    try {
        await snarkjs.wtns.calculate(input, wasm, wtns);
    } catch (e) {
        const msg = String((e && e.message) || e);
        if (!/Assert Failed/.test(msg)) throw e;
        return { accepted: false, reason: msg.replace(/\s+/g, " ").slice(0, 160) };
    }
    const ok = await snarkjs.wtns.check(r1cs, wtns, quiet);
    return ok
        ? { accepted: true, reason: "all constraints satisfied" }
        : { accepted: false, reason: "R1CS check failed" };
}

module.exports = { tryWitness };
