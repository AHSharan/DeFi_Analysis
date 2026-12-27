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
    // Range checks: 112 bits, the width Uniswap V2 itself uses for
    // reserves (uint112).  Bounds that follow, all below the BN254 field
    // modulus p ~ 2^253.6, so no product can wrap:
    //   numerator   = amountIn * 997 * reserveOut        < 2^234
    //   denominator = reserveIn * 1000 + amountIn * 997  < 2^123
    //   quotient * denominator + remainder  < 2^128 * 2^123 + 2^128 < 2^252
    // -----------------------------------------------------------------
    component amountInBits = Num2Bits(112);
    amountInBits.in <== amountIn;
    component reserveInBits = Num2Bits(112);
    reserveInBits.in <== reserveIn;
    component reserveOutBits = Num2Bits(112);
    reserveOutBits.in <== reserveOut;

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

// BIT_WIDTH = 128 is the width of the quotient and remainder checks inside
// SafeDiv.  It must exceed the 123-bit denominator bound derived above, and
// BIT_WIDTH + 123 must stay below 253 so the division equation cannot wrap.
component main {public [amountOut, commitment]} = UniswapV2Swap(128);
