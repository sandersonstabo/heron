# Shape text and read outlines

Use the [font package](../packages/fonts/src/fonts.heron) with an ordered list of TrueType or OpenType files supplied by the application. One owner keeps the bytes, faces, HarfBuzz buffer and pen alive. The application gets ordinary Heron values back. No font, display, Vulkan loader or system font discovery is part of the package.

## Try it

Build the compiler with `pnpm build` and set `HERON` to the absolute path of the checkout. In an empty directory, fetch and review the [x86-64 Linux archive](https://github.com/sandersonstabo/heron/blob/28a74a0d30d1f57ac86355aefcc89bd39d636cb1/fonts-15.2.0-x86_64-linux-gnu.tar.xz). The [example](../packages/fonts/src/main.heron) prints runs and their outlines as JSON. Substitute your own font path.

```sh
git -C "$HERON" fetch origin native-packages
git -C "$HERON" show 28a74a0d30d1f57ac86355aefcc89bd39d636cb1:fonts-15.2.0-x86_64-linux-gnu.tar.xz > fonts.tar.xz
echo '3d6ca133e67d172cfa6fb716d30a55f801ef4c20a36fa66d79ca250e7679e5a6  fonts.tar.xz' | sha256sum -c -
tar -xJf fonts.tar.xz
PATH= "$HERON/build/heron" build --profile=release main.heron inspect
./inspect /usr/share/fonts/truetype/dejavu/DejaVuSans.ttf 'á' 'office' 'سلام'
```

To use it in a [graphics project](graphics.md), take `fonts.heron`, `outlines.heron` and the `vendor/fonts*` files. Keep the licence files alongside them. Add just the `use vendor/fonts.hni …` line to the project's `heron.native`. Use the same GNU runtime pin once. For a fresh project keep the entire archive and replace `main.heron`.

```heron
use fonts

measure : Book × Text ⇝¹ Book × F64 ✗ FontError needs Fonts
  book, text ⇒
    (book, results) ← shape_runs book [run 0 16.0 text]
    ! (book, results ▷ ([r] ↦ fold r.glyphs 0.0 (x, g ↦ x + g.advance); _ ↦ 0.0))
```

Call `width ← with_fonts [face data] text measure` where `data` came from `read_bytes`. For many frames, open the book once. `shape_runs` and `outlines` each pass a whole batch to the owner. Both return the next once-only `Book`. On refusal `FontError live why` also returns it for recovery. `Unavailable why` means no live handle remains. `with_fonts` closes the book on either normal return or refusal. When managing it explicitly use `open_fonts` and `close_fonts`.

## Coordinates and clusters

- `face data` selects face zero. Use `Face data index [Variation "wght" 630.0]` for a collection member or a variable instance. The order in this list sets the zero-based face numbers used in runs and requests.
- `run 0 16.0 text` sets 16 physical pixels per em. Scale is rounded to 1/64 px. The defaults guess script and direction with language `und`. For one script run, override them with e.g. `r {direction = Rtl, script = "Arab", language = "ar", features = ["-liga"]}`. Features follow HarfBuzz syntax. This call shapes one directional run at a time.
- Each result contains ascent, signed descent (usually negative), line gap and glyphs in drawing order. `cluster` is a UTF-8 byte offset within the input run. Several glyphs can share it and a ligature can cover several characters. `unsafe_break` indicates a boundary requiring reshaping on a line break. A missing glyph has id zero.
- Start at the baseline. Add `(g.x, g.y)` to place a glyph, then advance the pen by `(g.advance, g.rise)`. All four lengths are pixels, with positive y upwards. In a top-down image subtract the vertical coordinates.
- Request `Request 0 16.0 g.id` at the same scale. Each request yields a list of [path segments](../packages/fonts/src/outlines.heron) relative to that glyph origin. Quadratic and cubic control points precede the endpoint. Spaces can have empty paths. The points are unhinted and keep fractional precision.

For multi-line text, use [paragraph layout](graphics.md#wrap-and-select-text) to wrap, resolve direction, choose fallback faces and map between byte offsets and pixels.

## Size and limits

The [official HarfBuzz 15.2.0 release](https://github.com/harfbuzz/harfbuzz/releases/tag/15.2.0) supplies OpenType shaping and [glyph drawing](https://harfbuzz.github.io/harfbuzz-hb-font.html#hb-font-draw-glyph-or-fail). Both use the selected variations. Tests cover quadratic TrueType, cubic CFF and variable CFF2. The object has no dependency on FreeType, ICU, GLib, the subsetter, libstdc++ or a shared HarfBuzz. It contains the small set of math routines used from musl and uses the host's existing GNU libc and pthreads. A stand-alone example needs only `libc.so.6` at startup.

On x86-64 the release paint window was 463,144 bytes. Adding the native pin made it 947,976. Opening a file, shaping a run and counting its outlines brought it to 972,552, an increase of 509,408 bytes. Even an unused pin includes the object in a native program. Projects without the pin pay nothing.

The loader checks directory and table bounds, checksums, metrics and TrueType locations before giving the face to HarfBuzz. Some collections include the checksum adjustment in the head checksum. Both encodings are accepted in collections. A failed check, unknown axis or unreadable outline reports an error. This is no guarantee that every damaged glyph is detectable. HarfBuzz can ignore malformed optional tables. Supply outline fonts in sfnt or TTC form. Bitmap-only fonts, colour painting and AAT shaping are outside this package.

## Make an unhinted mask in Heron

Copy [raster.heron](../packages/fonts/src/raster.heron) and [curves.heron](../packages/fonts/src/curves.heron) into the project alongside `outlines.heron`. They are pure Heron. For synthetic paths just these three files suffice.

```heron
use raster (Mask, quarter, rasterise)
use outlines (Segment)

place : F64 × ℤ × List Segment → Mask ✗ Text
  origin, baseline, path ↦ m {left = x + m.left, top = baseline + m.top}
      where (x, phase) = quarter origin, m = rasterise (512, 512) phase path
```

Add the glyph offset to the pen before snapping. `quarter` gives the integer pixel and a horizontal phase in 0 through 3. The nearest quarter wins, with ties towards positive x. A carry changes the integer position. Keep fractional advances for the next glyph. Snap the vertical baseline to a whole pixel. Use the phase in the mask cache key. Tint when drawing.

`Mask left top width height alpha` uses top-down coordinates relative to that integer origin. `alpha` is one byte per pixel in row order, zero outside and 255 inside. Blank glyphs need no space. The first argument to `rasterise` is the available width and height in physical pixels. A larger mask, a malformed contour or a coordinate beyond the 26.6 font position range fails before allocating the pixel arrays.

The [plate example](../packages/fonts/src/plate.heron) sets type over the [software window](graphics.md). Set `FONT` to the absolute path of the unpacked font project. Start in a copy of the unpacked Wayland project with its original pins. Check that both projects have the same runtime pin.

```bash
cmp <(head -1 heron.native) <(head -1 "$FONT/heron.native")
cp "$FONT"/{fonts,outlines}.heron .
cp "$FONT"/vendor/{fonts*,harfbuzz-COPYING,musl-COPYRIGHT} vendor/
tail -1 "$FONT/heron.native" >> heron.native
cp "$HERON"/packages/fonts/src/{curves,raster,plate}.heron .
PATH= "$HERON/build/heron" build --profile=release plate.heron plate
./plate /usr/share/fonts/opentype/urw-base35/P052-Italic.otf /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
```

### Coverage and cost

For a quadratic, the deviation from the chord in each coordinate is at most a quarter of the absolute second difference. Subdividing into n equal intervals divides the bound by n². Cubics are bisected until both control points are close enough to the corresponding one-third and two-thirds positions on the chord. The resulting curve error bound is 1/512 px per coordinate.

For those straight segments the area calculation is analytic. A left-to-right scan changes winding by one at each edge. Only transitions into or out of zero contribute signed trapezoids. Consecutive pieces inside one pixel share an accumulator. A prefix sum across each row recovers the covered area, clamped and rounded once. Equal-winding overlaps stay solid. Opposite windings can make holes.

The active edges stay in horizontal order in an AVL tree. Each branch remembers the winding at both ends, the earliest end of a walk, the crossing between its two children and the earliest crossing below it. A crossing swaps just two neighbours. At starts and ends the sweep skips any unaffected subtree with unchanged incoming winding. A horizontal boundary changes the winding along its span. This also accounts for intersections with horizontal edges.

A leaf follows connected edges travelling in the same vertical direction. Long walks continue in groups of twice the bit length of the edge count. This keeps the search for the next crossing of two walks logarithmic even beside a long, nearly parallel path. All segments are processed. Storage is linear in edges and mask pixels. Apart from integrating the pieces at pixel boundaries and writing the mask, the work grows with edges and intersections up to logarithmic factors. A single contour can still have quadratically many crossings.

Run `npx vp test run --project tests tests/native/fonts/coverage.test.ts` without a font or display. The [reference](../tests/native/fonts/integrals.ts) integrates vertical slices independently. It splits at grid lines, endpoints and intersections. The curve checks integrate the original polynomials.

| 16 px DejaVu Sans | Median CPU per glyph | Instructions per glyph |
| --- | ---: | ---: |
| Previous sweep, phase zero | 19.42 µs | 219,408 |
| Heron release, phase zero | 18.24 µs | 176,599 |
| Heron release, cycling phases | 18.09 µs | 176,742 |
| FreeType 2.13.2 unhinted | 1.50 µs | 13,784 |

Seven runs of 320 passes over glyph IDs 3 through 97. The Heron program gets the 95 outlines once, then builds a fresh mask in a 512 × 512 allowance for each glyph, accumulating the length and middle byte of each mask. The process total includes opening the font and that first outline call. The FreeType program loads and renders each glyph with `ftbench -p -i 3-97 -f 6 -b a -c 320 -s 16 -t 15` and the same font. The earlier FreeType measurement was 2.49 µs with the same instruction count. CPU time varies under load. The gap matters on a cold cache.

A dense contour of 1,200 random points in a 60 × 60 box took 56.25 s of CPU before and 0.255 s after, with identical bytes. Grouping the same points into separate triangles took 40.60 s and 0.225 s. At 600, 1,200 and 2,400 points the contour now costs 0.47, 1.88 and 7.46 billion instructions. Each run used the release build of [coverage.heron](../tests/native/fonts/coverage.heron), including JSON. Restart Python's `random.Random(5007)` per size and draw both coordinates with `randrange(3840) / 64` at phase zero.

## Rebuild from source

In a new directory with Bash, Clang 18, binutils 2.42, glibc development files and GCC 13 on Ubuntu 24.04, run the following. The C++ translation unit uses pthread locks. The partial link keeps only reachable code and data, and localises the math and C++ symbols. Heron links the application.

```bash
src="$HERON/packages/fonts/src"
curl -fLO https://github.com/harfbuzz/harfbuzz/releases/download/15.2.0/harfbuzz-15.2.0.tar.xz
echo 'e2ec49090744383cdbe7df808c1cedaafba06a97be8dc4211fe546ba585f12cb  harfbuzz-15.2.0.tar.xz' | sha256sum -c -
tar -xf harfbuzz-15.2.0.tar.xz
hb="$PWD/harfbuzz-15.2.0"
curl -fLo musl-dev.deb https://archive.ubuntu.com/ubuntu/pool/universe/m/musl/musl-dev_1.2.4-2_amd64.deb
echo '4b451ecb6a0f8469883058cf22a807f3bd9cc16d115cc08b7efc35fe8eb44db2  musl-dev.deb' | sha256sum -c -
dpkg-deb -x musl-dev.deb sysroot
mkdir -p math project/vendor
(
  cd math
  ar x ../sysroot/usr/lib/x86_64-linux-musl/libc.a ceilf.lo cosf.lo floor.lo floorf.lo hypotf.lo \
    round.lo roundf.lo sinf.lo tanf.lo __cosdf.lo __rem_pio2f.lo __sindf.lo __tandf.lo \
    sqrtf.lo __rem_pio2_large.lo scalbn.lo
  ld -r *.lo -o math.o
)
build_core() {
  clang++ -std=c++17 -Oz -fPIC -fno-rtti -fno-exceptions -fno-unwind-tables \
    -fno-asynchronous-unwind-tables -ffunction-sections -fdata-sections -fvisibility=hidden \
    -DNDEBUG -DHAVE_PTHREAD -DHB_LEAN -DHB_NO_AAT -DHB_OPTIMIZE_SIZE_MORE -DHB_NO_SVG \
    -DHB_CONFIG_OVERRIDE_H='"features.hh"' -I"$src" -I"$hb/src" -c "$hb/src/harfbuzz.cc" "$@"
}
build_core -o core.o
for f in fonts tables; do
  clang -Wall -Wextra -Werror -std=c11 -O2 -fPIC -ffunction-sections -fdata-sections \
    -I"$HERON/src/native" -I"$hb/src" -I"$src" -c "$src/$f.c" -o "$f.o"
done
ld -r --gc-sections --force-group-allocation -T "$src/fonts.ld" \
  -u load_fonts -u stop_fonts -u close_fonts -u layout_runs -u draw_paths \
  fonts.o tables.o core.o math/math.o -o joined.o
objcopy --strip-unneeded -G load_fonts -G stop_fonts -G close_fonts -G layout_runs -G draw_paths \
  joined.o project/vendor/fonts.o
nm -u project/vendor/fonts.o
cp "$src/"{main,fonts,outlines}.heron project/
cp "$src/"{fonts.api,fonts.h,fonts.c,tables.h,tables.c,features.hh,fonts.ld} "$HERON/src/native/heron.h" project/vendor/
cp "$hb/COPYING" project/vendor/harfbuzz-COPYING
cp sysroot/usr/share/doc/musl-dev/copyright project/vendor/musl-COPYRIGHT
cp "$(cc -print-file-name=crt1.o)" /usr/share/common-licenses/LGPL-2.1 project/vendor/
cp /usr/share/doc/libc6-dev/copyright project/vendor/glibc-COPYRIGHT
"$HERON/build/heron" build --profile=release "$HERON/src/native/freeze.heron" freeze
(
  cd project
  ../freeze x86_64-linux-gnu vendor/runtime.hni runtime crt1.o -- cc > proposed
  ../freeze x86_64-linux-gnu vendor/fonts.hni vendor/fonts.api fonts.h fonts.o -- cc -Ivendor >> proposed
  cat proposed
)
```

Review the generated manifests and objects, check `nm -u` for only libc and `heron_error`, then move `project/proposed` to `project/heron.native`. Run [the tests](../tests/native/fonts/shape.test.ts) with an independent `hb-shape` on PATH. Set `HERON_FONTS` to the absolute project directory and `HARFBUZZ_SRC` to the extracted source directory. The source release supplies all font fixtures.

```sh
export HERON_FONTS="$PWD/project" HARFBUZZ_SRC="$hb"
(cd "$HERON" && npx vp test run --project tests tests/native/fonts)
```

To instrument the package and HarfBuzz together, use the same shell. The harness truncates files, mutates tables with and without recomputing checksums, exercises failed batches, then checks reuse and cancellation.

```bash
flags=(-fsanitize=address,undefined -fno-sanitize-recover=all -fno-omit-frame-pointer -gline-tables-only -O1)
build_core "${flags[@]}" -o san.o
clang -std=c11 -Wall -Wextra -Werror "${flags[@]}" -I"$HERON/src/native" -I"$src" -I"$hb/src" \
  "$src/"{fonts,tables}.c "$HERON/tests/native/fonts/damaged.c" san.o -lm -o damaged
ASAN_OPTIONS=detect_leaks=1 ./damaged \
  "$hb"/perf/fonts/{Amiri-Regular.ttf,Roboto-Regular.ttf,NotoSansDuployan-Regular.otf} \
  "$hb"/test/api/fonts/{Roboto-Variable.abc.ttf,AdobeVFPrototype.abc.otf} \
  "$hb"/test/subset/data/fonts/NotoSansDevanagari-Regular.ttf
```
