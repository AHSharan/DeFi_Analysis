pragma circom 2.0.0;

// =====================================================================
// uniswap_v2.circom  —  zero-knowledge Uniswap V2 swap proof
// ---------------------------------------------------------------------
// Solidity reference (UniswapV2Library.getAmountOut):
//   amountOut = (amountIn * 997 * reserveOut)
//             / (reserveIn * 1000 + amountIn * 997)
//
// What the proof demonstrates:
//   "I know an (amountIn, reserveIn, reserveOut) whose Poseidon hash is
//    the public commitment, and which produces the public amountOut via
//    the constant-product-with-fee formula above."
//
// Privacy story:
//   - amountIn / reserveIn / reserveOut are PRIVATE inputs.
//   - amountOut and commitment are PUBLIC.
//   - The verifier learns amountOut but not what the trade size or pool
//     reserves were.  The Poseidon commitment binds the proof to one
//     specific tuple of private inputs that an external system has
//     already published / agreed on.
//
// Expected constraint cost (BIT_WIDTH=128):
//   Poseidon(3)         ~ 240
//   Three muls          ~   3
//   SafeDiv(128)        ~ 260   (~2*BIT_WIDTH + 5)
//   Total               ~ 500   non-linear
//   (your `snarkjs r1cs info` will print the exact number — that goes
//    straight into the paper)
// =====================================================================

include "util.circom";
include "../node_modules/circomlib/circuits/poseidon.circom";


template UniswapV2Swap(BIT_WIDTH) {
    // --- Private inputs (hidden from verifier) ---
    signal input amountIn;
    signal input reserveIn;
    signal input reserveOut;

    // --- Public inputs (visible on-chain) ---
    signal input amountOut;   // the claimed output amount
    signal input commitment;  // Poseidon(amountIn, reserveIn, reserveOut)

    // -----------------------------------------------------------------
    // Step 1: bind the proof to a specific committed input tuple.
    // -----------------------------------------------------------------
    component hasher = Poseidon(3);
    hasher.inputs[0] <== amountIn;
    hasher.inputs[1] <== reserveIn;
    hasher.inputs[2] <== reserveOut;
    commitment === hasher.out;

    // -----------------------------------------------------------------
    // Step 2: numerator = amountIn * 997 * reserveOut.
    // R1CS rule: one multiplication per constraint.  We split into two.
    // -----------------------------------------------------------------
    signal amountInWithFee;
    amountInWithFee <== amountIn * 997;       // 1 constraint

    signal numerator;
    numerator <== amountInWithFee * reserveOut; // 1 constraint

    // -----------------------------------------------------------------
    // Step 3: denominator = reserveIn * 1000 + amountInWithFee.
    // The addition is "free" — it's absorbed into the linear combination
    // of the next constraint that uses `denominator`.
    // -----------------------------------------------------------------
    signal reserveInScaled;
    reserveInScaled <== reserveIn * 1000;     // 1 constraint

    signal denominator;
    denominator <== reserveInScaled + amountInWithFee; // free (linear)

    // -----------------------------------------------------------------
    // Step 4: amountOut = numerator / denominator (range-checked).
    // -----------------------------------------------------------------
    component div = SafeDiv(BIT_WIDTH);
    div.numerator   <== numerator;
    div.denominator <== denominator;

    amountOut === div.quotient;
}

// BIT_WIDTH choice — read this carefully, it's a real gotcha:
//
// SafeDiv(n) range-checks the denominator and the quotient through
// LessThan(n) and Num2Bits(n).  In V2 the denominator is
// reserveIn*1000 + amountIn*997, so `reserveIn` alone must fit in n bits
// (after the *1000 scaling).  64 bits caps reserveIn at ~1.8e19 wei =
// ~18 ETH, which is unrealistically small for any real liquidity pool.
//
// 128 is the right default for wei-denominated inputs:
//   2^128 ~ 3.4e38   ->   ~3.4e20 ETH max reserve   ->   plenty.
// Still well under BN254's 252-bit safety limit on LessThan.
//
// If you want to benchmark a 64-bit case for the paper (e.g. amounts
// expressed in gwei, or a small-decimal token), instantiate as (64) and
// shrink the test inputs accordingly — that becomes a separate row in
// the results table, not a substitute.
component main {public [amountOut, commitment]} = UniswapV2Swap(128);
