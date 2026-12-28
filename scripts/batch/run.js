// Batch benchmark: build, timed runs, on-chain gas, block by block.
//
//   node scripts/batch/run.js <quick|new_methods|night|final> <out-dir> [options]
//     --seed S          seed for inputs and running order
//     --exclude a,b     configurations to leave out
//     --hours H         time budget, counted from the first start
//
// Start it again with the same out-dir to resume after a crash: finished
// builds, runs and gas measurements are kept.  Nothing runs in parallel.
// If the budget gets short it cuts in this order: block 6, then block 5 to 3
// runs, then block 4 to 5 runs.  A configuration that fails twice is recorded
// in failures.jsonl and the rest continues.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { parseArgs } = require("util");
const { build, zkeyPath } = require("../build");
const { environment } = require("../lib/env");
const { ROOT } = require("../lib/results");
const { PLANS, configurations, buildName } = require("./config");
const { configSeconds, keyBytes } = require("./estimate");
const { maybeReference } = require("./reference");
const { readRows, appendRow } = require("./store");

const KEEP_FREE_BYTES = 10e9;
const REFERENCE_ID = "uniswap_v2_open_1_groth16";

const log = (text) => console.log(`[${new Date().toTimeString().slice(0, 8)}] ${text}`);
const node = (args, env = {}) => execFileSync(process.execPath, args,
    { cwd: ROOT, stdio: "inherit", env: { ...process.env, ...env } });
const seconds = (configs) => configs.reduce((sum, c) => sum + configSeconds(c), 0);

function loadPlan(planName, out, options) {
    const file = path.join(out, "plan.json");
    if (fs.existsSync(file)) {
        const plan = JSON.parse(fs.readFileSync(file, "utf8"));
        if (plan.plan !== planName) throw new Error(`${file} belongs to the "${plan.plan}" plan`);
        return plan;
    }
    const seed = options.seed || String(Date.now());
    const excluded = options.exclude ? options.exclude.split(",") : [];
    const known = configurations(planName, seed).map((c) => c.id);
    const unknown = excluded.filter((id) => !known.includes(id));
    if (unknown.length) throw new Error(`cannot exclude unknown configurations: ${unknown.join(", ")}`);
    const plan = {
        plan: planName, seed, excluded, warmup_runs: 1,
        started_at: new Date().toISOString(),
        deadline: options.hours ? Date.now() + Number(options.hours) * 3600e3 : null,
        environment: environment(),
        order: configurations(planName, seed, excluded),
    };
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(plan, null, 2), { flag: "wx" });
    return plan;
}

// Applies the cuts for one block; returns the configurations to run.
function withinBudget(plan, block, out) {
    const of = (b, runs) => plan.order.filter((c) => c.block === b)
        .map((c) => (runs ? { ...c, runs: Math.min(runs, c.runs) } : c));
    if (!plan.deadline) return of(block);
    const left = (plan.deadline - Date.now()) / 1000;
    const cut = (text) => {
        log(`CUT: ${text} (${(left / 3600).toFixed(1)} h left)`);
        appendRow(path.join(out, "cuts.jsonl"), { at: new Date().toISOString(), block, cut: text });
    };
    if (block === 4 && seconds([...of(4), ...of(5, 3)]) > left) { cut("block 4 to 5 runs"); return of(4, 5); }
    if (block === 5 && seconds(of(5)) > left) { cut("block 5 to 3 runs"); return of(5, 3); }
    return of(block);
}

function freeBytes() {
    const s = fs.statfsSync(ROOT);
    return s.bavail * s.bsize;
}

async function ensureBuild(plan, config, out) {
    const name = buildName(config);
    const file = path.join(out, "builds", `${name}.json`);
    const same = plan.order.filter((c) => buildName(c) === name);
    const systems = [...new Set(same.map((c) => c.system))];
    if (fs.existsSync(file) && systems.every((s) => fs.existsSync(zkeyPath(name, s)))) return;
    const needed = systems.reduce((sum, system) => sum + keyBytes({ ...config, system }), 0);
    if (freeBytes() - needed < KEEP_FREE_BYTES) throw new Error(`not enough disk space to build ${name}`);
    log(`build ${name}`);
    const result = await build(name, `circuits/batch/${name}.circom`, systems);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(result, null, 2));
}

// Two attempts; a second failure is recorded and does not stop the rest.
async function attempt(out, id, what, fn) {
    for (let i = 1; i <= 2; i++) {
        try {
            await fn();
            return true;
        } catch (e) {
            const error = String(e.message || e).split("\n")[0];
            log(`FAILED ${what} ${id} (attempt ${i}): ${error}`);
            if (i === 2) appendRow(path.join(out, "failures.jsonl"), { at: new Date().toISOString(), id, what, error });
        }
    }
    return false;
}

async function main() {
    const { values: options, positionals: [planName, outArg] } = parseArgs({ allowPositionals: true,
        options: { seed: { type: "string" }, exclude: { type: "string" }, hours: { type: "string" } } });
    if (!PLANS[planName] || !outArg) {
        throw new Error("usage: node scripts/batch/run.js <quick|new_methods|night|final> <out-dir> [--seed S] [--exclude a,b] [--hours H]");
    }
    const out = path.resolve(ROOT, outArg);
    const plan = loadPlan(planName, out, options);
    const reference = plan.order.find((c) => c.id === REFERENCE_ID);
    const env = plan.deadline ? { DEADLINE: String(plan.deadline) } : {};

    for (const { block } of PLANS[planName]) {
        const configs = withinBudget(plan, block, out);
        log(`=== block ${block}: ${configs.length} configurations, estimate ${(seconds(configs) / 3600).toFixed(2)} h`);
        if (reference) {
            await ensureBuild(plan, reference, out);
            maybeReference(out, plan.seed);
        }
        for (const [i, config] of configs.entries()) {
            const have = () => readRows(path.join(out, "runs", `${config.id}.jsonl`)).length;
            if (have() >= config.runs) continue;
            if (block === 6 && plan.deadline && Date.now() + configSeconds(config) * 1000 > plan.deadline) {
                log(`CUT: ${config.id} does not fit in the time left`);
                appendRow(path.join(out, "cuts.jsonl"), { at: new Date().toISOString(), block, cut: config.id });
                continue;
            }
            if (!(await attempt(out, config.id, "build", () => ensureBuild(plan, config, out)))) continue;
            log(`block ${block}, ${i + 1}/${configs.length} ${config.id}: ${config.runs - have()} runs`);
            await attempt(out, config.id, "run", () => node(["scripts/batch/worker.js", out, plan.seed,
                JSON.stringify({ ...config, reference: Boolean(reference) })], env));
        }
        log(`block ${block}: on-chain verification and gas`);
        await attempt(out, `block ${block}`, "gas", () => node(
            ["node_modules/hardhat/internal/cli/bootstrap.js", "run", "scripts/batch/gas.js"],
            { BATCH_DIR: out, BLOCK: String(block) }));
    }
    fs.writeFileSync(path.join(out, "finished.json"), JSON.stringify({ at: new Date().toISOString() }));
    log("finished");
}

main().then(() => process.exit(0), (e) => { console.error(e.message || e); process.exit(1); });
