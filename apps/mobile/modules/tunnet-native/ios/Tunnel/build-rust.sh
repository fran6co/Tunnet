#!/bin/sh
# Xcode build phase of the Packet Tunnel target: builds tunnet-mobile as a
# static library for the platform and architectures Xcode is building.
set -eu

export PATH="$HOME/.cargo/bin:$PATH"
repo_root="$(cd "$(dirname "$0")/../../../../../.." && pwd)"

if [ "$CONFIGURATION" = "Release" ]; then
  profile=release
  set -- --release
else
  profile=debug
  set --
fi

libs=""
for arch in $ARCHS; do
  case "$PLATFORM_NAME-$arch" in
    iphoneos-arm64) target=aarch64-apple-ios ;;
    iphonesimulator-arm64) target=aarch64-apple-ios-sim ;;
    iphonesimulator-x86_64) target=x86_64-apple-ios ;;
    *)
      echo "error: tunnet-mobile has no Rust target for $PLATFORM_NAME $arch" >&2
      exit 1
      ;;
  esac
  # Xcode exports the iOS SDK as SDKROOT, which host build scripts would then
  # link against. The cc crate locates the target SDK itself.
  (cd "$repo_root" && env -u SDKROOT cargo rustc --locked -p tunnet-mobile --lib \
    --crate-type staticlib --target "$target" "$@")
  libs="$libs $repo_root/target/$target/$profile/libtunnet_mobile.a"
done

# shellcheck disable=SC2086
lipo -create $libs -output "$BUILT_PRODUCTS_DIR/libtunnet_mobile.a"
