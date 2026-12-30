Numbers and texts only get you so far. Real programs talk about orders, birds and tickets. This chapter shows how to describe those, so that a value that makes no sense cannot even be written.

## This or that

A data type lists the forms that a value can have:

```heron run shapes
Shape = Circle ℤ ⊎ Rectangle ℤ ℤ ⊎ Point

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map [Circle 2, Rectangle 3 4, Point] (s ↦ decimal (area s))) " " ⧺ "\n" @ print

area : Shape → ℤ
  Circle r      ↦ 3 * r * r
  Rectangle w h ↦ w * h
  Point         ↦ 0
```

Read `⊎` as *or*. `Circle`, `Rectangle` and `Point` are **tags**. A tag makes a value when you use it in an expression, and takes one apart when you use it in a pattern.

Add a `Triangle` to `Shape`, and the compiler shows every function that now has a missing case. In a large program that is a complete list of what is left to do.

## Fields with names

When a tag has more than one or two fields, name them:

```heron run bird
Bird = Bird {name : Text, wingspan : ℤ, seen : ℤ}

main : List Text → Task 𝟙 needs print
  _ ⇒
    heron = Bird {name = "heron", wingspan = 185, seen = 3}
    ← described (spotted heron) @ print
    ← described heron @ print

spotted : Bird → Bird
  b ↦ b {seen = b.seen + 1}

described : Bird → Text
  Bird {name, seen} ↦ name ⧺ ", seen " ⧺ decimal seen ⧺ " times\n"
```

`b {seen = …}` is a bird like `b`, except for one field. The old bird is still there, as the second line of output shows.

## There is no null

What is the first item of an empty list? Many languages answer with `null`, a value that pretends to be anything until you touch it. Heron has a type for it:

```heron
Maybe A = None ⊎ Some A
```

It is ordinary data, with nothing special about it. A function that may have no answer says so in its type, and whoever calls it has to look:

```heron run maybe
use std/data/list (find_first)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map [4, 40] (n ↦ told (find_first [3, 8, 21] (x ↦ x > n)))) "" @ print

told : Maybe ℤ → Text
  Some n ↦ "found " ⧺ decimal n ⧺ "\n"
  None   ↦ "nothing that large\n"
```

> [!WHY]
> Tony Hoare, who invented null, called it his billion-dollar mistake. The problem was never that values can be missing. The problem was that the type did not say so.

## Make nonsense impossible

Here is a design question. An online order is waiting, paid, or sent. When it is sent, it has a tracking number. You could write this:

```heron check loose
Order = Order {paid : Bool, sent : Bool, tracking : Maybe Text}
```

It has eight combinations of present and absent, and most are nonsense. What is an order that was sent, not paid, and has no tracking number? Every function has to worry about it.

Say what you mean and the worry is gone:

```heron run tight
Order = Waiting ⊎ Paid ℤ ⊎ Sent ℤ Text

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map [Waiting, Paid 1250, Sent 1250 "NO-77"] status) "" @ print

status : Order → Text
  Waiting         ↦ "waiting for payment\n"
  Paid cents      ↦ "paid " ⧺ decimal cents ⧺ "\n"
  Sent _ tracking ↦ "on its way, " ⧺ tracking ⧺ "\n"
```

There are now exactly three kinds of order, and a tracking number exists only where it makes sense. This is the most useful habit you can take from this book: **spend your effort on the types, and the functions become short.**

## Data inside data

A type may contain itself. This is how trees are made:

```heron run tree
Tree = Leaf ⊎ Fork Tree ℤ Tree

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map (in_order (fold [5, 2, 8, 1, 9] Leaf put)) decimal) " " ⧺ "\n" @ print

put : Tree × ℤ → Tree
  Leaf, n               ↦ Fork Leaf n Leaf
  Fork left m right, n  ↦ Fork (put left n) m right   when n < m
  Fork left m right, n  ↦ Fork left m (put right n)

in_order : Tree → List ℤ
  Leaf              ↦ []
  Fork left n right ↦ in_order left ⧺ [n] ⧺ in_order right
```

Two functions of three rules each, and you have a sorting tree. Each function has the same shape as the data it works on, which is a good sign that the data is right.

> [!TRY]
> Add `is_in : Tree × ℤ → Bool`. How many rules do you need, and which sides of the tree can you skip?
