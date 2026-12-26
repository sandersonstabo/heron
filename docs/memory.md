# Heron memory

Heron has no `free` and no lifetimes in types. This document has two parts: what the compiler does now, and the ledger, which is a design that is not built.

## What is built

A script gives memory back between two turns. When it has taken as much new memory as it kept last time, and at least 4 MB, everything it can still reach is copied to an empty space, and the old space is returned as a whole.

This is a copying collector, in the family of Cheney's from 1970. It differs from the usual ones in when it runs, and that makes it small:

- It never runs inside a computation, so compiled functions need no stack maps, barriers or checks. There is exactly one root: the state of the scripts.
- Dead values cost nothing. The time of a pause depends only on what is kept. Keeping under a megabyte takes well under a millisecond.
- Data has no cycles through a mutable value except the state of started machines, which is copied once like everything else.

It also has a clear limit. One long computation between two arrows cannot give anything back until it ends, and a program that is only a function never does. Such a program stops with `[MEMORY_EXHAUSTED]` when it needs more than half of the computer's memory, or more than 16 GB.

The rest of this document is the design that would remove both the pause and that limit.

## Why it can work

- Data is immutable and built strictly, so a finished value can only point at values that were finished before it. Data has no cycles, and a count that reaches zero is always right.
- A machine's state is its only long-lived memory, and transitions are the only points where that state changes.

## The ledger

Every rule is an entry in a ledger. Taking a value apart earns its cells, and building one spends them.

1. **Balance.** For each rule the compiler knows how many cells of each size its own patterns earn and its own constructors spend. What the functions it calls allocate is not part of this. Where nobody else holds the value, earned cells are spent directly. A rule that balances takes nothing from the allocator itself.
2. **Frame.** A value that does not outlive the function that made it lives in the stack frame and never enters the ledger.
3. **Count.** Naming a value twice shares it, and a shared value carries a plain count. Values used once have no count operations beyond the check that nobody else holds them.
4. **Debt.** A value that dies is not taken apart. It is added to a list of debts in constant time. An allocation pays one debt: it takes one dead cell, adds that cell's children to the list if nobody else holds them, and uses the cell. Fresh memory is used only when there is no debt.
5. **Region.** A machine that is started, and not just applied, has a region, which it shares with the machines joined to it by `⨟`. Values pass between them by moving a pointer. A region runs on one core at a time, so its counts are never atomic. When the machines end, the region's pages are returned at once and its debts are forgotten. A machine applied like a function runs in its caller's region, so its result can stay there.

Values cross between regions only at ports and between machines that run at the same time. A value built to be sent is built in pages of its own, which then become the receiver's. A value that already exists is copied. A frozen value is copied once, with everything it points at, into storage that belongs to no region. It has atomic counts there and lives until they reach zero, so no region can end too early for it. `heron check --cost` lists each copy, freeze and count.

### What follows from debt

With cells of one size, a region never holds more cells than were reachable at its largest moment, counting a cell being built as reachable. The argument assumes that counts are exact, that every dead cell with a zero count is on the list, and that an allocation always takes from the list first:

- Suppose some cell is dead. Data has no cycles, so among the dead cells there is one that no dead cell points at. Nothing reachable points at it either, so its count is zero and it is on the list.
- So the list is empty only when no cell is dead. Fresh memory is taken only then, when every cell held is reachable.

This bounds cells against the same sequence of allocations. Debt can itself cause extra copies, as described under limits, and those are extra allocations.

A dead cell no longer needs its count, so the list is threaded through the counts and takes no memory of its own. Dropping any structure takes constant time, however large it is.

With several sizes, each size has its own list. An allocation that finds its list empty pays a small fixed number of debts from the others before taking fresh memory. The exact bound no longer holds, and how far it is exceeded has not been measured. A region that lives as long as a server also has to give empty pages back after a peak, which is not designed yet.

Files, sockets and other resources are never debts. They belong to a state and close when the machine leaves it.

### Bounds as claims

A claim about a state is a claim about memory only when it bounds everything the state holds. `□ (Cart xs ∨ Paying xs ⊃ #xs ≤ 100)` bounds the length of a list and says nothing about the size of its elements, which may be text or unbounded integers.

A ceiling on memory therefore needs three things: a bound on the size of every field, the largest amount a transition allocates before it ends, and the largest amount waiting to be received. With those the compiler can add up a ceiling in bytes. The notation is not decided.

### What was tried

A prototype in C inserted keys into an immutable binary tree while keeping up to 16 old versions, with one cell size on one core. Times are medians of 7 runs for 1,000,000 inserts over 200,000 keys.

| Old version kept | Counts, eager freeing | Counts, debt | Counts only after sharing, debt |
|---|---|---|---|
| Never | 229 ms | 238 ms | 241 ms |
| Every 10,000 inserts | 674 ms | 490 ms | 470 ms |
| Every 100 inserts | 513 ms | 345 ms | 388 ms |
| Every insert | 460 ms | 336 ms | 400 ms |
| Longest time to drop everything | 73 ms | under 0.001 ms | under 0.001 ms |

All three gave the same results, used the same number of cells and returned every cell.

The third column marked each pointer as shared or not, so that unshared values had no count at all. It removed every count operation when nothing was shared and was still no faster, because the cell has to be read anyway. It was dropped.

## Guarantees a program can ask for

These are contracts of a function, not `□` claims. Their notation is not decided.

- *In place* states that a function neither allocates nor frees and uses constant stack, given unique arguments. The compiler rejects the function if it cannot show this.
- *Unique* means that a value, and everything it points at, has never been shared since it was built. It does not mean that nobody shares it now, because a dead value in debt may still hold a count.
- When an argument is not known to be unique, the function checks the count and copies when it has to.

## Building data front to back

A recursive call whose result only becomes a field of new data is compiled as a loop that fills the field in later. `map` therefore uses constant stack of its own without reversing its result. The unfinished value cannot be read, shared or sent until its last field is filled, so finished data still has no cycles.

## Separate checking

A parameter is owned unless its signature says that it is borrowed. The compiler suggests borrowing and never decides it silently. Changing a body therefore never changes what its callers compiled against. A function passed as a value always owns its parameters.

## Limits

- Counting is automatic memory management, and in the broad sense it is garbage collection. There is no tracing and no pause to scan the heap. Counting is not free, and the design goal is to remove most of it, not to claim it is absent.
- A dead value in debt still counts as a holder of its children. A child that could have been updated in place may be copied once instead.
- Debt moves the work of freeing into later allocations. It does not remove it.
- `F64` arrays and other large flat values need their own treatment, which is not designed yet.

## Sources

The ledger combines known parts. Paying for frees at allocation goes back to Weizenbaum's list processor of 1963. Joining it with one region per pipeline and with claims about a machine's state is Heron's own arrangement, and no search has been made for earlier work that does the same.

| Idea | Paper |
|---|---|
| Exact counts and reuse | Reinking, Xie, de Moura, Leijen, *Perceus: Garbage Free Reference Counting with Reuse*, PLDI 2021 |
| Bounded reuse | Lorenzen, Leijen, *Reference Counting with Frame Limited Reuse*, ICFP 2022 |
| `in_place` | Lorenzen, Leijen, Swierstra, *FP²: Fully in-Place Functional Programming*, ICFP 2023 |
| Frame allocation and uniqueness by inference | Lorenzen, White, Dolan, Eisenberg, Lindley, *Oxidizing OCaml with Modal Memory Management*, ICFP 2024 |
| One region per machine, no atomic counts | Arvidsson and others, *Reference Capabilities for Flexible Memory Management*, OOPSLA 2023 |
| Building front to back | Bagrel, *Formalization and Implementation of Safe Destination Passing in Pure Functional Programming Settings*, 2026 |
