A file must be closed. An order must be paid before it is sent, and only once. An array can be changed in place, if nobody else is looking. These three have something in common.

## A type with a small one

`T¹` is the type of a `T` that must be used **exactly once**. Not twice, and not never.

Here is a shop in which goods cannot be sent before they are paid for:

```file door.heron
gives Order, Paid, Sent, order, paid, sent, told

Order = Order Text
Paid  = Paid Text
Sent  = Sent Text

order : Text → Order¹
  t ↦ once (Order t)

paid : Order¹ → Paid¹
  o ↦ spent o ▷ (Order t ↦ once (Paid t))

sent : Paid¹ → Sent
  p ↦ spent p ▷ (Paid t ↦ Sent t)

told : Sent → Text
  Sent t ↦ t ⧺ " is on its way"
```

```heron run good
use door

main : List Text → Task 𝟙 needs print
  _ ⇒ ← told (sent (paid (order "field guide"))) ⧺ "\n" @ print
```

The types say in which order things can happen. There is no other way from an `Order` to a `Sent`. And since the value is gone after its use, nobody gets two parcels for one payment:

```heron wrong twice
use door

two_for_one : Paid¹ → Sent × Sent
  p ↦ (sent p, sent p)
```

Nor can the shop forget about a customer who paid:

```heron wrong never
use door

lost : Paid¹ → Text
  _ ↦ "thank you"
```

`once` makes such a value, and `spent` takes it back. They work only in a file that sees the tags of the type. So the file `door.heron` alone decides what may be done with an order, and in which order.

## Arrays that change

In [Working with lists](/book/lists/) nothing ever changed. For some work that is a poor fit. To fill a table of a million numbers, one by one, you do not want a million tables.

```heron run squares
use std/data/array

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map (list_of (squares 6)) decimal) " " ⧺ "\n" @ print

squares : ℕ → Array ℤ
  n ↦ freeze (filled (array n 0) n 0)

filled : (Array ℤ)¹ × ℤ × ℤ → (Array ℤ)¹
  a, n, i  ↦ filled (put_at a i (i * i)) n (i + 1)   when i < n
  a, _, _  ↦ a
```

`array n 0` gives an `(Array ℤ)¹`. `put_at` takes it and gives back "a new array with one item changed". Since you were the only one who had the old one, and you just used it up, nobody can ever look at it again. So it is changed in place.

`put_at` is a function in every sense of the word. The same input gives the same output, and laws hold for it. And yet it is a single instruction that writes to memory. `freeze` gives an ordinary array, which can be shared and no longer changes.

> [!WHY]
> A change is only a problem when someone else can see it. Languages with variables let everyone change everything, and hope. Languages without them make copies. A `¹` in a type is the proof that there is no one else. Then the fast way and the clean way are the same.

## Asking an array

Even reading an array uses it, so `look_at a i` gives back two things: the array and the item. Then you go on with the array that you got.

## Where it stops

- A function that you keep for later cannot hold such a value, because a function can be called twice.
- A function for any type `A` does not take one. Its type does not say whether it makes copies.
- When a failure passes through a function, or a task is stopped, the values they held are abandoned. Memory is given back, and files and connections close with the script that holds them. But a last step of your own is skipped.

> [!NOTE]
> You may have met this idea as *linear types*, after Jean-Yves Girard's linear logic of 1987, or as *ownership* in Rust. Rust makes it the usual case, and borrowing the way around it. In Heron it is the exception, for the few values that need it. For all others, the compiler finds out by itself when it can change them in place.

> [!TRY]
> Add `cancelled : Paid¹ → Text`, for an order that is paid and not sent. Can an order now be both sent and cancelled?
