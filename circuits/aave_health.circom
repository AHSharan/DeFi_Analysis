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
    // Range checks: 64-bit collateral and debt, threshold <= 10000 bps.
    // Bounds that follow, all far below the BN254 field modulus
    // p ~ 2^253.6, so no product can wrap:
    //   numerator = collateral * threshold  < 2^64 * 10001 < 2^78
    //   quotient * debt + remainder         < 2^64 * 2^64 + 2^64 < 2^129
    // healthFactor equals the quotient, so it is already a 64-bit value
    // when it reaches LessThan(64) below.
    // -----------------------------------------------------------------
    component collateralBits = Num2Bits(64);
    collateralBits.in <== totalCollateralETH;
    component debtBits = Num2Bits(64);
    debtBits.in <== totalDebtETH;

    // 14 bits first (2^14 = 16384), so that LessThan(14) is sound.
    component thresholdBits = Num2Bits(14);
    thresholdBits.in <== liquidationThreshold;
    component thresholdLt = LessThan(14);
    thresholdLt.in[0] <== liquidationThreshold;
    thresholdLt.in[1] <== 10001;
    thresholdLt.out === 1;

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
