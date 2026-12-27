// Measures one block (one configuration) in its own process: a warmup, then
// the runs that are still missing.  Every run is appended to disk before the
// next one starts, so a crash loses at most one run.
//   node scripts/batch/worker.js <out-dir> <seed> <block-json>
const fs = require("fs");
const path = require("path");
const { measureWitness, measureProof } = require("../lib/measure");
const { BUILD } = require("../build");
const { buildName, blockName } = require("./config");
const { operations, circuitInput } = require("./inputs");
const { readRows, appendRow } = require("./store");

async function main([out, seed, blockJson]) {
    const block = JSON.parse(blockJson);
    const id = blockName(block);
    const name = buildName(block);
    const input = await circuitInput(block.circuit, block.mode,
        await operations(block.circuit, block.n, block.input, seed));
    const wtns = path.join(BUILD, `${id}.wtns`);
    const rowsFile = path.join(out, "runs", `${id}.jsonl`);
    const proofDir = path.join(out, "proofs", id);
    fs.mkdirSync(proofDir, { recursive: true });

    const done = new Set(readRows(rowsFile).map((r) => r.run));
    for (let run = 0; run <= block.runs; run++) {
        if (run > 0 && done.has(run)) continue;
        const witnessMs = await measureWitness(name, input, wtns);
        const { times, proof, publicSignals } = await measureProof(name, block.system, wtns);
        if (run === 0) continue; // warmup
        fs.writeFileSync(path.join(proofDir, `${run}.json`), JSON.stringify({ proof, publicSignals }));
        appendRow(rowsFile, { block: id, run, witness_ms: witnessMs, ...times,
            // Highest memory use of this process so far, workers included.
            peak_rss_bytes: process.resourceUsage().maxRSS * 1024,
            finished_at: new Date().toISOString() });
    }
    fs.rmSync(wtns, { force: true });
}

main(process.argv.slice(2)).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
