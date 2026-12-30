How do you do something again and again when nothing can change? A function calls itself. This chapter shows how, and why Heron insists on knowing that it stops.

## Following the shape of the data

A list is either empty, or an item with a list after it. A function over a list can say exactly that:

```heron run add_up
main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (added [4, 8, 15]) ⧺ "\n" @ print

added : List ℤ → ℤ
  []        ↦ 0
  n ∷ rest  ↦ n + added rest
```

Read the second rule as a claim about numbers: the sum of a list is its first item plus the sum of the rest. It is not a list of steps. It is simply true, and that is why it works.

Follow it once by hand, and then never again:

```text
added [4, 8, 15]
4 + added [8, 15]
4 + (8 + added [15])
4 + (8 + (15 + added []))
4 + (8 + (15 + 0))
```

## A function always finishes

The arrow `→` is a promise. A function with that arrow gives an answer for every input. The compiler checks the promise, and refuses this one:

```heron wrong down
down : ℤ → ℤ
  0 ↦ 0
  n ↦ down (n - 1)
```

It looks innocent. But `down (-1)` calls `down (-2)`, and never meets zero. There are two honest ways out.

**Say what you accept.** `ℕ` is the whole numbers from zero up. Now every input does reach zero:

```heron run factorial
main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (factorial 20) ⧺ "\n" @ print

factorial : ℕ → ℤ
  0 ↦ 1
  n ↦ n * factorial (n - 1)
```

**Or stop earlier.** A guard that holds the number above a limit works as well: `n ↦ … when n > 0`.

> [!WHY]
> A function that never returns is worse than one that fails. There is no message and no answer, only a fan that spins up. It also breaks reasoning. If `f x` may not exist, you cannot even say that `f x = f x`. Laws and proofs in later chapters stand on this promise.

## When the compiler cannot see it

Sometimes you know why it ends, and the compiler does not. Then you tell it what gets smaller, with `shrinks`:

```heron run count_up
main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map (from_to 3 7) decimal) " " ⧺ "\n" @ print

from_to : ℤ × ℤ → List ℤ
  shrinks from, to ↦ to - from + 1
  from, to  ↦ []   when from > to
  from, to  ↦ from ∷ from_to (from + 1) to
```

`from` goes up, so nothing here seems to shrink. What shrinks is the distance that is left. The first rule says so, and it is checked like everything else.

## When it really may not end

Some questions have no known end. Take a number. Halve it when it is even, and otherwise triple it and add one. Do you always reach 1? Nobody has proved it.

```heron check collatz
collatz : ℤ × ℤ ⇀ ℤ
  1, steps  ↦ steps
  n, steps  ↦ collatz (n / 2) (steps + 1)   when n mod 2 = 0
  n, steps  ↦ collatz (3 * n + 1) (steps + 1)
```

The half arrow `⇀` says: this may run forever. A function with a full arrow cannot call it, so the doubt cannot spread without being seen:

```heron wrong doubt
collatz : ℤ × ℤ ⇀ ℤ
  1, steps  ↦ steps
  n, steps  ↦ collatz (n / 2) (steps + 1)   when n mod 2 = 0
  n, steps  ↦ collatz (3 * n + 1) (steps + 1)

steps_from : ℤ → ℤ
  n ↦ collatz n 0
```

You will rarely need it. Usually there is a limit that makes sense, such as *give up after a thousand steps*, and then the arrow is whole again.

## Do I need recursion at all?

Often you do not. `map`, `keep` and `fold` are recursion that somebody already wrote, and they say more. Write your own when the data has a shape of its own, such as a tree, or when you walk through two things at once.

> [!TRY]
> Write `zipped : List ℤ × List ℤ → List (ℤ × ℤ)`, which pairs the items of two lists and stops at the end of the shorter one. Two rules are enough.
