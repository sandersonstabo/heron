Files are missing, people type letters where numbers belong, and networks go down. A program that ignores this works until it matters. In Heron a failure is part of the type, so it cannot be ignored by accident.

## Two ways to end

```heron run age 36 nine
use std/number/integer (NotNumber, whole)

main : List Text → Task 𝟙 needs print
  words ⇒ ← join (map words answer) "" @ print

answer : Text → Text
  t ↦ whole t ▷ (
      n             ↦ "next year " ⧺ decimal (n + 1) ⧺ "\n";
      ✗ NotNumber t ↦ "`" ⧺ t ⧺ "` is not a number\n")
```

The type of `whole` is `Text → ℤ ✗ NotNumber`. It gives a whole number **or fails with** a `NotNumber`.

After `▷` stand the rules for both. A rule that starts with `✗` receives the failure. The others receive the value.

## Failing yourself

A rule can end with `✗` and a value where it would have had `↦`:

```heron run ticket 5 30 -2
use std/number/integer (NotNumber, whole)

Refusal = TooYoung ℤ ⊎ Impossible

main : List Text → Task 𝟙 needs print
  words ⇒ ← join (map words sold) "" @ print

price : ℤ → ℤ ✗ Refusal
  age ✗ Impossible     when age < 0
  age ✗ TooYoung age   when age < 7
  _   ↦ 120

sold : Text → Text
  t ↦ price_for t ▷ (
      cents         ↦ "that is " ⧺ decimal cents ⧺ "\n";
      ✗ TooYoung n  ↦ "come back in " ⧺ decimal (7 - n) ⧺ " years\n";
      ✗ Impossible  ↦ "nobody is that young\n";
      ✗ NotNumber _ ↦ "please give a number\n")

price_for : Text → ℤ ✗ NotNumber ⊎ Refusal
  t ↦ price (whole t)
```

Look at `price_for`. It calls two functions that can fail and handles neither. The failures simply pass through, and its type says which: `✗ NotNumber ⊎ Refusal`. You handle a failure where you know what to do about it, and pass it on everywhere else.

> [!WHY]
> Exceptions pass through as well, but silently. You find out which ones exist when one arrives. Error codes are visible, but every line in between has to hand them on. Here the types do the work of both: nothing is hidden, and nothing is in the way.

## The compiler keeps the list

Forget to mention a failure and the compiler tells you where it comes from:

```heron wrong hidden
use std/number/integer (whole)

double : Text → ℤ
  t ↦ 2 * whole t
```

Handle a failure that cannot happen and you hear about that too. So the list after `✗` is never too short and never out of date.

## When to use what

Heron has three ways to say "it did not work", and they mean different things.

- **`Maybe`** is for when having no answer is normal. The first item of a list may not exist, and there is nothing to explain.
- **`✗`** is for when something went wrong and the reason matters.
- **A fault** is for a mistake in the program itself, such as dividing by zero or reading past the end of an array. It has no place in any type, and it stops the program.

You cannot handle a fault in the function where it happens, and that is on purpose. A fault is not an event to plan for. It is a defect to remove, and [a later chapter](/book/finding-faults/) shows how Heron finds them for you.

## Failing at the edge

At the edge of a program, turn failures into something a person can read. `main` may fail with a `Text`, which goes to the error output, and the program then ends with status 1:

```heron run config
use std/format/toml (decode_at)

Settings = Settings {port : 1‥65535, name : Text}

main : List Text → Task 𝟙 needs print
  _ ⇒
    ← started "port = 8080\nname = \"reeds\"\n" @ print
    ← started "port = 99999\nname = \"reeds\"\n" @ print

settings : Text → Settings ✗ Text
  source ↦ decode_at "server.toml" source shape

started : Text → Text
  source ↦ settings source ▷ (s ↦ s.name ⧺ " on " ⧺ decimal s.port ⧺ "\n"; ✗ why ↦ why ⧺ "\n")
```

Check what comes from outside once, where it enters, and turn it into a type that cannot be wrong. Everything behind that point is free of worry.

> [!TRY]
> In `ticket`, add a rule so that children under 3 travel free. Does the order of the rules matter?
