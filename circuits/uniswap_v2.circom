pragma circom 2.0.0;

// One operation.  The logic is in uniswap_v2_swap.circom, which the batch circuits in
// circuits/batch/ use too.
include "uniswap_v2_swap.circom";

component main {public [amountOut, commitment]} = UniswapV2Swap(128);
