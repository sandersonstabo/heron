A long job is easier as a row of small ones. Machines fit together end to end, and what comes out behaves as one machine.

## One after the other

`⨟` joins two machines. Whatever the first sends, the second receives:

```heron run pipeline
Ready = Ready
Last  = First ⊎ Seen ℤ

evens : ℤ ⇝ ℤ
  Ready
  Ready ? n  ! n  ⇒ Ready   when n mod 2 = 0
  Ready ? ⊣  ⇒ ⊣
  Ready ? _  ⇒ Ready

steps : ℤ ⇝ ℤ
  First
  First  ? n  ⇒ Seen n
  Seen m ? n  ! n - m  ⇒ Seen n
  _      ? ⊣  ⇒ ⊣

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map ([2, 3, 8, 5, 20] ▷ (evens ⨟ steps)) decimal) " " ⧺ "\n" @ print
```

`evens` lets 2, 8 and 20 through, and `steps` tells how far each is from the one before.

The types have to meet in the middle. The first sends an `ℤ` and the second receives one. If they do not, the compiler shows where the chain breaks.

## Nothing waits

You could also run `evens` over the whole list and then run `steps` over the result. The answer is the same, and yet it is a different program.

With `⨟`, every value goes all the way through before the next one is looked at. There is no list in between. That matters in three cases:

- **The input is large.** Only one value is on its way at a time.
- **The input never ends.** A chain can work on a connection that stays open for days.
- **The second machine has seen enough.** When it stops, the first is stopped too, and the rest is never read.

```heron run enough
Left  = Left ℤ
Ready = Ready

first_three : ℤ ⇝ ℤ
  Left 3
  Left 1 ? n  ! n  ⇒ ⊣
  Left k ? n  ! n  ⇒ Left (k - 1)
  _      ? ⊣  ⇒ ⊣

squares : ℤ ⇝ ℤ
  Ready
  Ready ? n  ! n * n  ⇒ Ready
  Ready ? ⊣  ⇒ ⊣

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map ([1, 2, 3, 4, 5, 6] ▷ (squares ⨟ first_three)) decimal) " " ⧺ "\n" @ print
```

## Who stops whom

There are three rules, and they only speak about neighbours:

1. When the first machine stops, the second receives `⊣`, and can say its last word.
2. When the second stops, the first is stopped at once.
3. When either fails, the whole chain fails with that failure.

> [!WHY]
> Because the rules only speak about neighbours, grouping does not matter. `(a ⨟ b) ⨟ c` does the same as `a ⨟ (b ⨟ c)`. So you can cut a chain anywhere, give a part a name, and nothing changes. That is what makes it safe to build large things from small ones.

## Functions, too

`⨟` also joins two functions, and then `x ▷ (f ⨟ g)` is `x ▷ f ▷ g`. The mark means the same in both cases: first this, then that.

> [!TRY]
> Write a machine that numbers lines and one that skips empty ones. Join them both ways around. Why do the results differ?
