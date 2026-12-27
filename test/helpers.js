// Shared on-chain measurement code.
const { ethers } = require("hardhat");
const { solidityArgs } = require("../scripts/lib/proof");

const MAX_CODE_BYTES = 24576;        // EIP-170
const MAX_TX_GAS = 2n ** 24n;        // EIP-7825
const TX = { gasLimit: 1_000_000_000n };

async function deploy(contractName) {
    const factory = await ethers.getContractFactory(contractName);
    return finishDeploy(await factory.deploy(TX));
}

async function finishDeploy(contract) {
    await contract.waitForDeployment();
    const receipt = await contract.deploymentTransaction().wait();
    const code = await ethers.provider.getCode(await contract.getAddress());
    const bytes = (code.length - 2) / 2;
    const deployable = bytes <= MAX_CODE_BYTES && receipt.gasUsed <= MAX_TX_GAS;
    return { contract, info: {
        deploy_gas: Number(receipt.gasUsed),
        bytecode_bytes: bytes,
        mainnet: deployable ? "deployable" : "not deployable on mainnet",
    } };
}

// Sends the verification as a real transaction and returns gasUsed from the
// receipt, which includes the 21,000 base cost and the calldata cost.
async function txGas(contract, method, args) {
    const [signer] = await ethers.getSigners();
    const request = await contract[method].populateTransaction(...args);
    const receipt = await (await signer.sendTransaction({ ...request, ...TX })).wait();
    if (receipt.status !== 1) throw new Error("verification transaction reverted");
    return Number(receipt.gasUsed);
}

async function verifyOnChain(contract, system, { proof, publicSignals }) {
    const args = await solidityArgs(system, proof, publicSignals);
    if (!(await contract.verifyProof.staticCall(...args))) throw new Error("on-chain verifier rejected the proof");
    return { gas: await txGas(contract, "verifyProof", args), args };
}

module.exports = { deploy, finishDeploy, txGas, verifyOnChain, TX };
