// On-chain gas for the two single-operation circuits.  Needs the proofs that
// scripts/benchmark.js leaves in build/.  Writes results/<date>/gas.json.
const { expect } = require("chai");
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");
const { environment } = require("../scripts/lib/env");
const { ROOT, writeResult } = require("../scripts/lib/results");
const { deploy, verifyOnChain } = require("./helpers");

const LABEL = { groth16: "Groth16", plonk: "Plonk" };

describe("verifier gas", function () {
    const results = {};
    for (const circuit of ["uniswap_v2", "aave_health"]) {
        for (const system of ["groth16", "plonk"]) {
            it(`${circuit} ${system}`, async function () {
                const file = path.join(ROOT, "build", `proof_${circuit}_${system}.json`);
                const saved = JSON.parse(fs.readFileSync(file, "utf8")); // missing file = failure
                const { contract, info } = await deploy(`${circuit}_${LABEL[system]}Verifier`);
                const { gas, args } = await verifyOnChain(contract, system, saved);

                // Same proof, same verifier: gas must not change.
                expect((await verifyOnChain(contract, system, saved)).gas).to.equal(gas);

                // A changed public input must be rejected.
                const forged = structuredClone(args);
                forged[forged.length - 1][0] = ethers.toBeHex(BigInt(forged[forged.length - 1][0]) + 1n, 32);
                expect(await contract.verifyProof.staticCall(...forged)).to.equal(false);

                (results[circuit] ??= {})[system] = { verify_gas: gas, ...info };
                console.log(`      verify ${gas}, deploy ${info.deploy_gas}, ${info.bytecode_bytes} bytes`);
            });
        }
    }

    after(function () {
        if (this.test.parent.tests.some((t) => t.state !== "passed")) return;
        const out = writeResult("gas.json", { environment: environment(), gas: results });
        console.log(`    wrote ${path.relative(ROOT, out)}`);
    });
});
