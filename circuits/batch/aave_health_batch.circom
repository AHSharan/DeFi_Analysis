pragma circom 2.0.0;

// N Aave health-factor checks in one proof.  Each operation is the unchanged
// AaveHealthFactor circuit with its own private inputs.
//
// OPEN:   all healthFactor, isHealthy and commitment values are public (3N).
// HASHED: they are private; the only public input is
//           digest_0 = 0
//           digest_i = Poseidon(digest_{i-1}, healthFactor_i, isHealthy_i, commitment_i)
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

include "../aave_health_factor.circom";
include "two_worlds/PoseidonChain.circom";
include "two_worlds/Polynomial.circom";

template AaveHealthBatchOpen(N) {
    signal input totalCollateralETH[N];
    signal input totalDebtETH[N];
    signal input liquidationThreshold[N];
    signal input healthFactor[N];
    signal input isHealthy[N];
    signal input commitment[N];

    component op[N];
    for (var i = 0; i < N; i++) {
        op[i] = AaveHealthFactor(64);
        op[i].totalCollateralETH   <== totalCollateralETH[i];
        op[i].totalDebtETH         <== totalDebtETH[i];
        op[i].liquidationThreshold <== liquidationThreshold[i];
        op[i].healthFactor         <== healthFactor[i];
        op[i].isHealthy            <== isHealthy[i];
        op[i].commitment           <== commitment[i];
    }
}

template AaveHealthBatchHashed(N) {
    signal input totalCollateralETH[N];
    signal input totalDebtETH[N];
    signal input liquidationThreshold[N];
    signal input healthFactor[N];
    signal input isHealthy[N];
    signal input commitment[N];
    signal input digest;

    component batch = AaveHealthBatchOpen(N);
    component link[N];
    for (var i = 0; i < N; i++) {
        batch.totalCollateralETH[i]   <== totalCollateralETH[i];
        batch.totalDebtETH[i]         <== totalDebtETH[i];
        batch.liquidationThreshold[i] <== liquidationThreshold[i];
        batch.healthFactor[i]         <== healthFactor[i];
        batch.isHealthy[i]            <== isHealthy[i];
        batch.commitment[i]           <== commitment[i];

        link[i] = Poseidon(4);
        if (i == 0) {
            link[i].inputs[0] <== 0;
        } else {
            link[i].inputs[0] <== link[i - 1].out;
        }
        link[i].inputs[1] <== healthFactor[i];
        link[i].inputs[2] <== isHealthy[i];
        link[i].inputs[3] <== commitment[i];
    }
    digest === link[N - 1].out;
}

template AaveHealthBatchHybrid(N) {
    signal input totalCollateralETH[N];
    signal input totalDebtETH[N];
    signal input liquidationThreshold[N];
    signal input healthFactor[N];
    signal input isHealthy[N];
    signal input commitment[N];
    signal input alpha;
    signal input beta;
    signal input gamma;

    component batch = AaveHealthBatchOpen(N);
    signal q[3 * N];
    for (var i = 0; i < N; i++) {
        batch.totalCollateralETH[i] <== totalCollateralETH[i];
        batch.totalDebtETH[i] <== totalDebtETH[i];
        batch.liquidationThreshold[i] <== liquidationThreshold[i];
        batch.healthFactor[i] <== healthFactor[i];
        batch.isHealthy[i] <== isHealthy[i];
        batch.commitment[i] <== commitment[i];
        q[3 * i + 0] <== healthFactor[i];
        q[3 * i + 1] <== isHealthy[i];
        q[3 * i + 2] <== commitment[i];
    }

    component chain = PoseidonChain(3 * N, 16);
    chain.in <== q;
    beta === chain.out;

    component polynomial = Polynomial(3 * N);
    polynomial.x <== alpha + beta;
    polynomial.q <== q;
    polynomial.y === gamma;
}
