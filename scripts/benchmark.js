#!/usr/bin/env node
// =====================================================================
// scripts/benchmark.js  —  in-process timing benchmark
// ---------------------------------------------------------------------
// REPLACES the shell-loop benchmark.sh.  The .sh version called
// `npx snarkjs ...` for every prove/verify, which paid 1.5–3 s of Node
// + snarkjs cold-start per call — totally drowning the actual
// cryptographic work for a small circuit like V2.  This script loads
// snarkjs once, keeps verification keys in memory, and times only the
// relevant calls with sub-millisecond precision via process.hrtime.
//
// Usage:
//   node scripts/benchmark.js <circuit_name> [input_file] [num_runs=10]
//
// Examples:
//   node scripts/benchmark.js uniswap_v2
//   node scripts/benchmark.js aave_health inputs/aave_health_input.json 20
//
// Output:
//   benchmarks/<circuit>_results.json      <- raw run-by-run numbers
//   followed by:  node scripts/summarize.js benchmarks/<circuit>_results.json
//
// One warmup iteration is run BEFORE the timed runs and discarded.
// snarkjs has measurable JIT/wasm-compile overhead on the first call;
// throwing the first run away is standard practice in published bench-
// marks.  See e.g. Liang et al. SoK on ZK proof systems (USENIX 2025).
// =====================================================================

const snarkjs = require("snarkjs");
const fs      = require("fs");
const path    = require("path");

// ---- args ----------------------------------------------------------
const CIRCUIT    = process.argv[2] || "uniswap_v2";
const INPUT_FILE = process.argv[3] || `inputs/${CIRCUIT}_input.json`;
const NUM_RUNS   = parseInt(process.argv[4] || "10", 10);
const WARMUP     = 1;

// ---- paths ---------------------------------------------------------
const ROOT  = path.join(__dirname, "..");
const BUILD = path.join(ROOT, "build");

const WASM_FILE   = path.join(BUILD, `${CIRCUIT}_js`, `${CIRCUIT}.wasm`);
const WTNS_FILE   = path.join(BUILD, "witness.wtns");
const ZKEY_G_FILE = path.join(BUILD, `${CIRCUIT}_groth16_final.zkey`);
const ZKEY_P_FILE = path.join(BUILD, `${CIRCUIT}_plonk_final.zkey`);
const VKEY_G_FILE = path.join(BUILD, `${CIRCUIT}_groth16_vkey.json`);
const VKEY_P_FILE = path.join(BUILD, `${CIRCUIT}_plonk_vkey.json`);

// Sanity-check inputs early so we fail with a useful message instead of
// a cryptic snarkjs stack trace.
function requireFile(p, hint) {
    if (!fs.existsSync(p)) {
        console.error(`ERROR: missing file ${p}`);
        console.error(`Hint:  ${hint}`);
        process.exit(1);
    }
}
requireFile(WASM_FILE,   `run ./scripts/build.sh ${CIRCUIT} first`);
requireFile(ZKEY_G_FILE, `run ./scripts/build.sh ${CIRCUIT} first`);
requireFile(ZKEY_P_FILE, `run ./scripts/build.sh ${CIRCUIT} first`);
requireFile(VKEY_G_FILE, `run ./scripts/build.sh ${CIRCUIT} first`);
requireFile(VKEY_P_FILE, `run ./scripts/build.sh ${CIRCUIT} first`);
requireFile(path.join(ROOT, INPUT_FILE),
    `run node scripts/compute_inputs.js ${CIRCUIT} first`);

// Verification keys are small JSON; load once.
const VKEY_G = JSON.parse(fs.readFileSync(VKEY_G_FILE));
const VKEY_P = JSON.parse(fs.readFileSync(VKEY_P_FILE));
const INPUT  = JSON.parse(fs.readFileSync(path.join(ROOT, INPUT_FILE)));

// ---- timing helpers -----------------------------------------------
function nowNs()        { return process.hrtime.bigint(); }
function msSince(start) { return Number(nowNs() - start) / 1e6; }

// ---- main ---------------------------------------------------------
(async () => {
    console.log(`========================================`);
    console.log(`Benchmarking ${CIRCUIT}`);
    console.log(`  input:  ${INPUT_FILE}`);
    console.log(`  runs:   ${NUM_RUNS}  (+${WARMUP} warmup, discarded)`);
    console.log(`========================================`);

    const results = {
        circuit:    CIRCUIT,
        input_file: INPUT_FILE,
        num_runs:   NUM_RUNS,
        runs:       [],
    };

    for (let i = 0; i < NUM_RUNS + WARMUP; i++) {
        const isWarmup = i < WARMUP;
        const label    = isWarmup
            ? "warmup"
            : `run ${String(i - WARMUP + 1).padStart(2, "0")}/${NUM_RUNS}`;

        // 1. Witness generation (input + wasm -> .wtns file).
        let t = nowNs();
        await snarkjs.wtns.calculate(INPUT, WASM_FILE, WTNS_FILE);
        const witness_ms = msSince(t);

        // 2. Groth16 prove.
        t = nowNs();
        const { proof: gProof, publicSignals: gPubs } =
            await snarkjs.groth16.prove(ZKEY_G_FILE, WTNS_FILE);
        const gProve_ms = msSince(t);
        const gSize     = Buffer.byteLength(JSON.stringify(gProof));

        // 3. Groth16 verify.
        t = nowNs();
        const gOk = await snarkjs.groth16.verify(VKEY_G, gPubs, gProof);
        const gVerify_ms = msSince(t);
        if (!gOk) throw new Error(
            "Groth16 verify FAILED — zkey/vkey/witness inconsistency"
        );

        // 4. PLONK prove.
        t = nowNs();
        const { proof: pProof, publicSignals: pPubs } =
            await snarkjs.plonk.prove(ZKEY_P_FILE, WTNS_FILE);
        const pProve_ms = msSince(t);
        const pSize     = Buffer.byteLength(JSON.stringify(pProof));

        // 5. PLONK verify.
        t = nowNs();
        const pOk = await snarkjs.plonk.verify(VKEY_P, pPubs, pProof);
        const pVerify_ms = msSince(t);
        if (!pOk) throw new Error(
            "PLONK verify FAILED — zkey/vkey/witness inconsistency"
        );

        // Per-run summary line.
        console.log(
            `${label}:  ` +
            `wtns ${witness_ms.toFixed(1).padStart(5)} ms   ` +
            `g16(prove ${gProve_ms.toFixed(1).padStart(6)} verify ${gVerify_ms.toFixed(1).padStart(5)} ${gSize}B)   ` +
            `plk(prove ${pProve_ms.toFixed(1).padStart(6)} verify ${pVerify_ms.toFixed(1).padStart(5)} ${pSize}B)`
        );

        if (!isWarmup) {
            results.runs.push({
                run: i - WARMUP + 1,
                witness_ms: +witness_ms.toFixed(3),
                groth16: {
                    prove_ms:   +gProve_ms.toFixed(3),
                    verify_ms:  +gVerify_ms.toFixed(3),
                    size_bytes: gSize,
                },
                plonk: {
                    prove_ms:   +pProve_ms.toFixed(3),
                    verify_ms:  +pVerify_ms.toFixed(3),
                    size_bytes: pSize,
                },
            });
        }
    }

    // ---- write results ----
    fs.mkdirSync(path.join(ROOT, "benchmarks"), { recursive: true });
    const outPath = path.join(ROOT, "benchmarks", `${CIRCUIT}_results.json`);
    fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
    console.log(`\nWrote ${outPath}`);
    console.log(`Summarise:  node scripts/summarize.js benchmarks/${CIRCUIT}_results.json`);

    // snarkjs spawns worker threads that don't auto-exit; force-exit
    // so the user gets their prompt back.
    setTimeout(() => process.exit(0), 100);
})().catch((err) => {
    console.error("Benchmark failed:", err);
    process.exit(1);
});
