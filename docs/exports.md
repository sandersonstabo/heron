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

Run `heron build --library labels.heron out`. It writes `out/labels.h`, `out/labels.o` and `out/liblabels.so`. Omit the directory to write them here. Heron supplies its own object writer and linker. An export alone needs no `main`, C tools or `heron.native`. Use `--profile=release` for optimisation and `--features=x86-64` for a portable x86-64 build. The result is for Linux. On Windows or a Mac, add `--target=linux-x86-64`.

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

Put a single `package` block in the entry module. Give it a lower-case C name. Each `export name` names a pure, monomorphic function defined there. Scripts, ports, open types and once-values cannot cross this boundary. A script can call an imported [C binding](native.md) in a Heron application. A library cannot make that call. A future export with `needs` would have to name its host-supplied operations explicitly.

The C11 and C++ header gives each function C linkage, a signed 32-bit status and separate output pointers for its result and its optional typed refusal. The header uses the parameter name from the Heron rules where they agree on a plain name that is safe in C and C++. Otherwise it uses `arg1`, `arg2` and so on. A declared refusal keeps its slot even when the compiler proves that this implementation always succeeds. A refusal can carry one type. Wrap multiple alternatives in a single supported representation. The same layout applies to inputs, results and refusals with the following rules.

| Heron | C |
| --- | --- |
| Exact signed or unsigned 8, 16, 32 or 64-bit range | Corresponding `intN_t` or `uintN_t` |
| `ℤ mod 2^N` for those widths | `uintN_t` |
| `F32`, `F64` | `float`, `double` |
| Record with named numeric fields | Struct passed by value in declaration order, with size and field offsets checked by the header |
| `Text`, `Array Byte` | Input pointer to const data followed by `size_t`, result struct with `data` and `size` |
| `export type Document` | Borrow a `const labels_document *`, receive an owned `labels_document *` through a double pointer |
| `𝟙` | No argument or result slot |

Pass a tuple of inputs as consecutive arguments. Text is UTF-8. Both kinds of span count bytes, permit embedded zeros and need no terminator. Keep input memory readable and unchanged until the call returns. A null span pointer is valid only with length zero. Supply writable, aligned, disjoint result slots separate from the inputs. A call clears them before producing a result. Release any previous value before reusing a slot.

Only `LABELS_OK` fills `out`. Only `LABELS_FAILED` fills `error`. The caller owns a returned span and must release it once with the matching library's `labels_drop` or `labels_drop_bytes`, on any thread. These operations empty the slot. Copying a C struct copies its pointer without extending that lifetime. Release everything before unloading the library.

| Status | Meaning |
| --- | --- |
| `OK` (0) | The function returned a value |
| `FAILED` (1) | The function refused the input with its declared error |
| `INVALID` (2) | Missing slot, invalid span, invalid UTF-8, null or mismatched handle |
| `NOMEM` (3) | Allocation of a result, heap or thread storage failed |
| `STACK` (4) | Growing the private stack failed |
| `CPU` (5) | The CPU or OS lacks a required feature |
| `FAULT` (6) | A Heron runtime check failed, for example an index was outside an array |
| `RETIRED` (7) | Reserved for a callback whose registration has closed |

## Keeping a value between calls

Use `export type Document` to parse once and query many times. Give it a concrete data type defined in the entry module. Its fields can include text, arrays, trees and functions. A type with a once-value anywhere inside cannot be shared this way. A named numeric record also becomes opaque in this library when listed here.

For example, replace `labels.heron` with this module and run the same build command.

```heron
use std/language/c (c)
use std/data/array (array_of)
use std/text/text (lines)

Document = Document {rows : Array Text}

parse : Text → Document
  text ↦ Document (array_of (lines text))

line : Document × 0‥4294967295 → Text ✗ Text
  doc, n  ↦ item_at doc.rows n   when n < #doc.rows
  _, _    ✗ "no such line"

api = c⟦
  package labels
  export type Document
  export parse
  export line
⟧
```

The header leaves the representation private.

```c
typedef struct labels_document labels_document;
int32_t labels_parse(const char *text, size_t text_size, labels_document **out);
int32_t labels_line(const labels_document *arg1, uint32_t arg2, labels_text *out, labels_text *error);
void labels_drop_document(labels_document **owned);
```

Use this `client.c` with the same compile command.

```c
#include "labels.h"
#include <stdio.h>

int main(void) {
    const char input[] = "Harbour\nReeds\nHeron";
    labels_document *doc;
    int32_t status = labels_parse(input, sizeof input - 1, &doc);
    if (status != LABELS_OK) return status;
    for (uint32_t i = 0; i < 3; ++i) {
        labels_text line, error;
        status = labels_line(doc, i, &line, &error);
        if (status != LABELS_OK) {
            if (status == LABELS_FAILED) labels_drop(&error);
            break;
        }
        fwrite(line.data, 1, line.size, stdout);
        putchar('\n');
        labels_drop(&line);
    }
    labels_drop_document(&doc);
    return status;
}
```

A successful parse gives the caller one owning pointer. Each query borrows it until return. Several threads may query the same immutable value at once. After every borrower has returned, call `labels_drop_document(&doc)` once, on any thread. This clears the slot. Passing an already empty slot to the drop function does nothing. A copied pointer has the same lifetime as the original. Never drop through two aliases, race a drop with a borrow or pass a stale pointer. A null argument or a live handle of a different type or library gives `INVALID`.

A returned handle owns a snapshot of the reachable value in one host allocation. The copy preserves shared cells and includes the bytes of text and array slices, even when they came from the caller. It leaves the private heap with the thread. Queries read that snapshot directly. A call returning a derived handle, even as a refusal, makes an independent snapshot. It can outlive its inputs. A failed allocation leaves the result and error slots empty. A caller can keep using its original handles after a refusal or allocation failure. Release all handles before unloading the library.

## Lifetime in the host

Calls from foreign threads, simultaneous calls and nested calls have independent state. An integer leaf can run directly in registers. Other calls use a checked private stack and heap. Each library creates its own pthread key on first use after checking CPU features. The outermost call on a thread reuses its storage. A nested call gets separate storage. If either area fills, the runtime can grow it and restart the pure computation from the original inputs. A refused allocation is a status. It needs no error allocation.

A top-level constant that needs work at run time is computed on first use. The library keeps an immutable snapshot shared by all calls, including reentrant calls and calls on other threads. Two callers can race to compute the same value. The first complete snapshot wins and the other is freed. A fault or allocation failure publishes nothing for that constant, so the next call can retry. Already finished dependencies stay available.

Thread exit releases that thread’s private storage. Before `dlclose`, let workers finish and join them, then unload from the remaining caller. Unloading releases the remaining private storage, the key and the constant snapshots. A single-threaded host can fork and continue to call either copy without an exec. Observe the usual restrictions on a child of a multithreaded process until exec.

The library keeps its runtime symbols local, preserves the host stack, callee-saved registers, direction flag, MXCSR and `errno`, and installs no signal handlers. Use valid C pointers and call from ordinary code. Signal-handler entry, unwinding or jumping out through an adapter, hardware faults in native code and a kernel OOM kill are outside the status contract.

## Compatibility

The declared package is the whole prefix. `package labels` exports `labels_label`. Choose `package labels_v2` if distinct versions must coexist. Different libraries in one process need distinct public names. Changing the private representation of a handle preserves the ABI. Handles only belong to the library instance that returned them. Adding an entry is compatible with existing callers. Removing or renaming one, changing parameter order, width, record layout, result or refusal type, or changing ownership, status meanings or required host operations breaks the contract. Give such an interface a new prefix or rebuild all callers with its generated header.
