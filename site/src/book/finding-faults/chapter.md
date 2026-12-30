Types rule out many mistakes, and laws catch more. What is left are the inputs that nobody thought about at all. Heron goes looking for those by itself.

## You did not ask, but

This function has no law. Nobody claimed anything about it:

```heron broken share
gives share

share : ℤ × ℤ → ℤ
  total, people ↦ total / people
```

`heron test` calls every function that a file gives to others, with inputs of its own, and reports any that stops the program. Dividing by zero is a **fault**: a mistake that no type mentions.

There are two good answers, and the message names both. Fail in a way that the type shows, or refuse such an input in the type:

```heron test shared
gives share

share : ℤ × (1‥) → ℤ
  total, people ↦ total / people

law share
  ∀ total, people. share total people * people ≤ total
```

Now it is the caller who has to show that there is at least one person, and that is where the knowledge is.

## What can stop a program

There are few ways. A number is divided by zero. An index is outside an array. An array gets a negative size. A number is no character. And memory or the stack can run out. Anything else that goes wrong is a failure, and stands in the type.

When it does happen, a debug build shows the way there:

```text
[DIVISION_BY_ZERO]: a number was divided by zero

  share  bill.heron:1
  split  bill.heron:4
  main   bill.heron:9
```

## Is my law good enough?

Suppose you have a law. How do you know that it would catch a mistake? By making one. `heron break` makes many, one at a time, and shows those that nobody noticed:

```heron break half
gives clamp

clamp : ℤ × ℤ × ℤ → ℤ
  n, lo, _  ↦ lo   when n < lo
  n, _, hi  ↦ hi   when n > hi
  n, _, _   ↦ n

law clamp
  ∀ n, lo, hi. lo ≤ clamp n lo hi   when lo ≤ hi
```

The law only looks at the lower limit. So `heron break` can damage the rule for the upper one without anyone objecting, and it shows an input where you would see the difference. Add what is missing to the law, and the report becomes short.

> [!WHY]
> A green tick tells you that your checks passed. It does not tell you whether they check anything. This is the only honest way to find out.

## Leave it running

`heron test` uses the same inputs each time, so that it gives the same answer today and tomorrow. `heron fuzz` keeps going with new ones until you stop it or it finds something. What it finds is written to `found.cases`, and from then on `heron test` tries that input first.

```sh
heron fuzz --rounds=10
```

## The whole picture

| Question | Command |
|---|---|
| Do my laws hold, and is anything unsafe? | `heron test` |
| What is proved, and what do I take on trust? | `heron proof` |
| Would my laws notice a mistake? | `heron break` |
| Is there something rare that I missed? | `heron fuzz` |

> [!TRY]
> Run `heron break` on the `clamp` from the previous chapter, with its full law. Is there anything left that goes unnoticed? Does it matter?
