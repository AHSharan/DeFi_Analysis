pragma circom 2.0.0;

// One operation.  The logic is in aave_health_factor.circom, which the batch circuits in
// circuits/batch/ use too.
include "aave_health_factor.circom";

component main {public [healthFactor, isHealthy, commitment]} = AaveHealthFactor(64);
