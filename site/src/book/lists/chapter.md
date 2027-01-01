Most work in a program is the same few things done to many values: change each one, keep some, or boil them down to one. This chapter shows those three, and why they replace the loops you may know.

## Change, keep, boil down

```heron run three
main : List Text → Task 𝟙 needs print
  _ ⇒
    ← shown (map readings (r ↦ r - 32)) @ print
    ← shown (keep readings (r ↦ r > 50)) @ print
    ← decimal (fold readings 0 (sum, r ↦ sum + r)) ⧺ "\n" @ print

readings = [41, 68, 50, 77]

shown : List ℤ → Text
  xs ↦ join (map xs decimal) " " ⧺ "\n"
```

- `map` gives a list of the same length, with each item changed.
- `keep` gives the items for which the answer is `True`.
- `fold` starts with a value and takes in one item at a time.

Each takes a function as one of its inputs. A function is a value like any other, so you can pass it on, and that is all there is to it.

> [!WHY]
> A loop can do anything, so you must read all of it to know what it does. `map` can only do one thing. When you see the word, you already know that the length stays the same and that no item affects another.

## Fold does the rest

`fold` looks modest, but every summary of a list can be written with it. The trick is to choose what to carry along:

```heron run running
main : List Text → Task 𝟙 needs print
  _ ⇒ ← told (fold [3, 9, 2, 9, 4] (0, 0) best) @ print

best : (ℤ × ℤ) × ℤ → ℤ × ℤ
  (top, times), n ↦ (n, 1)            when n > top
  (top, times), n ↦ (top, times + 1)  when n = top
  carried, _      ↦ carried

told : ℤ × ℤ → Text
  top, times ↦ decimal top ⧺ " came " ⧺ decimal times ⧺ " times\n"
```

It carries the largest number so far, and how often it came. One walk through the list, no variables that change.

## A chain of steps

Small steps are easy to read when they stand in the order they happen:

```heron run chain
use std/data/list (sorted_by, take)
use std/text/text (words)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (longest "the heron stands still in shallow water" 3) ", " ⧺ "\n" @ print

longest : Text × ℤ → List Text
  t, n ↦ take (sorted_by (words t) (a, b ↦ scalars a > scalars b)) n
```

`sorted_by` asks whether `a` should go before `b`. Words of equal length stay in the order they had.

## When a list is the wrong thing

A list is good at one thing: being walked through from the front. Asking for the thousandth item means passing 999 others, and looking up a name means trying them all.

| You want to | Use |
|---|---|
| walk through everything | a list |
| read item number *i* at once | an `Array` |
| find something by its name | a map, `std/data/map` |
| ask whether something is there | a set, `std/data/set` |
| always take the smallest | a heap, `std/data/heap` |

```heron run lookup
use std/data/map (changed, empty, entries, Map)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map (entries (counted ["reed", "eel", "reed"])) shown) "" @ print

counted : List Text → Map Text ℤ
  names ↦ fold names empty (counts, name ↦ changed counts name 0 (n ↦ n + 1))

shown : Text × ℤ → Text
  name, n ↦ name ⧺ " " ⧺ decimal n ⧺ "\n"
```

A map is a value as well. `changed` gives a new map and leaves the old one alone, and it shares nearly everything with it, so nothing much is copied.

> [!TRY]
> Write `average : List ℤ → Maybe ℤ` with a single `fold`. What does it have to carry, and why is the answer a `Maybe`?
