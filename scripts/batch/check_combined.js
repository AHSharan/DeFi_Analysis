// Checks the tables of combine.py against the raw files, with separate code.
//   node scripts/batch/check_combined.js <first-run> <later-run>... <combined-dir>
const fs = require("fs");
const path = require("path");
const { stats } = require("../lib/stats");
const { readRows } = require("./store");

const args = process.argv.slice(2).map((p) => path.resolve(p));
const out = args.pop();
const runs = args;
const CIRCUITS = { "Uniswap V2 swap": "uniswap_v2", "Aave health factor": "aave_health" };
const lines = (file) => fs.readFileSync(path.join(out, file), "utf8").split("\n");
const cells = (line) => line.split("|").slice(1, -1).map((c) => c.trim());
const configId = (circuit, method, n) => {
    const [system, mode] = method.toLowerCase().split(" ");
    return `${circuit}_${mode}_${n}_${system}`;
};
const proveMs = (run, id) => readRows(path.join(run, "runs", `${id}.jsonl`)).map((r) => r.prove_ms);
const has = (id) => (run) => fs.existsSync(path.join(run, "gas", `${id}.json`));
const gasOf = (run, id) => JSON.parse(fs.readFileSync(path.join(run, "gas", `${id}.json`), "utf8"));

let checked = 0;
const wrong = [];
function check(what, ok, detail) {
    checked++;
    if (!ok) wrong.push(`${what}: ${detail}`);
}
// A cell may differ from the raw value by half of its last digit.
function rounded(what, cell, want, digits = 0) {
    const got = Number(cell.replace(/[,*%+]/g, ""));
    check(what, Math.abs(got - want) <= 0.5 * 10 ** -digits + 1e-6, `table has ${cell}, raw files give ${want}`);
}

let circuit, sizes;
for (const line of lines("main_table.md")) {
    const title = /^\*\*(.*)\*\*$/.exec(line);
    if (title) circuit = CIRCUITS[title[1]];
    if (line.startsWith("| Method")) sizes = cells(line).slice(1).map((c) => Number(c.replace("N = ", "")));
    if (!/^\| (Groth16|PLONK|FFLONK)/.test(line)) continue;
    const [method, ...values] = cells(line);
    values.forEach((cell, i) => {
        const id = configId(circuit, method, sizes[i]);
        const measured = runs.filter(has(id));
        check(`${id} measured`, (cell === "-") === (measured.length === 0), `table has ${cell}`);
        if (!measured.length || cell === "-") return;
        const [gasCell, timeCell] = cell.split(" / ");
        const gas = gasOf(measured[0], id);
        const full = stats(gas.runs.map((r) => r.full_gas));
        rounded(`${id} gas`, gasCell, full.median / sizes[i]);
        rounded(`${id} time`, timeCell, stats(proveMs(measured.at(-1), id)).median / sizes[i]);
        const contracts = Object.values(gas.contracts);
        const tooBig = contracts.some((c) => c.bytecode_bytes > 24576 || c.deploy_gas > 2 ** 24) || full.max > 2 ** 24;
        check(`${id} star`, gasCell.endsWith("*") === tooBig, `table has ${gasCell}`);
    });
}

let compared = 0;
for (const line of lines("comparison.md")) {
    if (!/^\| (Uniswap|Aave)/.test(line)) continue;
    const [title, n, method, name, proofs, prove, change, gas] = cells(line);
    const id = configId(CIRCUITS[title], method, n);
    const times = proveMs(runs.find((r) => path.basename(r) === name), id);
    const first = stats(proveMs(runs.filter(has(id))[0], id)).median;
    check(`${id} ${name} proofs`, Number(proofs) === times.length, proofs);
    rounded(`${id} ${name} prove`, prove.split(" ")[0], stats(times).median, 1);
    rounded(`${id} ${name} IQR`, prove.split("(")[1].replace(")", ""), stats(times).iqr, 1);
    if (change !== "-") rounded(`${id} ${name} change`, change, 100 * (stats(times).median / first - 1), 1);
    rounded(`${id} ${name} gas`, gas, stats(gasOf(runs.find((r) => path.basename(r) === name), id).runs.map((r) => r.full_gas)).median);
    compared++;
}
check("comparison has rows", compared > 0, compared);

for (const w of wrong) console.error(w);
fs.writeFileSync(path.join(out, "check.json"), JSON.stringify({ checked, wrong: wrong.length, details: wrong }, null, 2) + "\n");
console.log(`${checked} values checked against the raw files, ${wrong.length} wrong`);
process.exit(wrong.length ? 1 : 0);
