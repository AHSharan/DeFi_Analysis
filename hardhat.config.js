require("@nomicfoundation/hardhat-toolbox");
require("hardhat-gas-reporter");

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    // snarkjs-generated verifiers historically use ^0.6.11; the export step in
    // scripts/build.sh patches them to ^0.8.20 so they compile alongside the
    // rest of the project. Keep both compilers available just in case you want
    // to inspect a raw, un-patched verifier.
    compilers: [
      {
        version: "0.8.20",
        settings: {
          optimizer: {
            enabled: true,
            runs: 200,
          },
        },
      },
      {
        version: "0.6.11",
        settings: {
          optimizer: { enabled: true, runs: 200 },
        },
      },
    ],
  },
  gasReporter: {
    enabled: process.env.REPORT_GAS === "true" || true,
    currency: "USD",
    gasPrice: 30, // gwei — change to current mainnet conditions
    L1: "ethereum",
    showTimeSpent: true,
    showMethodSig: true,
    outputFile: "benchmarks/gas-report.txt",
    noColors: true,
  },
  networks: {
    hardhat: {
      // Local in-memory EVM. Keep allowUnlimitedContractSize true because some
      // PLONK verifiers approach the 24KB limit before optimizer passes.
      allowUnlimitedContractSize: true,
    },
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
  mocha: {
    timeout: 600000, // 10 minutes — proof generation can be slow
  },
};
