#!/bin/sh
set -eu
cd "$(dirname "$0")"
bin="${ANDROID_NDK_HOME:?Set ANDROID_NDK_HOME to the NDK r28c directory}/toolchains/llvm/prebuilt/linux-x86_64/bin"
export CC_aarch64_linux_android="$bin/aarch64-linux-android24-clang"
export AR_aarch64_linux_android="$bin/llvm-ar"
export CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER="$CC_aarch64_linux_android"
cargo build --manifest-path rust/Cargo.toml --release --locked --target aarch64-linux-android
out=android/app/src/main/jniLibs/arm64-v8a
mkdir -p "$out"
cp rust/target/aarch64-linux-android/release/liblibrus_mobile_core.so "$out/"
node notices.mjs
