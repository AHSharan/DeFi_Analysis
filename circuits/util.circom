pragma circom 2.0.0;

// =====================================================================
// util.circom
// ---------------------------------------------------------------------
// Reusable building blocks used by every DeFi circuit in this repo.
//
// Why this file exists at all:
//   R1CS only natively expresses A * B = C.  Things you take for granted in
//   regular code — division, comparison, range checks — need to be encoded
//   manually as constraints.  These templates do that encoding ONCE so the
//   primitive circuits (uniswap_v2, aave_health, curve_stableswap, ...) can
//   stay focused on the financial math.
//
// For real constraint counts run `snarkjs r1cs info` on the compiled circuit.
//
// All templates target BN254 (Circom's default field, ~254 bits).  Keep n
// well under 252 to leave headroom for the 1<<n trick used inside LessThan.
// =====================================================================


// ---------------------------------------------------------------------
// Num2Bits(n)
//
// Range check: proves the input fits in n bits, i.e. 0 <= in < 2^n.
// Cost: n + 1 constraints.
//
// Each bit is constrained to be 0 or 1 (one constraint per bit), then we
// require those bits to reconstruct the original value.  Without this last
// step a malicious prover could pick arbitrary bits.
// ---------------------------------------------------------------------
template Num2Bits(n) {
    signal input in;
    signal output out[n];

    var lc = 0;
    var bit_value = 1;

    for (var i = 0; i < n; i++) {
        // Witness assignment: extract bit i from `in` (unconstrained).
        out[i] <-- (in >> i) & 1;
        // Constraint: each bit must satisfy x*(x-1) = 0  =>  x in {0,1}.
        out[i] * (out[i] - 1) === 0;
        lc += out[i] * bit_value;
        bit_value = bit_value * 2;
    }

    // Constraint: the bits actually reconstruct the original input.
    lc === in;
}


// ---------------------------------------------------------------------
// LessThan(n)
//
// Returns 1 iff in[0] < in[1], where both inputs fit in n bits.
//
// Trick: if a < b then  a + (2^n - b)  is in [0, 2^n)  =>  fits in n bits.
//        if a >= b then a + (2^n - b)  is in [2^n, ...) =>  the (n+1)-th
//        bit is set.  We extract that top bit and invert it to get out.
// Cost: n + 3 constraints.
// ---------------------------------------------------------------------
template LessThan(n) {
    assert(n <= 252); // BN254 scalar field is ~254 bits; leave headroom.
    signal input in[2];
    signal output out;

    component n2b = Num2Bits(n + 1);
    n2b.in <== in[0] + (1 << n) - in[1];

    // out = 1 - top bit  =>  1 if a < b, 0 otherwise.
    out <== 1 - n2b.out[n];
}


// ---------------------------------------------------------------------
// SafeDivCheck(n)
//
// Holds ALL constraints for integer division with remainder.  The quotient
// and remainder are inputs, so tests can feed forged values straight in.
// Proves:
//   numerator = quotient * denominator + remainder   (mod p)
//   0 <= quotient  < 2^n
//   0 <= remainder < 2^n
//   remainder < denominator   (this also rejects denominator = 0)
//
// The range check on `remainder` is essential.  LessThan(n) is only sound
// when its inputs are already known to fit in n bits: a "negative"
// remainder (p - x) passes LessThan(n), which lets a prover claim a
// quotient that is far too large.  See scripts/soundness_tests.js.
//
// CALLER'S DUTY: the first equation holds mod p, so it only means integer
// division if neither side can wrap the field.  The caller must bound its
// inputs so that numerator < p and
//   (2^n - 1) * max(denominator) + (2^n - 1) < p,   p ~ 2^253.6 (BN254).
// n = 128 is therefore NOT safe for an arbitrary 128-bit denominator.
// ---------------------------------------------------------------------
template SafeDivCheck(n) {
    signal input numerator;
    signal input denominator;
    signal input quotient;
    signal input remainder;

    // numerator = quotient * denominator + remainder.
    signal qd;
    qd <== quotient * denominator;
    numerator === qd + remainder;

    // Range checks: both values are genuine non-negative n-bit integers.
    component q_bits = Num2Bits(n);
    q_bits.in <== quotient;
    component r_bits = Num2Bits(n);
    r_bits.in <== remainder;

    // remainder < denominator.
    component lt = LessThan(n);
    lt.in[0] <== remainder;
    lt.in[1] <== denominator;
    lt.out === 1;
}


// ---------------------------------------------------------------------
// SafeDiv(n)
//
// Computes quotient and remainder as witness hints (<--, unconstrained)
// and hands them to SafeDivCheck(n), which constrains them.
// ---------------------------------------------------------------------
template SafeDiv(n) {
    signal input numerator;
    signal input denominator;
    signal output quotient;
    signal output remainder;

    quotient  <-- numerator \ denominator;
    remainder <-- numerator % denominator;

    component check = SafeDivCheck(n);
    check.numerator   <== numerator;
    check.denominator <== denominator;
    check.quotient    <== quotient;
    check.remainder   <== remainder;
}


// ---------------------------------------------------------------------
// MulDiv(n)
//
// Computes out = (a * b) / c with safe division.  This is the workhorse
// for AMM math, where almost every formula is a fraction with a product
// in the numerator.
// Cost: one multiplication plus one SafeDiv(n).
// ---------------------------------------------------------------------
template MulDiv(n) {
    signal input a;
    signal input b;
    signal input c;
    signal output out;

    signal product;
    product <== a * b; // 1 constraint

    component div = SafeDiv(n);
    div.numerator   <== product;
    div.denominator <== c;

    out <== div.quotient;
}
