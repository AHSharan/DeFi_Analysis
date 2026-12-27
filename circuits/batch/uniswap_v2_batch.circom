pragma circom 2.0.0;

// N Uniswap V2 swaps in one proof.  Each operation is the unchanged
// UniswapV2Swap circuit with its own private inputs.
//
// OPEN:   all amountOut and commitment values are public inputs (2N).
// HASHED: they are private; the only public input is
//           digest_0 = 0
//           digest_i = Poseidon(digest_{i-1}, amountOut_i, commitment_i)
//         A verifier that needs the values must recompute the digest.

include "../uniswap_v2_swap.circom";

template UniswapV2BatchOpen(N) {
    signal input amountIn[N];
    signal input reserveIn[N];
    signal input reserveOut[N];
    signal input amountOut[N];
    signal input commitment[N];

    component op[N];
    for (var i = 0; i < N; i++) {
        op[i] = UniswapV2Swap(128);
        op[i].amountIn   <== amountIn[i];
        op[i].reserveIn  <== reserveIn[i];
        op[i].reserveOut <== reserveOut[i];
        op[i].amountOut  <== amountOut[i];
        op[i].commitment <== commitment[i];
    }
}

template UniswapV2BatchHashed(N) {
    signal input amountIn[N];
    signal input reserveIn[N];
    signal input reserveOut[N];
    signal input amountOut[N];
    signal input commitment[N];
    signal input digest;

    component batch = UniswapV2BatchOpen(N);
    component link[N];
    for (var i = 0; i < N; i++) {
        batch.amountIn[i]   <== amountIn[i];
        batch.reserveIn[i]  <== reserveIn[i];
        batch.reserveOut[i] <== reserveOut[i];
        batch.amountOut[i]  <== amountOut[i];
        batch.commitment[i] <== commitment[i];

        link[i] = Poseidon(3);
        if (i == 0) {
            link[i].inputs[0] <== 0;
        } else {
            link[i].inputs[0] <== link[i - 1].out;
        }
        link[i].inputs[1] <== amountOut[i];
        link[i].inputs[2] <== commitment[i];
    }
    digest === link[N - 1].out;
}
