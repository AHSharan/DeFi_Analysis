// =====================================================================
// scripts/summarize.js
// ---------------------------------------------------------------------
// Reads a benchmarks/<circuit>_results.json file produced by
// scripts/benchmark.sh and prints mean / stddev / min / max for the
// numbers your paper needs.
//
// Usage:
//   node scripts/summarize.js benchmarks/uniswap_v2_results.json
// =====================================================================

const fs = require("fs");
const path = process.argv[2];
if (!path) {
    console.error("Usage: node scripts/summarize.js <benchmarks/...json>");
    process.exit(1);
}

const data = JSON.parse(fs.readFileSync(path, "utf8"));
const runs = data.runs;
if (!runs || runs.length === 0) {
    console.error("No runs found in", path);
    process.exit(1);
}

function stats(values) {
    const n = values.length;
    const mean = values.reduce((s, v) => s + v, 0) / n;
    const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
    const stddev = Math.sqrt(variance);
    return {
        mean: +mean.toFixed(2),
        stddev: +stddev.toFixed(2),
        min: Math.min(...values),
        max: Math.max(...values),
        n,
    };
}

const groth_prove  = runs.map(r => r.groth16.prove_ms);
const groth_verify = runs.map(r => r.groth16.verify_ms);
const groth_size   = runs.map(r => r.groth16.size_bytes);
const plonk_prove  = runs.map(r => r.plonk.prove_ms);
const plonk_verify = runs.map(r => r.plonk.verify_ms);
const plonk_size   = runs.map(r => r.plonk.size_bytes);
const witness      = runs.map(r => r.witness_ms);

const summary = {
    circuit: data.circuit,
    runs: data.num_runs,
    witness_ms:        stats(witness),
    groth16_prove_ms:  stats(groth_prove),
    groth16_verify_ms: stats(groth_verify),
    groth16_size_B:    stats(groth_size),
    plonk_prove_ms:    stats(plonk_prove),
    plonk_verify_ms:   stats(plonk_verify),
    plonk_size_B:      stats(plonk_size),
};

console.log(JSON.stringify(summary, null, 2));
