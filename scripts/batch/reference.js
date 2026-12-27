// The reference proof: V2, Groth16, OPEN, N = 1, always the same input.  It is
// timed every 30 minutes, to show whether heat slowed the machine down.
//   node scripts/batch/reference.js <out-dir> <seed>
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { ROOT } = require("../lib/results");
const { stats } = require("../lib/stats");
const { readRows, appendRow } = require("./store");

const EVERY_MS = 30 * 60 * 1000;
const NAME = "uniswap_v2_open_1";
const rowsFile = (out) => path.join(out, "reference.jsonl");

// Runs the reference in a fresh process if the last one is 30 minutes old.
function maybeReference(out, seed) {
    const last = readRows(rowsFile(out)).pop();
    if (last && Date.now() - Date.parse(last.at) < EVERY_MS) return;
    execFileSync(process.execPath, [__filename, out, seed], { cwd: ROOT, stdio: "inherit" });
}

async function main([out, seed]) {
    const { measureWitness, measureProof } = require("../lib/measure");
    const { operations, circuitInput } = require("./inputs");
    const input = await circuitInput("uniswap_v2", "open", await operations("uniswap_v2", 1, "generated", seed));
    const wtns = path.join(ROOT, "build", "reference.wtns");
    const prove = [];
    for (let i = 0; i <= 5; i++) { // one warmup, five timed
        await measureWitness(NAME, input, wtns);
        const { times } = await measureProof(NAME, "groth16", wtns);
        if (i > 0) prove.push(times.prove_ms);
    }
    const therm = process.platform === "darwin"
        ? execFileSync("pmset", ["-g", "therm"], { encoding: "utf8" }).trim().replace(/\s+/g, " ") : null;
    appendRow(rowsFile(out), { at: new Date().toISOString(), prove_ms: prove, median_ms: stats(prove).median, therm });
    fs.rmSync(wtns, { force: true });
}

module.exports = { maybeReference, EVERY_MS };

if (require.main === module) {
    main(process.argv.slice(2)).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
}
