#!/usr/bin/env bash
# Aave health factor: build and benchmark.  See scripts/run_circuit.sh.
exec bash "$(dirname "$0")/scripts/run_circuit.sh" aave_health
