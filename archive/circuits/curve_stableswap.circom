pragma circom 2.0.0;

// =====================================================================
// curve_stableswap.circom  —  one Newton-iteration step of Curve get_D
// ---------------------------------------------------------------------
// Curve's StableSwap invariant for n=2 tokens, with amplification A:
//
//   Ann   = A * 4
//   S     = x1 + x2
//   D_prod= D_prev^2 / (4 * x1 * x2)
//   D_new = (Ann*S + 2*D_prod) * D_prev
//           / ((Ann - 1) * D_prev + 3 * D_prod)
//
// What the proof demonstrates:
//   ONE iteration of Newton's method updates D_prev to D_new correctly
//   given private (x1, x2, A, D_prev), with a Poseidon commitment
//   binding the proof to those private inputs.
//
// To prove the FULL convergence (5–10 iterations), instantiate this
// template that many times in a wrapper and chain D_prev/D_new — the
// constraint count scales roughly linearly.
//
// Expected constraint cost (BIT_WIDTH=64):
//   Poseidon(4)   ~ 320
//   ~9 muls       ~   9
//   2× SafeDiv(64)~ 260
//   Total         ~ 590
// =====================================================================

include "util.circom";
include "../node_modules/circomlib/circuits/poseidon.circom";


template CurveNewtonStep(BIT_WIDTH) {
    // --- Private inputs ---
    signal input x1;
    signal input x2;
    signal input A;
    signal input D_prev;

    // --- Public inputs ---
    signal input D_new;
    signal input commitment;

    // -----------------------------------------------------------------
    // Commitment: Poseidon(x1, x2, A, D_prev)
    // -----------------------------------------------------------------
    component hasher = Poseidon(4);
    hasher.inputs[0] <== x1;
    hasher.inputs[1] <== x2;
    hasher.inputs[2] <== A;
    hasher.inputs[3] <== D_prev;
    commitment === hasher.out;

    // -----------------------------------------------------------------
    // Ann = A * 4   (n=2, n^n = 4)
    // -----------------------------------------------------------------
    signal Ann;
    Ann <== A * 4;

    // S = x1 + x2 (free linear combination)
    signal S;
    S <== x1 + x2;

    // -----------------------------------------------------------------
    // D_prod = D_prev^2 / (4 * x1 * x2)
    // -----------------------------------------------------------------
    signal D_sq;
    D_sq <== D_prev * D_prev;

    signal x1x2;
    x1x2 <== x1 * x2;

    signal fourX1X2;
    fourX1X2 <== x1x2 * 4;

    component dprodDiv = SafeDiv(BIT_WIDTH);
    dprodDiv.numerator   <== D_sq;
    dprodDiv.denominator <== fourX1X2;
    signal D_prod;
    D_prod <== dprodDiv.quotient;

    // -----------------------------------------------------------------
    // numerator = (Ann*S + 2*D_prod) * D_prev
    // -----------------------------------------------------------------
    signal AnnS;
    AnnS <== Ann * S;

    signal twoDprod;
    twoDprod <== D_prod * 2;

    signal numInner;
    numInner <== AnnS + twoDprod;

    signal num;
    num <== numInner * D_prev;

    // -----------------------------------------------------------------
    // denominator = (Ann - 1) * D_prev + 3 * D_prod
    // -----------------------------------------------------------------
    signal AnnMinus1TimesD;
    AnnMinus1TimesD <== (Ann - 1) * D_prev;

    signal threeDprod;
    threeDprod <== D_prod * 3;

    signal den;
    den <== AnnMinus1TimesD + threeDprod;

    // -----------------------------------------------------------------
    // Verify D_new = num / den.
    // -----------------------------------------------------------------
    component finalDiv = SafeDiv(BIT_WIDTH);
    finalDiv.numerator   <== num;
    finalDiv.denominator <== den;
    D_new === finalDiv.quotient;
}

component main {public [D_new, commitment]} = CurveNewtonStep(64);
