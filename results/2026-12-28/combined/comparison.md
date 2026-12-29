# Main run against repeat

Made by `scripts/batch/combine.py` from the raw files. Medians, with the interquartile range in brackets.

| Circuit | N | Method | Prove ms, main run | Prove ms, repeat | Change | Gas, main run | Gas, repeat |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Uniswap V2 swap | 1 | Groth16 OPEN | 46.1 (1.1) | 46.2 (1.0) | +0.1% | 221,509 | 221,509 |
| Uniswap V2 swap | 1 | PLONK OPEN | 1,241.6 (20.6) | 1,151.7 (5.4) | -7.2% | 295,488 | 295,561 |
| Uniswap V2 swap | 1 | Groth16 HASHED | 57.6 (0.9) | 57.1 (1.1) | -0.8% | 267,580 | 267,580 |
| Uniswap V2 swap | 1 | PLONK HASHED | 1,217.3 (13.8) | 1,136.3 (4.5) | -6.7% | 347,450 | 347,175 |
| Uniswap V2 swap | 1 | Groth16 HYBRID | 88.2 (1.1) | 88.1 (1.1) | -0.1% | 234,168 | 234,168 |
| Uniswap V2 swap | 4 | Groth16 OPEN | 132.4 (2.3) | 132.0 (1.0) | -0.3% | 263,589 | 263,589 |
| Uniswap V2 swap | 4 | PLONK OPEN | 4,496.6 (17.3) | 4,503.5 (20.6) | +0.2% | 302,953 | 303,308 |
| Uniswap V2 swap | 4 | Groth16 HASHED | 196.6 (3.2) | 166.2 (2.0) | -15.5% | 406,450 | 406,450 |
| Uniswap V2 swap | 4 | PLONK HASHED | 4,350.3 (46.1) | 4,271.9 (16.1) | -1.8% | 486,112 | 485,549 |
| Uniswap V2 swap | 4 | Groth16 HYBRID | 164.7 (7.7) | 152.5 (2.2) | -7.4% | 238,050 | 238,050 |
| Uniswap V2 swap | 8 | Groth16 OPEN | 251.3 (4.5) | 237.2 (3.8) | -5.6% | 319,753 | 319,753 |
| Uniswap V2 swap | 8 | PLONK OPEN | 9,518.6 (314.6) | 9,318.4 (74.4) | -2.1% | 313,462 | 313,493 |
| Uniswap V2 swap | 8 | Groth16 HASHED | 323.0 (6.0) | 304.4 (6.5) | -5.8% | 591,614 | 591,614 |
| Uniswap V2 swap | 8 | PLONK HASHED | 9,023.2 (226.0) | 8,480.5 (25.3) | -6.0% | 671,704 | 671,257 |
| Uniswap V2 swap | 8 | Groth16 HYBRID | 275.0 (6.5) | 257.7 (3.3) | -6.3% | 243,261 | 243,261 |
| Uniswap V2 swap | 16 | Groth16 OPEN | 459.4 (6.2) | 449.1 (7.6) | -2.2% | 432,045 | 432,045 |
| Uniswap V2 swap | 16 | PLONK OPEN | 21,200.1 (597.8) | 20,161.3 (81.1) | -4.9% | 333,145 | 332,912 |
| Uniswap V2 swap | 16 | Groth16 HASHED | 734.4 (11.5) | 574.7 (5.9) | -21.7% | 961,906 | 961,906 |
| Uniswap V2 swap | 16 | PLONK HASHED | 17,370.9 (463.9) | 16,394.2 (82.3) | -5.6% | 1,041,452 | 1,041,923 |
| Uniswap V2 swap | 16 | Groth16 HYBRID | 561.8 (30.3) | 507.3 (9.0) | -9.7% | 253,655 | 253,655 |
| Aave health factor | 1 | Groth16 OPEN | 56.0 (1.9) | 45.2 (1.1) | -19.3% | 228,173 | 228,173 |
| Aave health factor | 1 | PLONK OPEN | 604.0 (2.9) | 602.0 (1.8) | -0.3% | 296,835 | 296,315 |
| Aave health factor | 1 | Groth16 HASHED | 58.5 (1.3) | 57.9 (0.6) | -1.2% | 292,650 | 292,650 |
| Aave health factor | 1 | PLONK HASHED | 1,207.5 (12.6) | 1,121.3 (5.8) | -7.1% | 372,404 | 371,749 |
| Aave health factor | 1 | Groth16 HYBRID | 96.1 (4.7) | 87.0 (1.9) | -9.4% | 234,501 | 234,501 |
| Aave health factor | 4 | Groth16 OPEN | 128.5 (1.8) | 128.1 (1.4) | -0.3% | 290,369 | 290,369 |
| Aave health factor | 4 | PLONK OPEN | 2,359.7 (17.2) | 2,357.7 (8.6) | -0.1% | 306,578 | 307,013 |
| Aave health factor | 4 | Groth16 HASHED | 168.1 (2.4) | 170.3 (5.7) | +1.3% | 506,694 | 506,694 |
| Aave health factor | 4 | PLONK HASHED | 4,562.1 (72.3) | 4,315.7 (19.2) | -5.4% | 586,209 | 586,276 |
| Aave health factor | 4 | Groth16 HYBRID | 159.6 (7.2) | 149.6 (1.4) | -6.3% | 239,358 | 239,358 |
| Aave health factor | 8 | Groth16 OPEN | 277.7 (7.5) | 236.4 (5.5) | -14.9% | 373,337 | 373,337 |
| Aave health factor | 8 | PLONK OPEN | 4,960.7 (30.7) | 5,000.6 (18.1) | +0.8% | 320,239 | 320,888 |
| Aave health factor | 8 | Groth16 HASHED | 317.7 (6.9) | 305.2 (3.7) | -4.0% | 792,126 | 792,126 |
| Aave health factor | 8 | PLONK HASHED | 8,950.6 (94.9) | 8,409.5 (31.0) | -6.0% | 871,531 | 871,666 |
| Aave health factor | 8 | Groth16 HYBRID | 302.1 (10.4) | 271.9 (4.4) | -10.0% | 245,902 | 245,902 |
| Aave health factor | 16 | Groth16 OPEN | 434.7 (7.3) | 432.0 (4.1) | -0.6% | 539,261 | 539,261 |
| Aave health factor | 16 | PLONK OPEN | 11,313.4 (138.7) | 11,256.4 (38.6) | -0.5% | 348,007 | 348,319 |
| Aave health factor | 16 | Groth16 HASHED | 627.7 (10.7) | 569.4 (8.2) | -9.3% | 1,362,978 | 1,362,978 |
| Aave health factor | 16 | PLONK HASHED | 17,316.7 (338.2) | 16,458.6 (57.8) | -5.0% | 1,443,013 | 1,442,744 |
| Aave health factor | 16 | Groth16 HYBRID | 646.4 (14.5) | 526.1 (11.2) | -18.6% | 258,998 | 258,998 |
