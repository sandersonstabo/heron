#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
gnu=x86_64-linux-gnu
musl=x86_64-linux-musl
source "$root/src/native/portable/flags.sh"
driver=(../../src/native/heron.h ../../src/native/jobs.h ../../src/native/jobs.c ../../src/native/host.c ../../src/native/values.c
  ../../src/native/system.h
  ../../src/native/portable/{call.S,flags.sh,host.c,main.c,pthread_arch.h,start.c,syscall_arch.h,system.c,threads.c})

needed() {
  local missing=0 name
  for name in "$@"; do
    [ -n "${!name:-}" ] || { echo "set $name, as docs/native.md describes" >&2; missing=1; }
  done
  [ "$missing" = 0 ]
}

compiled() {
  local folder=$1 name
  shift
  for name in "$@"; do
    cc -std=c11 -O2 -Wall -Werror -fPIC -Ivendor -Isrc -I../../src/native -c "$folder/$name.c" -o "vendor/$name.o"
  done
}

libc() {
  needed MUSL_SOURCE
  [ -d "$work/$1" ] || "$root/packages/libc.sh" "$1" "$work/$1"
  mkdir -p "vendor/$1"
  cp "$work/$1/libc.a" "vendor/$1/"
  portable=($(portable_flags "$1" "$work/$1/include"))
  "$work/freeze" "$1-heron" "vendor/$1/runtime.hni" runtime libc.a -- clang "${portable[@]}" >> "$work/pins"
}

recorded() {
  sha256sum "$@" > vendor/sources
}

unchanged() {
  [ -f vendor/sources ] && sha256sum --check --quiet --ignore-missing <(grep '  src/' vendor/sources) >/dev/null 2>&1
}

portable_fonts() {
  local processor=$1 place="$work/$1/fonts" name
  local kept=(load_fonts stop_fonts close_fonts vary_fonts layout_runs draw_paths)
  if [ -n "${HARFBUZZ:-}" ]; then
    mkdir -p "$place"
    clang++ -nostdinc -isystem /usr/include/c++/13 -isystem /usr/include/x86_64-linux-gnu/c++/13 "${portable[@]}" "-D__GLIBC_PREREQ(a,b)=0" \
      -std=c++17 -Oz -fno-rtti -fno-exceptions -ffunction-sections -fdata-sections -fvisibility=hidden -DNDEBUG -DHAVE_PTHREAD -DHB_LEAN \
      -DHB_NO_AAT -DHB_OPTIMIZE_SIZE_MORE -DHB_NO_SVG -DHB_CONFIG_OVERRIDE_H='"features.hh"' -Isrc -I"$HARFBUZZ/src" \
      -c "$HARFBUZZ/src/harfbuzz.cc" -o "$place/core.o"
    llvm-objcopy --remove-section=.group "$place/core.o"
    for name in fonts tables; do
      clang "${portable[@]}" -Wall -Wextra -Werror -std=c11 -O2 -ffunction-sections -fdata-sections \
        -I../../src/native -I"$HARFBUZZ/src" -Isrc -c "src/$name.c" -o "$place/$name.o"
    done
    ld.lld -r --gc-sections -T src/fonts.ld "${kept[@]/#/--undefined=}" "$place"/{fonts,tables,core}.o -o "$place/joined.o"
    llvm-objcopy --strip-unneeded "${kept[@]/#/--keep-global-symbol=}" "$place/joined.o" "vendor/$processor/fonts.o"
  fi
  "$work/freeze" "$processor-heron" "vendor/$processor/fonts.hni" src/fonts.api fonts.h fonts.o -- clang "${portable[@]}" -Isrc -I../../src/native >> "$work/pins"
}

fonts() {
  if [ -n "${HARFBUZZ:-}" ]; then
    needed MUSL
    (cd "$work" && ar x "$MUSL/usr/lib/$musl/libc.a" ceilf.lo cosf.lo floor.lo floorf.lo hypotf.lo round.lo roundf.lo \
      sinf.lo tanf.lo __cosdf.lo __rem_pio2f.lo __sindf.lo __tandf.lo sqrtf.lo __rem_pio2_large.lo scalbn.lo && ld -r ./*.lo -o math.o)
    clang++ -std=c++17 -Oz -fPIC -fno-rtti -fno-exceptions -fno-unwind-tables -fno-asynchronous-unwind-tables \
      -ffunction-sections -fdata-sections -fvisibility=hidden -DNDEBUG -DHAVE_PTHREAD -DHB_LEAN -DHB_NO_AAT \
      -DHB_OPTIMIZE_SIZE_MORE -DHB_NO_SVG -DHB_CONFIG_OVERRIDE_H='"features.hh"' -Isrc -I"$HARFBUZZ/src" \
      -c "$HARFBUZZ/src/harfbuzz.cc" -o "$work/core.o"
    for name in fonts tables; do
      clang -Wall -Wextra -Werror -std=c11 -O2 -fPIC -ffunction-sections -fdata-sections \
        -I../../src/native -I"$HARFBUZZ/src" -Isrc -c "src/$name.c" -o "$work/$name.o"
    done
    (cd "$work" && ld -r --gc-sections --force-group-allocation -T "$OLDPWD/src/fonts.ld" \
      -u load_fonts -u stop_fonts -u close_fonts -u vary_fonts -u layout_runs -u draw_paths fonts.o tables.o core.o math.o -o joined.o)
    objcopy --strip-unneeded -G load_fonts -G stop_fonts -G close_fonts -G vary_fonts -G layout_runs -G draw_paths "$work/joined.o" vendor/fonts.o
    cp "$HARFBUZZ/COPYING" vendor/harfbuzz-COPYING
  elif ! unchanged; then
    needed HARFBUZZ MUSL
  fi
  "$work/freeze" $gnu vendor/runtime.hni runtime crt1.o -- cc > "$work/pins"
  "$work/freeze" $gnu vendor/fonts.hni src/fonts.api fonts.h fonts.o -- cc -Isrc -I../../src/native >> "$work/pins"
  local processor
  for processor in x86_64 aarch64; do
    libc "$processor"
    portable_fonts "$processor"
  done
  cp "$work/pins" fonts.native
  recorded "${driver[@]}" src/*.c src/*.h src/*.hh src/*.api src/*.ld
}

sqlite() {
  needed MUSL SQLITE
  local headers="$MUSL/usr/include/$musl"
  local flags=(-nostdinc -isystem "$headers" -isystem "$(gcc -print-file-name=include)" -I"$SQLITE" -I../../src/native -Isrc
    -fno-pic -fno-pie -fno-stack-protector -fno-asynchronous-unwind-tables)
  cp "$MUSL/usr/lib/$musl/crt1.o" "$MUSL/usr/lib/$musl/libc.a" vendor/
  gcc -O2 -fno-pie -nostdinc -isystem "$headers" -isystem "$(gcc -print-file-name=include)" -DSQLITE_OMIT_LOAD_EXTENSION -DSQLITE_ENABLE_FTS5 -DHAVE_USLEEP=1 \
    -Dmalloc=heron_sqlite_malloc -Dfree=heron_sqlite_free -c "$SQLITE/sqlite3.c" -o vendor/sqlite3.o
  gcc -std=c11 -O2 -Wall -Wextra -Werror "${flags[@]}" -c src/sqlite.c -o vendor/sqlite.o
  "$work/freeze" $musl vendor/runtime.hni runtime crt1.o libc.a -- gcc -nostdinc -isystem "$headers" > "$work/pins"
  "$work/freeze" $musl vendor/sqlite.hni src/sqlite.api sqlite.h sqlite.o sqlite3.o -- gcc "${flags[@]}" -include sqlite3.h >> "$work/pins"
  local processor
  for processor in x86_64 aarch64; do
    libc "$processor"
    clang "${portable[@]}" -O2 -w -DSQLITE_OMIT_LOAD_EXTENSION -DSQLITE_ENABLE_FTS5 -DHAVE_USLEEP=1 -Dmalloc=heron_sqlite_malloc -Dfree=heron_sqlite_free \
      -c "$SQLITE/sqlite3.c" -o "vendor/$processor/sqlite3.o"
    clang "${portable[@]}" -std=c11 -O2 -Wall -Wextra -Werror -I"$SQLITE" -I../../src/native -Isrc -c src/sqlite.c -o "vendor/$processor/sqlite.o"
    llvm-strip --strip-debug "vendor/$processor"/sqlite*.o
    "$work/freeze" "$processor-heron" "vendor/$processor/sqlite.hni" src/sqlite.api sqlite.h sqlite.o sqlite3.o \
      -- clang "${portable[@]}" -I"$SQLITE" -I../../src/native -Isrc -include sqlite3.h >> "$work/pins"
  done
  cp "$work/pins" sqlite.native
  recorded "${driver[@]}" src/*.c src/*.h src/*.api
}

wayland() {
  if [ -n "${PROTOCOLS:-}" ]; then
    local shell="$PROTOCOLS/stable/xdg-shell/xdg-shell.xml"
    local decoration="$PROTOCOLS/unstable/xdg-decoration/xdg-decoration-unstable-v1.xml"
    wayland-scanner client-header "$shell" vendor/xdg-shell.h
    wayland-scanner private-code "$shell" vendor/xdg-shell.c
    wayland-scanner client-header "$decoration" vendor/decoration.h
    wayland-scanner private-code "$decoration" vendor/decoration.c
  fi
  compiled vendor xdg-shell decoration
  compiled src display seat shm
  "$work/freeze" $gnu vendor/runtime.hni runtime crt1.o -- cc > "$work/pins"
  "$work/freeze" $gnu vendor/window.hni src/window.api window.h \
    --link libwayland-client.so.0 --link libwayland-cursor.so.0 --link libxkbcommon.so.0 \
    xdg-shell.o decoration.o display.o seat.o shm.o -- cc -Ivendor -Isrc -I../../src/native >> "$work/pins"
  cp "$work/pins" window.native
  recorded "${driver[@]}" src/*.c src/*.h src/*.api vendor/{xdg-shell,decoration}.{c,h}
}

vulkan() {
  cp ../wayland/vendor/{xdg-shell,decoration,display,seat,shm}.o vendor/
  compiled src renderer pipeline batches pages
  cc -std=c11 -O2 -Wall -Werror -fPIC -Isrc -I../wayland/src -I../wayland/vendor -I../../src/native -c src/swapchain.c -o vendor/swapchain.o
  "$work/freeze" $gnu vendor/runtime.hni runtime crt1.o -- cc > "$work/pins"
  "$work/freeze" $gnu vendor/drawing.hni src/drawing.api renderer.h --load libvulkan.so.1 \
    renderer.o pipeline.o batches.o pages.o -- cc -Isrc -I../../src/native > "$work/drawing"
  "$work/freeze" $gnu vendor/swapchain.hni src/swapchain.api swapchain.h --load libvulkan.so.1 \
    --link libwayland-client.so.0 --link libwayland-cursor.so.0 --link libxkbcommon.so.0 \
    xdg-shell.o decoration.o display.o seat.o shm.o renderer.o pipeline.o batches.o pages.o swapchain.o \
    -- cc -Isrc -I../wayland/src -I../wayland/vendor -I../../src/native > "$work/swapchain"
  cat "$work/pins" "$work/drawing" > drawing.native
  cat "$work/pins" "$work/swapchain" > screen.native
  recorded "${driver[@]}" src/*.c src/*.h src/*.api ../wayland/src/*.c ../wayland/src/*.h ../wayland/vendor/{xdg-shell,decoration}.{c,h}
}

metal() {
  libc aarch64
  local name
  for name in objc metal; do
    clang "${portable[@]}" -std=gnu11 -O2 -Wall -Wextra -Werror -Isrc -I../../src/native -c "src/$name.c" -o "vendor/aarch64/$name.o"
  done
  "$work/freeze" aarch64-heron vendor/aarch64/metal.hni src/metal.api metal.h objc.o metal.o -- clang "${portable[@]}" -Isrc -I../../src/native >> "$work/pins"
  cp "$work/pins" gpu.native
  recorded "${driver[@]}" src/*.c src/*.h src/*.api
}

appkit() {
  libc aarch64
  local name place="$work/appkit" kept=(open_desk run_orders frame_shown close_desk open_ear wait_events wake_ear close_ear)
  mkdir -p "$place"
  clang "${portable[@]}" -std=gnu11 -O2 -Wall -Wextra -Werror -I../metal/src -I../../src/native -c ../metal/src/objc.c -o "$place/objc.o"
  for name in desk window typing services; do
    clang "${portable[@]}" -std=gnu11 -O2 -Wall -Wextra -Werror -Isrc -I../metal/src -I../../src/native -c "src/$name.c" -o "$place/$name.o"
  done
  ld.lld -r "$place"/*.o -o "$place/joined.o"
  llvm-objcopy --strip-unneeded "${kept[@]/#/--keep-global-symbol=}" "$place/joined.o" vendor/aarch64/appkit.o
  "$work/freeze" aarch64-heron vendor/aarch64/appkit.hni src/desk.api desk.h appkit.o -- clang "${portable[@]}" -Isrc -I../metal/src -I../../src/native >> "$work/pins"
  cp "$work/pins" desk.native
  recorded "${driver[@]}" src/*.c src/*.h src/*.api ../metal/src/objc.c ../metal/src/objc.h
}

coretext() {
  libc aarch64
  clang "${portable[@]}" -std=gnu11 -O2 -Wall -Wextra -Werror -Isrc -I../../src/native -c src/pen.c -o vendor/aarch64/pen.o
  "$work/freeze" aarch64-heron vendor/aarch64/pen.hni src/pen.api pen.h pen.o -- clang "${portable[@]}" -Isrc -I../../src/native >> "$work/pins"
  cp "$work/pins" pen.native
  recorded "${driver[@]}" src/*.c src/*.h src/*.api
}

names=("$@")
[ $# -gt 0 ] || names=(fonts sqlite wayland vulkan metal appkit coretext)
"${HERON_COMPILER:-$root/build/heron}" build --profile=release "$root/src/native/freeze.heron" "$work/freeze"
for name in "${names[@]}"; do
  rm -f "$work/pins"
  case "$name" in
    fonts | sqlite | wayland | vulkan | metal | appkit | coretext) (cd "$root/packages/$name" && "$name") ;;
    *) echo "a library with native objects is fonts, sqlite, wayland, vulkan, metal, appkit or coretext, and \`$name\` is none of them" >&2; exit 1 ;;
  esac
done
