A test says that one input gives one answer. A **law** says what is true for every input. This is the chapter that changes how you think about being right.

## From examples to laws

Suppose you wrote a function that turns a list around. You could check that `[1, 2, 3]` gives `[3, 2, 1]`. Fine, but what do you actually *know* about turning around? That doing it twice changes nothing. And that the last item comes first.

```heron test turned
gives turned

turned : List ℤ → List ℤ
  xs ↦ onto xs []

onto : List ℤ × List ℤ → List ℤ
  [], done      ↦ done
  x ∷ xs, done  ↦ onto xs (x ∷ done)

law turned
  ∀ xs. turned (turned xs) = xs
  ∀ xs, x. turned (xs ⧺ [x]) = x ∷ turned xs
```

`∀` is read *for all*. After it stand the inputs, then a full stop, then something that must be true.

`heron test` checks it. You wrote no examples. Heron made up the inputs, from empty lists to strange ones.

## When a law breaks

Here is a mistake that is easy to make. This function takes out what two neighbours have in common, and someone forgot that three may stand in a row:

```heron broken neighbours
gives single

single : List (0‥3) → List (0‥3)
  x ∷ y ∷ rest  ↦ x ∷ single rest   when x = y
  x ∷ rest      ↦ x ∷ single rest
  []            ↦ []

law single
  ∀ xs. single (single xs) = single xs
```

Heron found an input that breaks the law, and then made it as small as it could. You do not get a list of forty numbers to stare at. You get the one that shows the problem.

> [!WHY]
> When you choose examples, you choose the ones you thought of. The mistake is in the one that you did not. A law has no blind spot of yours in it.

## Proved, or only tried?

Trying many inputs is good. Knowing is better. `heron proof` tells you which of the two you have:

```heron proof clamped
gives clamp

clamp : ℤ × ℤ × ℤ → ℤ
  n, lo, _  ↦ lo   when n < lo
  n, _, hi  ↦ hi   when n > hi
  n, _, _   ↦ n

law clamp
  ∀ n, lo, hi. lo ≤ clamp n lo hi ∧ clamp n lo hi ≤ hi   when lo ≤ hi
```

*Proved for every input* means what it says. Not a million inputs, but all of them, and there is no end to the whole numbers. A law ends up in one of three places:

| Heron says | It means |
|---|---|
| **proved** | it follows from the rules, for every input |
| **all tried** | there are few enough inputs that each was tried |
| **tried** | many were tried, and none broke it. That is evidence, not proof |

`when` limits a law to some inputs. Without `when lo ≤ hi` this law would be false, because no number is both at least 5 and at most 3.

## Finding laws

Writing the law is the hard part. These questions help:

- **Is there a way back?** Reading what you wrote gives the same value. Unpacking what you packed gives the same bytes.
- **Does twice change anything?** Sorting a sorted list, or trimming a trimmed text, should not.
- **What stays the same?** Sorting keeps the number of items. A transfer keeps the sum of two accounts.
- **Is there a slow, obvious way?** Compare the clever function with a simple one that you trust.
- **What must always hold?** The answer is never negative, never longer, never outside.

```heron test obvious
use std/data/list (sorted)

gives merged

merged : List ℤ × List ℤ → List ℤ
  [], ys          ↦ ys
  xs, []          ↦ xs
  x ∷ xs, y ∷ ys  ↦ x ∷ merged xs (y ∷ ys)   when x ≤ y
  x ∷ xs, y ∷ ys  ↦ y ∷ merged (x ∷ xs) ys

law merged
  ∀ xs, ys. merged (sorted xs) (sorted ys) = sorted (xs ⧺ ys)
```

## Laws that say nothing

A law can be true and useless. Heron checks for that too. It changes your function in small ways and looks whether the law notices. If a wrong function passes just as well, the law is refused:

```heron broken weak
gives doubled

doubled : ℤ → ℤ
  n ↦ n * 2

law doubled
  ∀ n. doubled n = doubled n
```

## Answers that others decided

Some answers cannot be derived. Whether 1900 was a leap year was decided by a pope, not by a law of nature. For those there is `test`, and it must name its source:

```heron test leap
gives is_leap

is_leap : ℤ → Bool
  y ↦ y mod 4 = 0 ∧ (y mod 100 ≠ 0 ∨ y mod 400 = 0)

test is_leap from "Inter gravissimas, 1582"
  1900  ↦ False
  2000  ↦ True
  2024  ↦ True
```

> [!TRY]
> What are the laws of `keep`? Think of its length, of keeping twice, and of what is true of each item that is left.
