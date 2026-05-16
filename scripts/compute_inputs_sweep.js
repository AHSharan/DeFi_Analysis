// =====================================================================
// scripts/compute_inputs_sweep.js
// ---------------------------------------------------------------------
// Generates input JSON files for FIVE input regimes per circuit, so we
// can empirically test whether prove/verify times depend on the input
// magnitude (they shouldn't — R1CS circuit size is input-independent —
// but the paper benefits from showing this rather than assuming it).
//
// Five regimes for each circuit:
//   small        : tiny realistic values (retail-scale)
//   medium       : the existing default; matches inputs/<circuit>_input.json
//   large        : whale-scale, still well inside the BIT_WIDTH cap
//   boundary     : pushed near the BIT_WIDTH ceiling — stresses range checks
//   worst_case   : pathological-but-valid (huge swap impact / extreme HF)
//
// Each regime writes to:
//   inputs/<circuit>_input_<regime>.json
//
// Usage:
//   node scripts/compute_inputs_sweep.js uniswap_v2
//   node scripts/compute_inputs_sweep.js aave_health
//   node scripts/compute_inputs_sweep.js all
// =====================================================================

const fs = require("fs");
const path = require("path");
const { buildPoseidon } = require("circomlibjs");

const TARGET = process.argv[2];
if (!TARGET) {
    console.error("Usage: node scripts/compute_inputs_sweep.js <circuit|all>");
    console.error("       circuit in: uniswap_v2 | aave_health | all");
    process.exit(1);
}

const OUT_DIR = path.join(__dirname, "..", "inputs");
fs.mkdirSync(OUT_DIR, { recursive: true });

// ---------------------------------------------------------------------
// Uniswap V2 regimes — circuit BIT_WIDTH=128, so the constraint
//   reserveIn*1000 + amountIn*997  <  2^128 ≈ 3.4e38
// must hold.  All five regimes respect this.
// ---------------------------------------------------------------------
function v2Regimes() {
    const E15 = 10n ** 15n;
    const E18 = 10n ** 18n;
    return {
        // Retail-scale: 0.001 ETH swap in a 1 ETH × 1 ETH pool
        small: {
            amountIn:   1n * E15,
            reserveIn:  1n * E18,
            reserveOut: 1n * E18,
        },
        // Existing default
        medium: {
            amountIn:   1n * E18,                 // 1 ETH
            reserveIn:  5_000n * E18,             // 5,000 ETH
            reserveOut: 10n * E18,                // 10 tokens
        },
        // Whale-scale, still ~10^22 wei range
        large: {
            amountIn:   100n * E18,               // 100 ETH
            reserveIn:  100_000n * E18,           // 100k ETH
            reserveOut: 1_000n * E18,             // 1k tokens
        },
        // Boundary: push reserveIn*1000 + amountIn*997 toward 2^128.
        // 2^128 ≈ 3.4e38, so let reserveIn ≈ 1e35.
        // Then 1e35 * 1000 = 1e38 < 3.4e38. ✓
        boundary: {
            amountIn:   10n ** 34n,
            reserveIn:  10n ** 35n,
            reserveOut: 10n ** 30n,
        },
        // Worst-case: amountIn comparable to reserveIn (50% swap impact),
        // moderate magnitude so the bit decomposition has work to do.
        worst_case: {
            amountIn:   1n * 10n ** 22n,
            reserveIn:  1n * 10n ** 22n,
            reserveOut: 5n * 10n ** 21n,
        },
    };
}

// ---------------------------------------------------------------------
// Aave health-factor regimes — circuit BIT_WIDTH=64.
// SafeDiv(64) range-checks the denominator (totalDebtETH) AND the
// quotient (healthFactor) to fit in 64 bits.  2^64 ≈ 1.8e19.
//
// CRITICAL: totalDebtETH must satisfy totalDebtETH < 2^64 ≈ 1.8e19.
// In wei terms, that's about 18.4 ETH max debt — a real constraint
// the paper should mention.
// ---------------------------------------------------------------------
function aaveRegimes() {
    const E15 = 10n ** 15n;
    const E18 = 10n ** 18n;
    return {
        // Retail-scale: 0.1 ETH collateral, 0.05 ETH debt
        small: {
            totalCollateralETH:  100n * E15,      // 0.1 ETH
            totalDebtETH:         50n * E15,      // 0.05 ETH
            liquidationThreshold: 8000n,
        },
        // Existing default
        medium: {
            totalCollateralETH:  10n * E18,       // 10 ETH
            totalDebtETH:         5n * E18,       // 5 ETH
            liquidationThreshold: 8000n,
        },
        // Large: near the 64-bit cap (2^64 - 1 ≈ 18.4 ETH).
        // 16 ETH collateral, 10 ETH debt — well under cap, healthy ratio.
        large: {
            totalCollateralETH:  16n * E18,       // 16 ETH
            totalDebtETH:        10n * E18,       // 10 ETH
            liquidationThreshold: 8000n,
        },
        // Boundary: healthFactor EXACTLY at 10000 (liquidation threshold).
        // healthFactor = (C * T) / D = 10000  =>  C * T = 10000 * D
        // Pick T=8000, D=8e18, then C * 8000 = 8e22  =>  C = 1e19.
        boundary: {
            totalCollateralETH: 10n * E18,
            totalDebtETH:        8n * E18,
            liquidationThreshold: 8000n,
        },
        // Worst-case: tiny debt → very large healthFactor (still 64-bit-safe).
        // 16 ETH * 9999 / 0.001 ETH ≈ 1.6e8 — fits in 28 bits, well under 64.
        worst_case: {
            totalCollateralETH: 16n * E18,        // 16 ETH
            totalDebtETH:       1n * E15,         // 0.001 ETH
            liquidationThreshold: 9999n,
        },
    };
}

// ---------------------------------------------------------------------
// Per-circuit constructors of the full input JSON (incl. Poseidon
// commitment + closed-form expected output).
// ---------------------------------------------------------------------
function buildV2(F, poseidon, p) {
    const numerator   = p.amountIn * 997n * p.reserveOut;
    const denominator = p.reserveIn * 1000n + p.amountIn * 997n;
    const amountOut   = numerator / denominator;

    const commitment = F.toString(
        poseidon([p.amountIn, p.reserveIn, p.reserveOut])
    );

    return {
        amountIn:   p.amountIn.toString(),
        reserveIn:  p.reserveIn.toString(),
        reserveOut: p.reserveOut.toString(),
        amountOut:  amountOut.toString(),
        commitment,
    };
}

function buildAave(F, poseidon, p) {
    const healthFactor = (p.totalCollateralETH * p.liquidationThreshold)
                       / p.totalDebtETH;
    const isHealthy    = healthFactor >= 10000n ? 1n : 0n;

    const commitment = F.toString(poseidon([
        p.totalCollateralETH,
        p.totalDebtETH,
        p.liquidationThreshold,
    ]));

    return {
        totalCollateralETH:   p.totalCollateralETH.toString(),
        totalDebtETH:         p.totalDebtETH.toString(),
        liquidationThreshold: p.liquidationThreshold.toString(),
        healthFactor:         healthFactor.toString(),
        isHealthy:            isHealthy.toString(),
        commitment,
    };
}

(async () => {
    const poseidon = await buildPoseidon();
    const F = poseidon.F;

    const wantV2   = TARGET === "uniswap_v2"  || TARGET === "all";
    const wantAave = TARGET === "aave_health" || TARGET === "all";
    if (!wantV2 && !wantAave) {
        console.error(`Unknown target: ${TARGET}`);
        process.exit(1);
    }

    if (wantV2) {
        const regimes = v2Regimes();
        for (const [name, p] of Object.entries(regimes)) {
            const json = buildV2(F, poseidon, p);
            const out = path.join(OUT_DIR, `uniswap_v2_input_${name}.json`);
            fs.writeFileSync(out, JSON.stringify(json, null, 2));
            console.log(`[uniswap_v2/${name}] wrote ${out}`);
            console.log(`  amountIn=${json.amountIn}  amountOut=${json.amountOut}`);
        }
    }

    if (wantAave) {
        const regimes = aaveRegimes();
        for (const [name, p] of Object.entries(regimes)) {
            const json = buildAave(F, poseidon, p);
            const out = path.join(OUT_DIR, `aave_health_input_${name}.json`);
            fs.writeFileSync(out, JSON.stringify(json, null, 2));
            console.log(`[aave_health/${name}] wrote ${out}`);
            console.log(`  collateral=${json.totalCollateralETH}  debt=${json.totalDebtETH}  HF=${json.healthFactor}  healthy=${json.isHealthy}`);
        }
    }
})().catch((err) => {
    console.error("compute_inputs_sweep failed:", err);
    process.exit(1);
});
