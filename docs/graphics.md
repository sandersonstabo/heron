# A window on Wayland

Set `HERON` to the absolute path of the Heron checkout and run `pnpm build` there. In an empty directory, fetch the [frozen window package](https://github.com/sandersonstabo/heron/blob/0551f1f368cec1e2d927dbb82bd215c0c9c234e9/wayland-x86_64-linux-gnu.tar.xz). It includes the [example](../packages/wayland/src/main.heron), [software drawing code](../packages/wayland/src/picture.heron), application modules, adapters, objects and pins. Review the contents before use.

```sh
git -C "$HERON" fetch origin native-packages
git -C "$HERON" show 0551f1f368cec1e2d927dbb82bd215c0c9c234e9:wayland-x86_64-linux-gnu.tar.xz > wayland.tar.xz
echo '893800d6583a5df408c7a823d4b70a315b37bc2477aca8d48054207694137fe6  wayland.tar.xz' | sha256sum -c -
tar -xJf wayland.tar.xz
"$HERON/build/heron" build --profile=release main.heron lake
./lake
```

The package targets x86-64 Linux with glibc 2.34 or newer, `libwayland-client.so.0`, `libwayland-cursor.so.0` and `libxkbcommon.so.0`. It was built on Ubuntu 24.04. Use a Wayland session with `wl_compositor` version 3 or newer, `wl_shm` and `xdg_wm_base`. The client uses the session's usual `WAYLAND_DISPLAY` and `XDG_RUNTIME_DIR`. The client asks for a compositor title bar when the protocol is available. Sway supplies one. [WSLg](https://github.com/microsoft/wslg/issues/1064) and [GNOME on Wayland](https://discourse.gnome.org/t/proper-way-to-render-window-decorations-on-wayland-for-non-gtk-apps/6734/5) expect clients to draw their own. Both examples therefore appear without a title bar or a close button there. Use the compositor’s window controls to move or resize the window. Press Escape to close either example.

## The event loop

Keep `events.heron`, `window.heron`, `heron.native` and `vendor` together. You can change the drawing function without changing how the window is run. The [example](../packages/wayland/src/main.heron) drives it like this.

```heron
watch : Window ⇝¹ 𝟙 ✗ Text needs Wayland
  surface ⇒
    turn ← next surface
    ⇒ respond turn

respond : Turn ⇝¹ 𝟙 ✗ Text needs Wayland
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

Use another empty directory. On Ubuntu 24.04 the build uses GCC, binutils, `libc6-dev`, `libwayland-dev`, `libwayland-bin`, `wayland-protocols` and `libxkbcommon-dev`. Set `PROTOCOLS` to the directory containing `stable` and `unstable` if the XML is installed elsewhere.

```sh
"$HERON/build/heron" build --profile=release "$HERON/src/native/freeze.heron" freeze
src="$HERON/packages/wayland/src"
mkdir vendor
cp "$src"/*.heron .
cp "$src"/*.c "$src"/*.api "$src"/*.h "$HERON/src/native/heron.h" vendor/
cp "$(cc -print-file-name=crt1.o)" vendor/
cp /usr/share/common-licenses/LGPL-2.1 vendor/
cp /usr/share/doc/libc6-dev/copyright vendor/glibc-COPYRIGHT
protocols=${PROTOCOLS:-/usr/share/wayland-protocols}
shell="$protocols/stable/xdg-shell/xdg-shell.xml"
decoration="$protocols/unstable/xdg-decoration/xdg-decoration-unstable-v1.xml"
wayland-scanner client-header "$shell" vendor/xdg-shell.h
wayland-scanner private-code "$shell" vendor/xdg-shell.c
wayland-scanner client-header "$decoration" vendor/decoration.h
wayland-scanner private-code "$decoration" vendor/decoration.c
for file in xdg-shell decoration display seat shm
do
  cc -std=c11 -Werror -Wall -fPIC -O2 -c "vendor/$file.c" -o "vendor/$file.o"
done
./freeze x86_64-linux-gnu vendor/runtime.hni runtime crt1.o -- cc > proposed
./freeze x86_64-linux-gnu vendor/window.hni vendor/window.api window.h \
  --link libwayland-client.so.0 --link libwayland-cursor.so.0 --link libxkbcommon.so.0 \
  xdg-shell.o decoration.o display.o seat.o shm.o -- cc -Ivendor >> proposed
```

Review the manifests, adapters and objects, then move `proposed` to `heron.native`. Run the socket and replay tests from the checkout with either package.

```sh
export HERON_WAYLAND="$PWD"
cd "$HERON"
npx vp test run --project tests tests/native/wayland.test.ts
```

## Draw with Vulkan

Use the [offscreen package](native.md#draw-a-triangle-without-a-window) to write a PNG without a display. To put the same triangle in a window, start from another empty folder in your Wayland session. You need the libraries above, `libvulkan.so.1` and a driver that supports Wayland presentation. Set `HERON` as above and fetch the [Vulkan window package](https://github.com/sandersonstabo/heron/blob/e3ab3308e68d5ba3b2175a05955ff1de6618134e/vulkan-window-x86_64-linux-gnu.tar.xz).

```sh
git -C "$HERON" fetch origin native-packages
git -C "$HERON" show e3ab3308e68d5ba3b2175a05955ff1de6618134e:vulkan-window-x86_64-linux-gnu.tar.xz > window.tar.xz
echo '7cb189f40ea21769d56b2db3142c950678c853c651d0cee166b23b97c84bf234  window.tar.xz' | sha256sum -c -
tar -xJf window.tar.xz
```

Review the files. Run this in the same directory. To use Mesa's software Vulkan driver, set `VK_DRIVER_FILES` to the path of your lavapipe JSON file.

```sh
PATH= "$HERON/build/heron" build --profile=release main.heron triangle
./triangle
```

### Describe a frame with values

Keep the application model and draw commands in ordinary Heron values. A pure function can take the model and a `View` and produce a `List Command`. These are the types in [scene.heron](../packages/vulkan/src/scene.heron).

```heron
Colour  = RGB F64 F64 F64
Vertex  = Vertex F64 F64 Colour
Command = Clear Colour ⊎ Triangle Vertex Vertex Vertex
```

Use logical coordinates from the top left, with y increasing downwards. The viewport scales them to the buffer. Use colour components from 0.0 to 1.0. The initial background is opaque black. A clear replaces all earlier drawing. Later triangles cover earlier ones and interpolate the three vertex colours.

The [window program](../packages/vulkan/src/window.heron) uses `screen` and `scene` with `needs Graphics`. Its `Input` cases work like the software loop. Its paint case builds and submits the whole list.

```heron
  Paint frame view _ ⇒
    surface ← present frame (example view.width view.height)
    ⇒ watch surface
```

`next` consumes the window and returns a `Turn`. A paint gives the script one `Frame`. Either `present frame commands` or `skip frame` returns the window. One native call takes the entire encoded scene. The owner copies the vertices to a reusable buffer and draws all triangles in one `vkCmdDraw`. It can reuse an undrawn image after a skip. A resize, scale change or stale swapchain can replace it. Device handles and mapped memory stay inside the renderer. Cancellation wakes a pending Wayland wait. If a driver call is in progress, the owner waits for it to return before releasing the resources.

Test the pure builder directly, then use `replay` with a list of signals to test the script. Replay consumes frames without drawing or opening a display. For a pixel comparison use `rendered width height commands` from `drawing` in the offscreen package. The [tests](../tests/native/vulkan.test.ts) also capture the window in a private Sway session.

### What loads where

These two packages select a dynamic glibc executable. Heron still links the executable itself. The window package links Wayland and XKB at startup. The [typed Vulkan entry point](native.md#use-a-driver-entry-point) loads on demand. Vulkan gets the actual [Wayland display and surface](https://docs.vulkan.org/refpages/latest/refpages/source/VkWaylandSurfaceCreateInfoKHR.html) in the same process. No helper or interprocess copy is needed for each frame. The installed loader and driver are outside the frozen package. A driver crash can affect the whole process. An application using a static musl package would need to rebuild it for glibc or put it in another process.

The renderer uses one graphics queue and four samples where available. The window needs a queue that also presents to Wayland and an RGBA8 or BGRA8 UNORM surface. It waits for the draw fence before presenting. This keeps one frame in flight and avoids a [semaphore lifetime problem](https://docs.vulkan.org/guide/latest/swapchain_semaphore_reuse.html) at shutdown.

### Rebuild and test the window renderer

Use the two packages above, either extracted or rebuilt. Set `WINDOW` to the absolute path of the software window package and `DRAWING` to the offscreen package. In an empty directory with development headers for all three libraries and Vulkan, run the following commands.

```sh
src="$HERON/packages/vulkan/src"
mkdir vendor
"$HERON/build/heron" build --profile=release "$HERON/src/native/freeze.heron" freeze
cp "$WINDOW/events.heron" "$src/screen.heron" "$src/scene.heron" .
cp "$src/window.heron" main.heron
for file in xdg-shell decoration display seat shm
do
  cp "$WINDOW/vendor/$file".* vendor/
done
for file in window.h heron.h crt1.o LGPL-2.1 glibc-COPYRIGHT
do
  cp "$WINDOW/vendor/$file" vendor/
done
for file in renderer.h renderer.c renderer.o driver.h vert.h frag.h triangle.vert triangle.frag
do
  cp "$DRAWING/vendor/$file" vendor/
done
cp "$src/swapchain.h" "$src/swapchain.c" "$src/swapchain.api" vendor/
cc -std=c11 -Wall -Wextra -Werror -O2 -fPIC -c vendor/swapchain.c -o vendor/swapchain.o
./freeze x86_64-linux-gnu vendor/runtime.hni runtime crt1.o -- cc > proposed
./freeze x86_64-linux-gnu vendor/swapchain.hni vendor/swapchain.api swapchain.h \
  --load libvulkan.so.1 --link libwayland-client.so.0 --link libwayland-cursor.so.0 --link libxkbcommon.so.0 \
  xdg-shell.o decoration.o display.o seat.o shm.o renderer.o swapchain.o -- cc -Ivendor >> proposed
```

Review the manifests, adapters and objects, then move `proposed` to `heron.native`. To run both sets of tests, install Sway, grim, ImageMagick and lavapipe. Adjust the driver path if needed.

```sh
export HERON_VULKAN="$DRAWING" HERON_VULKAN_WINDOW="$PWD"
export VK_DRIVER_FILES=/usr/share/vulkan/icd.d/lvp_icd.json
cd "$HERON"
npx vp test run --project tests tests/native/vulkan.test.ts
```
