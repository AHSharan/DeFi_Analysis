require("@nomicfoundation/hardhat-toolbox");
const { HARDFORK, SOLC } = require("./scripts/lib/env");

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: SOLC.version,
    settings: {
      evmVersion: SOLC.evmVersion,
      optimizer: { enabled: SOLC.optimizer, runs: SOLC.runs },
    },
  },
  // Gas is measured from transaction receipts and saved as JSON by the tests.
  gasReporter: { enabled: false },
  networks: {
    hardhat: {
      hardfork: HARDFORK,
      // Local measurement only.  Mainnet rejects contracts above 24,576 bytes
      // and transactions above 2^24 gas; the results mark such verifiers "not
      // deployable on mainnet".  This block gas limit is the value for which
      // Hardhat 2 switches the per-transaction cap off.
      allowUnlimitedContractSize: true,
      blockGasLimit: 0x1fffffffffffff,
    },
  },
  mocha: { timeout: 600000 },
};
