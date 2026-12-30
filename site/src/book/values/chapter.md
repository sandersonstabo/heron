Everything a Heron program works with is a value. A value never changes. This chapter shows the ones that are built in, and the few places where Heron differs from what you may be used to.

## Numbers without an end

`ℤ` is the type of whole numbers, positive and negative. It has no largest member.

```heron run big
main : List Text → Task 𝟙 needs print
  _ ⇒
    ← decimal (2 ^ 200) ⧺ "\n" @ print
    ← decimal (7 / 2) ⧺ " and " ⧺ decimal (7 mod 2) ⧺ " left\n" @ print
    ← decimal (-7 / 2) ⧺ " and " ⧺ decimal (-7 mod 2) ⧺ " left\n" @ print
```

`decimal` turns a number into text.

> [!WHY]
> In many languages a number that grows too large silently becomes a negative one. That mistake has crashed rockets and emptied wallets. In Heron a number simply takes more room when it needs it. Small numbers fit in one machine word, so you only pay for size when you use it.

Division rounds down, also below zero, and `mod` gives what is left. That way a remainder by a positive number is never negative, which is what you want for clocks, calendars and places in a list.

## Numbers with a point

`1.5` is an `F64`, the kind of fraction that processors work with. It is fast and nearly right, and *nearly* matters:

```heron run nearly
use std/number/float (show_float)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← show_float (0.1 + 0.2) ⧺ "\n" @ print
```

Because of that, Heron does not let you ask whether two of them are equal with `=`. It also never turns one kind of number into the other behind your back. `float n` goes one way and `whole_part x` the other.

For money, use `std/number/decimal`, which is exact.

## Text

`Text` holds characters of any language. Two texts are joined with `⧺`.

There is no single answer to "how long is this text?", so Heron makes you say which one you mean:

```heron run lengths
use std/text/graphemes (grapheme_count)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map ["Åse", "👩‍🚀"] sizes) "" @ print

sizes : Text → Text
  t ↦ t ⧺ ": " ⧺ decimal (grapheme_count t) ⧺ " seen, " ⧺ decimal (scalars t) ⧺ " scalars, "
      ⧺ decimal (#(bytes t)) ⧺ " bytes\n"
```

A reader sees one astronaut. Unicode builds it from three parts, and a file stores eleven bytes. All three answers are right, for different questions.

## Yes and no

`Bool` has two values, `True` and `False`. Combine them with `∧` for *and*, `∨` for *or* and `¬` for *not*. Comparisons give one: `=`, `≠`, `<`, `≤`, `>` and `≥`.

`=` compares, and never assigns. Nothing is ever assigned in Heron.

## Lists and tuples

A **list** holds any number of values of one type: `[3, 1, 2]`. A **tuple** holds a fixed number of values that may differ: `("heron", 185)`.

```heron run pairs
use std/data/list (sorted)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map (sorted birds) shown) "" @ print

birds = [("heron", 185), ("egret", 95), ("stork", 185)]

shown : Text × ℤ → Text
  name, wings ↦ name ⧺ " " ⧺ decimal wings ⧺ "\n"
```

`map` calls `shown` for each item and collects the answers. The type of a tuple is written with `×`, and you may notice that a function with two inputs has the same type. That is no accident: `shown` takes one tuple.

`sorted` gave back a new list. `birds` is still in its old order, because values do not change.

> [!WHY]
> If nothing changes, nothing can change behind your back. You can hand a list to any function without wondering what comes back. It sounds expensive to make a new list each time. The [chapter on memory](/book/memory/) shows why it usually is not.

> [!TRY]
> Ask for `scalars` and `#(bytes t)` of a word in your own language. When do they differ?
