pragma circom 2.0.0;

// N Uniswap V2 swaps in one proof.  Each operation is the unchanged
// UniswapV2Swap circuit with its own private inputs.
//
// OPEN:   all amountOut and commitment values are public inputs (2N).
// HASHED: they are private; the only public input is
//           digest_0 = 0
//           digest_i = Poseidon(digest_{i-1}, amountOut_i, commitment_i)
//         A verifier that needs the values must recompute the digest.
// HYBRID: they are private; the public inputs are alpha, beta and gamma of the
//         "two worlds" compression (Khovratovich, Vladimirov, Wagner, ePrint
//         2025/1500), taken from the authors' reference code in two_worlds/:
//           q     = all public values, operation by operation
//           alpha = SHA-256(q) without its top 3 bits  (computed on-chain only)
//           beta  = Poseidon chain of q, 16 inputs per hash
//           gamma = sum of q[i] * (alpha + beta)^i
//         The circuit checks beta and gamma; the contract computes alpha and
//         gamma itself from the values in calldata.

include "../uniswap_v2_swap.circom";
include "two_worlds/PoseidonChain.circom";
include "two_worlds/Polynomial.circom";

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

template UniswapV2BatchHybrid(N) {
    signal input amountIn[N];
    signal input reserveIn[N];
    signal input reserveOut[N];
    signal input amountOut[N];
    signal input commitment[N];
    signal input alpha;
    signal input beta;
    signal input gamma;

    component batch = UniswapV2BatchOpen(N);
    signal q[2 * N];
    for (var i = 0; i < N; i++) {
        batch.amountIn[i] <== amountIn[i];
        batch.reserveIn[i] <== reserveIn[i];
        batch.reserveOut[i] <== reserveOut[i];
        batch.amountOut[i] <== amountOut[i];
        batch.commitment[i] <== commitment[i];
        q[2 * i + 0] <== amountOut[i];
        q[2 * i + 1] <== commitment[i];
    }

    component chain = PoseidonChain(2 * N, 16);
    chain.in <== q;
    beta === chain.out;

    component polynomial = Polynomial(2 * N);
    polynomial.x <== alpha + beta;
    polynomial.q <== q;
    polynomial.y === gamma;
}
