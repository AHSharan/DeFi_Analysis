// Verifies every saved proof on-chain and records its gas, one file per
// configuration.  Gas is gasUsed from the receipt of a mined transaction.
//   BATCH_DIR=<out-dir> [BLOCK=<n>] hardhat run scripts/batch/gas.js
const fs = require("fs");
const path = require("path");
const { readRows, appendRow } = require("./store");
const { operations } = require("./inputs");
const { deployBlock, measure } = require("./onchain");

async function measureConfig(out, plan, config) {
    const file = path.join(out, "gas", `${config.id}.json`);
    const rows = readRows(path.join(out, "runs", `${config.id}.jsonl`));
    const known = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).runs.length : 0;
    if (rows.length === 0 || known === rows.length) return;

    const contracts = await deployBlock(config);
    const ops = await operations(config.circuit, config.n, config.input, plan.seed);
    const runs = [];
    for (const { run } of rows) {
        const saved = JSON.parse(fs.readFileSync(path.join(out, "proofs", config.id, `${run}.json`), "utf8"));
        runs.push({ run, onchain_result: "accepted", ...(await measure(config, contracts, saved, ops)) });
    }
    const info = Object.fromEntries(Object.entries(contracts).map(([k, v]) => [k, v.info]));
    fs.writeFileSync(file, JSON.stringify({ config: config.id, contracts: info, runs }, null, 2));
    console.log(`  ${config.id}: ${runs.length} proofs verified on-chain`);
}

async function main() {
    const out = process.env.BATCH_DIR;
    const plan = JSON.parse(fs.readFileSync(path.join(out, "plan.json"), "utf8"));
    fs.mkdirSync(path.join(out, "gas"), { recursive: true });
    const configs = plan.order.filter((c) => !process.env.BLOCK || c.block === Number(process.env.BLOCK));

    for (const config of configs) {
        try {
            await measureConfig(out, plan, config);
        } catch (e) {
            const error = String(e.message || e).split("\n")[0];
            console.error(`  FAILED gas ${config.id}: ${error}`);
            appendRow(path.join(out, "failures.jsonl"), { at: new Date().toISOString(), id: config.id, what: "gas", error });
        }
    }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
