pragma circom 2.0.0;

// =====================================================================
// uniswap_v3_tick.circom  —  STUB / scaffolding
// ---------------------------------------------------------------------
// This is the hardest circuit in the project and is intentionally LEFT
// AS A STUB.  Bring it online AFTER uniswap_v2 / aave_health /
// curve_stableswap are fully benchmarked (the guide's recommended
// ordering — Day 11–14 of the timetable in §9).
//
// What needs to go in here:
//
// 1. Decompose |tick| into 20 bits (Uniswap V3 ticks span -887272..887272).
//    Use Num2Bits(20) from util.circom.
//
// 2. Hard-code the 19 magic constants from
//    https://github.com/Uniswap/v3-core/blob/main/contracts/libraries/TickMath.sol
//    Convert each from hex to a decimal field element (Python:
//       int("fffcb933bd6fad37aa2d162d1a594001", 16)
//    ).
//
// 3. For each of the 19 bits, run a ConditionalMul128 step:
//      if bit is 1: ratio = (ratio * MAGIC[i]) >> 128
//      if bit is 0: ratio unchanged
//    The template stub for ConditionalMul128 is below.
//
// 4. If the input tick was negative, replace ratio with reciprocal:
//      ratio = (2^256 - 1) / ratio
//    (one extra SafeDiv on a 256-bit field — likely the most expensive
//    single operation in the circuit; budget ~135 constraints.)
//
// 5. Convert from Q128.128 to Q64.96:
//      sqrtPriceX96 = ratio >> 32
//
// 6. Poseidon(1) commitment to the tick.
//
// Critical implementation note (multi-limb):
//   intermediate products of two 128-bit values can be up to 256 bits,
//   which OVERFLOWS the BN254 scalar field (~254 bits).  You will need
//   multi-limb arithmetic — split each value into two 128-bit halves
//   and emulate 256-bit mul/shift across them.  This is the dominant
//   constraint-count driver and the most interesting finding for the
//   paper.
//
// Estimated final constraint count: 3,000–4,000 (single-limb) or
// 5,000–8,000 (full multi-limb).  Confirm with `snarkjs r1cs info`.
//
// Until this is implemented, scripts/build.sh uniswap_v3_tick will fail
// at compile time with "main component required" — that's intentional.
// =====================================================================

include "util.circom";
include "../node_modules/circomlib/circuits/poseidon.circom";
include "../node_modules/circomlib/circuits/bitify.circom";


// Conditionally apply: out = (in * factor) >> 128, or out = in.
// Used 19 times in the binary-exponentiation loop.
template ConditionalMul128(BIT_WIDTH) {
    signal input  in;
    signal input  factor;
    signal input  condition; // 0 or 1
    signal output out;

    // Always compute the multiplication; condition picks which to keep.
    component mulDiv = MulDiv(BIT_WIDTH);
    mulDiv.a <== in;
    mulDiv.b <== factor;
    mulDiv.c <== 1 << 128; // shift right 128

    signal mulResult;
    mulResult <== mulDiv.out;

    // out = condition * mulResult + (1 - condition) * in
    //     = in + condition * (mulResult - in)
    signal diff;
    diff <== mulResult - in;

    signal condDiff;
    condDiff <== condition * diff;

    out <== in + condDiff;
}


// TODO(sharan): fill in the body using the template above + the 19
// magic constants from TickMath.sol.  See the long comment at the top
// of this file.
//
// Sketch:
// template UniswapV3TickMath(BIT_WIDTH) {
//     signal input tick;
//     signal input absTick;
//     signal input isNegative;
//     signal input sqrtPriceX96;
//     signal input commitment;
//
//     component hasher = Poseidon(1);
//     hasher.inputs[0] <== tick;
//     commitment === hasher.out;
//
//     // ... bit decomposition + ConditionalMul128 chain + reciprocal ...
// }
// component main {public [sqrtPriceX96, commitment]} =
//     UniswapV3TickMath(128);
