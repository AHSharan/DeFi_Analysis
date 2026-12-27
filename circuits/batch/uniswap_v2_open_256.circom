pragma circom 2.0.0;
include "uniswap_v2_batch.circom";
component main {public [amountOut, commitment]} = UniswapV2BatchOpen(256);
