#!/usr/bin/env bash
# Downloads fabric-samples + Fabric binaries/images (first run only), then starts a 2-org network and channel.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -d fabric-samples ]; then
  curl -sSLO https://raw.githubusercontent.com/hyperledger/fabric/main/scripts/install-fabric.sh
  chmod +x install-fabric.sh
  ./install-fabric.sh -f 2.5.16 -c 1.5.17 docker binary samples
  rm install-fabric.sh
fi
cd fabric-samples/test-network
./network.sh down
./network.sh up createChannel -c mychannel
