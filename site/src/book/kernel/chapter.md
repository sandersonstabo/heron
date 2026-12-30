We said "this is proved" many times. Who says that the compiler is right when it says so? This is the most mathematical chapter of the book. You can skip it and miss nothing for your daily work.

## Meaning

To prove something about programs, you first have to say what a program *means*, without pointing at a compiler. For a small part of Heron, the part with pure functions that finish, there is such a description. It is called the **kernel**.

It is small. All terms fit into a few lines:

```text
t  ::=  n  |  x  |  global g  |  K(t…)  |  [t…]  |  λ arms
     |  apply t t  |  match t (arms) (arms)  |  raise t  |  op(t…)
```

A number, a name, a tag with fields, a list, a function, a call, a choice, a failure, an operation. That is all. Everything else is translated into it. A machine becomes a function from a list of inputs to a list of outputs. A missing rule cannot be written.

## Two judgments

The first says what type a term has:

```text
Γ ⊢ t : A ! E
```

Read it as: *when the names in Γ have these types, t gives an A, or fails with one of E*. For a call it goes like this. If `f` has the type `A → B ✗ E`, and `x` has the type `A`, then `apply f x` gives a `B` and can fail with `E`. There is a line like that for each form above.

The second says what a term does. It ends in one of three ways: with a value, with a failure that carries a value, or with a fault. Notice what is missing. *Hanging* is not one of them.

## What one would like to prove

> Every closed term with a type evaluates to exactly one outcome. If it is a value, it has that type. If it is a failure, it is one of those in the type.

This one sentence holds most of what this book has promised. Nothing hangs. No case is missing. No failure comes as a surprise.

## Where we are

It is **not proved yet**. The kernel is written down, and it is written in Heron, as a program that you can run. For many examples, tests compare what the kernel says with what the compiler does, in both profiles. When the kernel cannot go on, it says `Stuck`, and a single `Stuck` would show that the sentence above is false. That such tests pass is evidence. You know by now what the difference is.

What is left to do, roughly:

| To prove | How one would go about it |
|---|---|
| every function finishes | by induction over the groups of functions, with a relation for functions as values |
| changing an array in place looks the same as making a new one | relate a memory with addresses and counts to the kernel, which has none |
| a secret cannot influence anything public | run two programs that differ only in the secret, and show that they stay equal |
| the translation keeps the meaning | for each step from your program to the kernel |

## Why there is a wall in your data

Now you can understand a rule that may have seemed odd. This type is refused:

```heron wrong looping
Loop = Loop (Loop → ℤ)
```

It is a type that holds a function from itself. What is so bad about it? With it you could write a function that never ends without any function calling itself. Take the function out of the `Loop`, and give it that very `Loop`. No check for recursion would see it. In logic this is the paradox of the barber who shaves everyone who does not shave himself.

So the arrows in your data have to have levels, and each function lives above the ones that it takes. Then there is a bottom, and an induction can begin.

> [!WHY]
> Why have a kernel at all, if nothing is proved with it yet? Because it shows where the language is unclear. If a feature cannot be described in a few lines here, then it is not understood well enough to be in the language.

> [!NOTE]
> The kernel leaves out tasks, ports, services, and functions with `⇀`. For those, this book describes what they do in words, and the tests say the rest.

> [!TRY]
> Read `match x rs hs` again. The first arms are for values, the second for failures. If an arm in `rs` fails, does `hs` catch it? You can check your answer with a choice after `▷`.
