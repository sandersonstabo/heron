You have written a whole book of programs without once thinking about memory. This chapter tells you who did.

## No collector, no `free`

There are two usual ways. In one, you say when memory is given back, and one mistake is a crash or a hole in your security. In the other, a **garbage collector** stops the program now and then, walks through everything, and throws away what nobody can reach.

Heron does neither. A value is given back at the moment its last user is done with it, and the compiler writes the code for that.

## Counting

Each piece of data carries a number: how many hold me? When it reaches zero, the piece is free.

```text
xs = [1, 2]          1 ─▶ 2 ─▶ []         counts: 1  1
ys = 0 ∷ xs     0 ─▶ 1 ─▶ 2 ─▶ []         counts: 1  2  1
```

This is an old idea with two well-known problems. The first is circles: two pieces that hold each other never reach zero. In Heron there are none. Nothing changes after it was made, so a value can only point at values that were there before it. The second problem is that all this counting is slow. The rest of the chapter is about how most of it goes away.

## The ledger

Think of each function as an account book. Taking a value apart earns its memory. Building one spends it.

**Balance.** When a rule takes apart a cell that nobody else holds, that cell is used for what the rule builds. Look at `doubled`:

```heron run doubled
use std/data/list (range, sum)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (sum (doubled (range 1 1000000))) ⧺ "\n" @ print

doubled : List ℤ → List ℤ
  []        ↦ []
  n ∷ rest  ↦ 2 * n ∷ doubled rest
```

It takes one cell apart and builds one. If nobody else holds the list, the new list is written into the old one. A million items, and not one new cell. You wrote a function without side effects, and got the loop that a C programmer would have written by hand.

**Count.** A value that is used once is passed on, and its count is not touched. Only naming it twice adds one.

**Loan.** Many functions only look. `sum` does not keep the list. Such an input is lent, and there is no counting at all. The compiler finds out by itself which inputs those are.

**Debt.** What if you drop a list of a million items? Freeing them all at once would be a pause, the very thing we wanted to avoid. Instead the list goes on a pile of debts, and each time the program asks for memory it first pays off one. The work is spread so thin that you do not notice it.

**Core.** Each processor core has its own memory. So a count is never shared between two of them, and never needs the slow instructions that sharing would cost.

## Loops without a stack

Look at `doubled` once more. The call to itself is not the last thing it does. After it comes the `∷`. In many languages, a million items would need a million places on the stack.

Heron builds the list from the front. It makes the cell first, with a gap where the rest belongs, and goes round. The next turn fills the gap. Nobody can see the unfinished list, so this trick stays a secret between you and the compiler.

## What a value takes

| Value | Memory |
|---|---|
| a number up to 2⁶², a character, `()`, a tag without fields | none, it fits in the place where a pointer would stand |
| a tag with fields, a list item | 8 bytes, and 8 for each field |
| a text | one short cell that points into a buffer |
| a part of a text or an array | another short cell on the same buffer |
| an `Array Byte` | one byte for each item |

Taking a part of a text never copies. And `⧺` writes into the free end of the buffer, if nobody else has.

## What it costs

A fair account has two sides. For a program that mostly makes garbage, a collector is faster: throwing everything away at once beats giving it back piece by piece. In one such test, Heron took almost twice as long. In return it uses much less memory. When Heron changed over from a collector, checking the compiler went from 379 MB to 31 MB.

There are other limits:

- After a fault, what the function held is not given back. A server that has faults all day grows.
- A running machine whose state holds itself is never given back. It is the only circle there is.
- After a peak, small pieces are kept for the next time, and not returned to the system.

A program may use half of the computer's memory, and at most 16 GB. Then it stops with `[MEMORY_EXHAUSTED]`.

> [!WHY]
> The deeper reason is not speed. It is that you can *say* what happens. Memory is given back here, and not at some point later. That makes pauses predictable, and it makes it possible to change an array in place and still have a function, as the next chapter shows.

> [!NOTE]
> The parts come from others: exact counting with reuse from *Perceus* (Reinking and others, 2021), changing in place from *FP²* (Lorenzen and others, 2023), and paying for frees while allocating from Joseph Weizenbaum's list processor of 1963.

> [!TRY]
> Which of these can write into the old memory: `map`, `keep`, `reverse`, `xs ⧺ ys`? For the last one, think about which of the two lists is walked through.
