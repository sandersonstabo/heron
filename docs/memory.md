# Mealy memory

Mealy has no tracing collector, no `free` and no lifetimes in types. Memory is released at points the compiler chooses from the program text. This is the design. Stage 0 implements none of it and never frees memory.

## Why it can work

- Data is immutable and built strictly, so a value can only point at values older than itself. Data has no cycles, and a count that reaches zero is always right.
- A machine's state is its only long-lived memory, and transitions are the only points where that state changes.

## The ledger

Every rule is an entry in a ledger. Taking a value apart earns its cells, and building one spends them.

1. **Balance.** For each rule the compiler knows how many cells of each size its patterns earn and its results spend. Where nobody else holds the value, earned cells are spent directly. A rule that balances touches no allocator.
2. **Frame.** A value that does not outlive the function that made it lives in the stack frame and never enters the ledger.
3. **Count.** Naming a value twice shares it, and a shared value carries a plain count. Values used once have no count operations beyond the check that nobody else holds them.
4. **Debt.** A value that dies is not taken apart. It is added to a list of debts in constant time. An allocation pays one debt: it takes one dead cell, adds that cell's children to the list if nobody else holds them, and uses the cell. Fresh memory is used only when there is no debt.
5. **Region.** Machines joined with `⨟` share one region, so values pass between them by moving a pointer. A region runs on one core at a time, so its counts are never atomic. When the pipeline ends, the region's pages are returned at once and its debts are forgotten.

Values cross between regions only at `∥` and at ports. A value built to be sent is built in the receiver's region. A value that already exists is copied, unless it is frozen, which shares it between regions with an atomic count. `mealy check --cost` lists each copy, freeze and count.

### What follows from debt

With cells of one size, fresh memory is taken only when every dead cell has been used. The region then never holds more cells than were reachable at its largest moment, which is the same bound as freeing eagerly. Dropping any structure takes constant time, however large it is.

With several sizes, each size has its own list. An allocation that finds its list empty pays a small fixed number of debts from the others before taking fresh memory. The exact bound no longer holds, and how far it is exceeded has not been measured.

Files, sockets and other resources are never debts. They belong to a state and close when the machine leaves it.

### Bounds as claims

Because each rule's balance is known, a claim about the size of a state is also a claim about memory. From `□ (Cart xs ∨ Paying xs ⊃ #xs ≤ 100)` the compiler can derive a ceiling for the machine, and a program can state one with `□ cells ≤ 400`. Such a claim is checked like any other: it holds at the start, and each rule preserves it.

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

- `□ in_place` on a function states that it neither allocates nor frees and uses constant stack, given arguments that nobody else holds. The compiler rejects the function if it cannot show this.
- When an argument is shared after all, the function copies it once. A caller that must rule this out states `□ unique x`.

## Building data front to back

A recursive call whose result only becomes a field of new data is compiled as a loop that fills the field in later. `map` therefore runs in constant stack without reversing its result.

## Separate checking

Whether a parameter is borrowed or owned is inferred inside a definition and written in its signature when it is borrowed. Changing a body never changes what its callers compiled against.

## Limits

- Counting is automatic memory management. It is not free, and the design goal is to remove most of it, not to claim it is absent.
- A dead value in debt still counts as a holder of its children. A child that could have been updated in place may be copied once instead.
- Debt moves the work of freeing into later allocations. It does not remove it.
- `F64` arrays and other large flat values need their own treatment, which is not designed yet.

## Sources

The ledger combines known parts. Paying for frees at allocation goes back to Weizenbaum's list processor of 1963. Joining it with one region per pipeline and with claims about a machine's state is Mealy's own arrangement, and no search has been made for earlier work that does the same.

| Idea | Paper |
|---|---|
| Exact counts and reuse | Reinking, Xie, de Moura, Leijen, *Perceus: Garbage Free Reference Counting with Reuse*, PLDI 2021 |
| Bounded reuse | Lorenzen, Leijen, *Reference Counting with Frame Limited Reuse*, ICFP 2022 |
| `in_place` | Lorenzen, Leijen, Swierstra, *FP²: Fully in-Place Functional Programming*, ICFP 2023 |
| Frame allocation and uniqueness by inference | Lorenzen, White, Dolan, Eisenberg, Lindley, *Oxidizing OCaml with Modal Memory Management*, ICFP 2024 |
| One region per machine, no atomic counts | Arvidsson and others, *Reference Capabilities for Flexible Memory Management*, OOPSLA 2023 |
| Building front to back | Bagrel, *Formalization and Implementation of Safe Destination Passing in Pure Functional Programming Settings*, 2026 |
