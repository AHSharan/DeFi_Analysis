// =====================================================================
// scripts/sweep_summary.js
// ---------------------------------------------------------------------
// Aggregates per-regime summary JSON files into one cross-regime view,
// so the paper can show prove/verify/size statistics across input
// regimes side-by-side and quantify input-dependence.
//
// Reads:
//   benchmarks/<circuit>_summary_<regime>.json   (one per regime)
//
// Writes (to stdout):
//   {
//     "circuit": "...",
//     "regimes": ["small", "medium", "large", "boundary", "worst_case"],
//     "n_per_regime": 10,
//     "metrics": { ... per-metric, per-regime mean/stddev ... },
//     "input_dependence": { ... pooled mean/stddev across regimes,
//                           and the ratio of cross-regime stddev to
//                           pooled within-regime stddev ... }
//   }
//
// Usage:
//   node scripts/sweep_summary.js <circuit> [num_runs]
// =====================================================================

const fs   = require("fs");
const path = require("path");

const CIRCUIT  = process.argv[2];
const NUM_RUNS = parseInt(process.argv[3] || "10", 10);
if (!CIRCUIT) {
    console.error("Usage: node scripts/sweep_summary.js <circuit> [num_runs]");
    process.exit(1);
}

const REGIMES = ["small", "medium", "large", "boundary", "worst_case"];
const METRICS = [
    "witness_ms",
    "groth16_prove_ms",
    "groth16_verify_ms",
    "groth16_size_B",
    "plonk_prove_ms",
    "plonk_verify_ms",
    "plonk_size_B",
];

const ROOT = path.join(__dirname, "..");

// Load all per-regime summaries.
const perRegime = {};
for (const regime of REGIMES) {
    const summaryPath = path.join(
        ROOT, "benchmarks",
        `${CIRCUIT}_summary_${regime}.json`
    );
    if (!fs.existsSync(summaryPath)) {
        console.error(`missing: ${summaryPath}`);
        process.exit(1);
    }
    perRegime[regime] = JSON.parse(fs.readFileSync(summaryPath, "utf8"));
}

// Per-metric, per-regime view.
const metrics = {};
for (const metric of METRICS) {
    metrics[metric] = {};
    for (const regime of REGIMES) {
        const m = perRegime[regime][metric];
        metrics[metric][regime] = {
            mean:   m.mean,
            stddev: m.stddev,
            min:    m.min,
            max:    m.max,
        };
    }
}

// Cross-regime aggregate.  This is the headline statistic for the paper:
// if the prove/verify time is genuinely input-independent, the spread of
// per-regime MEANS should be small relative to the within-regime stddev.
// We report:
//   pooled_mean       = mean of the 5 regime means
//   cross_stddev      = stddev of the 5 regime means
//   within_stddev     = sqrt(mean of regime variances) (pooled within-group)
//   ratio             = cross_stddev / within_stddev
// ratio < ~1 ⇒  cross-regime variation is no larger than within-regime
//             ⇒  empirically supports input-independence.
function statsAcross(regime_values) {
    const n = regime_values.length;
    const mean = regime_values.reduce((s, v) => s + v, 0) / n;
    const var_ = regime_values.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
    return { mean: +mean.toFixed(3), stddev: +Math.sqrt(var_).toFixed(3) };
}

const inputDependence = {};
for (const metric of METRICS) {
    const means     = REGIMES.map((r) => perRegime[r][metric].mean);
    const stddevs   = REGIMES.map((r) => perRegime[r][metric].stddev);
    const variances = stddevs.map((s) => s * s);

    const cross = statsAcross(means);
    const pooledWithinVar =
        variances.reduce((s, v) => s + v, 0) / variances.length;
    const pooledWithinSd = Math.sqrt(pooledWithinVar);

    inputDependence[metric] = {
        regime_means:        means,
        cross_regime_mean:   cross.mean,
        cross_regime_stddev: cross.stddev,
        pooled_within_stddev: +pooledWithinSd.toFixed(3),
        ratio_cross_to_within:
            pooledWithinSd > 0
                ? +(cross.stddev / pooledWithinSd).toFixed(3)
                : null,
        // verdict: "input-independent" if ratio < 2 AND cross_stddev is
        // small in absolute terms relative to the mean (< 5%).
        likely_input_independent:
            (pooledWithinSd === 0
                ? cross.stddev / Math.max(cross.mean, 1e-9) < 0.05
                : (cross.stddev / pooledWithinSd) < 2.0)
            && (cross.stddev / Math.max(Math.abs(cross.mean), 1e-9) < 0.05),
    };
}

const out = {
    circuit:       CIRCUIT,
    regimes:       REGIMES,
    n_per_regime:  NUM_RUNS,
    metrics,
    input_dependence: inputDependence,
};

console.log(JSON.stringify(out, null, 2));
