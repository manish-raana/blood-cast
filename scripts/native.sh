#!/bin/sh
# Builds the native library with the Blood engine inside it, and puts it where the app finds it.
set -eu
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
out=native/.build
mkdir -p "$out" app/lib build/lib
[ -f package.lock ] || blood pkg lock
blood build motion --release --emit staticlib --rt-prefix motion --emit-header "$out/motion.h" -o "$out/libmotion.new" >/dev/null
cmp -s "$out/motion.h" native/Sources/CBloodCast/include/motion.h || cp "$out/motion.h" native/Sources/CBloodCast/include/motion.h
# Swift's build tool doesn't notice when only this library changed.
if ! cmp -s "$out/libmotion.new" "$out/libmotion.a"; then
    cp "$out/libmotion.new" "$out/libmotion.a"
    touch native/Sources/BloodCastMedia/Shared.swift
fi
swift build -c release --product BloodCastMedia --package-path native 2>&1 | grep -E "error|warning:|Build" || true
cp native/.build/release/libBloodCastMedia.dylib app/lib/
cp native/.build/release/libBloodCastMedia.dylib build/lib/
