// On-chain side of the batch benchmark (runs inside Hardhat).
const { ethers } = require("hardhat");
const { poseidonContract } = require("circomlibjs");
const { solidityArgs } = require("../lib/proof");
const { verifierName } = require("../build");
const { deploy, finishDeploy, txGas, TX } = require("../../test/helpers");
const { PUBLIC_VALUES, buildName } = require("./config");

// Deploys the verifier and, in hashed mode, Poseidon and the digest contract.
async function deployBlock(block) {
    const verifier = await deploy(verifierName(buildName(block), block.system));
    if (block.mode === "open") return { verifier };

    const k = PUBLIC_VALUES[block.circuit].length;
    const [signer] = await ethers.getSigners();
    const poseidon = await finishDeploy(await new ethers.ContractFactory(
        poseidonContract.generateABI(k + 1), poseidonContract.createCode(k + 1), signer).deploy(TX));
    const selector = ethers.id(`poseidon(uint256[${k + 1}])`).slice(0, 10);
    const factory = await ethers.getContractFactory("HashedBatch");
    const wrapper = await finishDeploy(await factory.deploy(
        await poseidon.contract.getAddress(), await verifier.contract.getAddress(), k, selector, TX));
    return { verifier, poseidon, wrapper };
}

const METHOD = { groth16: "verifyGroth16", plonk: "verifyPlonk" };

// Arguments of HashedBatch: the proof, then every public value in the clear.
async function hashedArgs(block, saved, ops) {
    const args = await solidityArgs(block.system, saved.proof, saved.publicSignals);
    return [...args.slice(0, -1), ops.flatMap((op) => PUBLIC_VALUES[block.circuit].map((k) => op[k]))];
}

async function measure(block, contracts, saved, ops) {
    const args = await solidityArgs(block.system, saved.proof, saved.publicSignals);
    const { contract } = contracts.verifier;
    if (!(await contract.verifyProof.staticCall(...args))) throw new Error("on-chain verifier rejected the proof");
    const proofOnly = await txGas(contract, "verifyProof", args);
    if (block.mode === "open") return { proof_only_gas: proofOnly, full_gas: proofOnly };
    return { proof_only_gas: proofOnly,
        full_gas: await txGas(contracts.wrapper.contract, METHOD[block.system], await hashedArgs(block, saved, ops)) };
}

module.exports = { deployBlock, measure, hashedArgs, METHOD };
