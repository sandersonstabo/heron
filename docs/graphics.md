# A window on Wayland

The [example application](../packages/wayland/example/main.heron) builds in the Heron checkout.

```sh
cd packages/wayland/example
heron build --profile=release main.heron lake
./lake
```

In a project of your own, [add the library](packages.md) first.

```sh
heron add github.com/sandersonstabo/heron wayland
```

The package targets x86-64 Linux with glibc 2.34 or newer, `libwayland-client.so.0`, `libwayland-cursor.so.0` and `libxkbcommon.so.0`. It was built on Ubuntu 24.04. Use a Wayland session with `wl_compositor` version 3 or newer, `wl_shm` and `xdg_wm_base`. The client uses the session's usual `WAYLAND_DISPLAY` and `XDG_RUNTIME_DIR`. The client asks for a compositor title bar when the protocol is available. Sway supplies one. [WSLg](https://github.com/microsoft/wslg/issues/1064) and [GNOME on Wayland](https://discourse.gnome.org/t/proper-way-to-render-window-decorations-on-wayland-for-non-gtk-apps/6734/5) expect clients to draw their own. Both examples therefore appear without a title bar or a close button there. Use the compositor’s window controls to move or resize the window. Press Escape to close either example.

## The event loop

Import `window` and `events` to use the window and its input events. You can change the drawing function without changing how the window runs. The [example](../packages/wayland/example/main.heron) drives it like this.

```heron
watch : Window → Task 𝟙 ✗ Text needs Wayland
  surface ⇒
    turn ← next surface
    ⇒ respond turn

respond : Turn → Task 𝟙 ✗ Text needs Wayland
  Input surface CloseRequested  ⇒ ⇒ close_window surface
  Input surface (Key (Stroke _ _ Pressed 0xff1b _))  ⇒ ⇒ close_window surface
  Input surface _               ⇒ ⇒ watch surface
  Paint frame view _            ⇒
    surface ← present frame (landscape view)
    ⇒ watch surface
```

`Window`, `Turn` and `Frame` are once-values. Each call to `next` hands back the window with an event, or offers a frame **in place of the window**. Present it or `skip frame` to get the window back. Closing consumes the window. A failed operation closes the session. Stopping a script wakes a blocked wait and its owner releases all the resources.

- `Configured view` reports logical width, height and integer scale. `resize w width height` changes the client's requested size. A compositor may supply a different size. A resize or scale change schedules a paint.
- `present frame pixels` expects four bytes per physical pixel in blue, green, red, unused order, top row first. The driver keeps up to two shared buffers and waits for the compositor to release a buffer before reusing it. No mapping escapes to the application.
- A static picture costs no further paints. Call `redraw w` after presenting for animation, or after input changes the scene. Requests coalesce. `FrameDone t` carries the compositor callback time in milliseconds, wrapping at 2³². The last time is also passed to `Paint`, initially `None`.
- [Input events](../packages/wayland/src/events.heron) use surface coordinates, Linux button and key codes, XKB key symbols and the compositor's keymap. `Key` distinguishes presses, releases, keys held on entry and timed repeats. The text field is the single character translated by XKB or the empty string. This does not implement an input method. The first seat supplies the pointer and keyboard.

To test the same loop without opening a connection, call `watch (replay [Ready (View 4 3 2) None, Received CloseRequested])`. Supply each desired paint explicitly. Presentation checks byte counts, and exhausting a trace during a wait fails. The [test client](../tests/native/wayland/client.heron) uses both an event trace and a separate compositor on a socket pair.

## Rebuild the package

The [native package](native.md) uses the dynamic glibc target. Heron's linker records the selected Wayland and XKB symbols. The system loader fills the addresses in the generated protocol tables, then protects those pages. Other programs keep their original startup and libraries.

After a change to the C sources, run this in the checkout. On Ubuntu 24.04 it uses GCC, binutils, `libc6-dev`, `libwayland-dev` and `libxkbcommon-dev`. To generate the protocol sources anew, install `libwayland-bin` and `wayland-protocols` and set `PROTOCOLS` to the directory that holds `stable` and `unstable`.

```sh
pnpm run objects wayland vulkan
npx vp test run --project tests tests/native/wayland.test.ts
```

Review the manifests and objects and commit them with the sources. Vulkan holds the same window objects, so the two are built together.

## Draw with Vulkan

Use the [offscreen example](native.md#draw-a-triangle-without-a-window) to write a PNG without a display. To put the same triangle in a window, start in the checkout. You need the system libraries above, `libvulkan.so.1` and a driver that supports Wayland presentation. To use Mesa's software driver, set `VK_DRIVER_FILES` to the path of the lavapipe JSON file.

```sh
cd packages/vulkan/example
heron build --profile=release window.heron window
./window
```

[Adding](packages.md) `vulkan` to a project also brings Wayland.

```sh
heron add github.com/sandersonstabo/heron vulkan
```

### Describe a frame with values

Keep the application model and draw commands in ordinary Heron values. A pure function can take the model and a `View` and produce a `List Command`. These are the types in [scene.heron](../packages/vulkan/src/scene.heron).

```heron
Colour  = RGB F64 F64 F64
Vertex  = Vertex F64 F64 Colour
Command = Clear Colour ⊎ Triangle Vertex Vertex Vertex
```

Use logical coordinates from the top left, with y increasing downwards. The viewport scales them to the buffer. Use colour components from 0.0 to 1.0. The initial background is opaque black. A clear replaces all earlier drawing. Later triangles cover earlier ones and interpolate the three vertex colours.

The [window program](../packages/vulkan/example/window.heron) uses `screen` and `scene` with `needs Graphics`. Its `Input` cases work like the software loop. Its paint case calls a pure function and submits the resulting batch.

```heron
  Paint frame view _, picture ⇒
    surface ← submit frame (picture view.width view.height)
    ⇒ watch surface picture
```

`next` consumes the window and returns a `Turn`. A paint gives the script one `Frame`. Use `submit frame batch`, `present frame commands` or `skip frame` to get the window back. One native call takes the entire encoded scene. The owner copies the inputs to a reusable buffer and records each visible batch in the same pass. It can reuse an undrawn image after a skip. A resize, scale change or stale swapchain can replace it. Device handles and mapped memory stay inside the renderer. Cancellation wakes a pending Wayland wait. If a driver call is in progress, the owner waits for it to return before releasing the resources.

Test the pure builder directly, then use `replay` with a list of signals to test the script. Replay consumes frames without drawing or opening a display. For a pixel comparison use `rendered width height commands` from `drawing` in the offscreen package. The [tests](../tests/native/vulkan.test.ts) also capture the window in a private Sway session.

### Write a shader

Run `./window fjord`, or `./triangle fjord dusk.png` with the offscreen program. Edit the [WGSL file](../packages/vulkan/example/fjord.wgsl) and build again. Heron reads it at compile time, checks the two stages and their inputs, and emits one SPIR-V 1.0 module. The program and its build need no external shader tools. The [reader](../packages/vulkan/src/shader.heron) is ordinary Heron in the package. Use a compiler built from this checkout with `pnpm build`.

Here is the input contract from [the example](../packages/vulkan/example/fjord.heron). The two strings choose the vertex and fragment entry points.

```heron
use shader

Tile  = Tile {bounds : F32^4, layer : 0‥4294967295}
Light = Light {viewport : F32^2, tide : F32, sun : F32^2, radius : F32, warmth : F32, boat : F32, palette : (F32^4)^4}
Maps  = Maps {grain : Texture}

wgsl : List Part → Shader Tile Light Maps ✗ Flaw
  parts ↦ compile "vs" "fs" shape shape shape parts

use wgsl "fjord.wgsl" as landscape
```

Each record's fields must match names, types and declaration order. Use `𝟙` for an absent input. The reader points to the offending field in the shader. The resulting `Shader V U T` requires those same Heron types at every call to `batch`.

| WGSL input | Heron field | Packing |
| --- | --- | --- |
| `f32`, `i32`, `u32` | `F32`, `-2147483648‥2147483647`, `0‥4294967295` | 4 bytes |
| `vec2<f32>`, `vec3<f32>`, `vec4<f32>` and integer vectors | Fixed arrays or tuples such as `F32^2` or `(F32 × F32)` | Consecutive vertex data. Uniform alignment of 8, 16 and 16 bytes respectively |
| `array<vec4<f32>, 4>` and other fixed arrays of numeric four-lane vectors | `(F32^4)^4` and the matching lengths and element types | Uniforms only, 16 bytes per element |
| `texture_2d<f32>` | `Texture width height pixels` | One level of tightly packed RGBA8, top row first |

The [WGSL subset](https://www.w3.org/TR/WGSL/) covers one input struct per entry. Vertex fields use numeric locations or the generated `vertex_index` and `instance_index` builtins. Omit builtins from the Heron record. The vertex result struct has a `vec4<f32>` position and optional locations. Integers between stages need `@interpolate(flat)`. The fragment takes this same struct and returns `@location(0) vec4<f32>` with premultiplied alpha. The reader flips clip-space y once for Vulkan. Fragment positions use pixels measured from the top left.

Use one optional uniform struct and any textures in group zero. Use distinct binding numbers in the [WebGPU default range](https://www.w3.org/TR/webgpu/#limits) from 0 to 999. The owner checks the selected device's limits. The encoder inserts [uniform padding](https://docs.vulkan.org/guide/latest/shader_memory_layout.html). Use `textureLoad(image, vec2<i32>(x, y), 0)` for a texel, with transparent black outside the image.

Define helpers before calling them. Use decimal numbers, hexadecimal integers, swizzles, constructors, constant indices, arithmetic, comparisons, bit operations, `let`, local `var`, assignments, `if`, `else`, `return` and counted loops such as `for (var i = 0; i < 4; i += 1)`. The [operators](../packages/vulkan/src/shader/operators.heron) include `dot`, `length`, `distance`, `normalize`, `mix`, `step`, `round`, `select`, `smoothstep`, `min`, `max`, `clamp` and common scalar math. Loops count up by one to any bound and can `break`. An index that changes is clamped to the last item. `bitcast`, `all` and `any` work as in WGSL. The subset leaves out matrices, storage, compute stages and other loops. Use vector rows for a matrix.

A `sampler` mixes neighbouring texels and repeats the edge. It needs no value from Heron, so the texture record lists only textures. Read through it with `textureSampleLevel(image, smooth, uv, 0.0)`.

To share functions between shaders, put them in a file of their own and place its text before the shader in the reader. A mistake in the shared text is reported at the start of the shader.

```heron
use "shapes.wgsl" as shapes

panel : List Part → Shader Row Frame 𝟙 ✗ Flaw
  parts ↦ compile "vs" "fs" shape shape shape (Raw shapes ∷ parts)
```

An entry point takes either one struct or plain parameters such as `@builtin(vertex_index) corner: u32`. One file can hold several entry points, and the reader picks two by name. After `enable dual_source_blending;` a fragment can return a struct with `@blend_src(0)` and `@blend_src(1)`. The second colour then weighs what is already there in each channel. Draw it with `Weighted` in the Metal package. Vulkan does this by itself when the device can.

Convert an `f32` to `i32` or `u32` with the [WGSL conversion rules](https://www.w3.org/TR/WGSL/#floating-point-conversion). Each lane is clamped before rounding toward zero. The signed limits are −2147483648 and 2147483520. The unsigned limits are 0 and 4294967040. Larger integers near the upper limits cannot be represented by an `f32`. For NaN the reader chooses zero.

[Signed remainder](https://docs.vulkan.org/spec/latest/appendices/spirvenv.html) uses the dividend’s sign. A zero integer divisor gives the dividend for division and zero for remainder, as does dividing the least signed integer by −1. The reader checks constant subscripts and refuses dynamic indices.

Use ascending or descending edges for [`smoothstep`](https://www.w3.org/TR/WGSL/#smoothstep-builtin). The reader reports equal literal edges, reversed literal `clamp` bounds and negative literal arguments to `sqrt` or the base of a constant `pow`. For values known only when drawing, equal edges give zero and `clamp` computes `min(max(x, low), high)`. Outside the WGSL domain of `sqrt` and `pow`, a negative argument to `sqrt` or a negative base is treated as zero. A zero exponent gives one.

Build a pure `Batch` with `batch landscape (Instances (tiles boat)) background setting maps`. The background is an RGBA tuple of four `F64` values. Each instance runs four vertices in a strip. For a triangle list use `Triangles vertices`. The [fjord](../packages/vulkan/example/fjord.heron) draws the sky, water and boat in one call. Use `open_canvas` for one sample per pixel, pass the batch to `submit frame` or take an offscreen picture with `captured width height batch`. Pipelines, descriptors, staging buffers and unchanged texture uploads are reused on the owner thread. Use `spirv landscape` to inspect the bytecode, whose entry points are named `vs` and `fs`.

### Draw several batches in order

Run `./window almanac`, or `./triangle almanac print.png` offscreen. The [triptych](../packages/vulkan/example/almanac.heron) draws a gold frame with triangles, three clipped views of the fjord sharing a texture, then the stars on top. It uses two shaders, five draws, one render pass and one submission.

Use `stack` to combine any number of batches. For example, a scrolling list can mix its background, visible rows and foreground.

```heron
use shader (Batch, Clip, scissor, stack)

page : ℤ × ℤ × Batch × List Batch × Batch → Batch
  width, height, background, rows, heading ↦ stack clear [
      background,
      scissor (Clip 0 48 width (height - 48)) (stack clear rows),
      heading]
      where clear = (0.0, 0.0, 0.0, 0.0)
```

Only the outer background clears the target, even for an empty list. Nested stacks preserve list order. `Clip x y width height` starts at the top left in **physical pixels** and excludes the right and bottom edges. Use `width_in_pixels view` and `height_in_pixels view` for the full extent. Nested scissors intersect each other and the target. Nonpositive sizes and empty intersections draw nothing. Clipping leaves the geometry and the clear unchanged.

Submit the result once with `submit frame picture`. The pure value contains no live GPU references. The [owner](../packages/vulkan/src/batches.c) waits for the previous draw before reusing its input storage. It keeps a pipeline for each distinct shader layout, code and topology across resizes with compatible formats and sample counts. Each draw gets its own uniform and vertex ranges and bindings. Equal textures share one table entry in a stack. The owner compares dimensions and RGBA bytes and uploads only missing images. It keeps images used in the current or previous completed frame and releases the rest. Closing the window frees the cache. Each standalone `captured` call opens and closes its own renderer.

### What loads where

These two packages select a dynamic glibc executable. Heron still links the executable itself. The window package links Wayland and XKB at startup. The [typed Vulkan entry point](native.md#use-a-driver-entry-point) loads on demand. Vulkan gets the actual [Wayland display and surface](https://docs.vulkan.org/refpages/latest/refpages/source/VkWaylandSurfaceCreateInfoKHR.html) in the same process. No helper or interprocess copy is needed for each frame. The installed loader and driver are outside the frozen package. A driver crash can affect the whole process. An application using a static musl package would need to rebuild it for glibc or put it in another process.

The renderer uses one graphics queue and four samples where available. The window needs a queue that also presents to Wayland and an RGBA8 or BGRA8 UNORM surface. It waits for the draw fence before presenting. This keeps one frame in flight and avoids a [semaphore lifetime problem](https://docs.vulkan.org/guide/latest/swapchain_semaphore_reuse.html) at shutdown.

### Rebuild and test the window renderer

`pnpm run objects vulkan` builds the objects of both renderers from the C sources in the checkout. It needs the development headers of Wayland, XKB and Vulkan. To run both sets of tests, install Sway, grim, ImageMagick, lavapipe, SPIR-V Tools and Naga CLI (`cargo install naga-cli --version 29.0.4 --locked`). The [shader tests](../tests/native/vulkan/shader.test.ts) use `spirv-val` for every shader and run the same source through `naga` when it is on `PATH`. They compare every output byte on lavapipe. With a C compiler and Vulkan headers, the [batch tests](../tests/native/vulkan/batches.test.ts) also count pipeline creations, render passes and texture transfers over a sequence of frames. Adjust the driver path if needed.

```sh
export HERON_VULKAN="$PWD/packages/vulkan" HERON_VULKAN_WINDOW="$PWD/packages/vulkan"
export VK_DRIVER_FILES=/usr/share/vulkan/icd.d/lvp_icd.json
npx vp test run --project tests tests/native/vulkan
```

## Draw with Metal on a Mac

The [Metal package](../packages/metal/src/gpu.heron) draws the same WGSL shaders on a Mac. Describe the work as a list of steps, then run it. Textures and shaders have numbers that you choose and stay on the GPU until you drop them.

```heron
steps = [
    texture 0 960 640 RGBA8,
    library 0 landscape,
    begin 0 (Some (0.0, 0.0, 0.0, 1.0)),
    paint 0 landscape Over (Area 0 0 960 640) (Instances tiles) light maps,
    read 0]
```

Steps take effect in order, so a `write` reaches the draws after it and no draw before it. `begin` opens a pass on a texture and clears it when given a colour. `paint` draws into an area with its rows and uniforms. `copy` moves pixels between two textures of one format, and `read` appends the pixels of a texture to the answer of `run`.

Compile the shader with `compile_everywhere` in place of `compile`. It makes the SPIR-V module and the Metal text from one checked source. `compile` leaves the Metal text out, which keeps programs for Vulkan alone smaller. A texture of the GPU is given as `Page 0 slot 0` with the number of the texture.

Build the [example](../packages/metal/example/main.heron) on any machine and run it on a Mac:

```sh
cd packages/metal/example
heron build --target=mac-arm64 main.heron shore
./shore dusk.png
```

Integer division, conversions and texture reads give the same bits as Vulkan. `sin`, `exp` and `pow` can differ in their last bits between GPUs. `pnpm run objects metal` builds the objects from the C sources and needs nothing from a Mac. The [Metal tests](../tests/native/metal.test.ts) draw on the GPU when they run on a Mac.

## Rounded rectangles, gradients and soft shadows

[Paint](../packages/paint/src/paint.heron) builds a pure `Batch`. Its `heron.packages` brings the shaders, fonts and Vulkan along. To try the [radio](../packages/paint/example/radio.heron) without a display, build the [poster](../packages/paint/example/poster.heron) in the checkout with a Vulkan driver installed.

```sh
cd packages/paint/example
heron build --profile=release poster.heron poster
./poster radio.png
./poster shore evening.png
```

In the same folder, run the drawing in a window. Press Escape to close.

```sh
heron build --profile=release listen.heron listen
./listen shore
```

In a project of your own, [add the library](packages.md) first.

```sh
heron add github.com/sandersonstabo/heron paint
```

Use physical pixels with the origin at the top left. The list is in paint order, back to front. This example clips the face half a pixel into a column and leaves its shadow intact.

```heron
use paint
use shader (Batch)

card : ℤ × ℤ → Batch
  width, height ↦ paint width height [
      shadow box 16.0 (Shadow (0.0, 5.0) 9.0 1.0 ink Outside),
      clipped clip (faded 0.9 (rounded box 16.0 fill (Border 1.5 paper)))]
      where box = Rect 20.0 20.0 160.0 100.0,
            clip = Rect 0.0 0.0 170.5 140.0,
            ink = OKLCH 0.2 0.02 230.0 0.45,
            paper = OKLCH 0.96 0.025 88.0 1.0,
            rose = OKLCH 0.68 0.17 27.0 1.0,
            fill = Linear (20.0, 20.0) (180.0, 120.0) (Stop 0.0 paper) (Stop 1.0 rose)
```

Pass `card width height` to `submit` or `captured`. The background is transparent. For a solid fill use `Solid colour`, and for no border use `Bare`. A border lies inside the outline. The corner radius stops at half the shorter side. Supply OKLCH lightness and alpha in [0, 1], nonnegative chroma and hue in degrees. A linear gradient projects onto the axis between its two points, then interpolates in OKLab and alpha between the two stops. Coincident stops give a hard edge. The [shader](../packages/paint/src/paint.wgsl) converts the result to premultiplied sRGB.

`Shadow offset sigma spread colour cast` grows or shrinks the silhouette by the spread, then blurs it. Sigma is the Gaussian standard deviation in pixels. Below 0.05 the edge is sharp. Use `Whole` under translucent panels or `Outside` to cut out the original shape. `clipped` intersects fractional rectangles. `faded` multiplies the command’s opacity. `placed (x, y) scale command` scales about the origin and then translates the shape, its clip, gradient and shadow.

`paint` draws every visible command in a single instanced draw. To mix shaders, use `compose width height [Shapes back, Embedded image, Shapes front, Shapes overlay]`. This draws the back, then the supplied batch, then the front and overlay together. Only adjacent shape lists merge. After removing invisible commands, a list of solid fills, borders and shadows uses 80 bytes per instance. If any visible command has a gradient the whole list uses 120 bytes per instance for the additional colour, axis and stops. Both layouts keep each coordinate and colour component at full `F32` precision. The radio uses one draw for 1,023 shapes. With `shore` the textured fjord goes first and the ledge and radio share a second draw.

The [paint tests](../tests/native/paint/paint.test.ts) run with `npx vp test run --project tests tests/native/paint` from the checkout. Set `HERON_VULKAN` and the driver as above for readback. Independent [numerical checks](../tests/native/paint/integrals.ts) calculate the rounded edge and inset border, a clipped grey ramp and the Gaussian mass of a rectangle and a disc. With `naga` on the path they compare every byte against a second compilation. For an independent CPU comparison set `HERON_AQUA` to a local Aqua checkout with its Cargo dependencies cached. The test builds a separate program offline using `aqua-gpu-ref`. It compares all four channels of every pixel. Small differences come from the shadow integral and rounding after each blend into the 8-bit target.

## Text in a frame

The `paint` package already includes [font support](fonts.md#try-it). In the folder of the examples, try the tuning dial with two faces from URW Base 35 on Ubuntu. The application supplies the files.

```sh
heron build --profile=release tuning.heron tuned
faces=/usr/share/fonts/opentype/urw-base35
./tuned "$faces/Z003-MediumItalic.otf" "$faces/NimbusSansNarrow-Bold.otf"
```

The [radio](../packages/paint/example/tuning.heron) puts frequencies behind the glass and tuning needle, then letters the controls. [`preview`](../packages/paint/src/proof.heron) opens the window, calls a drawing script for each frame, submits its batch and closes on Escape or a close request. `watch` accepts an existing window, including a recorded sequence from `replay`. For example, pass this script to `preview "Dial" [face data] dial`.

```heron
use fonts (Fonts, run)
use lettering
use paint
use shader (Batch)

dial : Printer × ℤ × ℤ → Task (Printer × Batch) ✗ Text needs Fonts
  printer, w, h ⇒
    panel = rounded (Rect 12.0 12.0 180.0 54.0) 8.0 (Solid (OKLCH 0.27 0.04 190.0 1.0)) Bare
    pen = Pen 28.0 47.0 (OKLCH 0.92 0.08 170.0 1.0) None
    ⇒ printed printer w h [Picture (Shapes [panel]), Write pen (run 0 24.0 "99.5 MHz")]
```

A `Pen` gives the horizontal start, baseline, colour and optional clip rectangle in physical pixels. `Write` shapes a run. For centring or line layout, call `(printer, shapes) ← measure printer runs` first and use `Typeset pen run shape.glyphs`. The printer remembers the last nonempty run list and its answer. `Picture` accepts both `Shapes` and `Embedded`. Consecutive glyphs on the same page share a draw across runs, colours and clip changes. The [shader](../packages/paint/src/stamps.wgsl) tints the mask and applies fractional clipping at draw time.

### Keep pages across frames

For a custom event loop, call `(frame, owner) ← begin_atlas frame` once on the first frame. For offscreen drawing, `(surface, owner) ← open_surface w h` starts an atlas. Open `printer ← open_printer owner 512 4 faces` for up to four 512 × 512 pages allocated on demand. Retain the returned once-value through successive calls to `printed`. Submit each returned batch to that owner in order with `submit` or `read_pixels` before building the next one. To skip a frame, decide before calling `printed`. Close the printer on window or surface failure and on normal exit. If the printer fails, it closes its book and the caller still has to release the frame or surface. [The event loop](../packages/paint/src/proof.heron) shows both paths.

The Vulkan owner keeps R8 images across resizes. Heron keeps tile coordinates keyed by face, size in 1/64 pixels, glyph and [quarter-pixel phase](fonts.md#make-an-unhinted-mask-in-heron). It requests new outlines in a batch and checks their bounds before computing coverage. Blank and fully clipped glyphs use no page space. Each changed page gets one copy with its dirty rectangles. An identical frame sends no mask bytes and records no image copy. Ordinary RGBA textures still use byte comparison.

A `Page` reference carries the owner, slot and generation. Every edit advances the generation, even an append. The owner checks the update and all references before recording the pass. A rejected batch leaves the previous generation usable. A new atlas invalidates the old references. Packing fills horizontal shelves, protects every page the current frame needs and recycles the least recently used other page. If the shelves fragment, the printer tries packing the visible glyphs together from scratch. A glyph wider or taller than a page needs a larger side. If the set still does not fit, increase the page size or count.

Run the [lettering tests](../tests/native/paint/letters.test.ts) with the Vulkan variables above and `HERON_FONTS` and `HARFBUZZ_SRC` from the [font tests](fonts.md). The [offscreen example in the tests](../tests/native/paint/letters.heron) uses the same printer with `open_surface`.

## Wrap and select text

Start in the [same folder](#text-in-a-frame). The [postcard](../packages/paint/example/postcard.heron) uses Amiri from the [HarfBuzz source release](fonts.md#rebuild-from-source) as the fallback for Arabic. Set `HARFBUZZ_SRC` to the extracted directory, or substitute your own Arabic font. Resize to reflow the text. Click to set a caret and drag to select.

```bash
heron build --profile=release postcard.heron postcard
faces=/usr/share/fonts/opentype/urw-base35
./postcard "$faces/P052-Roman.otf" "$HARFBUZZ_SRC/perf/fonts/Amiri-Regular.ttf" \
  "$faces/Z003-MediumItalic.otf" "$faces/NimbusSansNarrow-Bold.otf"
```

For your own text, import `paragraph` and `cursor`. Only [layout](../packages/paint/src/paragraph.heron) needs the font book. Retain the returned paragraph across frames with the same text, style, faces and column. Position, colour, clipping and selection can change without shaping again.

```heron
use fonts (Fonts, run)
use lettering (Printer, Item)
use paint (Colour)
use paragraph
use cursor

note : Printer × Text × F64 → Task (Printer × Paragraph) ✗ Text needs Fonts
  printer, text, width ⇒
    settings = (column width) {fallback = [1], align = Start, line_height = 32.0}
    ⇒ layout printer settings (run 0 22.0 text)

draw_note : Paragraph × Colour → List Item
  page, colour ↦ ink page 24.0 48.0 colour None

clicked : Paragraph × F64 × F64 → Cursor
  page, x, y ↦ hit page (x - 24.0) (y - 48.0)
```

Pass the items to `printed` in paint order. Coordinates are in physical pixels from the **top left** of the paragraph. `ink` takes its position and optional clip in the frame. Multiply Wayland pointer coordinates by `view.scale` before subtracting the paragraph position. [`interact`](../packages/paint/src/proof.heron) runs a `Viewer` with a pure event function. Return `Stay state` to remember a change or `Redraw state` to request a frame too. The drawing script receives the printer, current view and state and returns the printer, updated state and batch.

### Choose the lines

- `column width` uses `Start` and `WordOrGrapheme`. Break at the last fitting Unicode opportunity or inside an overlong word at a grapheme boundary. `Words` permits the word to overflow. `Graphemes` can break after any whole grapheme. `NoWrap` keeps only hard breaks. A single grapheme can exceed the column. A soft hyphen becomes `-` at a taken break.
- `Start` and `End` follow the base direction. `Left`, `Center` and `Right` are physical. `Justify` stretches spacing on soft lines and aligns the last line to the start. On every line, width ends at the last nonblank grapheme with a nonzero advance. Spaces and tabs after it hang past the text in the paragraph direction, even before a hard break or a zero-width character. You can still select them and place the cursor there. Nonbreaking spaces count toward the width.
- Set `line_height` and `tab_width` in pixels. Zero uses the fonts' vertical metrics for each line and tab stops every two em. Face indices refer to the list passed to `open_printer`. A missing glyph moves its whole cluster to the next face in `fallback`. When none covers it, the primary face supplies its missing glyph.
- The default direction detects the first strong character outside isolates in each paragraph. Set the run's `direction` to `Ltr` or `Rtl` for a fixed base. A line separator keeps the base. A paragraph separator or newline starts a new paragraph. Within a layout, only distinct runs go to HarfBuzz. Repeated text keeps separate cursor positions. Heron resolves [Unicode bidirectional levels](https://www.unicode.org/reports/tr9/tr9-52.html) before wrapping, reshapes the lines at their new edges and orders each line visually. HarfBuzz handles glyph substitution, positioning and mirroring.

### Move the cursor

`Line.start`, `Line.end` and `Slot` ranges are half-open UTF-8 byte offsets into the original text. A CRLF lies between lines. Each slot is one grapheme, with `before` and `after` giving its two x coordinates in reading order. A ligature's graphemes share its advance equally. Each span holds a shaped run. Its glyph cluster offsets are relative to `Span.start`.

`hit page x y` picks the nearest side of a grapheme on that line, clamping outside the text. At a soft break or a change of direction, one byte offset can have two screen positions. `caret page (Cursor byte Upstream)` follows the preceding grapheme and `Downstream` precedes the next. If only one side exists, either works. An offset inside a grapheme has no caret. Draw `selection page anchor.byte focus.byte` behind the text. A logical range can have several rectangles on one line.

Run `npx vp test run --project tests tests/native/paint` with the settings above. For the complete [Unicode 18](https://www.unicode.org/Public/18.0.0/ucd/) checks, point `HERON_UCD` to a directory containing `BidiTest.txt`, `BidiCharacterTest.txt`, `BidiBrackets.txt`, `PropertyValueAliases.txt` and `DerivedBidiClass.txt` (from `extracted/`). The [layout tests](../tests/native/paint/paragraph.test.ts) use the supplied fonts without a display. With `hb-shape` on the path they also check the glyphs, clusters, advances and offsets of the reshaped runs.

## A window on a Mac

The `appkit` library opens windows, reports input and uses the menus, the clipboard and the file panels of macOS. AppKit runs on the first thread while your script runs on another one. Nothing from a Mac is needed to build the program.

```sh
heron add github.com/sandersonstabo/heron appkit
```

`open ()` gives the `Desk` that takes orders and `listen ()` gives the `Ear` that hears events. They are separate, so a started script can wait in `hear` and post what it hears to a mailbox while another one draws. Give `give` a list of orders, which run together between two events. `ask` also gives the answers of `number` and `pasted`, in order.

Windows have a slot of your choice. Positions and sizes are in points from the top left, and `Sized` tells the scale of the screen. To draw with `metal`, paint a `BGRA8` texture, ask for the `number` of the window and end the steps with `present slot number`. Call `leave number` after closing the window.

Call `typing slot (Some near)` while a text field has the focus. `near` holds the text around the cursor, the selection in UTF-16 units and the place of the cursor, which input methods and the accent menu need. `Typed text replaced` then says how many units before the cursor the text replaces, and `Marked` shows what is being composed.

While the user drags an edge, the window waits up to 120 milliseconds for a picture of its new size. Report each one with `shown`. `beats slot True` sends a `Beat` before every refresh of the screen, and skips those you have not heard yet.

[The example](../packages/appkit/example/main.heron) fills a window and prints what happens in it.

## Letters as macOS draws them

The `coretext` library draws glyphs with Core Text, so they look like the letters in other Mac apps. `fonts` still places them: give its glyph numbers to `draw`.

```sh
heron add github.com/sandersonstabo/heron coretext
```

`open_pen` takes font files, `vary` adds variable instances of them, and `draw` gives a mask for each letter. `left` and `top` say where the mask lies from the place of the letter on the baseline, with `top` counting upwards. `quarter` moves a letter by quarters of a pixel. macOS makes light letters a little bolder than dark ones, so give the band of your ink from `band_of`, and fill the mask with the ink itself.

`find_font` gives the file and the name of an installed family, or of the font macOS would use for a letter that the family lacks. `system-ui` and `monospace` name the fonts of the system.
