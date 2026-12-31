#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
flags=(--target=arm64-apple-macos11 -ffreestanding -fno-builtin -fno-stack-protector -fno-unwind-tables -fno-asynchronous-unwind-tables)

{
  printf '%s\n' '--- !tapi-tbd' 'tbd-version: 4' 'targets: [ arm64-macos ]' "install-name: '/usr/lib/libSystem.B.dylib'" 'exports:' '  - targets: [ arm64-macos ]' '    symbols:'
  sed -nE 's/^extern .*[ *]([A-Za-z_0-9]+)\(.*;$/      - _\1/p' shell.c
  printf '%s\n' '      - dyld_stub_binder' '...'
} > "$work/libSystem.tbd"
clang "${flags[@]}" -O2 -std=c11 -Wall -Wextra -Werror -c shell.c -o "$work/shell.o"
clang "${flags[@]}" -c entry.S -o "$work/entry.o"
ld64.lld -arch arm64 -platform_version macos 11.0 11.0 -syslibroot "$work" -fixup_chains -dead_strip -x -S -no_function_starts -no_data_in_code_info \
  -segprot __HERON r-x r-x -adhoc_codesign -o "$work/heron" "$work/entry.o" "$work/shell.o" "$work/libSystem.tbd"
base64 -w0 "$work/heron" > "${1:-shell.txt}"
