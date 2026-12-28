// One row per configuration, from the raw files only: summary.json.
//   node scripts/batch/summarize.js <out-dir>
const fs = require("fs");
const path = require("path");
const { stats } = require("../lib/stats");
const { buildName } = require("./config");
const { readRows } = require("./store");

const out = path.resolve(process.argv[2]);
const json = (...p) => JSON.parse(fs.readFileSync(path.join(out, ...p), "utf8"));
const plan = json("plan.json");

const rows = plan.order.map((b) => {
    const build = json("builds", `${buildName(b)}.json`);
    const runs = readRows(path.join(out, "runs", `${b.id}.jsonl`));
    const gas = json("gas", `${b.id}.json`);
    const col = (key) => stats(runs.map((r) => r[key]));
    const proofOnly = stats(gas.runs.map((r) => r.proof_only_gas));
    const full = stats(gas.runs.map((r) => r.full_gas));
    return {
        ...b,
        public_inputs: build.constraints.public_inputs,
        r1cs_constraints: build.constraints.r1cs,
        plonk_constraints: build.setup.plonk?.plonk_constraints ?? null,
        setup: build.setup[b.system],
        witness_ms: col("witness_ms"), prove_ms: col("prove_ms"), verify_ms: col("verify_ms"),
        size_bytes: col("size_bytes"),
        peak_rss_bytes: Math.max(...runs.map((r) => r.peak_rss_bytes)),
        // HASHED: proof_only_gas leaves out the digest, so it is not the full
        // cost of learning the public values on-chain.  full_gas includes it.
        proof_only_gas: proofOnly, full_gas: full,
        full_gas_per_operation: full.median / b.n,
        contracts: gas.contracts,
    };
}).sort((a, b) => a.circuit.localeCompare(b.circuit) * -1 || a.n - b.n
    || a.mode.localeCompare(b.mode) * -1 || a.system.localeCompare(b.system) || a.input.localeCompare(b.input));

fs.writeFileSync(path.join(out, "summary.json"), JSON.stringify({ plan: plan.plan, seed: plan.seed,
    environment: plan.environment, rows }, null, 2));
console.log(`wrote ${path.join(path.relative(process.cwd(), out), "summary.json")}`);
