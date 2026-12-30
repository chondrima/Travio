#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.travio-runtime:$PATH"
exec node server/connect-service.cjs stripe
