// Batch benchmark: build, timed runs, on-chain gas, summary.
//
//   node scripts/batch/run.js <quick|full> <out-dir> [seed]
//
// Start it again with the same out-dir to resume after a crash: finished
// builds, runs and gas measurements are kept.  Blocks run one at a time, in a
// random order fixed by the seed.  plan.json records the seed and the order.
// "exclude" in plan.json lists configurations that are not run, and why.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { build, zkeyPath } = require("../build");
const { environment } = require("../lib/env");
const { ROOT } = require("../lib/results");
const { blocks, blockName, buildName } = require("./config");
const { readRows } = require("./store");

const node = (args, env = {}) => execFileSync(process.execPath, args,
    { cwd: ROOT, stdio: "inherit", env: { ...process.env, ...env } });

function loadPlan(planName, out, seedArg) {
    const file = path.join(out, "plan.json");
    if (fs.existsSync(file)) {
        const plan = JSON.parse(fs.readFileSync(file, "utf8"));
        if (plan.plan !== planName) throw new Error(`${file} belongs to the "${plan.plan}" plan`);
        return plan;
    }
    const seed = seedArg || String(Date.now());
    const plan = { plan: planName, seed, environment: environment(), warmup_runs: 1,
        order: blocks(planName, seed).map((b) => ({ id: blockName(b), ...b })) };
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(plan, null, 2), { flag: "wx" });
    return plan;
}

async function main([planName, outArg, seedArg]) {
    if (!["quick", "full"].includes(planName) || !outArg) {
        throw new Error("usage: node scripts/batch/run.js <quick|full> <out-dir> [seed]");
    }
    const out = path.resolve(ROOT, outArg);
    const plan = loadPlan(planName, out, seedArg);
    const step = (text) => console.log(`[${new Date().toTimeString().slice(0, 8)}] ${text}`);

    // 1. Builds.  A build is reused only if its result file and keys exist.
    const buildDir = path.join(out, "builds");
    fs.mkdirSync(buildDir, { recursive: true });
    for (const name of [...new Set(plan.order.map(buildName))]) {
        const systems = [...new Set(plan.order.filter((b) => buildName(b) === name).map((b) => b.system))];
        const file = path.join(buildDir, `${name}.json`);
        if (fs.existsSync(file) && systems.every((s) => fs.existsSync(zkeyPath(name, s)))) continue;
        step(`build ${name}`);
        const result = await build(name, `circuits/batch/${name}.circom`, systems);
        fs.writeFileSync(file, JSON.stringify(result, null, 2));
    }

    // 2. Timed runs, one process per block.
    for (const [i, block] of plan.order.entries()) {
        const have = readRows(path.join(out, "runs", `${block.id}.jsonl`)).length;
        if (have >= block.runs) continue;
        step(`block ${i + 1}/${plan.order.length} ${block.id}: ${block.runs - have} runs`);
        node(["scripts/batch/worker.js", out, plan.seed, JSON.stringify(block)]);
    }

    // 3. Every proof is verified on-chain.
    step("on-chain verification and gas");
    node(["node_modules/hardhat/internal/cli/bootstrap.js", "run", "scripts/batch/gas.js"], { BATCH_DIR: out });

    node(["scripts/batch/summarize.js", out]);
}

main(process.argv.slice(2)).then(() => process.exit(0), (e) => { console.error(e.message || e); process.exit(1); });
