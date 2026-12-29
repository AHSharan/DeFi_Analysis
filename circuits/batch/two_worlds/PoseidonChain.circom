pragma circom 2.0.0;

include "poseidon.circom";

/**
 * Calculate the hash of N inputs using a chain of Poseidon hashes with M inputs each.
 *
 * @param N the number of inputs to calcualte the hash of
 * @param M the number of inputs for each Poseidon hash
 * @input in the inputs to calcualte the hash of
 * @output out the calculated hash
 */
template PoseidonChain (N, M) {
  signal input in[N];
  signal output out;

  assert (M >= 2); // Poseidon hash accepts at least 2 inputs

  component poseidon = Poseidon (M);
  for (var i = 0; i < M; i++)
    poseidon.inputs[i] <== i < N ? in[i] : 0; // Pad with zeros if necessary

  if (N > M) { // Some inputs remaining
    component poseidonChain = PoseidonChain (N - M + 1, M);
    poseidonChain.in[0] <== poseidon.out;
    for (var i = M; i < N; i++) {
      poseidonChain.in[i - M + 1] <== in[i];
    }
    out <== poseidonChain.out;
  } else { // No inputs remaining
    out <== poseidon.out;
  }
}
