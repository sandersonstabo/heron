You can break into a safe by listening to it. Computers can be listened to as well. How long an answer takes can give away a password, one letter at a time.

## A leak you cannot see

Here is how most programs compare two texts: look at the first letters, stop if they differ, look at the next. A wrong guess that begins with the right letter takes a tiny bit longer. Someone who measures patiently learns the first letter, then the second.

The function is right. All its tests are green. It is only that its *time* depends on the secret. So how do you keep a promise about something that stands nowhere in the program?

## Put it in the type

`Secret (ℤ mod 2^32)` is a number you can calculate with, and never tell.

```heron wrong compared
Hidden = Secret (ℤ mod 2^32)

matches : Hidden × Hidden → Bool
  a, b ↦ a = b
```

Everything whose time or memory could depend on the value is an error: comparing, dividing, choosing a rule. And also this, which people forget:

```heron wrong looked_up
Hidden = Secret (ℤ mod 2^32)

pick : Array Byte × Hidden → Byte
  table, key ↦ item_at table (residue key)
```

Which place in memory you read can be measured too, because the processor remembers places it has been to.

What is left is `+`, `-`, `*`, the operations on bits, and shifts by a number that everyone may know. Those take the same time for every value.

## How do you choose without choosing?

By calculating both, and mixing them so that only one is left. `std/crypto/secret` has the pieces:

```heron run larger
use std/crypto/secret (chosen, is_less, same_bytes)

Word    = ℤ mod 2^64
Private = Secret (ℤ mod 2^64)

main : List Text → Task 𝟙 needs print
  _ ⇒
    ← decimal (residue (revealed (larger (hidden 7) (hidden 12)))) ⧺ "\n" @ print
    ← (same_bytes (bytes "sesame") (bytes "sesamo") ▷ (True ↦ "open\n"; False ↦ "closed\n")) @ print

larger : Private × Private → Private
  a, b ↦ chosen (is_less a b) b a

hidden : ℤ → Private
  n ↦ secret (n mod Word)
```

`is_less` does not give a `Bool`. It gives another secret, 0 or 1. `chosen` uses it to make a mask of all zeros or all ones, and lets one of the two numbers through. The same instructions run, whichever it is.

## The only way out

`revealed` makes a secret public. It is the only way, so when you review the code, you search for that one word and look at each place. Often there are two or three in a whole program: the finished signature, the finished cipher text, the answer *yes or no*.

> [!WHY]
> "Remember to compare in constant time" is advice, and advice is forgotten. Worse, a clever compiler can undo it. It sees your careful mask, knows that a jump would be faster, and puts one in. Heron's compiler knows from the type that it must not. It never adds a choice that depends on a secret, in debug or release.

## What is promised, and what is not

Promised: the same instructions in the same order, with the same places in memory, for every value.

Not promised: what the processor does inside a single instruction. And a secret is not wiped from memory when it is dropped.

The proof that a secret can never influence anything public, by way of any program at all, is one of the things [still to be written](/book/limits/). It has a name, *noninterference*.

> [!TRY]
> Write `is_even : Secret → Secret` that gives 1 or 0, without a choice. Then `halved_if_even`, with `chosen`.
