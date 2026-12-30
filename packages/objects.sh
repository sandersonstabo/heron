#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
gnu=x86_64-linux-gnu
musl=x86_64-linux-musl
driver=(../../src/native/heron.h ../../src/native/jobs.h ../../src/native/jobs.c ../../src/native/host.c ../../src/native/values.c)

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

recorded() {
  sha256sum "$@" > vendor/sources
}

unchanged() {
  [ -f vendor/sources ] && sha256sum --check --quiet --ignore-missing <(grep '  src/' vendor/sources) >/dev/null 2>&1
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
      -u load_fonts -u stop_fonts -u close_fonts -u layout_runs -u draw_paths fonts.o tables.o core.o math.o -o joined.o)
    objcopy --strip-unneeded -G load_fonts -G stop_fonts -G close_fonts -G layout_runs -G draw_paths "$work/joined.o" vendor/fonts.o
    cp "$HARFBUZZ/COPYING" vendor/harfbuzz-COPYING
  elif ! unchanged; then
    needed HARFBUZZ MUSL
  fi
  "$work/freeze" $gnu vendor/runtime.hni runtime crt1.o -- cc > "$work/pins"
  "$work/freeze" $gnu vendor/fonts.hni src/fonts.api fonts.h fonts.o -- cc -Isrc -I../../src/native >> "$work/pins"
  cp "$work/pins" fonts.native
  recorded "${driver[@]}" src/*.c src/*.h src/*.hh src/*.api src/*.ld
}

sqlite() {
  needed MUSL SQLITE
  local headers="$MUSL/usr/include/$musl"
  local flags=(-nostdinc -isystem "$headers" -isystem "$(gcc -print-file-name=include)" -I"$SQLITE" -I../../src/native -Isrc
    -fno-pic -fno-pie -fno-stack-protector -fno-asynchronous-unwind-tables)
  cp "$MUSL/usr/lib/$musl/crt1.o" "$MUSL/usr/lib/$musl/libc.a" vendor/
  gcc -O2 -fno-pie -nostdinc -isystem "$headers" -isystem "$(gcc -print-file-name=include)" -DSQLITE_OMIT_LOAD_EXTENSION \
    -Dmalloc=heron_sqlite_malloc -Dfree=heron_sqlite_free -c "$SQLITE/sqlite3.c" -o vendor/sqlite3.o
  gcc -std=c11 -O2 -Wall -Wextra -Werror "${flags[@]}" -c src/sqlite.c -o vendor/sqlite.o
  "$work/freeze" $musl vendor/runtime.hni runtime crt1.o libc.a -- gcc -nostdinc -isystem "$headers" > "$work/pins"
  "$work/freeze" $musl vendor/sqlite.hni src/sqlite.api sqlite.h sqlite.o sqlite3.o -- gcc "${flags[@]}" -include sqlite3.h >> "$work/pins"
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

names=("$@")
[ $# -gt 0 ] || names=(fonts sqlite wayland vulkan)
"${HERON_COMPILER:-$root/build/heron}" build --profile=release "$root/src/native/freeze.heron" "$work/freeze"
for name in "${names[@]}"; do
  case "$name" in
    fonts | sqlite | wayland | vulkan) (cd "$root/packages/$name" && "$name") ;;
    *) echo "a library with native objects is fonts, sqlite, wayland or vulkan, and \`$name\` is none of them" >&2; exit 1 ;;
  esac
done
