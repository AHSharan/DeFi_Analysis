pragma circom 2.0.0;

// The division constraints as they were BEFORE the soundness fix, copied
// unchanged except that quotient and remainder are inputs.  Test-only: it
// proves that the forged pairs in scripts/soundness_tests.js really were
// accepted.  Never use this template in a real circuit.

include "../util.circom";

template SafeDivCheckLegacy(n) {
    signal input numerator;
    signal input denominator;
    signal input quotient;
    signal input remainder;

    signal qd;
    qd <== quotient * denominator;
    numerator === qd + remainder;

    component lt = LessThan(n);
    lt.in[0] <== remainder;
    lt.in[1] <== denominator;
    lt.out === 1;

    component q_bits = Num2Bits(n);
    q_bits.in <== quotient;
}
