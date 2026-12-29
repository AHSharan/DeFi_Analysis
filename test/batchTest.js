// On-chain rejection tests for batches: a valid proof must fail as soon as
// one public value of one operation is changed.
//   BATCH_DIR=<out-dir> hardhat test test/batchTest.js
const { expect } = require("chai");
const fs = require("fs");
const path = require("path");
const { solidityArgs } = require("../scripts/lib/proof");
const { operations } = require("../scripts/batch/inputs");
const { deployBlock, wrapperArgs, method } = require("../scripts/batch/onchain");

const R = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const out = process.env.BATCH_DIR;
const plan = JSON.parse(fs.readFileSync(path.join(out, "plan.json"), "utf8"));

describe("batch verifiers reject one wrong operation", function () {
    // HYBRID and FFLONK have their own tests in newMethodsTest.js.
    for (const block of plan.order.filter((b) => b.n === 4 && b.mode !== "hybrid" && b.system !== "fflonk")) {
        it(block.id, async function () {
            const saved = JSON.parse(fs.readFileSync(path.join(out, "proofs", block.id, "1.json"), "utf8"));
            const contracts = await deployBlock(block);

            if (block.mode === "open") {
                const verify = async (publicSignals) => contracts.verifier.contract.verifyProof.staticCall(
                    ...(await solidityArgs(block.system, saved.proof, publicSignals)));
                expect(await verify(saved.publicSignals)).to.equal(true);
                for (let i = 0; i < saved.publicSignals.length; i++) {
                    const forged = [...saved.publicSignals];
                    forged[i] = (BigInt(forged[i]) + 1n).toString();
                    expect(await verify(forged), `public value ${i}`).to.equal(false);
                }
                return;
            }

            const ops = await operations(block.circuit, block.n, block.input, plan.seed);
            const args = await wrapperArgs(block, saved, ops);
            const values = args.pop();
            const verify = (v) => contracts.wrapper.contract[method(block)].staticCall(...args, v);
            await verify(values); // reverts if the proof is not accepted
            for (let i = 0; i < values.length; i++) {
                const change = (delta) => values.map((v, j) => (j === i ? v + delta : v));
                await expect(verify(change(1n)), `public value ${i}`).to.be.revertedWith("invalid proof");
                await expect(verify(change(R)), `aliased value ${i}`).to.be.revertedWith("value outside the field");
            }
            await expect(verify(values.slice(0, -1))).to.be.revertedWith("incomplete operation");
            await expect(verify(values.slice(0, -values.length / 4))).to.be.revertedWith("invalid proof");
        });
    }
});
