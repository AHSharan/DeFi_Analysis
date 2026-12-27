// Checks report.py against the raw files, with separate code:
//   1. every value in report/summary.json is recomputed from runs/, gas/, builds/
//   2. every cell of the main tables in report/tables.md is recomputed
//   3. every saved proof has one row and one accepted on-chain result
//   node scripts/batch/check_report.js <out-dir>
const fs = require("fs");
const path = require("path");
const { stats } = require("../lib/stats");
const { buildName } = require("./config");
const { readRows } = require("./store");

const out = path.resolve(process.argv[2]);
const json = (...p) => JSON.parse(fs.readFileSync(path.join(out, ...p), "utf8"));
const plan = json("plan.json");
const summary = json("report", "summary.json");
const tables = fs.readFileSync(path.join(out, "report", "tables.md"), "utf8").split("\n");

let checked = 0;
const wrong = [];
function same(what, got, want) {
    checked++;
    const ok = typeof want === "number" && typeof got === "number"
        ? Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want)) : got === want;
    if (!ok) wrong.push(`${what}: report has ${got}, raw files give ${want}`);
}
const sameStats = (what, got, values) => {
    const want = stats(values);
    for (const key of ["n", "median", "q1", "q3", "iqr", "min", "max"]) same(`${what} ${key}`, got[key], want[key]);
};

const configs = Object.fromEntries(plan.order.map((c) => [c.id, c]));
for (const row of summary.rows) {
    const runs = readRows(path.join(out, "runs", `${row.id}.jsonl`));
    const gas = json("gas", `${row.id}.json`);
    const build = json("builds", `${buildName(configs[row.id])}.json`);
    const col = (key) => runs.map((r) => r[key]);
    sameStats(`${row.id} prove_ms`, row.prove_ms, col("prove_ms"));
    sameStats(`${row.id} witness_ms`, row.witness_ms, col("witness_ms"));
    sameStats(`${row.id} verify_ms`, row.verify_ms, col("verify_ms"));
    sameStats(`${row.id} proof_bytes`, row.proof_bytes, col("size_bytes"));
    sameStats(`${row.id} full_gas`, row.full_gas, gas.runs.map((r) => r.full_gas));
    sameStats(`${row.id} proof_only_gas`, row.proof_only_gas, gas.runs.map((r) => r.proof_only_gas));
    same(`${row.id} gas per operation`, row.full_gas_per_op, stats(gas.runs.map((r) => r.full_gas)).median / row.n);
    same(`${row.id} memory`, row.peak_rss_bytes, Math.max(...col("peak_rss_bytes")));
    same(`${row.id} r1cs`, row.r1cs, build.constraints.r1cs);
    same(`${row.id} public inputs`, row.public_inputs, build.constraints.public_inputs);
    same(`${row.id} plonk gates`, row.plonk_gates, build.setup.plonk?.plonk_constraints ?? null);
    same(`${row.id} setup time`, row.setup_ms, build.setup[row.system].setup_ms);
    same(`${row.id} key size`, row.key_bytes, build.setup[row.system].zkey_bytes);
    same(`${row.id} deploy gas`, row.deploy_gas, Object.values(gas.contracts).reduce((s, c) => s + c.deploy_gas, 0));
    same(`${row.id} above the code limit`, row.over_code_limit,
        Object.values(gas.contracts).some((c) => c.bytecode_bytes > 24576));
    const proofs = fs.readdirSync(path.join(out, "proofs", row.id)).length;
    same(`${row.id} saved proofs`, proofs, runs.length);
    same(`${row.id} accepted on-chain`, gas.runs.filter((r) => r.onchain_result === "accepted").length, runs.length);
}
const reported = new Set(summary.rows.map((r) => r.id));
for (const c of plan.order) {
    if (!reported.has(c.id)) same(`${c.id} listed as missing`, summary.missing.some((m) => m.startsWith(`${c.id}:`)), true);
}

// The tables show rounded values.  A cell may differ from the raw median by
// half of its last digit.
const TITLES = { "Uniswap V2 swap": "uniswap_v2", "Aave health factor": "aave_health" };
const number = (cell) => Number(cell.replace(/,/g, "").split(" ")[0]);
function sameRounded(what, cell, want, digits) {
    checked++;
    if (!(Math.abs(number(cell) - want) <= 0.5 * 10 ** -digits + 1e-6)) wrong.push(`${what}: table has ${cell}, raw files give ${want}`);
}
let circuit = null;
let tableRows = 0;
for (const line of tables) {
    if (line.startsWith("## ")) {
        const title = /^## (.*): gas and proving$/.exec(line);
        circuit = title ? TITLES[title[1]] : null;
        continue;
    }
    if (!circuit || !/^\| \d/.test(line)) continue;
    const [n, method, runCount, fullGas, perOp, prove, provePerOp, witness, verify, memory, bytes] =
        line.split("|").slice(1, -1).map((c) => c.trim());
    const [system, mode] = method.replace("*", "").toLowerCase().split(" ");
    const id = `${circuit}_${mode}_${n}_${system}`;
    const runs = readRows(path.join(out, "runs", `${id}.jsonl`));
    const gas = stats(json("gas", `${id}.json`).runs.map((r) => r.full_gas));
    const median = (key) => stats(runs.map((r) => r[key])).median;
    same(`${id} table runs`, Number(runCount), runs.length);
    sameRounded(`${id} table gas`, fullGas, gas.median, 0);
    sameRounded(`${id} table gas IQR`, fullGas.split("(")[1].replace(")", ""), gas.iqr, 0);
    sameRounded(`${id} table gas per operation`, perOp, gas.median / Number(n), 0);
    sameRounded(`${id} table prove`, prove, median("prove_ms"), 0);
    sameRounded(`${id} table prove per operation`, provePerOp, median("prove_ms") / Number(n), 1);
    sameRounded(`${id} table witness`, witness, median("witness_ms"), 1);
    sameRounded(`${id} table verify`, verify, median("verify_ms"), 1);
    sameRounded(`${id} table memory`, memory, Math.max(...runs.map((r) => r.peak_rss_bytes)) / 1e6, 0);
    sameRounded(`${id} table proof size`, bytes, median("size_bytes"), 0);
    tableRows++;
}
same("rows in the main tables", tableRows, summary.rows.filter((r) => r.input === "generated").length);

for (const w of wrong) console.error(w);
const result = { checked, wrong: wrong.length, configurations: summary.rows.length };
fs.writeFileSync(path.join(out, "report", "check.json"), JSON.stringify({ ...result, details: wrong }, null, 2));
console.log(`${checked} values checked against the raw files, ${wrong.length} wrong`);
process.exit(wrong.length ? 1 : 0);
