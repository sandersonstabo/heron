# Heron memory

Heron has no garbage collector that searches the heap, no `free`, and no lifetimes in types. A value is given back at the moment its last user is done with it, and the compiler writes the code for that. This is reference counting, and in the broad sense that is automatic memory management. What the design removes is the pause, the scan, the second copy of the heap, and most of the counting.

## Why counts are enough

Data is immutable and built strictly, so a finished value can only point at values that were finished before it. Data has no cycles, and a count that reaches zero is always right. The state of a started machine is the one exception, described under limits.

## The ledger

Every function is an account. Taking a value apart earns its cells, and building one spends them.

1. **Balance.** When a rule takes a value apart and nobody else holds it, its cells are used for what the rule builds. `map` over a list that nobody else holds writes the new list into the old one.
2. **Count.** Each cell carries one count. A value that is used once is handed on, without touching its count. Naming it twice adds one.
3. **Loan.** An argument that a function only looks at is lent to it. The caller keeps it, and the function does no counting. The compiler finds these arguments itself, over the whole program.
4. **Debt.** A value that dies goes on a list of debts. Each allocation pays one pending debt before it checks the free list, even when a cell of the right size is ready. A payment frees one ordinary cell or visits up to 64 items of a boxed array. Children that die wait for later payments.
5. **Core.** Each core has a heap of its own, so no count is ever atomic. What `map∥` computes on another core is moved to the caller's heap when all are done. A helper can get helpers of its own, and their results move to its heap in the same way.

For `aside` the scheduler keeps a reference to the calculation and its fault handler. A worker reads the captured graph without changing its counts and makes its own constants and allocations in a separate heap. Completion wakes the scheduler through a file descriptor. After joining, the scheduler moves the reachable result with the same copying and sharing rules as `map∥`, releases both references and unmaps the worker region. If the worker runs out of heap, it returns an empty result without allocating. The scheduler constructs the memory fault on its own heap, so a script waiting with `wait` can handle it. A stopped caller skips both the copy and fault construction. No worker or notification file is reserved at startup.

Constants and quoted text live in the program itself and are never counted. A constant that is only known when the program runs is kept in the heap from its first use until the program ends. Each core looks at the constants of the first core, and computes one that is not there yet for itself. [Exported functions](exports.md#lifetime-in-the-host) and [retained callbacks](native.md#callbacks-kept-by-c) keep a completed constant across calls even though the call’s own heap is temporary.

A text and an array of small items are a short cell that points into a buffer. A part of one is another short cell on the same buffer, so taking a part never copies, and the buffer stays for as long as any part of it is used. `⧺` writes into the free end of the buffer if nobody else has, and otherwise into a new one twice as large.

A mapped file (`std/system/file`) is such a buffer too. Its bytes stay in the file until they are looked at, and the mapping ends when its last user is done. A change in place reaches only the program's own copy of a page. Another program that shortens the file stops this one with `[FILE_SHRANK]` when it looks at a byte that is gone, and one that writes to the file may change what is seen.

A cell has a header of 8 bytes: a count of 32 bits, and a kind and number of fields. A number, a character, `()` and a tag without fields take no cell at all. The list of debts is threaded through the counts of the dead cells, so it takes no memory.

## Bounds

With ordinary cells of one size the heap never holds more cells than were reachable at its largest moment. If some cell is dead, acyclicity gives a dead cell that no dead cell points at. Its count is zero. Paying that debt gives the allocation a cell of the right size.

A boxed array of n items takes one payment plus one per full group of 64 items to release. Filling or copying its slots gives the ledger at least that many chances to pay, including the allocation itself. A request for a single cell can never have to walk an entire list or array.

Heron has a free list for each size up to 40 words and four for every doubling above that. Freeing a different size can leave the allocator needing fresh memory. The bound on the number of payments does not give the same bound in bytes. In the tests, 100 rounds that each build and map a list of 100,000 items stay under 16 MB.

A program may use half of the computer's memory, and at most 16 GB. After that it stops with `[MEMORY_EXHAUSTED]`. A block of a megabyte or more is given back to the system when it is freed. Smaller cells are kept for the next allocation.

## Building data front to back

A call of itself whose result only becomes the last field of new data is compiled as a loop that fills the field in later. `map` therefore uses constant stack without reversing its result. Nothing can read, share or send the unfinished value, so finished data still has no cycles.

## What it cost and gave

| Program | Copying collector, before | Ledger |
|---|---|---|
| Checking the compiler | 0.25 s, 379 MB | 0.16 s, 31 MB |
| Building the compiler | 560 MB | 0.43 s, 129 MB |
| 3 million turns of a script | | 264 KB |
| A program that mostly makes garbage | 290 ms | 520 to 570 ms |

The compiler grew between the two columns, so the first two rows are not a pure comparison. The last row is the honest price: throwing memory away in bulk is faster than giving it back cell by cell, as long as there is enough of it.

## Limits

- What a function held when it had a fault is not given back. A server whose scripts have faults all the time therefore grows.
- A started machine whose state holds itself, directly or through another machine, is never given back.
- A dead value in debt still counts as a holder of its children. A child that could have been changed in place may be copied once instead.
- Debt moves the work of freeing into later allocations. It does not remove it.
- Memory freed in small cells is not returned to the system after a peak.

## Not built

- Values that live in the stack frame and never enter the heap.
- A heap for each group of scripts, returned at once when they end. This would also solve the first limit.
- Contracts such as *in place*, where the compiler rejects a function that allocates, and a ceiling in bytes that follows from the claims of a machine.

## Sources

Paying for frees at allocation goes back to Weizenbaum's list processor of 1963. No search has been made for earlier work that combines these parts in the same way.

| Idea | Paper |
|---|---|
| Exact counts and reuse | Reinking, Xie, de Moura, Leijen, *Perceus: Garbage Free Reference Counting with Reuse*, PLDI 2021 |
| Bounded reuse | Lorenzen, Leijen, *Reference Counting with Frame Limited Reuse*, ICFP 2022 |
| Changing in place | Lorenzen, Leijen, Swierstra, *FP²: Fully in-Place Functional Programming*, ICFP 2023 |
| Uniqueness by inference | Lorenzen, White, Dolan, Eisenberg, Lindley, *Oxidizing OCaml with Modal Memory Management*, ICFP 2024 |
| One heap for each core, no atomic counts | Arvidsson and others, *Reference Capabilities for Flexible Memory Management*, OOPSLA 2023 |
| Building front to back | Bagrel, *Formalization and Implementation of Safe Destination Passing in Pure Functional Programming Settings*, 2026 |
