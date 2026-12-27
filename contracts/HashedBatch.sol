// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IGroth16 {
    function verifyProof(uint256[2] calldata a, uint256[2][2] calldata b, uint256[2] calldata c, uint256[1] calldata pub)
        external view returns (bool);
}

interface IPlonk {
    function verifyProof(uint256[24] calldata proof, uint256[1] calldata pub) external view returns (bool);
}

/// Full on-chain cost of HASHED mode: takes the public values of every
/// operation as calldata, recomputes the chained Poseidon digest, and verifies
/// the proof against that digest.  Checking the proof alone does not tell a
/// contract which values were proven.
contract HashedBatch {
    /// BN254 scalar field.
    uint256 private constant R = 21888242871839275222246405745257275088548364400416034343698204186575808495617;

    address private immutable poseidon;
    address private immutable verifier;
    uint256 private immutable valuesPerOp;
    bytes4 private immutable selector;

    constructor(address poseidon_, address verifier_, uint256 valuesPerOp_, bytes4 selector_) {
        poseidon = poseidon_;
        verifier = verifier_;
        valuesPerOp = valuesPerOp_;
        selector = selector_;
    }

    function verifyGroth16(
        uint256[2] calldata a, uint256[2][2] calldata b, uint256[2] calldata c, uint256[] calldata values
    ) external view {
        require(IGroth16(verifier).verifyProof(a, b, c, [digest(values)]), "invalid proof");
    }

    function verifyPlonk(uint256[24] calldata proof, uint256[] calldata values) external view {
        require(IPlonk(verifier).verifyProof(proof, [digest(values)]), "invalid proof");
    }

    /// digest_0 = 0, digest_i = Poseidon(digest_{i-1}, values of operation i).
    function digest(uint256[] calldata values) public view returns (uint256 d) {
        uint256 k = valuesPerOp;
        require(values.length % k == 0, "incomplete operation");
        address hasher = poseidon;
        bytes4 sel = selector;
        bool ok = true;
        assembly {
            let ptr := mload(0x40)
            mstore(ptr, sel)
            let size := mul(k, 0x20)
            let end := add(values.offset, mul(values.length, 0x20))
            for { let op := values.offset } lt(op, end) { op := add(op, size) } {
                // v and v + R hash to the same digest, so reject v >= R.
                for { let v := op } lt(v, add(op, size)) { v := add(v, 0x20) } {
                    ok := and(ok, lt(calldataload(v), R))
                }
                mstore(add(ptr, 0x04), d)
                calldatacopy(add(ptr, 0x24), op, size)
                ok := and(ok, staticcall(gas(), hasher, ptr, add(size, 0x24), 0x00, 0x20))
                d := mload(0x00)
            }
        }
        require(ok, "value outside the field");
    }
}
