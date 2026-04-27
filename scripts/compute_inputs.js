// =====================================================================
// scripts/compute_inputs.js
// ---------------------------------------------------------------------
// Generates a valid input JSON for one of the circuits.  Run BEFORE
// running scripts/build.sh + scripts/benchmark.sh, otherwise the witness
// generator will fail with "constraint not satisfied" because the
// commitment / expected output won't match.
//
// Usage:
//   node scripts/compute_inputs.js uniswap_v2
//   node scripts/compute_inputs.js aave_health
//   node scripts/compute_inputs.js curve_stableswap
//
// Output: writes  inputs/<circuit>_input.json
//
// Why this script exists:
//   The commitment field must be the actual Poseidon hash of the private
//   inputs.  You can't know it without running circomlibjs, so we
//   compute it here in JavaScript using the SAME Poseidon instance the
//   circuit uses.  Same goes for amountOut — we recompute it with
//   BigInt math so the witness matches the constraint system bit-for-bit.
// =====================================================================

const fs = require("fs");
const path = require("path");
const { buildPoseidon } = require("circomlibjs");

const CIRCUIT = process.argv[2];
if (!CIRCUIT) {
    console.error("Usage: node scripts/compute_inputs.js <circuit_name>");
    console.error("       circuit_name in: uniswap_v2 | aave_health | curve_stableswap");
    process.exit(1);
}

const OUT_DIR = path.join(__dirname, "..", "inputs");
fs.mkdirSync(OUT_DIR, { recursive: true });

(async () => {
    const poseidon = await buildPoseidon();
    const F = poseidon.F;

    if (CIRCUIT === "uniswap_v2") {
        // ---- choose realistic-but-small numbers (units: wei) ----
        const amountIn   = 1_000_000_000_000_000_000n;       // 1 token in
        const reserveIn  = 5_000_000_000_000_000_000_000n;   // 5000 token in pool
        const reserveOut = 10_000_000_000_000_000_000n;      // 10 token out pool

        // Constant-product with 0.3% fee, exactly like UniswapV2Library:
        const numerator   = amountIn * 997n * reserveOut;
        const denominator = reserveIn * 1000n + amountIn * 997n;
        const amountOut   = numerator / denominator;

        // Poseidon(3) over the same field the circuit uses.
        const commitment = F.toString(
            poseidon([amountIn, reserveIn, reserveOut])
        );

        const json = {
            amountIn:   amountIn.toString(),
            reserveIn:  reserveIn.toString(),
            reserveOut: reserveOut.toString(),
            amountOut:  amountOut.toString(),
            commitment: commitment,
        };
        const out = path.join(OUT_DIR, "uniswap_v2_input.json");
        fs.writeFileSync(out, JSON.stringify(json, null, 2));
        console.log("wrote", out);
        console.log(json);
        return;
    }

    if (CIRCUIT === "aave_health") {
        const totalCollateralETH    = 10_000_000_000_000_000_000n; // 10 ETH
        const totalDebtETH          =  5_000_000_000_000_000_000n; //  5 ETH
        const liquidationThreshold  = 8000n;                       // 80%, in bps

        // healthFactor = (collateral * threshold) / debt   (in bps)
        const healthFactor = (totalCollateralETH * liquidationThreshold)
                             / totalDebtETH;
        const isHealthy    = healthFactor >= 10000n ? 1n : 0n;

        const commitment = F.toString(poseidon([
            totalCollateralETH,
            totalDebtETH,
            liquidationThreshold,
        ]));

        const json = {
            totalCollateralETH:   totalCollateralETH.toString(),
            totalDebtETH:         totalDebtETH.toString(),
            liquidationThreshold: liquidationThreshold.toString(),
            healthFactor:         healthFactor.toString(),
            isHealthy:            isHealthy.toString(),
            commitment:           commitment,
        };
        const out = path.join(OUT_DIR, "aave_health_input.json");
        fs.writeFileSync(out, JSON.stringify(json, null, 2));
        console.log("wrote", out);
        console.log(json);
        return;
    }

    if (CIRCUIT === "curve_stableswap") {
        // 2-token, perfectly balanced pool: x1 == x2 means D == 2*x1 is the
        // fixed point of Newton's method, so D_new == D_prev exactly.  This
        // gives us a stable, reproducible test vector.
        const x1     = 1_000_000_000_000_000_000_000n;
        const x2     = 1_000_000_000_000_000_000_000n;
        const A      = 100n;
        const D_prev = 2_000_000_000_000_000_000_000n;
        const D_new  = 2_000_000_000_000_000_000_000n;

        const commitment = F.toString(poseidon([x1, x2, A, D_prev]));

        const json = {
            x1:         x1.toString(),
            x2:         x2.toString(),
            A:          A.toString(),
            D_prev:     D_prev.toString(),
            D_new:      D_new.toString(),
            commitment: commitment,
        };
        const out = path.join(OUT_DIR, "curve_stableswap_input.json");
        fs.writeFileSync(out, JSON.stringify(json, null, 2));
        console.log("wrote", out);
        console.log(json);
        return;
    }

    console.error(`Unknown circuit: ${CIRCUIT}`);
    console.error("Supported: uniswap_v2 | aave_health | curve_stableswap");
    process.exit(1);
})();
