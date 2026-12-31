#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
flags=(--target=x86_64-windows-msvc -ffreestanding -fno-stack-protector -mno-red-zone)

llvm-dlltool -m i386:x86-64 -d kernel32.def -l "$work/kernel32.lib"
clang "${flags[@]}" -O2 -std=c11 -Wall -Wextra -Werror -Wno-pragma-pack -mno-implicit-float -c shell.c -o "$work/shell.obj"
clang "${flags[@]}" -c entry.S -o "$work/entry.obj"
lld-link /nodefaultlib /entry:heron_entry /subsystem:console /fixed /base:0x300000 /brepro /opt:ref /opt:icf \
  /merge:.pdata=.rdata /merge:.xdata=.rdata "/out:$work/shell.exe" "$work/entry.obj" "$work/shell.obj" "$work/kernel32.lib"
size=$(llvm-readobj --file-headers "$work/shell.exe" | awk '/SizeOfImage/ { print $2 }')
[ "$size" -le 1052672 ] || { echo "the shell takes $size bytes in memory, and 1052672 is the most" >&2; exit 1; }
base64 -w0 "$work/shell.exe" > "${1:-shell.txt}"
