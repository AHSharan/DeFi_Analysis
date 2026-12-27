// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IGroth16Hybrid {
    function verifyProof(uint256[2] calldata a, uint256[2][2] calldata b, uint256[2] calldata c, uint256[3] calldata pub)
        external view returns (bool);
}

/// On-chain side of HYBRID mode: the "two worlds" compression of the public
/// values (Khovratovich, Vladimirov, Wagner, ePrint 2025/1500).
///
/// Adapted from RootNTwoWorldCompressionVerifier.sol in the authors' reference
/// code, https://github.com/khovratovich/two-worlds-ref (MIT, Copyright (c)
/// 2025 Dmitry Khovratovich).  One difference: the reference takes alpha and
/// gamma as arguments and checks them, to avoid an external call.  Here the
/// caller supplies only beta; alpha and gamma are computed from the values and
/// passed to the snarkjs verifier with an external call.
contract HybridBatch {
    /// BN254 scalar field.
    uint256 private constant P = 21888242871839275222246405745257275088548364400416034343698204186575808495617;

    IGroth16Hybrid private immutable verifier;
    /// Exact number of public values the circuit was built for.  It must be
    /// enforced: trailing zeros change neither the padded Poseidon chain nor
    /// the polynomial.
    uint256 private immutable count;

    constructor(IGroth16Hybrid verifier_, uint256 count_) {
        verifier = verifier_;
        count = count_;
    }

    function verify(
        uint256[2] calldata a, uint256[2][2] calldata b, uint256[2] calldata c,
        uint256 beta, uint256[] calldata values
    ) external view {
        require(values.length == count, "wrong number of values");

        // alpha = SHA-256 of the values, top three bits dropped.
        uint256 alpha;
        bool ok;
        assembly {
            let ptr := mload(0x40)
            let size := shl(5, values.length)
            calldatacopy(ptr, values.offset, size)
            ok := staticcall(gas(), 0x02, ptr, size, 0x00, 0x20)
            alpha := mload(0x00)
        }
        require(ok, "sha256 failed");
        alpha = alpha << 3 >> 3;

        // gamma = sum of values[i] * (alpha + beta)^i.
        uint256 sigma = addmod(alpha, beta, P);
        uint256 gamma = 0;
        unchecked {
            for (uint256 i = values.length; i-- > 0;) {
                uint256 qi = values[i];
                require(qi < P, "value outside the field");
                gamma = addmod(mulmod(gamma, sigma, P), qi, P);
            }
        }

        // The snarkjs verifier itself rejects beta >= P.
        require(verifier.verifyProof(a, b, c, [alpha, beta, gamma]), "invalid proof");
    }
}
