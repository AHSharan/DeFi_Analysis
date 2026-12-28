// Off-chain benchmark of one circuit, both proof systems, in one process.
//
//   node scripts/benchmark.js <circuit> [input] [runs=30] [label]
//
// Writes results/<date>/<circuit>_results[_<label>].json and leaves the last
// proof of each system in build/proof_<circuit>_<system>.json for the gas test.
// One warmup run is made first and thrown away.
const fs = require("fs");
const path = require("path");
const { environment } = require("./lib/env");
const { measureWitness, measureProof } = require("./lib/measure");
const { ROOT, writeResult } = require("./lib/results");
const { stats } = require("./lib/stats");

const SYSTEMS = ["groth16", "plonk"];
const [circuit, inputArg, runsArg = "30", label] = process.argv.slice(2);

async function main() {
    const runs = Number(runsArg);
    if (!circuit || !Number.isInteger(runs) || runs < 1) {
        throw new Error("usage: node scripts/benchmark.js <circuit> [input] [runs=30] [label]");
    }
    const inputFile = inputArg || `inputs/${circuit}_input.json`;
    const input = JSON.parse(fs.readFileSync(path.join(ROOT, inputFile), "utf8"));
    const wtns = path.join(ROOT, "build", `${circuit}.wtns`);
    const result = { circuit, input_file: inputFile, label: label || null,
        warmup_runs: 1, num_runs: runs, environment: environment(), runs: [] };

    for (let i = 0; i <= runs; i++) {
        const run = { run: i, witness_ms: await measureWitness(circuit, input, wtns) };
        for (const system of SYSTEMS) {
            const m = await measureProof(circuit, system, wtns);
            run[system] = m.times;
            fs.writeFileSync(path.join(ROOT, "build", `proof_${circuit}_${system}.json`),
                JSON.stringify({ proof: m.proof, publicSignals: m.publicSignals }));
        }
        console.log(`${i === 0 ? "warmup" : `run ${i}/${runs}`}: witness ${run.witness_ms.toFixed(1)} ms, ` +
            SYSTEMS.map((s) => `${s} prove ${run[s].prove_ms.toFixed(1)} verify ${run[s].verify_ms.toFixed(1)} ms ` +
                `${run[s].size_bytes} B`).join(", "));
        if (i > 0) result.runs.push(run);
    }

    result.summary = { witness_ms: stats(result.runs.map((r) => r.witness_ms)) };
    for (const system of SYSTEMS) {
        for (const metric of ["prove_ms", "verify_ms", "size_bytes"]) {
            result.summary[`${system}_${metric}`] = stats(result.runs.map((r) => r[system][metric]));
        }
    }
    const file = writeResult(`${circuit}_results${label ? `_${label}` : ""}.json`, result);
    console.log(`wrote ${path.relative(ROOT, file)}`);
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
