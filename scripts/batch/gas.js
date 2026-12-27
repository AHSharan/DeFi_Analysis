// Verifies every saved proof on-chain and records gas, one file per block.
//   BATCH_DIR=<out-dir> hardhat run scripts/batch/gas.js
const fs = require("fs");
const path = require("path");
const { readRows } = require("./store");
const { operations } = require("./inputs");
const { deployBlock, measure } = require("./onchain");

async function main() {
    const out = process.env.BATCH_DIR;
    const plan = JSON.parse(fs.readFileSync(path.join(out, "plan.json"), "utf8"));
    fs.mkdirSync(path.join(out, "gas"), { recursive: true });

    for (const block of plan.order) {
        const file = path.join(out, "gas", `${block.id}.json`);
        if (fs.existsSync(file)) continue;
        const rows = readRows(path.join(out, "runs", `${block.id}.jsonl`));
        if (rows.length < block.runs) throw new Error(`${block.id}: only ${rows.length} of ${block.runs} runs exist`);

        const contracts = await deployBlock(block);
        const ops = await operations(block.circuit, block.n, block.input, plan.seed);
        const runs = [];
        for (const { run } of rows) {
            const saved = JSON.parse(fs.readFileSync(path.join(out, "proofs", block.id, `${run}.json`), "utf8"));
            runs.push({ run, ...(await measure(block, contracts, saved, ops)) });
        }
        const info = Object.fromEntries(Object.entries(contracts).map(([k, v]) => [k, v.info]));
        fs.writeFileSync(file, JSON.stringify({ block: block.id, contracts: info, runs }, null, 2));
        console.log(`  ${block.id}: ${runs.length} proofs verified on-chain`);
    }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
