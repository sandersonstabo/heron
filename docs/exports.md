# Calling Heron from C

Write `labels.heron` with an ordinary function and a list of exports. The compiler uses the checked Heron types for both the machine code and the C header.

```heron
use std/language/c (c)

label : Text → Text ✗ Text
  "" ✗ "empty label"
  t  ↦ "#" ⧺ t

api = c⟦
  package labels
  export label
⟧
```

Run `heron build --library labels.heron out`. It writes `out/labels.h`, `out/labels.o` and `out/liblabels.so`. Omit the directory to write them here. Heron supplies its own object writer and linker. An export alone needs no `main`, C tools or `heron.native`. Use `--profile=release` for optimisation and `--features=x86-64` for a portable x86-64 build.

For example, save this caller as `client.c`.

```c
#include "labels.h"
#include <stdio.h>
#include <string.h>

int main(int argc, char **argv) {
    const char *name = argc > 1 ? argv[1] : "";
    labels_text out, error;
    int32_t status = labels_label(name, strlen(name), &out, &error);
    if (status != LABELS_OK && status != LABELS_FAILED) {
        fprintf(stderr, "call failed (%d)\n", status);
        return 2;
    }
    labels_text *answer = status == LABELS_OK ? &out : &error;
    if (answer->size) fwrite(answer->data, 1, answer->size, stdout);
    putchar('\n');
    labels_drop(answer);
    return status;
}
```

```sh
cc -std=c11 -Iout client.c out/labels.o -pthread -o client
./client Heron
./client ""
```

The calls print `#Heron` and `empty label`. To use the shared library, replace `out/labels.o` with `-Lout -llabels -Wl,-rpath,'$ORIGIN/out'`. The object also works in an archive made with `ar`. Both formats use the Linux x86-64 System V ABI. The object uses the host's libc and pthreads when needed. The shared library targets glibc.

## The boundary

Put a single `package` block in the entry module. Give it a lower-case C name. Each `export` names a pure, monomorphic function defined there. Scripts, ports, open types and once-values cannot cross this boundary. A script can call an imported [C binding](native.md) in a Heron application. A library cannot make that call. A future export with `needs` would have to name its host-supplied operations explicitly.

The C11 and C++ header gives each function C linkage, a signed 32-bit status and separate output pointers for its result and its optional typed refusal. The header uses the parameter name from the Heron rules where they agree on a plain name that is safe in C and C++. Otherwise it uses `arg1`, `arg2` and so on. A declared refusal keeps its slot even when the compiler proves that this implementation always succeeds. A refusal can carry one type. Wrap multiple alternatives in a single supported representation. The same layout applies to inputs, results and refusals with the following rules.

| Heron | C |
| --- | --- |
| Exact signed or unsigned 8, 16, 32 or 64-bit range | Corresponding `intN_t` or `uintN_t` |
| `ℤ mod 2^N` for those widths | `uintN_t` |
| `F32`, `F64` | `float`, `double` |
| Record with named numeric fields | Struct passed by value in declaration order, with size and field offsets checked by the header |
| `Text`, `Array Byte` | Input pointer to const data followed by `size_t`, result struct with `data` and `size` |
| `𝟙` | No argument or result slot |

Pass a tuple of inputs as consecutive arguments. Text is UTF-8. Both kinds of span count bytes, permit embedded zeros and need no terminator. Keep input memory readable and unchanged until the call returns. A null input pointer is valid only with length zero. Supply writable, aligned, disjoint result slots separate from the inputs. A call clears them before producing a result. Release any previous value before reusing a slot.

Only `LABELS_OK` fills `out`. Only `LABELS_FAILED` fills `error`. The caller owns a returned span and must release it once with the matching library's `labels_drop` or `labels_drop_bytes`, on any thread. These operations empty the slot. Copying a C struct copies its pointer without extending that lifetime. Release everything before unloading the library.

| Status | Meaning |
| --- | --- |
| `OK` (0) | The function returned a value |
| `FAILED` (1) | The function refused the input with its declared error |
| `INVALID` (2) | Missing slot, invalid span or invalid UTF-8 |
| `NOMEM` (3) | Allocation of a result, heap or thread storage failed |
| `STACK` (4) | Growing the private stack failed |
| `CPU` (5) | The CPU or OS lacks a required feature |
| `FAULT` (6) | A Heron runtime check failed, for example an index was outside an array |
| `RETIRED` (7) | Reserved for a callback whose registration has closed |

## Lifetime in the host

Calls from foreign threads, simultaneous calls and nested calls have independent state. An integer leaf can run directly in registers. Other calls use a checked private stack and heap. Each library creates its own pthread key on first use after checking CPU features. The outermost call on a thread reuses its storage. A nested call gets separate storage. If either area fills, the runtime can grow it and restart the pure computation from the original inputs. A refused allocation is a status. It needs no error allocation.

Thread exit releases the cache. Before `dlclose`, let workers finish and join them, then unload from the remaining caller. Unloading releases that thread's cache and the key. A single-threaded host can fork and continue to call either copy without an exec. Observe the usual restrictions on a child of a multithreaded process until exec.

The library keeps its runtime symbols local, preserves the host stack, callee-saved registers, direction flag, MXCSR and `errno`, and installs no signal handlers. Use valid C pointers and call from ordinary code. Signal-handler entry, unwinding or jumping out through an adapter, hardware faults in native code and a kernel OOM kill are outside the status contract.

## Compatibility

The declared package is the whole prefix. `package labels` exports `labels_label`. Choose `package labels_v2` if distinct versions must coexist. Different libraries in one process need distinct public names. Adding an entry is compatible with existing callers. Removing or renaming one, changing parameter order, width, record layout, result or refusal type, or changing ownership, status meanings or required host operations breaks the contract. Give such an interface a new prefix or rebuild all callers with its generated header.
