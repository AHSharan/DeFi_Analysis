# Tables

Made by `scripts/batch/report.py` from the raw files. Values are medians, with the interquartile range in brackets. Gas is `gasUsed` of a mined transaction, with the 21,000 base cost. For HASHED and HYBRID it includes all on-chain hashing. `*`: a contract is above 24,576 bytes or a transaction is above 2^24 gas, so it cannot be used on mainnet as it is. "Cheapest" and "fastest" are among the methods measured at that N: FFLONK was planned up to N = 16, HYBRID up to N = 64, PLONK OPEN is not feasible at N = 256. N = 5, 6 and 7 were measured for gas only (5 proofs).

## Uniswap V2 swap: gas and proving

| N | Method | Runs | Gas | Gas per operation | Prove ms | Prove ms per operation | Witness ms | Verify ms | Peak memory MB | Proof bytes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Groth16 OPEN | 30 | 221,509 (24) | 221,509 | 46 (1) | 46.2 | 16.3 (0.2) | 5.3 (0.3) | 461 | 256 |
| 1 | PLONK OPEN | 30 | 295,561 (1,746) | 295,561 | 1,152 (5) | 1,151.7 | 16.3 (0.2) | 7.3 (0.1) | 594 | 768 |
| 1 | Groth16 HASHED | 30 | 267,580 (21) | 267,580 | 57 (1) | 57.1 | 16.6 (0.3) | 5.2 (0.2) | 490 | 256 |
| 1 | PLONK HASHED | 30 | 347,175 (1,612) | 347,175 | 1,136 (5) | 1,136.3 | 17.3 (1.1) | 7.3 (0.1) | 585 | 768 |
| 1 | Groth16 HYBRID | 30 | 234,168 (24) | 234,168 | 88 (1) | 88.1 | 48.8 (0.6) | 5.4 (0.1) | 574 | 256 |
| 4 | Groth16 OPEN | 30 | 263,589 (12) | 65,897 | 132 (1) | 33.0 | 19.9 (0.3) | 5.6 (0.3) | 572 | 256 |
| 4 | PLONK OPEN | 30 | 303,308 (1,310) | 75,827 | 4,504 (21) | 1,125.9 | 21.2 (1.3) | 7.7 (0.1) | 758 | 768 |
| 4 | Groth16 HASHED | 30 | 406,450 (21) | 101,612 | 166 (2) | 41.5 | 20.8 (0.2) | 5.3 (0.1) | 621 | 256 |
| 4 | PLONK HASHED | 30 | 485,549 (1,637) | 121,387 | 4,272 (16) | 1,068.0 | 21.2 (1.0) | 7.6 (0.1) | 716 | 768 |
| 4 | Groth16 HYBRID | 30 | 238,050 (12) | 59,512 | 152 (2) | 38.1 | 51.8 (0.6) | 7.8 (2.4) | 621 | 256 |
| 8 | Groth16 OPEN | 30 | 319,753 (12) | 39,969 | 237 (4) | 29.6 | 23.5 (0.5) | 4.9 (1.3) | 622 | 256 |
| 8 | PLONK OPEN | 30 | 313,493 (1,425) | 39,187 | 9,318 (74) | 1,164.8 | 25.2 (0.4) | 7.9 (0.1) | 1,095 | 768 |
| 8 | Groth16 HASHED | 30 | 591,614 (12) | 73,952 | 304 (7) | 38.0 | 25.4 (0.3) | 5.9 (2.5) | 683 | 256 |
| 8 | PLONK HASHED | 30 | 671,257 (1,298) | 83,907 | 8,480 (25) | 1,060.1 | 27.0 (1.0) | 7.7 (1.7) | 1,095 | 768 |
| 8 | Groth16 HYBRID | 30 | 243,261 (24) | 30,408 | 258 (3) | 32.2 | 55.3 (0.9) | 6.9 (2.2) | 678 | 256 |
| 16 | Groth16 OPEN | 30 | 432,045 (24) | 27,003 | 449 (8) | 28.1 | 30.2 (0.2) | 4.6 (0.6) | 875 | 256 |
| 16 | PLONK OPEN | 30 | 332,912 (1,581) | 20,807 | 20,161 (81) | 1,260.1 | 32.2 (1.2) | 8.1 (0.3) | 1,631 | 768 |
| 16 | Groth16 HASHED | 30 | 961,906 (24) | 60,119 | 575 (6) | 35.9 | 35.3 (0.5) | 5.3 (0.4) | 1,153 | 256 |
| 16 | PLONK HASHED | 30 | 1,041,923 (1,000) | 65,120 | 16,394 (82) | 1,024.6 | 36.3 (1.1) | 7.7 (0.2) | 1,409 | 768 |
| 16 | Groth16 HYBRID | 30 | 253,655 (9) | 15,853 | 507 (9) | 31.7 | 68.7 (2.4) | 5.4 (0.6) | 1,081 | 256 |

## Uniswap V2 swap: circuits, setup and contracts

| N | Method | R1CS constraints | PLONK gates | Public inputs | Setup s (one run) | Key MB | Deploy gas | Contract bytes | Above 24,576 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Groth16 OPEN | 1,340 | - | 2 | 0.8 | 0.7 | 368,877 | 1,461 | no |
| 1 | PLONK OPEN | 1,340 | 2,221 | 2 | 0.3 | 6.9 | 1,346,446 | 5,988 | no |
| 1 | Groth16 HASHED | 1,945 | - | 1 | 1.1 | 0.9 | 3,516,936 | 1,374 + 12,463 + 1,690 | no |
| 1 | PLONK HASHED | 1,945 | 2,995 | 1 | 0.4 | 6.3 | 4,460,392 | 5,743 + 12,463 + 1,690 | no |
| 1 | Groth16 HYBRID | 3,434 | - | 3 | 2.1 | 1.5 | 704,322 | 1,560 + 1,199 | no |
| 4 | Groth16 OPEN | 5,360 | - | 8 | 2.7 | 2.7 | 490,441 | 2,024 | no |
| 4 | PLONK OPEN | 5,360 | 8,884 | 8 | 1.1 | 43.4 | 1,635,728 | 7,330 | no |
| 4 | Groth16 HASHED | 7,780 | - | 1 | 4.0 | 3.6 | 3,516,924 | 1,374 + 12,463 + 1,690 | no |
| 4 | PLONK HASHED | 7,780 | 11,977 | 1 | 0.9 | 25.1 | 4,469,052 | 5,783 + 12,463 + 1,690 | no |
| 4 | Groth16 HYBRID | 7,460 | - | 3 | 3.9 | 3.4 | 704,130 | 1,559 + 1,199 | no |
| 8 | Groth16 OPEN | 10,720 | - | 16 | 5.2 | 5.4 | 654,728 | 2,785 | no |
| 8 | PLONK OPEN | 10,720 | 17,768 | 16 | 2.5 | 128.6 | 2,005,817 | 9,046 | no |
| 8 | Groth16 HASHED | 15,560 | - | 1 | 6.0 | 7.2 | 3,516,948 | 1,374 + 12,463 + 1,690 | no |
| 8 | PLONK HASHED | 15,560 | 23,953 | 1 | 1.6 | 50.2 | 4,473,321 | 5,803 + 12,463 + 1,690 | no |
| 8 | Groth16 HYBRID | 12,828 | - | 3 | 5.5 | 6.2 | 704,322 | 1,560 + 1,199 | no |
| 16 | Groth16 OPEN | 21,440 | - | 32 | 7.2 | 10.8 | 983,024 | 4,305 | no |
| 16 | PLONK OPEN | 21,440 | 35,536 | 32 | 7.3 | 425.1 | 2,747,823 | 12,488 | no |
| 16 | Groth16 HASHED | 31,120 | - | 1 | 9.0 | 14.3 | 3,516,936 | 1,374 + 12,463 + 1,690 | no |
| 16 | PLONK HASHED | 31,120 | 47,905 | 1 | 3.0 | 100.4 | 4,477,617 | 5,823 + 12,463 + 1,690 | no |
| 16 | Groth16 HYBRID | 27,748 | - | 3 | 7.9 | 13.0 | 704,346 | 1,560 + 1,199 | no |

## Aave health factor: gas and proving

| N | Method | Runs | Gas | Gas per operation | Prove ms | Prove ms per operation | Witness ms | Verify ms | Peak memory MB | Proof bytes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Groth16 OPEN | 30 | 228,173 (12) | 228,173 | 45 (1) | 45.2 | 16.0 (0.4) | 5.2 (0.3) | 444 | 256 |
| 1 | PLONK OPEN | 30 | 296,315 (1,068) | 296,315 | 602 (2) | 602.0 | 16.0 (0.1) | 7.3 (0.1) | 556 | 768 |
| 1 | Groth16 HASHED | 30 | 292,650 (21) | 292,650 | 58 (1) | 57.9 | 23.5 (0.3) | 5.1 (0.4) | 505 | 256 |
| 1 | PLONK HASHED | 30 | 371,749 (1,478) | 371,749 | 1,121 (6) | 1,121.3 | 23.7 (1.5) | 7.3 (0.1) | 581 | 768 |
| 1 | Groth16 HYBRID | 30 | 234,501 (21) | 234,501 | 87 (2) | 87.0 | 48.6 (0.4) | 5.4 (0.2) | 584 | 256 |
| 4 | Groth16 OPEN | 30 | 290,369 (24) | 72,592 | 128 (1) | 32.0 | 18.6 (0.3) | 5.6 (0.1) | 579 | 256 |
| 4 | PLONK OPEN | 30 | 307,013 (1,492) | 76,753 | 2,358 (9) | 589.4 | 19.2 (0.3) | 7.7 (0.1) | 664 | 768 |
| 4 | Groth16 HASHED | 30 | 506,694 (12) | 126,674 | 170 (6) | 42.6 | 27.7 (0.5) | 5.3 (0.2) | 602 | 256 |
| 4 | PLONK HASHED | 30 | 586,276 (1,214) | 146,569 | 4,316 (19) | 1,078.9 | 28.9 (1.5) | 7.6 (0.2) | 723 | 768 |
| 4 | Groth16 HYBRID | 30 | 239,358 (24) | 59,840 | 150 (1) | 37.4 | 50.8 (0.5) | 6.8 (2.8) | 622 | 256 |
| 8 | Groth16 OPEN | 30 | 373,337 (24) | 46,667 | 236 (5) | 29.6 | 22.1 (0.5) | 5.6 (1.3) | 648 | 256 |
| 8 | PLONK OPEN | 30 | 320,888 (1,166) | 40,111 | 5,001 (18) | 625.1 | 22.3 (1.1) | 7.9 (0.1) | 786 | 768 |
| 8 | Groth16 HASHED | 30 | 792,126 (18) | 99,016 | 305 (4) | 38.1 | 31.8 (0.9) | 5.4 (1.3) | 680 | 256 |
| 8 | PLONK HASHED | 30 | 871,666 (1,866) | 108,958 | 8,409 (31) | 1,051.2 | 33.1 (1.1) | 7.7 (1.6) | 1,082 | 768 |
| 8 | Groth16 HYBRID | 30 | 245,902 (24) | 30,738 | 272 (4) | 34.0 | 55.7 (0.6) | 6.9 (2.4) | 707 | 256 |
| 16 | Groth16 OPEN | 30 | 539,261 (24) | 33,704 | 432 (4) | 27.0 | 26.5 (0.4) | 5.7 (1.2) | 882 | 256 |
| 16 | PLONK OPEN | 30 | 348,319 (1,532) | 21,770 | 11,256 (39) | 703.5 | 28.2 (1.1) | 8.3 (2.0) | 1,239 | 768 |
| 16 | Groth16 HASHED | 30 | 1,362,978 (9) | 85,186 | 569 (8) | 35.6 | 40.2 (0.4) | 5.2 (0.2) | 1,031 | 256 |
| 16 | PLONK HASHED | 30 | 1,442,744 (796) | 90,172 | 16,459 (58) | 1,028.7 | 41.4 (1.4) | 7.7 (0.3) | 1,402 | 768 |
| 16 | Groth16 HYBRID | 30 | 258,998 (12) | 16,187 | 526 (11) | 32.9 | 70.3 (1.6) | 5.5 (0.4) | 1,081 | 256 |

## Aave health factor: circuits, setup and contracts

| N | Method | R1CS constraints | PLONK gates | Public inputs | Setup s (one run) | Key MB | Deploy gas | Contract bytes | Above 24,576 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Groth16 OPEN | 1,038 | - | 3 | 0.7 | 0.5 | 390,237 | 1,560 | no |
| 1 | PLONK OPEN | 1,038 | 1,610 | 3 | 0.3 | 3.8 | 1,381,985 | 6,153 | no |
| 1 | Groth16 HASHED | 1,774 | - | 1 | 1.0 | 0.8 | 4,341,549 | 1,374 + 16,276 + 1,690 | no |
| 1 | PLONK HASHED | 1,774 | 2,632 | 1 | 0.3 | 6.3 | 5,285,005 | 5,743 + 16,276 + 1,690 | no |
| 1 | Groth16 HYBRID | 3,133 | - | 3 | 2.0 | 1.4 | 704,358 | 1,560 + 1,199 | no |
| 4 | Groth16 OPEN | 4,152 | - | 12 | 2.3 | 2.2 | 572,680 | 2,405 | no |
| 4 | PLONK OPEN | 4,152 | 6,440 | 12 | 0.7 | 27.0 | 1,814,344 | 8,158 | no |
| 4 | Groth16 HASHED | 7,096 | - | 1 | 3.8 | 3.2 | 4,341,549 | 1,374 + 16,276 + 1,690 | no |
| 4 | PLONK HASHED | 7,096 | 10,525 | 1 | 0.9 | 25.0 | 5,293,653 | 5,783 + 16,276 + 1,690 | no |
| 4 | Groth16 HYBRID | 6,256 | - | 3 | 3.5 | 2.9 | 704,334 | 1,560 + 1,199 | no |
| 8 | Groth16 OPEN | 8,304 | - | 24 | 4.4 | 4.3 | 818,901 | 3,545 | no |
| 8 | PLONK OPEN | 8,304 | 12,880 | 24 | 1.5 | 85.4 | 2,369,065 | 10,730 | no |
| 8 | Groth16 HASHED | 14,192 | - | 1 | 6.1 | 6.4 | 4,341,549 | 1,374 + 16,276 + 1,690 | no |
| 8 | PLONK HASHED | 14,192 | 21,049 | 1 | 1.6 | 50.0 | 5,297,946 | 5,803 + 16,276 + 1,690 | no |
| 8 | Groth16 HYBRID | 12,512 | - | 3 | 5.7 | 5.8 | 704,322 | 1,560 + 1,199 | no |
| 16 | Groth16 OPEN | 16,608 | - | 48 | 6.7 | 8.6 | 1,310,861 | 5,823 | no |
| 16 | PLONK OPEN | 16,608 | 25,760 | 48 | 4.7 | 296.7 | 3,469,027 | 15,830 | no |
| 16 | Groth16 HASHED | 28,384 | - | 1 | 8.8 | 12.8 | 4,341,549 | 1,374 + 16,276 + 1,690 | no |
| 16 | PLONK HASHED | 28,384 | 42,097 | 1 | 2.9 | 100.1 | 5,302,266 | 5,823 + 16,276 + 1,690 | no |
| 16 | Groth16 HYBRID | 25,024 | - | 3 | 8.0 | 11.5 | 704,142 | 1,559 + 1,199 | no |

## Cheapest in gas at each N

| Circuit | N | Best | Gas per operation | Second (difference) | Best that mainnet accepts |
| --- | --- | --- | --- | --- | --- |
| Uniswap V2 swap | 1 | Groth16 OPEN | 221,509 | Groth16 HYBRID (+5.7%) | Groth16 OPEN |
| Uniswap V2 swap | 4 | Groth16 HYBRID | 59,512 | Groth16 OPEN (+10.7%) | Groth16 HYBRID |
| Uniswap V2 swap | 8 | Groth16 HYBRID | 30,408 | PLONK OPEN (+28.9%) | Groth16 HYBRID |
| Uniswap V2 swap | 16 | Groth16 HYBRID | 15,853 | PLONK OPEN (+31.2%) | Groth16 HYBRID |
| Aave health factor | 1 | Groth16 OPEN | 228,173 | Groth16 HYBRID (+2.8%) | Groth16 OPEN |
| Aave health factor | 4 | Groth16 HYBRID | 59,840 | Groth16 OPEN (+21.3%) | Groth16 HYBRID |
| Aave health factor | 8 | Groth16 HYBRID | 30,738 | PLONK OPEN (+30.5%) | Groth16 HYBRID |
| Aave health factor | 16 | Groth16 HYBRID | 16,187 | PLONK OPEN (+34.5%) | Groth16 HYBRID |

## Fastest to prove at each N

| Circuit | N | Best | Ms per operation | Second (difference) | Best that mainnet accepts |
| --- | --- | --- | --- | --- | --- |
| Uniswap V2 swap | 1 | Groth16 OPEN | 46.2 | Groth16 HASHED (+23.7%) | Groth16 OPEN |
| Uniswap V2 swap | 4 | Groth16 OPEN | 33.0 | Groth16 HYBRID (+15.5%) | Groth16 OPEN |
| Uniswap V2 swap | 8 | Groth16 OPEN | 29.6 | Groth16 HYBRID (+8.6%) | Groth16 OPEN |
| Uniswap V2 swap | 16 | Groth16 OPEN | 28.1 | Groth16 HYBRID (+13.0%) | Groth16 OPEN |
| Aave health factor | 1 | Groth16 OPEN | 45.2 | Groth16 HASHED (+28.0%) | Groth16 OPEN |
| Aave health factor | 4 | Groth16 OPEN | 32.0 | Groth16 HYBRID (+16.8%) | Groth16 OPEN |
| Aave health factor | 8 | Groth16 OPEN | 29.6 | Groth16 HYBRID (+15.0%) | Groth16 OPEN |
| Aave health factor | 16 | Groth16 OPEN | 27.0 | Groth16 HYBRID (+21.8%) | Groth16 OPEN |

## Groth16 against PLONK, OPEN mode

| Circuit | N | Groth16 gas | PLONK gas | Cheaper |
| --- | --- | --- | --- | --- |
| Uniswap V2 swap | 1 | 221,509 (24) | 295,561 (1,746) | Groth16 |
| Uniswap V2 swap | 4 | 263,589 (12) | 303,308 (1,310) | Groth16 |
| Uniswap V2 swap | 8 | 319,753 (12) | 313,493 (1,425) | PLONK |
| Uniswap V2 swap | 16 | 432,045 (24) | 332,912 (1,581) | PLONK |
| Aave health factor | 1 | 228,173 (12) | 296,315 (1,068) | Groth16 |
| Aave health factor | 4 | 290,369 (24) | 307,013 (1,492) | Groth16 |
| Aave health factor | 8 | 373,337 (24) | 320,888 (1,166) | PLONK |
| Aave health factor | 16 | 539,261 (24) | 348,319 (1,532) | PLONK |

## Reference proof (V2, Groth16, OPEN, N = 1)

| Check | Time (UTC) | Median prove ms of 5 |
| --- | --- | --- |
| 1 | 2026-12-28T04:29:08.853Z | 47.0 |
| 2 | 2026-12-28T04:59:11.300Z | 48.5 |
| 3 | 2026-12-28T05:29:15.730Z | 48.5 |

## Not measured

- aave_health_open_7_groth16: left out before the run
- aave_health_open_6_groth16: left out before the run
- aave_health_open_5_groth16: left out before the run
- uniswap_v2_open_7_plonk: left out before the run
- uniswap_v2_open_5_groth16: left out before the run
- aave_health_open_6_plonk: left out before the run
- uniswap_v2_open_6_plonk: left out before the run
- uniswap_v2_open_7_groth16: left out before the run
- uniswap_v2_open_6_groth16: left out before the run
- uniswap_v2_open_5_plonk: left out before the run
- aave_health_open_5_plonk: left out before the run
- aave_health_open_7_plonk: left out before the run
- uniswap_v2_open_1_groth16_worst_case: left out before the run
- uniswap_v2_open_1_groth16_boundary: left out before the run
- uniswap_v2_open_1_plonk_worst_case: left out before the run
- aave_health_open_1_plonk_large: left out before the run
- aave_health_open_1_plonk_boundary: left out before the run
- aave_health_open_1_groth16_worst_case: left out before the run
- uniswap_v2_open_1_groth16_medium: left out before the run
- aave_health_open_1_groth16_medium: left out before the run
- uniswap_v2_open_1_plonk_medium: left out before the run
- aave_health_open_1_plonk_small: left out before the run
- aave_health_open_1_groth16_large: left out before the run
- aave_health_open_1_groth16_boundary: left out before the run
- uniswap_v2_open_1_groth16_large: left out before the run
- aave_health_open_1_plonk_worst_case: left out before the run
- aave_health_open_1_groth16_small: left out before the run
- uniswap_v2_open_1_plonk_boundary: left out before the run
- uniswap_v2_open_1_plonk_small: left out before the run
- uniswap_v2_open_1_groth16_small: left out before the run
- aave_health_open_1_plonk_medium: left out before the run
- uniswap_v2_open_1_plonk_large: left out before the run
- uniswap_v2_open_64_groth16: left out before the run
- uniswap_v2_open_64_plonk: left out before the run
- uniswap_v2_hybrid_64_groth16: left out before the run
- uniswap_v2_hashed_64_plonk: left out before the run
- aave_health_hashed_64_plonk: left out before the run
- aave_health_open_64_groth16: left out before the run
- uniswap_v2_hashed_64_groth16: left out before the run
- aave_health_open_64_plonk: left out before the run
- aave_health_hybrid_64_groth16: left out before the run
- aave_health_hashed_64_groth16: left out before the run
- uniswap_v2_open_16_fflonk: left out before the run
- aave_health_open_4_fflonk: left out before the run
- uniswap_v2_open_4_fflonk: left out before the run
- aave_health_open_16_fflonk: left out before the run
- uniswap_v2_open_8_fflonk: left out before the run
- aave_health_open_8_fflonk: left out before the run
- aave_health_open_1_fflonk: left out before the run
- uniswap_v2_open_1_fflonk: left out before the run
- uniswap_v2_hashed_256_groth16: left out before the run
- aave_health_hashed_256_groth16: left out before the run
- uniswap_v2_open_256_groth16: left out before the run
- uniswap_v2_hashed_256_plonk: left out before the run
- aave_health_open_256_groth16: left out before the run
- aave_health_hashed_256_plonk: left out before the run
