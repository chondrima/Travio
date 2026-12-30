#!/bin/bash
set -e
cd "$(dirname "$0")"
export PATH="$HOME/.travio-runtime:$PATH"
if [[ -x "$HOME/.travio-runtime/mongod" ]]; then
  export MONGOMS_SYSTEM_BINARY="$HOME/.travio-runtime/mongod"
fi
exec node local.cjs "$@"
