pragma circom 2.0.0;

// =====================================================================
// aave_health.circom  —  zero-knowledge Aave health factor proof
// ---------------------------------------------------------------------
// Aave reference formula (basis points, where 10000 == 1.0):
//   healthFactor = (totalCollateralETH * liquidationThreshold)
//                / totalDebtETH
//   isHealthy    = healthFactor >= 10000
//
// What the proof demonstrates:
//   "I know (collateral, debt, threshold) whose Poseidon hash matches
//    the public commitment; the public healthFactor is correct; and
//    the public isHealthy flag agrees with healthFactor >= 10000."
//
// Privacy story:
//   Real balances stay private; only the boolean liquidation status
//   (and the bps value) leak.
//
// Expected constraint cost (BIT_WIDTH=64):
//   Poseidon(3) ~ 240
//   MulDiv(64)  ~ 135
//   LessThan(64) ~  67
//   Total       ~ 445
// =====================================================================

include "util.circom";
include "../node_modules/circomlib/circuits/poseidon.circom";


template AaveHealthFactor(BIT_WIDTH) {
    // --- Private inputs ---
    signal input totalCollateralETH;
    signal input totalDebtETH;
    signal input liquidationThreshold; // bps (0–10000)

    // --- Public inputs ---
    signal input healthFactor; // claimed bps value
    signal input isHealthy;    // 1 if healthFactor >= 10000, else 0
    signal input commitment;

    // -----------------------------------------------------------------
    // Commit to the private inputs.
    // -----------------------------------------------------------------
    component hasher = Poseidon(3);
    hasher.inputs[0] <== totalCollateralETH;
    hasher.inputs[1] <== totalDebtETH;
    hasher.inputs[2] <== liquidationThreshold;
    commitment === hasher.out;

    // -----------------------------------------------------------------
    // healthFactor = (collateral * threshold) / debt
    // -----------------------------------------------------------------
    component mulDiv = MulDiv(BIT_WIDTH);
    mulDiv.a <== totalCollateralETH;
    mulDiv.b <== liquidationThreshold;
    mulDiv.c <== totalDebtETH;
    healthFactor === mulDiv.out;

    // -----------------------------------------------------------------
    // isHealthy = (healthFactor >= 10000) = NOT (healthFactor < 10000)
    // -----------------------------------------------------------------
    component lt = LessThan(BIT_WIDTH);
    lt.in[0] <== healthFactor;
    lt.in[1] <== 10000;
    isHealthy === 1 - lt.out;
}

component main {public [healthFactor, isHealthy, commitment]} = AaveHealthFactor(64);
