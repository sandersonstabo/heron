"An age between 0 and 150." "A percentage." "A port number." We say such things in documents and then write `Int` in the code. In Heron the limits are part of the type.

## Numbers with limits

```heron run percent
Percent = 0‥100

main : List Text → Task 𝟙 needs print
  _ ⇒ ← bar 30 ⧺ "\n" ⧺ bar 100 ⧺ "\n" @ print

bar : Percent → Text
  p ↦ join (blocks (p / 10)) "" ⧺ " " ⧺ decimal p ⧺ "%"

blocks : ℕ → List Text
  0 ↦ []
  n ↦ "■" ∷ blocks (n - 1)
```

`0‥100` is the type of the whole numbers from 0 to 100, both ends included. Leave out an end for no limit: `1‥` is everything from one up, and `ℕ` is short for `0‥`.

`bar 130` does not compile. And look at `blocks (p / 10)`: it needs a number that is not negative, and nobody checks that while the program runs. The compiler worked it out. `p` is at least 0, so `p / 10` is too.

## The compiler does the sums

It follows arithmetic, and it says so when a result may leave the range:

```heron wrong too_much
Percent = 0‥100

raised : Percent → Percent
  p ↦ p + p / 2
```

It is right. For 80 this would be 120. You have to decide what should happen, and a guard is how you say it:

```heron run raised
Percent = 0‥100

main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (raised 40) ⧺ " " ⧺ decimal (raised 80) ⧺ "\n" @ print

raised : Percent → Percent
  p ↦ p + p / 2   when p + p / 2 ≤ 100
  _ ↦ 100
```

Behind the guard the compiler *knows* that the sum is at most 100, so the first rule is fine.

> [!WHY]
> Usually you check a number at the door, and then again further in, because you no longer remember whether you did. Here the check leaves a trace in the type. After it, everyone can see that the number is good, and nobody has to check again. Nothing is tested while the program runs, so it is also free.

## Coming from outside

A number that someone typed can be anything. Bring it into a range with a pattern:

```heron run volume 7 70
use std/number/integer (whole)

Volume = 0‥11

main : List Text → Task 𝟙 needs print
  words ⇒ ← join (map words tried) "" @ print

volume : ℤ → Maybe Volume
  n ∈ 0‥11 ↦ Some n
  _        ↦ None

tried : Text → Text
  t ↦ volume (whole t ▷ (n ↦ n; ✗ _ ↦ -1)) ▷ (
      Some v ↦ "volume " ⧺ decimal v ⧺ "\n";
      None   ↦ "it only goes to 11\n")
```

`∈` asks whether the number is in the range. In that rule, `n` is a `Volume`.

You can also force a number into a range. `n mod 12` is always in `0‥11`, and the compiler knows that too.

## Places in an array

The most useful range is a place in an array:

```heron run places
main : List Text → Task 𝟙 needs print
  _ ⇒ ← day 0 ⧺ " " ⧺ day 6 ⧺ " " ⧺ day 9 ⧺ "\n" @ print

days : Array Text = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

day : ℕ → Text
  n ↦ item_at days (n mod #days)   when #days > 0
  _ ↦ "never"
```

Reading outside an array stops a program. `heron proof` lists the places where the compiler could not show that an index is safe, so you know where to look.

> [!TRY]
> Give a date three fields with ranges for month and day. Which nonsense is now impossible, and which still slips through? What would it take to rule out 30 February?
