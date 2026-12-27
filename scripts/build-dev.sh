#!/bin/sh
# Builds the media library and the app into build/, for development.
set -eu
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
scripts/native.sh
blood build app -o build/bloodcast-dev "$@"
