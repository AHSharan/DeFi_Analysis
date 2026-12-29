pragma circom 2.0.0;

/**
 * Calculate the value of a polynomial at a given point.
 *
 * @param N the number of coefficients, i.e. the degree of the polynomial plus
 *          one
 * @input x the point to calculate the value of the pomynomial at
 * @input q the coefficients of the polynomial
 * @output y the value of the polynomial
 */
template Polynomial (N) {
  signal input x;
  signal input q[N];
  signal output y;
  signal z[N];

  assert (N > 0); // The degree of the polynomial is at least zero

  for (var i = N; i > 0; i--) {
    z[i - 1] <== (i < N ? z[i] : 0) * x + q[i - 1];
  }

  y <== z[0];
}
