// Times witness generation, proving and verifying for one proof.  The proof is
// always checked; a proof that does not verify stops the benchmark.
const fs = require("fs");
const path = require("path");
const snarkjs = require("snarkjs");
const { proofBytes } = require("./proof");
const { BUILD, zkeyPath, vkeyPath } = require("../build");

async function timed(fn) {
    const start = process.hrtime.bigint();
    const value = await fn();
    return [value, Number(process.hrtime.bigint() - start) / 1e6];
}

async function measureWitness(name, input, wtns) {
    const wasm = path.join(BUILD, `${name}_js`, `${name}.wasm`);
    const [, witnessMs] = await timed(() => snarkjs.wtns.calculate(input, wasm, wtns));
    return witnessMs;
}

async function measureProof(name, system, wtns) {
    const vkey = JSON.parse(fs.readFileSync(vkeyPath(name, system), "utf8"));
    const [{ proof, publicSignals }, proveMs] =
        await timed(() => snarkjs[system].prove(zkeyPath(name, system), wtns));
    const [ok, verifyMs] = await timed(() => snarkjs[system].verify(vkey, publicSignals, proof));
    if (!ok) throw new Error(`${name}/${system}: proof does not verify`);
    return {
        times: { prove_ms: proveMs, verify_ms: verifyMs, size_bytes: await proofBytes(system, proof, publicSignals) },
        proof, publicSignals,
    };
}

module.exports = { measureWitness, measureProof };
