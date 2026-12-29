pragma circom 2.0.0;
include "aave_health_batch.circom";
component main {public [digest]} = AaveHealthBatchHashed(256);
