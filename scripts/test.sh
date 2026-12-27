#!/bin/sh
# All automated tests. `scripts/test.sh fast` leaves out the ones that stream to local servers.
set -eu
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
[ -f app/lib/libBloodCastMedia.dylib ] || scripts/build-dev.sh
blood lint core motion app
blood test core
blood test motion
# Blood builds its test program in a cache folder, so it has to be told where the media library is.
# Tests without effects run with an empty environment, where that is lost, so those use Blood's VM.
BLOOD_TEST_VM=1 DYLD_LIBRARY_PATH="$PWD/app/lib" blood test app
[ "${1:-}" = fast ] || { scripts/build-dev.sh; scripts/e2e.py; }
