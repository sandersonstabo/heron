# Calling C

A project opts in with `heron.native` next to its entry file. A binding supplies default answers to ordinary ports. Callers list the ports in `needs`, can supply test answers with `given` and see the failure type. No imported function is assumed pure. An application with no live native call keeps the freestanding startup.

## Try it

This example asks C for the byte count of a zero-terminated string. Put this in `main.heron`.

```heron
use std/language/c (c, NativeError)

port byte_count : Text → 0‥18446744073709551615 ✗ NativeError

binding = c⟦
  use letters
  byte_count = strlen
⟧

main : List Text ⇝¹ 𝟙 ✗ Text needs byte_count, print
  _ ⇒
    n ← "naïve" @ byte_count ▷ (✗ e ✗ e.message)
    ⇒ (decimal n ⧺ "\n") @ print
```

A binding starts with the name of a reviewed package. Give one port per line. Use `name` when the names match and `name = symbol` when they differ. The declaration must be in the same file. A mismatch points to the declaration and gives the expected type. The compiler rejects holes in a binding.

Here is the package owner's part. The declaration file `letters.api` selects one prototype from `string.h`.

```text
package letters
function strlen string -> u64
```

Build the package tool once from the Heron repository. Set `HERON` to the absolute path of that repository. Run the rest in a new folder with the two files above. This example uses the system C library on x86-64 Linux.

```sh
"$HERON/build/heron" build --profile=release "$HERON/src/native/freeze.heron" freeze
mkdir vendor
cp "$(cc -print-file-name=crt1.o)" vendor/
./freeze x86_64-linux-gnu vendor/runtime.hni runtime crt1.o -- cc > proposed
./freeze x86_64-linux-gnu vendor/letters.hni letters.api string.h -- cc >> proposed
```

Review `proposed`, the manifests, generated adapters and their inputs. After accepting the two packages, save the pins and build.

```sh
mv proposed heron.native
PATH= "$HERON/build/heron" build main.heron count
./count
```

The answer is 6. The application needs only the Heron compiler, source, pins, manifests and pinned objects to build. Keep the C source, headers and build inputs available to reviewers. A consumer with a reviewed package skips the package tool entirely.

## Freeze a package

```text
freeze TARGET PATH.hni runtime STARTUP.o [ARCHIVE ...] -- CC [OPTION ...]
freeze TARGET PATH.hni PLAN HEADER [--load SONAME] [OBJECT ...] -- CC [OPTION ...]
```

Object and archive names are relative to the manifest folder. Supply the header name as for a C include, using `-I` after the compiler when needed. The package tool runs the preprocessor and compiles one adapter with assertions about the C prototypes, fields, resource functions and callback types. It reads constants, sizes, alignments and offsets from an ELF section without running the target code. It writes the reviewable `.hni.c`, an object `.hni.o` and the manifest. For the system target it also reads the installed C library's symbol versions with `readelf`.

The printed `use` line pins the manifest with SHA-256. Keep paths relative to the project root. Use format `heron-abi 2` for the reply protocol that returns a ticket alongside a failed status. Regenerate packages made with an earlier tool. A manifest names the target and includes the digest of the preprocessed input, the declarations, facts, requested library and object hashes. `heron check` checks the pins, manifests and port types. A build that uses native calls checks the object bytes before linking them. All packages must agree on the target and include one runtime between them. Treat a native package as code running with the privileges of the application. Hashes detect changes. They cannot vouch for the provider or the code.

- `x86_64-linux-musl` produces a static executable. Use a matching musl C toolchain, `crt1.o` and `libc.a` in the runtime package. Supply relocatable objects or regular archives in the library packages. Rebuild all dependencies for that target.
- `x86_64-linux-gnu` produces an executable with the system ELF interpreter, versioned libc imports and eager relocations. Use the matching glibc startup object and relocatable inputs. Compile inputs that read data from libc, such as `stdout`, with `-fPIC`. The loader fills protected slots for the addresses. Add `--load libexample.so.1` to resolve the declared API from a shared object on first use. A missing library or symbol gives a port failure. The machine's loader chooses the installed implementation. The manifest pins the requested name. The installed driver remains a runtime dependency.

The ordinary build invokes neither the C toolchain nor the system linker. Both native targets let libc perform startup, TLS initialization and process shutdown. Heron uses pthreads for its workers there.

## Describe the boundary

Write declarations in dependency order, one per line. Each function takes its inputs in the listed order. Write `-> void` for no answer. Fixed widths are exact, including the last bit of a 64-bit unsigned value.

| Declaration | C interface | Heron value |
| --- | --- | --- |
| `i8 i16 i32 i64`, `u8 u16 u32 u64` | Signed or unsigned fixed-width integers | Corresponding range, including `Byte` and `ℤ64` |
| `f32 f64` | `float`, `double` | `F32`, `F64` |
| `string` | `const char *` terminated by zero | `Text` without an embedded zero |
| `text` | `const char *, size_t` in, `heron_text` out | `Text` with an explicit byte length |
| `bytes` | `const uint8_t *, size_t` in, `heron_bytes` out | `Array Byte` |
| `record Point x:i32 y:f64` | A typedef with the named scalar fields, passed by value | A product in declaration order |
| `constant LIMIT` | An integer expression in the header | `limit = c⟦` followed by `use demo` and `constant LIMIT` on separate lines, then `⟧` |

The generated adapter copies buffers. Inputs live for the call. Returned data must remain readable until the adapter has copied it. Text must be UTF-8. The header [heron.h](../src/native/heron.h) defines the length-bearing results. Put an explicit shim in front of variadic functions, complex pointer ownership, unions or other types the declaration language does not describe.

```text
package atlas
callback Visit i64 f32 u8 -> f64
resource Cursor cursor finish_scan -> void interrupt interrupt_scan
status begin_scan string -> new:Cursor
status scan use:Cursor Visit -> bytes
function mirrored text -> text
```

`function` returns its result directly. A `status` function returns an integer, zero for success, and writes a non-void result through a final output pointer. The shim can return `heron_error(code, message)` to preserve a more useful message. Opening, closing and independent calls report `NativeError {code, message}`. The release function takes the resource pointer, consumes it even on error and returns either void or an integer status.

```heron
use std/language/c (c, Handle, NativeError, Refused)

Cursor = Cursor

port begin : Text → Handle Cursor ✗ NativeError
port scan : Handle Cursor × (ℤ64 × F32 × Byte → F64) → Handle Cursor × Array Byte ✗ NativeError ⊎ Refused Cursor
port finish : Handle Cursor → 𝟙 ✗ NativeError

binding = c⟦
  use atlas
  begin = begin_scan
  scan
  finish = finish_scan
⟧
```

`new:Cursor` acquires a `cursor *`. A `use:Cursor` port returns its successor on success. On a C error, a refused callback or a failure to decode a result it raises `Refused live error`. Use `live` to try another call, roll back or close. Failure of the transport itself raises a plain `NativeError` and retires the handle. A private ticket identifies the resource and its generation.

For example, this caller keeps the cursor after a failed scan and returns the error alongside it. On success the second field holds the bytes.

```heron
Page = Content (Array Byte) ⊎ Problem NativeError

read_page : Handle Cursor × (ℤ64 × F32 × Byte → F64) ⇝¹ Handle Cursor × Page ✗ NativeError needs scan
  db, visit ⇒ ⇒ (db, visit) @ scan ▷ (
      next, data ↦ (next, Content data);
      ✗ Refused live e ↦ (live, Problem e))
```

A callback in the declaration above expands to a `Visit` function pointer and a `void *` context. The C signature of `Visit` takes the context first, then `int64_t, float, uint8_t`, and returns `double`. The adapter sends arguments to the waiting Heron script, runs a pure Heron function and returns the scalar answer to C. A foreign pthread may call it. The context is scoped to the call. Do not retain it. The adapter returns zero if the call was cancelled or the context has expired. One callback per call is supported. There is no asynchronous subscription contract.

See the complete [header](../tests/native/adapter.h), [declarations](../tests/native/adapter.api) and [Heron client](../tests/native/atlas.heron). C code still owns its own memory safety and native faults can terminate the process.

## Resource lifetime

A resource belongs to one pthread. Opening it, using it, running its release function and reporting errors all happen on that thread. A successful open transfers a new handle to the caller. A failed open releases any partially created value. A close consumes the handle even if release reports an error.

Each use consumes its input handle and returns a successor, including on a C error or a refused Heron callback. A wrapper must keep the resource valid on these paths. It must never free or replace the borrowed pointer. A callback refusal returns zero to C, refuses further callbacks for that call, and reports failure to Heron. A later call can use callbacks again.

The native reply starts with two little-endian 64-bit words for kind and ticket. Kind 0 carries the returned data. Kind 1 adds a signed 64-bit status followed by the error message. Kind 2 carries the callback context in the ticket word and the callback arguments after it. The ticket on a completed call is zero when there is no longer a resource to use. A previous ticket cannot be reused.

Stopping a script abandons its pending result. The owner releases the resource once the running call and its callbacks have returned. **The optional interrupt function runs on the cancelling thread with the runtime lock held.** It must return promptly. It must never wait for the owner or a callback, call back into Heron, or take a lock whose holder might be waiting for Heron. It may signal a cancellation flag or invoke a thread-safe, nonblocking interrupt API. A call that does not respond can delay shutdown.

## Static musl tests

The hosted tests use `crt1.o`, `libc.a` and the matching headers when a musl development sysroot is available. Debian-style installations under `/usr` are detected automatically. For an extracted installation, set `HERON_MUSL` to the directory containing `usr/include/x86_64-linux-musl` and `usr/lib/x86_64-linux-musl`. An explicitly selected sysroot must work.

```sh
HERON_MUSL="$MUSL" npx vp test run --project tests tests/native/host.test.ts
```
