#!/usr/bin/env bash
# Creates alice (USD, Bank 1), bob (INR, Bank 2), funds alice, and sets the USD->INR rate.
set -euo pipefail
cd "$(dirname "$0")/../api"
[ -d node_modules ] || npm install
npm run seed
