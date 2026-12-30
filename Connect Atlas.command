#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.travio-runtime:$PATH"
node server/connect-atlas.cjs
