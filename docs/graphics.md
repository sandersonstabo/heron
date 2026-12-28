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
