#!/usr/bin/env bash
# Packages, installs, approves and commits the chaincode on both orgs.
set -euo pipefail
cd "$(dirname "$0")/../fabric-samples/test-network"
./network.sh deployCC -c mychannel -ccn payments -ccp ../../chaincode -ccl javascript
