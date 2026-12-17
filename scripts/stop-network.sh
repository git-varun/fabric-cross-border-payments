#!/usr/bin/env bash
# Tears the network down and removes containers and volumes.
set -euo pipefail
cd "$(dirname "$0")/../fabric-samples/test-network"
./network.sh down
