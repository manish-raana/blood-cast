#!/bin/sh
# A throwaway RTMP server on this Mac, to try the app without going live anywhere. Needs ffmpeg.
# It records what arrives to build/received.flv and waits for the next stream until you press Ctrl-C.
#   scripts/test-server.sh [PORT]
set -eu
cd "$(dirname "$0")/.."
port=${1:-1935}
mkdir -p build
echo "In BloodCast, add a Custom RTMP destination:"
echo "  Server URL  rtmp://127.0.0.1:$port/live"
echo "  Stream key  test"
trap 'echo; exit 0' INT
while :; do
    # After a stream the port stays taken for a moment, so opening it may need a few tries.
    ffmpeg -nostdin -loglevel quiet -y -listen 1 -f flv -i "rtmp://127.0.0.1:$port/live/test" -c copy build/receiving.flv || sleep 1
    [ -s build/receiving.flv ] || continue
    mv build/receiving.flv build/received.flv
    echo "Stream ended. Recording: build/received.flv"
done
