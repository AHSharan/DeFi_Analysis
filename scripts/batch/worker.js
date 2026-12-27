// Measures one configuration in its own process: a warmup, then the runs that
// are still missing.  Every run is written to disk before the next one starts,
// so a crash loses at most one run.
//   node scripts/batch/worker.js <out-dir> <seed> <config-json>
// Env: DEADLINE (ms since 1970, optional): no run starts after it.
const fs = require("fs");
const path = require("path");
const { measureWitness, measureProof } = require("../lib/measure");
const { BUILD } = require("../build");
const { buildName } = require("./config");
const { operations, circuitInput } = require("./inputs");
const { maybeReference } = require("./reference");
const { readRows, appendRow } = require("./store");

async function main([out, seed, configJson]) {
    const config = JSON.parse(configJson);
    const { id, circuit, mode, n, system, input: inputType } = config;
    const name = buildName(config);
    const input = await circuitInput(circuit, mode, await operations(circuit, n, inputType, seed));
    const wtns = path.join(BUILD, `${id}.wtns`);
    const rowsFile = path.join(out, "runs", `${id}.jsonl`);
    const proofDir = path.join(out, "proofs", id);
    fs.mkdirSync(proofDir, { recursive: true });

    const done = new Set(readRows(rowsFile).map((r) => r.run));
    for (let run = 0; run <= config.runs; run++) {
        if (run > 0 && done.has(run)) continue;
        if (process.env.DEADLINE && Date.now() > Number(process.env.DEADLINE)) {
            console.log(`  ${id}: out of time after ${readRows(rowsFile).length} runs`);
            break;
        }
        if (config.reference) maybeReference(out, seed);
        const startedAt = new Date().toISOString();
        const witnessMs = await measureWitness(name, input, wtns);
        const { times, proof, publicSignals } = await measureProof(name, system, wtns);
        if (run === 0) continue; // warmup
        fs.writeFileSync(path.join(proofDir, `${run}.json`), JSON.stringify({ proof, publicSignals }));
        appendRow(rowsFile, { config: id, block: config.block, circuit, method: system, mode, n,
            input: inputType, input_seed: seed, run, started_at: startedAt,
            witness_ms: witnessMs, ...times,
            // Highest memory use of this process so far, workers included.
            peak_rss_bytes: process.resourceUsage().maxRSS * 1024 });
    }
    fs.rmSync(wtns, { force: true });
}

main(process.argv.slice(2)).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
