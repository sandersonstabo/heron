# Mealy memory

Mealy has no tracing collector, no `free` and no lifetimes in types. Memory is released at points the compiler chooses from the program text. This is the design. Stage 0 implements none of it and never frees memory.

## Why it can work

- Data is immutable and built strictly, so a value can only point at values older than itself. Data has no cycles, and a count that reaches zero is always right.
- A machine's state is its only long-lived memory, and transitions are the only points where that state changes.

## Strategy

The compiler takes the first of these that applies to each value.

1. **Frame.** A value that does not outlive the function that made it lives in the stack frame.
2. **Reuse.** When a rule takes apart a value nobody else holds, a new value of the same size is written over it. No allocation happens.
3. **Move.** A value whose last use is a send belongs to the receiver. Nothing is copied or counted.
4. **Region.** Memory made during one transition that does not reach the next state is released in one step when the transition ends.
5. **Count.** A value that is still shared carries a count. The count is dropped at the last use, not at the end of a scope.

A machine and everything its state reaches form a region that no other machine can point into. Counts inside a region therefore never need atomic instructions, and a machine can move to another core by moving one pointer.

Sending a value the sender still uses copies it into the receiver, unless it is frozen first. A frozen value is shared by every machine and has an atomic count. Neither happens silently: `mealy check --cost` lists each copy, freeze and remaining count.

## Guarantees a program can ask for

- `□ in_place` on a function states that it neither allocates nor frees and uses constant stack, given arguments that nobody else holds. The compiler rejects the function if it cannot show this.
- When an argument is shared after all, the function copies it once. A caller that must rule this out states `□ unique x`.

## Building data front to back

A recursive call whose result only becomes a field of new data is compiled as a loop that fills the field in later. `map` therefore runs in constant stack without reversing its result.

## Separate checking

Whether a parameter is borrowed or owned is inferred inside a definition and written in its signature when it is borrowed. Changing a body never changes what its callers compiled against.

## Limits

- Counting is automatic memory management. It is not free, and the design goal is to remove most of it, not to claim it is absent.
- Reuse may hold memory slightly longer than needed. The bound is a constant for each active call.
- Releasing one very large shared structure takes time in proportion to its size.

## Sources

| Idea | Paper |
|---|---|
| Exact counts and reuse | Reinking, Xie, de Moura, Leijen, *Perceus: Garbage Free Reference Counting with Reuse*, PLDI 2021 |
| Bounded reuse | Lorenzen, Leijen, *Reference Counting with Frame Limited Reuse*, ICFP 2022 |
| `in_place` | Lorenzen, Leijen, Swierstra, *FP²: Fully in-Place Functional Programming*, ICFP 2023 |
| Frame allocation and uniqueness by inference | Lorenzen, White, Dolan, Eisenberg, Lindley, *Oxidizing OCaml with Modal Memory Management*, ICFP 2024 |
| One region per machine, no atomic counts | Arvidsson and others, *Reference Capabilities for Flexible Memory Management*, OOPSLA 2023 |
| Building front to back | Bagrel, *Formalization and Implementation of Safe Destination Passing in Pure Functional Programming Settings*, 2026 |
