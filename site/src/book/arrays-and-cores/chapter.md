So far we asked whether a program is right. Now we ask whether it is fast. The nice thing is that the two questions stay apart.

## Side by side in memory

A list is a chain. Each item points to the next, wherever that may be. An array has its items next to each other, and the processor loves that, because it reads memory in blocks. Going through an array of a million bytes means reading 16 thousand blocks. As a list it can be a million.

```text
List     95 ─▶ 60 ─▶ 105 ─▶ []
Array    95 60 105
```

| | List | Array |
|---|---|---|
| add in front | at once | copies everything |
| item number 1000 | a thousand steps | at once |
| take the first apart | `x ∷ rest` | not possible |
| memory for a byte | 24 bytes | 1 byte |

Use a list to go through something once. Use an array for large amounts, and when you need to jump around.

`[1, 2, 3]` can be either. It becomes an array where one is needed, and a list everywhere else.

## The one thing that can go wrong

Item number 10 of an array of 5 does not exist. Asking for it is a fault. Checking every index costs a little time, so what does Heron do? It proves what it can.

```heron proof counted
gives sum_of

sum_of : Array ℤ → ℤ
  a ↦ sum_from a 0 0

sum_from : Array ℤ × ℕ × ℤ → ℤ
  a, i, sum  ↦ sum_from a (i + 1) (sum + item_at a i)   when i < #a
  _, _, sum  ↦ sum
```

`i` is a `ℕ`, so it is not negative. The guard says that it is less than the size. So the item exists, and there is nothing left to check. Leave out the guard, and `heron proof` puts it on the list:

```heron broken first
gives first_of

first_of : Array ℤ → ℤ
  a ↦ item_at a 0
```

You did not even have to write a law. An empty array is one of the first things it tries.

## A size in the type

`Byte^32` is an array of exactly 32 bytes. A key has 32 bytes, not "some". `a ⧺ b` of a `Byte^32` and a `Byte^16` is a `Byte^48`, and the compiler does the sum.

## Every core

Your computer has several cores, and most programs use one. Replace `map` with `map∥`:

```heron run cores
use std/data/list (range, sum)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (sum (map∥ (range 1 20000) steps)) ⧺ "\n" @ print

steps : ℤ → ℤ
  n ↦ counted n 0 1000

counted : ℤ × ℤ × ℤ → ℤ
  1, count, _     ↦ count
  n, count, left  ↦ counted (n mod 2 ▷ (0 ↦ n / 2; _ ↦ 3 * n + 1)) (count + 1) (left - 1)   when left > 0
  _, count, _     ↦ count
```

That is the whole change. `map∥ xs f` gives exactly what `map xs f` gives. Not "the same, in another order", and not "usually". If two items have a fault, you even get the one that `map` would have run into first.

> [!WHY]
> Other languages need locks here, because two cores could change the same thing. `f` is a function, so it changes nothing. It cannot matter which item is worked out first, and since it cannot matter, nobody has to think about it.

Help is only called after a tenth of a millisecond, so a short list costs nothing extra. Each core has its own memory, and the results are moved over when all are done.

## Many at once on one core

Modern processors can do the same thing to 16, 32 or 64 bytes with one instruction. `std/data/blocks` has operations on `Byte^64` that become such instructions, if the processor has them, and ordinary code if not. The answer is always the same.

`heron test` runs a program that uses them both ways and compares. When you write a fast way and a simple way, state the law that they agree. Then the simple one is the explanation of the fast one, and there is nothing to add.

> [!TRY]
> Write `largest_of : Array ℤ → Maybe ℤ`. Then run `heron proof` on it. Is every access proved?
