# Heron on little-endian AArch64 Linux

## 1. Where to split the compiler

Keep the language, Core terms, tagging, object layouts, liveness and ownership decisions. Put the boundary **before** `machine/code`. A `Code` already holds octets. Its `size` budgets 5 bytes for calls, 7 for addresses and 2 for short jumps. `settle` subtracts instruction lengths, rewrites labels and stack adjustments, and packs chunks with holes. `link` writes RIP-relative displacements, x86 padding and ELF machine 62. Translating the resulting bytes would involve reconstructing intent and flags.

The leak starts earlier. 28 files in `core` import `machine/encode`. In particular `lower` borrows x86 condition numbers for signed and unsigned tests. Give comparisons semantic names through evaluation, folding, unboxing and emission. `place` takes eight arguments in RDI, RSI, RDX, R8–11 and RBX, adds RBP and R12 to its pool and spills extra arguments at control offset 2048. `emit` uses RAX for results, RCX for shifts, RDX:RAX for products and division, RSP-relative slots, flags for overflow and carry for failure. `prefix`, `slide`, `radix`, `updates` and `search` also select machine sequences.

Two estimates from this tree, including tests and model, excluding generated objects. Percentages are planning budgets against today's x86 self-build and against direct selection on the **same** machine, not measurements across CPUs.

| Approach | Added lines | Compiler cost | Program cost |
|---|---:|---|---|
| Fork after Core, copy emitter and runtime | 23–31k | Keep x86 path, aim within 1%. One backend runs per build. | Direct selection baseline. Best freedom for ARM addressing and register allocation. Every runtime fix twice. |
| Share a small operation language and lower per target | 16–23k plus 6–10k edited | Budget 5–15% if materialising another tree. Fuse construction and lowering, require unchanged x86 output and timing before switching. | Budget 0–10% from constraints and scratch moves. Check spills and code size. Keep hot loops target-specific. |

**Recommend the second.** Use virtual roles for arguments, temporaries, heap base (R13), control (R14), bump pointer (R15), result, stack and failure. Give operations explicit widths, signedness, carry in/out, overflow edges, memory order, labels and named calls. For example, branch on unsigned less after subtraction means x86 below and ARM carry clear. Fold a block into each target's builder, retaining only labels, alignment and fixups. Avoid per-instruction architecture dispatch. Migrate a leaf at a time under byte equality. Leave the old builder available until the comparison passes.

## 2. Machine and runtime contracts

Start with X0–7 as arguments, X0 result, X9–15 scratch, X25–27 heap/control/cursor, X16–17 reserved for veneers, X18 untouched. Distinguish SP from ZR. Save LR on non-leaf paths, restore it before tail calls, align SP to 16 even in temporary frames. Use an explicit failure value across calls. Preserve tagged overflow slow paths, divide-by-zero checks and signed division semantics. ARM variable shifts mask the count. Fold large offsets into scratch addresses. Budget branch reach from the current PC. Expand distant conditional branches by inversion and a jump, then use veneers for distant calls. Recompute layout monotonically. Keep literal data unreachable and instructions four-byte aligned.

`runtime.heron` assembles roughly 7.3k lines of runtime modules, mostly machine fragments. Share `layout`, `ledger`, `cells`, `snapshot`, `retained`, scalar `numbers`, `words`, `arrays`, `utf8`, closure dispatch and scheduler transitions. Abstract bulk copy/fill, wide multiplication, flag consumers and indirect calls. Replace entry and crash sequences in `start`, `turns`, `cores`, `host` and `library`. Audit `search`, `ciphers` and `processor` separately.

| Crossing | Required ordering |
|---|---|
| `map∥` in `cores` | Publish initialized regions before launch. Replace locked `take_ticket` at next_at by an exclusive retry loop. Unique indices suffice for allocation. Publish results, used boundary and fault index with release. Acquire before choosing the first fault, bringing results or recycling regions. |
| `aside` | Pin closure and fault continuation before publishing work. Release after writing work_result, acquire before reading. Eventfd wakes the collector. Keep clone child-TID clear plus futex wait, or pthread join, for lifetime. A notification alone cannot justify unmapping. Preserve stopped-caller cleanup. |
| Shared state | Replace compare-exchange in `cells` and `snapshot` with acquire/release exclusives. Keep counts local under `emit.is_own`. Verify foreign regions stay pinned until join. Prelude Borrow, Return and Drain update one scheduler world, so FIFO needs no new atomics. In `native/jobs.c` replace ia32_pause. Relaxed ready is a hint under the mutex. |

Use explicit ready words and model interleavings including failed exclusive stores. Do not infer publication from success on x86. Stress on physical multicore ARM.

## 3. Operating system and native boundary

* `runtime/layout.request` and `system.syscall_with` use RAX and the Linux x86 argument order. Lower named calls to X8, X0–5, SVC 0 and signed X0. Audit direct calls in startup, workers, traps, prelude, `std/system` (file, pipe, process, terminal, clock, entropy, socket, TCP, UDP, Unix, signal), HTTP shutdown and `std/language/c`. Examples from Linux UAPI are write 1→64, exit_group 231→94, futex 202→98, clone 56→220 and rt_sigaction 13→134. Swap clone TLS and child-TID positions. Adapt open to openat, fork to clone, poll to ppoll and path operations to their at forms. Check structures, flags, signal sets and timeouts too. For example, runtime/system reserves 144 bytes for fstat and reads mode at 24 and size at 48. Replace that layout as a unit. Keep an explicit target-native raw escape.
* Read AT_PAGESZ at startup or getauxval when hosted. Remove 4096 rounding in start, ledger, cores, turns and file mapping offsets. Keep the negative errno test separate. Update the hardwired text offset and symbol sizes in `generate/linked` laws. Use congruent 64 KiB ELF loads in link, native/layout and exports/elf for 4, 16 and 64 KiB kernels. Keep the 1 MiB guard. Check frame growth before moving SP, touch each crossed page and revisit library.checked_stack and its 4096 margin. Current settle.Grow just subtracts.
* Replace start's restorer and signal flags, turns.crashed offsets 80/88/96/160/168 and `native/host.c` REG_RIP/RSP/R14 with ARM signal context and landing code. Size alternate stacks from the kernel minimum plus handler room, including helpers. Check guard faults, BRK PC, recovery and cancellation separately.
* Follow [AAPCS64](https://github.com/ARM-software/abi-aa/blob/main/aapcs64/aapcs64.rst) for adapters, callbacks and exports, including X19–29, low halves of V8–15, indirect results in X8, aggregates, FP control and stack arguments. Rebuild host, jobs, values and package objects for each libc. `native/object` checks machine 62. Replace x86 relocations in relocate, PLT/GOT and TLS in dynamic/image, loader names in freeze, export stubs and witness checks. Key archives and frozen dependencies by architecture and ABI. Reject mismatches before linking.
* Separate `machine/features` from architecture. Trace `main.host_cpu` through `std/system/processor` to the register report. Replace processor CPUID/XGETBV, vendor tuning and runtime guards with [Linux HWCAP](https://docs.kernel.org/arch/arm64/elf_hwcaps.html). Use scalar fallbacks for block operations first. Replace scalar, vector, packed and lanes selectors with AdvSIMD implementations in 128-bit pieces. Preserve lane order, masks, tails, NaN and rounding behaviour. Keep the `system_has` query in `std/crypto/processor` at run time. Pair `std/inner/processor` calls with separately gated AES/SHA implementations. Keep evaluator answers independent of build-host features. Check `generate/output` live builds and `runtime/processor.for_reload` against the same target. Synchronize instruction caches when publishing executable code.

## 4. Evidence and delivery

An independent field decoder must recover the requested instruction from its four bytes. Cross-check assembler operands, boundaries and reserved encodings. Then add ARM state and step semantics alongside `machine/model` (state, float, legacy, parallel, lanes) and `program`. Model PC, LR, SP/ZR, NZCV, exclusive success/failure and defined registers. Reuse byte memory and fuel bounds. Replace the x86 pushed return sentinel with LR. Run the same `core/emit` trials, `kernel/agreement`, `generate` differential programs and runtime ledger checks against both models, evaluator and hardware. Sampled laws and QEMU do not prove weak memory behaviour.

Start with `heron build --target=aarch64-linux app.heron app`. Default to host architecture and baseline features. Keep `--features=native` host-only. Thread architecture through main, tool/command, target, project, Build, runtime selection and reuse/record cache keys. Refuse foreign run, dev and compiled trials without a runner. LSP foreground starts /proc/self/exe as a worker. Keep that host-native and pass the project's target to background checks and native package resolution. Keep host law trials distinct from target output.

| Mergeable step | Approximate new lines | Gate and largest risk |
|---|---:|---|
| 1. Standalone integer, control, memory, synchronization and scalar FP encodings, fixed Hello ELF | 400–800 | LLVM agreement, signed ranges and SP/ZR. No compiler imports. |
| 2. Decoder execution, labels, static linker | 2–3k | Run linked leaf functions in the model. Check far calls and page congruence. |
| 3. Shared operations and placement, x86 first | 2–3k | Identical bootstrap, code corpus and paired clean build times. Avoid extra allocation. |
| 4. ARM scalar lowering and minimal static runtime | 4–5k | Cross-build pure programs. Diagnose unsupported ports. Check overflow and spills. |
| 5. Linux ports, faults and tasks | 3–4k | Run scripts and self-build on ARM. Verify signals and multiple page sizes. |
| 6. Parallel workers and optimized blocks, separately | 2–4k | Stress ownership and cancellation, then compare scalar and accelerated paths. |
| 7. Native ABI, packaging and distribution | 3–4k | Test musl, glibc, exports and LSP. Reject mixed frozen objects. |

Cross-build the first ARM compiler with the checked-in x86 bootstrap and embedded library. Rebuild twice on ARM and compare like-for-like. Require both profiles, native suites and real multicore runs on each host. Keep architecture-specific bootstraps, release hashes, attestations and installer selection. Update `tool/upgrade.asset`, `install.sh` and the check, release and verify workflows together. Never select a binary by feature string alone.

### Running slice 1

On x86-64, run `build/R run src/machine/arm64/hello.heron build/hello-arm64`, then `qemu-aarch64 build/hello-arm64` or run the file directly on ARM Linux. It writes the five bytes `Hello` and exits with status 0 on a complete write. The generator uses `std/format/elf.write` with explicit segments because `elf.executable` assumes 4 KiB. In `machine/arm64/instruction`, direct branch distances count instructions, ADR counts bytes, ADRP counts architectural 4 KiB pages, scaled offsets count elements and unscaled offsets count bytes.
