#!/usr/bin/env bash
set -euo pipefail

[ $# = 2 ] && [ -n "${MUSL_SOURCE:-}" ] || { echo "usage: MUSL_SOURCE=FOLDER packages/libc.sh x86_64|aarch64 FOLDER, as docs/native.md describes" >&2; exit 1; }
processor=$1
own=$(cd "$(dirname "$0")/../src/native/portable" && pwd)
mkdir -p "$2/include/bits" "$2/work"
out=$(cd "$2" && pwd)
include=$out/include
work=$out/work
source "$own/flags.sh"

cp -r "$MUSL_SOURCE/include/." "$include/"
cp "$MUSL_SOURCE"/arch/generic/bits/*.h "$include/bits/"
cp "$MUSL_SOURCE/arch/$processor"/bits/*.h "$include/bits/"
cp "$MUSL_SOURCE"/arch/x86_64/bits/{stat,mman}.h "$MUSL_SOURCE"/arch/generic/bits/{fcntl,limits}.h "$include/bits/"
cp "$MUSL_SOURCE/arch/$processor"/{atomic_arch,reloc}.h "$MUSL_SOURCE"/arch/x86_64/{kstat,ksigaction}.h "$own"/*.h "$work/"
if [ "$processor" = aarch64 ]; then
  cp "$MUSL_SOURCE/arch/aarch64/fp_arch.h" "$work/"
  cp "$MUSL_SOURCE/arch/arm/bits/float.h" "$include/bits/"
fi
sed 's/TYPEDEF int blksize_t;//; s/TYPEDEF unsigned int nlink_t;//' "$MUSL_SOURCE/arch/$processor/bits/alltypes.h.in" "$MUSL_SOURCE/include/alltypes.h.in" |
  sed -f "$MUSL_SOURCE/tools/mkalltypes.sed" > "$include/bits/alltypes.h"
numbers=$MUSL_SOURCE/arch/x86_64/bits/syscall.h.in
{ cat "$numbers"; sed -n 's/__NR_/SYS_/p' "$numbers"; } > "$include/bits/syscall.h"
rm "$include/alltypes.h.in"
printf '#define VERSION "%s"\n' "$(cat "$MUSL_SOURCE/VERSION")" > "$work/version.h"

flags=($(portable_flags "$processor" "$include") -std=c99 -ffreestanding -fomit-frame-pointer -Os -w -D_XOPEN_SOURCE=700
  -I"$work" -I"$MUSL_SOURCE/arch/generic" -I"$MUSL_SOURCE/src/include" -I"$MUSL_SOURCE/src/internal" -I"$include")

compiled() {
  clang "${flags[@]}" -c "$1" -o "$work/$2.o" || touch "$work/failed"
}

queued() {
  while [ "$(jobs -rp | wc -l)" -ge "$(nproc)" ]; do wait -n; done
  compiled "$@" &
}

cd "$MUSL_SOURCE"
for file in src/*/*.c src/malloc/mallocng/*.c src/*/"$processor"/*.[csS]; do
  name=${file#src/}
  name=${name%.*}
  case "${name/\/$processor\//\/}" in
    aio/* | crypt/* | ipc/* | mq/* | ldso/dl_iterate_phdr | ldso/dlsym | ldso/tlsdesc | stdio/popen | stdio/pclose) continue ;;
    network/htonl | network/htons | network/ntohl | network/ntohs | network/inet_* | network/in6addr_*) ;;
    network/* | process/*) continue ;;
    env/__init_tls | env/__libc_start_main | thread/__set_thread_area | thread/__unmapself | thread/clone | thread/syscall_cp) continue ;;
    thread/pthread_cancel | thread/pthread_create | thread/pthread_join) continue ;;
  esac
  [[ "$name" == */"$processor"/* ]] || ! compgen -G "src/${name%/*}/$processor/${name##*/}.[csS]" > /dev/null || continue
  queued "$file" "${name//\//-}"
done
cd "$own"
queued call.S heron-call
queued start.c heron-start
queued threads.c heron-threads
queued system.c heron-system
queued main.c heron-main
wait
[ ! -e "$work/failed" ] || { echo "the C library did not compile" >&2; exit 1; }
rm -f "$out/libc.a"
cd "$work"
llvm-strip --strip-debug ./*.o
llvm-ar rcsD "$out/libc.a" ./*.o
rm -r "$work"
