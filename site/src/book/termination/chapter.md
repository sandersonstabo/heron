Every function with a `→` finishes. You met that promise in [Functions that finish](/book/recursion/). This chapter is about how the compiler can keep it, since it is well known that no program can decide this for every other program.

## Not every program, only this one

Alan Turing showed in 1936 that no method can look at any program and always say whether it stops. That is true, and it is less of a problem than it sounds. The compiler does not have to answer for *every* program. It may say "I do not see it". Then you help, or you write `⇀`.

So there are three possible outcomes, and "wrong" should not be one of them:

- it is shown to finish,
- it is not shown, and you are told where,
- you say that it may run forever.

## Things that cannot shrink forever

The idea behind all of it: find something that gets smaller with every call, and that cannot get smaller forever.

A list is the simple case. In `x ∷ rest ↦ … rest`, the rest is a part of the list, and a list has an end. Numbers need more care. `n - 1` is smaller than `n`, but numbers go down forever below zero. Only together with a guard such as `n > 0` is there a floor.

```heron proof small
gives digits, gcd

digits : ℤ → ℤ
  n  ↦ 1 + digits (n / 10)   when n ≥ 10
  _  ↦ 1

gcd : ℕ × ℕ → ℕ
  shrinks _, b ↦ b
  a, b  ↦ gcd b (a mod b)   when b > 0
  a, _  ↦ a
```

`digits` needed no help. The compiler knows that `n / 10` is less than `n` when `n` is at least 10.

## Chains of calls

Functions call each other, and swap their arguments, and one of them grows while another gets smaller. Looking at each call alone is not enough.

The method that Heron uses is called **size-change termination**. Draw an arrow from each input to each input of the next call, and mark it when the value gets smaller on the way. Then ask: is there an endless road through these pictures on which nothing keeps shrinking? If every endless road would have to shrink something endlessly, there is no endless road. There are finitely many pictures, so this can be decided.

It treats all functions that call each other in a circle as one, together with the machines that they run.

## Saying it yourself

When the thing that shrinks is not one of the inputs, name it. `shrinks` takes the inputs and gives a whole number:

```heron run zeros
main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (zeros [0, 7, 0, 0] 0 0) ⧺ "\n" @ print

zeros : Array Byte × ℤ × ℤ → ℤ
  shrinks b, at, _ ↦ #b - at
  b, at, n  ↦ zeros b (at + 1) (n + extra)   when 0 ≤ at ∧ at < #b
      where extra = item_at b at ▷ (0 ↦ 1; _ ↦ 0)
  _, _, n   ↦ n
```

`at` goes up, so what goes down is the distance to the end.

At each call the rule is `old ≥ 0 ∧ new < old`. Notice what it allows: a step from zero to a negative number. Only the *next* step would be refused, so there is still an end, and countdowns do not need a special case for the last step.

## Two numbers at once

Some functions have no single number that shrinks. This one is famous for growing faster than almost anything:

```heron run ackermann
main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (ack 2 3) ⧺ "\n" @ print

ack : ℕ × ℕ → ℕ
  shrinks m, n ↦ (m, n)
  0, n  ↦ n + 1
  m, 0  ↦ ack (m - 1) 1                 when m > 0
  m, n  ↦ ack (m - 1) (ack m (n - 1))   when m > 0 ∧ n > 0
  _, n  ↦ n
```

A pair is compared from the left, like words in a dictionary. When `m` goes down, `n` may be anything. When `m` stays the same, `n` has to go down. Why does that end? `m` can only go down finitely often. After the last time, it stays the same, and then `n` can only go down finitely often.

## When the compiler does not see it

If you give a measure and the compiler cannot prove that it goes down, your program still compiles. The call is checked while the program runs. Here is a famous problem that nobody has solved, with a claim that is not true:

```heron stops hopeful
main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (steps 6) ⧺ "\n" @ print

steps : ℤ → ℤ
  shrinks n ↦ n
  1  ↦ 0
  n  ↦ 1 + steps (n mod 2 ▷ (0 ↦ n / 2; _ ↦ 3 * n + 1))
```

The promise is kept even so: the program ended. It ended with a fault, but it did not hang. `heron proof` lists every call that is checked in this way, and a call that was proved costs nothing.

## Trust me

There is a third way, `trust finishes`. It says that you know better, and nothing is checked. If you are wrong, the program can hang. Heron's own library does this seven times in the part that every program uses, and `heron proof` counts them each time, so that nobody forgets.

> [!WHY]
> Why so much work for a program that stops? Because of what hangs on it. A law is only worth something if both sides have an answer. A reader for a language runs inside the compiler, and must not hang it. A turn in a service ends. And a proof by induction, which is the next chapter, is itself a function that calls itself: if it did not have to finish, it could prove anything.

> [!NOTE]
> The method is known, from Lee, Jones and Ben-Amram in 2001. The version in Heron, with its two kinds of size and its use of polymorphic types, has no written proof of its own yet. It stands in the list at the [end of this part](/book/limits/).

> [!TRY]
> Write a function that takes the first item of a list and puts it last, again and again, `#xs` times. Which measure do you give it?
