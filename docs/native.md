# Calling C

For the other direction, see [Calling Heron from C](exports.md).

A project opts in with a [library](packages.md) that holds native code, or with a reviewed `heron.native` next to its own entry file. In a library, that file stands beside `heron.packages`. Call it `drawing.native` when only `drawing.heron` needs it. A binding supplies default answers to ordinary ports. Callers list the ports in `needs`, can supply test answers with `given` and see the failure type. No imported function is assumed pure. An application with no live native call keeps the freestanding startup.

## Try it

This example asks C for the byte count of a zero-terminated string. Put this in `main.heron`.

```heron
use std/language/c (c, NativeError)

port byte_count : Text → 0‥18446744073709551615 ✗ NativeError

binding = c⟦
  use letters
  byte_count = strlen
⟧

main : List Text → Task 𝟙 ✗ Text needs byte_count, print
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

Build the package tool once from the Heron repository. Set `HERON` to the absolute path of that repository. Run the rest in a new folder with the two files above. This example uses the system C library on x86-64 Linux. To support Windows and Macs as well, see [C on every system](#c-on-every-system).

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
freeze TARGET PATH.hni PLAN HEADER [--load SONAME] [--link SONAME]... [OBJECT ...] -- CC [OPTION ...]
```

Object and archive names are relative to the manifest folder. Supply the header name as for a C include, using `-I` after the compiler when needed. The package tool runs the preprocessor and compiles one adapter with assertions about the C prototypes, fields, resource functions and callback types. It reads constants, sizes, alignments and offsets from an ELF section without running the target code. It writes the reviewable `.hni.c`, an object `.hni.o` and the manifest. For the system target it also reads the installed C library's symbol versions with `readelf`.

The printed `use` line pins the manifest with SHA-256. Keep paths relative to the project root. Use format `heron-abi 2` for the reply protocol that returns a ticket alongside a failed status. Regenerate packages made with an earlier tool. A manifest names the target and includes the digest of the preprocessed input, the declarations, facts, requested library and object hashes. `heron check` checks the pins, manifests and port types. A build that uses native calls checks the object bytes before linking them. A `heron.native` file can list manifests for several targets. A build takes those that suit its system and says which package has none. The packages it takes must agree on the target and include one runtime between them. Treat a native package as code running with the privileges of the application. Hashes detect changes. They cannot vouch for the provider or the code.

- `x86_64-linux-musl` produces a static executable. Use a matching musl C toolchain, `crt1.o` and `libc.a` in the runtime package. Supply relocatable objects or regular archives in the library packages. Rebuild all dependencies for that target.
- `x86_64-linux-gnu` produces an executable with the system ELF interpreter, versioned libc imports and eager relocations. Use the matching glibc startup object and relocatable inputs. Compile inputs that read data from libc, such as `stdout`, with `-fPIC`. The loader fills protected slots for the addresses. Add `--load libexample.so.1` to resolve the declared API from a shared object on first use. A missing library or symbol gives a port failure. The machine's loader chooses the installed implementation. The manifest pins the requested name. The installed driver remains a runtime dependency.

For a wrapper that uses a shared library directly, name it at freeze time with `--link`. For example, a wrapper around `hypot` can use `--link libm.so.6 wrapper.o`. The tool looks up the library with the chosen compiler and records the referenced public functions, data and default symbol versions. Repeat the option before the objects for more libraries. Use the installed library's soname, without a path. Compile the wrapper with `-fPIC`. Pointers in const tables such as the ones from `wayland-scanner` are relocated before the loader protects the tables.

A linked dependency goes into the executable's `DT_NEEDED` list. A missing library or version stops it before `main`. Use `--load` when the application should be able to answer a missing driver itself. Both choices require the system target. Neither stores a copy of a shared library in the program.

The ordinary build invokes neither the C toolchain nor the system linker. Both Linux targets let libc perform startup, TLS initialization and process shutdown. Heron uses pthreads for its workers there.

## C on every system

Two more targets hold C code that runs without the C library of the system.

| Target | Used for |
|---|---|
| `x86_64-heron` | `--target=windows-x86-64` |
| `aarch64-heron` | `--target=mac-arm64` |

Their objects are ELF files on every system, and Heron's own linker puts them into the `.exe` or the signed Mac program. Any machine can therefore build the program, with the same bytes. The C library is musl 1.2.5, built to ask Heron for files, memory, threads and time the way it would ask Linux. It behaves the same on both systems.

`packages/libc.sh` builds that library and its headers. It needs clang and LLVM 18 and the unpacked source of [musl 1.2.5](https://musl.libc.org/releases/musl-1.2.5.tar.gz), whose archive has the SHA-256 `a9a118bbe84d8764da0ea0d28b3ab3fae8477fc7e4085d90102b8596fc7c75e4`.

```sh
export MUSL_SOURCE=$PWD/musl-1.2.5
source "$HERON/src/native/portable/flags.sh"
for processor in x86_64 aarch64; do
  mkdir -p "vendor/$processor"
  "$HERON/packages/libc.sh" "$processor" "libc/$processor"
  cp "libc/$processor/libc.a" "vendor/$processor/"
  flags=($(portable_flags "$processor" "$PWD/libc/$processor/include"))
  ./freeze "$processor-heron" "vendor/$processor/runtime.hni" runtime libc.a -- clang "${flags[@]}" >> proposed
  ./freeze "$processor-heron" "vendor/$processor/letters.hni" letters.api string.h -- clang "${flags[@]}" >> proposed
done
```

Compile the objects of your package with the same `portable_flags`. `__heron__` is defined there. These rules differ from Linux:

- There is no `main`, no dynamic loader and so no `--load` or `--link`. Everything the package calls has to be in its objects, except functions of macOS, which it can [ask for by name](#call-a-library-of-macos). Calls to Windows libraries are not possible.
- C code runs on a stack of 2 MB with a guard below it. A thread made with `pthread_create` gets the same. Asking for a larger stack gives `EINVAL`.
- Thread-local variables work through emulated TLS. `pthread_cancel` answers `ENOSYS`.
- `long double` is the same as `double` on `aarch64-heron`.
- Paths reach C as Heron writes them, `/C:/Users/ada/notes.db` on Windows. The C library accepts `C:\Users\ada\notes.db` as well.
- The library leaves out sockets, name lookup, `fork`, `exec`, `system`, `popen`, asynchronous I/O and message queues. A package that calls one of them does not link, and the error names the function. Use Heron's ports for that work and pass the bytes to C. `sigaction` answers `ENOSYS`.

### Call a library of macOS

Include [system.h](../src/native/system.h) in a package for `aarch64-heron`. `heron_system` opens a library of the system and gives the address of one of its functions, or `NULL` when either is missing. Cast the address to the function's type. Keep it, as each call looks it up again. Nothing from a Mac is needed to build the package or the program.

```c
double (*now)(void) = (double (*)(void))heron_system(
    "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation", "CFAbsoluteTimeGetCurrent");
```

Apple's calling convention differs from the one the package is compiled for in two ways. Arguments that do not fit in registers are packed closely on the stack, so call only functions whose arguments fit in eight integer and eight floating-point registers. Variadic functions take the variable part on the stack. Cast `objc_msgSend` to the exact type of each method, as on any Mac. `char` is unsigned in the package and signed in Apple's headers.

AppKit works only on the first thread of a process. `heron_take_main(work, given)` hands it to the package, which usually runs an event loop there. It returns zero at once, and `EBUSY` if a package already has the thread. Only a program that links a package calling it starts its Heron code on another thread. `work` runs on a stack of 2 MB and can use the whole C library. If it returns, the thread stays idle until the program ends.

The system can call a function of the package on the thread that runs `work` and on threads the package made itself. Other threads, such as those of a dispatch queue, lack what the C library needs. Wait for their result in place of registering a callback.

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

read_page : Handle Cursor × (ℤ64 × F32 × Byte → F64) → Task (Handle Cursor × Page) ✗ NativeError needs scan
  db, visit ⇒ ⇒ (db, visit) @ scan ▷ (
      next, data ↦ (next, Content data);
      ✗ Refused live e ↦ (live, Problem e))
```

A callback in the declaration above expands to a `Visit` function pointer and a `void *` context. The C signature of `Visit` takes the context first, then `int64_t, float, uint8_t`, and returns `double`. The adapter sends arguments to the waiting Heron script, runs a pure Heron function and returns the scalar answer to C. A foreign pthread may call it. The context is scoped to the call. Do not retain it. The adapter returns zero if the call was cancelled or the context has expired. One callback per call is supported. There is no asynchronous subscription contract.

See the complete [header](../tests/native/adapter.h), [declarations](../tests/native/adapter.api) and [Heron client](../tests/native/atlas.heron). C code still owns its own memory safety and native faults can terminate the process.

For a graphical example that links shared libraries and uses a window as a once-value, see [A window on Wayland](graphics.md).

## Callbacks kept by C

The `panel` package below declares a status-returning callback and keeps it while a resource lives.

```text
package panel
callback Visit i64 -> i32 status
resource Hook hook unhook -> void
status install keep:Visit -> new:Hook
```

The header has `typedef int32_t (*Visit)(void *context, int64_t n, int32_t *out);`. The Heron port takes a pure function of type `ℤ64 → -2147483648‥2147483647 ✗ Text` and returns a once-only `Handle Hook`. An infallible function fits too. The existing scoped callback form keeps its lifetime and ABI.

Declare the port in the same file as the binding. A function passed to `install` can use immutable values from its enclosing scope.

```heron
use std/language/c (c, Handle, NativeError)

Hook = Hook

port install : (ℤ64 → -2147483648‥2147483647 ✗ Text) → Handle Hook ✗ NativeError
port unhook : Handle Hook → 𝟙 ✗ NativeError

events = c⟦
  use panel
  install
  unhook
⟧

listen_from : Byte → Task (Handle Hook) ✗ NativeError needs install
  offset ⇒ ⇒ (n ↦ (n + offset) mod 256) @ install
```

Use a runtime frozen with support for `keep:`. The [example declarations](../tests/native/kept.api), [C event source](../tests/native/kept.c) and [Heron client](../tests/native/kept.heron) show calls during installation, on other threads and after a refusal. Each kept callback takes scalar arguments and returns a scalar through a writable output slot. A null output slot returns `HERON_INVALID` (2). If a C API expects a different signature, adapt it in the reviewed package.

### Lifetime and races

The registration owns an immutable snapshot of the closure, including reachable text, arrays and shared captures. A closure cannot capture a once-value. The C adapter receives a function pointer and an opaque, nonzero context token. The pair can be copied. Each invocation independently acquires a reference under the registry lock, then runs Heron on the calling thread, with private stack and heap state and no registry lock held. Registration precedes the call to the installer, so the installer can invoke the callback immediately.

| Event | Contract |
| --- | --- |
| Closing the hook | At acceptance of close, admission stops under the same lock as entry. The owner calls the C unregister function once. Close waits for that operation to return. It never waits for admitted invocations. Closing by cancellation or a failed installation has the same lifetime rule. |
| Closing from inside a callback | The same rule applies. A pure Heron callback cannot consume its own registration or run a port. A C caller can cause a close while it holds a callback reference. That call keeps its captures and returns normally. The last admitted call releases the captures when the registration is retired. |
| Concurrent or mutually closing callbacks | Each close stops admission independently. Neither waits for the other callback. The C unregister operation must detach the event source without waiting for these invocations or holding a lock they need. The runtime holds no registry lock while invoking Heron or unregistering. An optional interrupt runs under the job lock and must never call back or wait. |
| Call arriving after close | A call through a still loaded trampoline with a retired token gets `RETIRED` (7) and a zero result. A token is never reused even if a descriptor or allocation address is reused. C must stop scheduling new calls on unregister. |
| Refusal or fault | A typed refusal returns `FAILED` (1). The callback ABI carries the status, so the refusal text stays private. A checked fault returns `FAULT` (6), refused storage `NOMEM` (3) or `STACK` (4). Output is zero on failure. Each call stands alone. The registration remains usable. C translates the status for its API and decides whether installation or the surrounding operation should fail. |
| User data | The runtime owns the token and captures. C must never dereference or free the token. C owns its `hook *` and any application user pointer. Unregister detaches the source and releases the owner's C reference. Before calling, copy the function and token under the source's lock and release the lock. If a worker also needs C data, give it its own reference. The final C user frees that data after the last use. |
| Unloading | The generated trampoline is linked into the Heron application. A library loaded with `--load` stays resident for its lifetime. Before unloading any module that owns callable code, stop the sources, unregister and join all calling threads. Calling a pointer to unloaded code is outside the ABI. It cannot return `RETIRED` because there is no entry left to check the token. |

A retained callback and the application share [run-time constants](exports.md#lifetime-in-the-host). A constant already computed by the application stays in its heap. If a callback finishes one first, the program keeps its immutable snapshot. Either way the value lives until program exit, independently of the registration that first needed it.

A callback can run on a foreign thread, concurrently or nested. Checked Heron faults stay inside the call. Invalid C pointers, signals raised by native code, foreign unwinding across the boundary and a kernel OOM kill are outside the contract. At exit the host interrupts outstanding pure `aside` calculations with a thread-directed SIGTRAP and returns each worker to its C stack. It joins the threads before restoring the previous signal handlers and running C exit handlers. Rebuild frozen runtime objects with the current host to get this behavior. Program shutdown unregisters and waits for active callbacks before tearing the runtime down.

## SQLite on a real file

In a new folder, [add the library](packages.md). It holds SQLite 3.50.4 with its FTS5 full-text search, the C library musl, the Heron runtime, the [driver](../packages/sqlite/src/sqlite.heron) and its reviewed native bindings for Linux, Windows and Macs. Linux uses musl 1.2.4, the other two musl 1.2.5.

```sh
heron add github.com/sandersonstabo/heron sqlite
```

Copy [the notes example](../packages/sqlite/example) into this folder or write the two files below. Commit `heron.packages` alongside them.

Put this table in `schema.sql`.

```sql
create table if not exists notes(id integer primary key, title text not null) strict;
```

Save this program in `main.heron`.

```heron
use sqlite
use std/database/sqlite (Plan, checked_query)
use "schema.sql" as schema

reader sqlite = checked_query schema

Note = Note {id : ℤ, title : Text}

insert : Text → Plan Note
  title ↦ sqlite⟦Note | insert into notes (title) values (⟨title⟩) returning id, title⟧

main : List Text → Task 𝟙 ✗ Text needs SQLite, print
  [path, title] ⇒
    rows ← with_database path title save ▷ (✗ Busy _ _ ✗ "database busy\n"; ✗ e ✗ explain e)
    ⇒ join (map rows (row ↦ decimal row.id ⧺ " " ⧺ row.title ⧺ "\n")) "" @ print
  _ ⇒ ✗ "give the database file and note title\n"

save : Db × Text → Task (Db × List Note) ✗ DbError ⊎ QueryError needs SQLite
  db, title ⇒
    db ← batch db schema
    ⇒ execute db (insert title)
```

```sh
heron build main.heron notes
./notes notes.db "buy milk"
```

`batch` executes trusted setup or transaction SQL with no bound values. Use [the checked reader](std.md#sqlite) and `execute` for data. A successful call gives back the connection and a list of typed rows. A command without `RETURNING` gives an empty list. Use `prepare` and `step` to read one row at a time. `More statement row` carries the next statement ticket. `Done db` has finished the statement. Use `finish statement` to take back the database early.

For an import, pass `execute_many` the rows and a function that makes a checked `Command` for one row. For example, if `save` inserts an expense, use the following in place of a recursive loop.

```heron
    db ← execute_many db rows (Expense id name shop cents ↦ save id name shop cents)
```

The commands run in order in a savepoint. The first failure undoes the import and returns the error. A successful import commits only if there is no enclosing transaction. If SQLite itself interrupts the entire transaction or the driver cannot undo the import, the driver closes the connection. An empty list leaves the connection alone. Use `execute` for a query that returns rows.

A connection keeps the 128 most recently used statements. It resets them, clears all bindings and binds the new values on each use. An evicted statement is finalized, and closing the connection finalizes the rest. `execute` prepares, reads and finishes on the worker in one call for a small result. It fetches more batches for larger results. `prepare`, `step` and `finish` still give control over individual rows.

The connection belongs to one worker, including finalization and close. The default busy timeout is zero. A lock conflict returns `Busy extended_code message`. Other SQLite errors give `Sqlite primary_code extended_code message`. A conversion error gives `Invalid message`. A failed query finishes its statement and returns `QueryError db error`. This includes syntax, constraint, busy and row conversion errors. The connection remains open. You can handle the error inside the task and use `db` again, including in a transaction if SQLite kept it open. An error opening or closing a connection, or a lost connection, gives a plain `DbError`.

`with_database` creates the file if needed. Use `with_existing_database path input body` for a file that must already exist. It opens without SQLite’s create flag and refuses the temporary names `""` and `":memory:"`. Both close the connection on success or an unhandled `QueryError`. For a longer session use `db_open` or `db_open_existing` and `db_close` directly. Stopping the task requests an interrupt. The owner waits for SQLite to return before releasing the statement and database.

### SQLite behind a web server

Open one shared connection and use it in every request. Put the table from above in `schema.sql` and this in `main.heron`.

```heron
use sqlite
use std/database/sqlite (Plan, checked_query)
use std/format/json (decode)
use std/protocol/http as http
use "schema.sql" as schema

reader sqlite = checked_query schema

Note  = Note {id : ℤ, title : Text}
Draft = Draft {title : Text}

all_notes : Plan Note = sqlite⟦Note | select id, title from notes order by id⟧

insert : Text → Plan Note
  title ↦ sqlite⟦Note | insert into notes (title) values (⟨title⟩) returning id, title⟧

main : List Text → Task 𝟙 ✗ Text needs SQLite, listen, http.Server
  [path] ⇒
    connection ← open_shared path ▷ (✗ e ✗ explain e)
    ← with_shared connection () prepared ▷ (✗ e ✗ explain e)
    ⇒ (http.serve "127.0.0.1" 8080 given http.respond = (r ↦ reply connection r)) ▷ (✗ e ✗ net_explained e)
  _ ⇒ ✗ "give the database file"

prepared : Db × 𝟙 → Task (Db × 𝟙) ✗ DbError ⊎ QueryError needs SQLite
  db, _ ⇒
    db ← batch db schema
    ! (db, ())

reply : SharedDb × http.Request → Task http.Response needs SQLite
  connection, request ⇒ ⇒ (request.method, request.path) ▷ (
      "GET", "/notes" ↦ rows connection 200 all_notes;
      "POST", "/notes" ↦ decode (text_of_bytes request.content ▷ (Some t ↦ t; None ↦ "")) shape ▷ (
      Draft title ↦ rows connection 201 (insert title);
      ✗ _ ↦ answer (http.text_response 400 "send {\"title\": \"...\"}\n"));
      _ ↦ answer http.not_found)

rows : SharedDb × ℤ × Plan Note → Task http.Response needs SQLite
  connection, status, plan ⇒
    ⇒ ask connection plan ▷ (
        notes ↦ http.typed_json_response status notes shape;
        ✗ e ↦ http.text_response 500 (explain e))
```

```sh
heron add github.com/sandersonstabo/heron sqlite
heron build main.heron notes
./notes notes.db &
curl -d '{"title":"buy milk"}' http://127.0.0.1:8080/notes
curl http://127.0.0.1:8080/notes
```

`ask` runs one plan. Scripts get the connection one at a time, in the order they asked, so the requests of one server never make each other fail with `Busy`. When another program is writing to the file, it waits up to five seconds before it fails with `Busy`. A failure goes to the script that asked, and the next one finds the connection usable.

Use `with_shared connection input body` for several statements with nobody in between, such as a transaction. The `body` is the same as for `with_database`. A transaction that it leaves open is rolled back. Inside `body` use the `Db` it gets. Asking `connection` there would wait for itself.

If a script is stopped or has a fault while it uses the connection, SQLite rolls back what it had not committed, and the next `ask` opens the file again. `open_shared_with path settings` runs the SQL in `settings`, such as pragmas, each time it opens the file. A temporary database such as `":memory:"` is gone then, and `ask` says so. The connection closes with the script that opened it. `close_shared connection` closes it earlier. If a script is using it at that moment, it closes as soon as that script is done with it.

For PostgreSQL, `open_database` and `pool` from `std/database/postgres` give a value that requests can share in the same way.

### Rebuild and test the package

After a change to the C sources, run this in the checkout. Set `MUSL` to a musl sysroot, `MUSL_SOURCE` to the [source of musl 1.2.5](#c-on-every-system) and `SQLITE` to the unpacked SQLite amalgamation directory containing `sqlite3.c` and `sqlite3.h`. Use absolute paths. The sysroot of the committed objects contains Ubuntu's `musl` and `musl-dev` 1.2.4-2 for amd64. The SQLite archive `sqlite-amalgamation-3500400.zip` had SHA-256 `1d3049dd0f830a025a53105fc79fd2ab9431aea99e137809d064d8ee8356b032`. The compiler was GCC 13.3.0 for Linux and Clang 18 for the other two targets. The object digests depend on the toolchain.

```sh
MUSL="$MUSL" MUSL_SOURCE="$MUSL_SOURCE" SQLITE="$SQLITE" pnpm run objects sqlite
npx vp test run --project tests tests/native/sqlite.test.ts tests/native/objects.test.ts
```

Review the manifest and objects and commit them with the sources. Retain the musl copyright notice when distributing them. The second test compares the C sources with the ones the objects were built from, and names the command to run when they differ.

`HAVE_USLEEP` lets a connection wait milliseconds for a lock instead of whole seconds. The two allocation flags apply only to the SQLite amalgamation. During a row read, the worker can reuse up to 32 freed blocks totaling at most 256 KiB per connection. This avoids repeatedly mapping temporary storage for `RETURNING` with musl. Other allocations use the system allocator. All retained blocks are freed at close.

## Use a driver entry point

Some drivers expose one public resolver that returns device-specific operations. A linked wrapper can receive that resolver as its first C argument.

```text
package drawing
resource Renderer renderer close_renderer -> void
status open_renderer through:vkGetInstanceProcAddr u32 u32 -> new:Renderer
```

Freeze with `--load libvulkan.so.1` and a wrapper object. The header includes the Vulkan declarations and gives `int open_renderer(PFN_vkGetInstanceProcAddr, uint32_t, uint32_t, renderer **)`. The generated adapter checks that type against the header, resolves the named entry on the first call that needs it and passes it directly to the wrapper. The Heron port takes a width and a height and returns a handle. A missing library or entry is a port failure.

When any operation uses `through:`, only the named entry points come from the shared library. The operations, release and interrupt functions belong to the linked package. Place `through:` first, before any `use:` receiver. With no `through:`, `--load` resolves the operations themselves.

## Draw a triangle without a window

The [program](../packages/vulkan/example/main.heron) passes a list of [draw commands](../packages/vulkan/src/scene.heron) to `rendered width height commands`. This [script](../packages/vulkan/src/drawing.heron) returns the device name and a packed array of RGBA bytes, top row first. It owns the renderer and closes it on success or refusal. The [Wayland example](graphics.md#draw-with-vulkan) uses the same scene. The [linked wrapper](../packages/vulkan/src/renderer.c) asks `vkGetInstanceProcAddr` for Vulkan operations. It creates a graphics queue, renders to an RGBA image, copies to host-visible memory and waits for the queue. The adapter copies those bytes before Heron closes the device. Heron encodes the PNG and checks the file write. Use `./triangle almanac print.png` to draw [several batches in order](graphics.md#draw-several-batches-in-order) with one call to `captured`.

The `drawing` module uses glibc 2.34 or newer on x86-64 Linux. Install the Vulkan loader and Mesa's lavapipe driver. Point `VK_DRIVER_FILES` at your installed driver manifest if its name differs. Run this in the checkout.

```sh
cd packages/vulkan/example
heron build --profile=release main.heron triangle
unset DISPLAY WAYLAND_DISPLAY
export VK_DRIVER_FILES=/usr/share/vulkan/icd.d/lvp_icd.json
./triangle triangle.png
```

The program prints the device name and writes a 768 by 640 PNG. Run `./triangle fjord dusk.png` for a [textured shader](graphics.md#write-a-shader) with a uniform block and three instances. The tested driver reports `llvmpipe`. Only libc appears in the executable's needed libraries. The package loads `libvulkan.so.1` on the first call. A missing driver, oversized image or failed file write ends with a message and a nonzero status.

### Rebuild and test the renderer

`pnpm run objects vulkan` builds the objects from the C sources in the checkout. It uses GCC and the Vulkan development headers. Heron compiles the shader when it builds the application. Review the manifests, adapters and objects and commit them with the sources. Run the tests with `VK_DRIVER_FILES` set as above. Install SPIR-V Tools and [Naga CLI](graphics.md#rebuild-and-test-the-window-renderer) for validation and independent pixel comparisons. The tests use ImageMagick to decode the PNG. They calculate coverage from the four [standard sample locations](https://docs.vulkan.org/spec/latest/chapters/primsrast.html#primsrast-multisampling) and interpolate colour at the pixel centre. Each RGB channel may differ by one after rounding. Empty background pixels and every alpha byte must match exactly. The tests also cover overlapping triangles, growing and reusing a vertex buffer, malformed commands and driver errors.

```sh
export HERON_VULKAN="$PWD/packages/vulkan"
npx vp test run --project tests tests/native/vulkan
```

## Resource lifetime

A resource belongs to one pthread. Opening it, using it, running its release function and reporting errors all happen on that thread. A successful open transfers a new handle to the caller. A failed open releases any partially created value. A close consumes the handle even if release reports an error.

For a short use the script can take a reply directly, before registering a wait on the event file. The owner and caller each spin briefly. If the owner has not started when the spin ends, they yield the CPU instead for the next few exchanges. If a yield takes long, other programs want the CPU too, so the next exchanges sleep on the event file at once. A longer call also uses the event file and lets other scripts run.

Each use consumes its input handle and returns a successor, including on a C error or a refused Heron callback. A wrapper must keep the resource valid on these paths. It must never free or replace the borrowed pointer. A callback refusal returns zero to C, refuses further callbacks for that call, and reports failure to Heron. A later call can use callbacks again.

The native reply starts with two little-endian 64-bit words for kind and ticket. Kind 0 carries the returned data. Kind 1 adds a signed 64-bit status followed by the error message. Kind 2 carries the callback context in the ticket word and the callback arguments after it. The ticket on a completed call is zero when there is no longer a resource to use. A previous ticket cannot be reused.

Stopping a script abandons its pending result. The owner releases the resource once the running call and its callbacks have returned. **The optional interrupt function runs on the cancelling thread with the runtime lock held.** It must return promptly. It must never wait for the owner or a callback, call back into Heron, or take a lock whose holder might be waiting for Heron. It may signal a cancellation flag or invoke a thread-safe, nonblocking interrupt API. A call that does not respond can delay shutdown.

## Static musl tests

The hosted tests use `crt1.o`, `libc.a` and the matching headers when a musl development sysroot is available. Debian-style installations under `/usr` are detected automatically. For an extracted installation, set `HERON_MUSL` to the directory containing `usr/include/x86_64-linux-musl` and `usr/lib/x86_64-linux-musl`. An explicitly selected sysroot must work.

```sh
HERON_MUSL="$MUSL" npx vp test run --project tests tests/native/host.test.ts
```
