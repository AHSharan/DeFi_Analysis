// Runs one trusted setup in its own process, so that its time and peak memory
// are not mixed with anything else.  Prints one JSON line on stdout.
//   node scripts/lib/setup_worker.js <groth16|plonk|fflonk> <r1cs> <ptau> <zkey>
const fs = require("fs");
const snarkjs = require("snarkjs");

const quiet = { debug() {}, info() {}, warn: console.error, error: console.error };
const ms = (start) => Number(process.hrtime.bigint() - start) / 1e6;

async function main([system, r1cs, ptau, zkey]) {
    let plonkConstraints = null;
    const logger = { ...quiet, info(m) {
        const found = /(?:Plonk constraints:|^ +Constraints: +)\s*(\d+)/.exec(m);
        if (found) plonkConstraints = Number(found[1]);
    } };

    const start = process.hrtime.bigint();
    let phase1 = null;
    if (system === "groth16") {
        const initial = `${zkey}.initial`;
        const failed = await snarkjs.zKey.newZKey(r1cs, ptau, initial, logger);
        if (failed === -1) throw new Error("groth16 setup failed");
        phase1 = ms(start);
        // One contribution, for benchmarking only.  snarkjs mixes 64 random
        // bytes into the entropy, so every setup gives a different key.
        await snarkjs.zKey.contribute(initial, zkey, "benchmark contribution", "benchmark only", quiet);
        fs.rmSync(initial);
    } else {
        const failed = await snarkjs[system].setup(r1cs, ptau, zkey, logger);
        if (failed === -1) throw new Error(`${system} setup failed`);
    }
    const setupMs = ms(start);
    console.log(JSON.stringify({
        setup_ms: setupMs,
        ...(system === "groth16" && { of_which_contribution_ms: setupMs - phase1 }),
        ...(system !== "groth16" && { plonk_constraints: plonkConstraints }),
        peak_rss_bytes: process.resourceUsage().maxRSS * 1024,
        zkey_bytes: fs.statSync(zkey).size,
    }));
}

main(process.argv.slice(2)).then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
