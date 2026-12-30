Input ends. A file has a last line, a caller hangs up. Many programs handle the middle well and get the end wrong. In Heron the end is an input like any other, and it has a name: `⊣`.

## One answer at the end

Some machines have nothing to say until they have seen everything. Their arrow is `⇝¹`, and they send exactly one value:

```heron run average
Seen = Seen ℤ ℤ

average : ℤ ⇝¹ Maybe ℤ
  Seen 0 0
  Seen sum n ? ⊣  ! Some (sum / n)      when n > 0
  Seen _ _   ? ⊣  ! None
  Seen sum n ? k  ⇒ Seen (sum + k) (n + 1)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← told ([4, 8, 15] ▷ average) ⧺ told ([] ▷ average) @ print

told : Maybe ℤ → Text
  Some n ↦ decimal n ⧺ "\n"
  None   ↦ "nothing to average\n"
```

Applied to a list, it gives that one value and not a list. The compiler checks the word *exactly*. A rule that stops without sending, or that sends twice, is an error.

## What was left unfinished

This is where ends go wrong. A reader collects letters into words, and gives each word when a space comes. But the last word has no space after it:

```heron run words
Reading = Reading (List Char)

pieces : Char ⇝ Text
  Reading []
  Reading []  ? ' '  ⇒ Reading []
  Reading cs  ? ' '  ! word cs  ⇒ Reading []
  Reading cs  ? c    ⇒ Reading (c ∷ cs)
  Reading []  ? ⊣    ⇒ ⊣
  Reading cs  ? ⊣    ! word cs  ⇒ ⊣

word : List Char → Text
  cs ↦ join (map (reverse cs) text) ""

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join ("stand  very still" ▷ pieces) "|" ⧺ "\n" @ print
```

You had to write a rule for `⊣` in state `Reading cs`, and at that moment you see the last word waiting there. In most languages it is just lost, and a user notices it a month later.

A `Text` can be given to a machine that receives `Char`, one character at a time.

> [!WHY]
> Every input sequence is followed by `⊣`, once, and every state must have a rule for it. So "what if it ends right here?" is asked for each state. It cannot be forgotten.

## Handing the input on

Sometimes an input tells you that something else has begun. The machine is then in the wrong state to deal with it. `↩` moves to another state and handles **the same input** there:

```heron run runs
State = Start ⊎ Digits ℤ ⊎ Other

numbers : Char ⇝ ℤ
  Start
  Start    ? c  ⇒ Digits 0 ↩   when c ∈ '0'‥'9'
  Start    ? ⊣  ⇒ ⊣
  Start    ? _  ⇒ Other
  Digits n ? c  ⇒ Digits (n * 10 + code c - code '0')   when c ∈ '0'‥'9'
  Digits n ? ⊣  ! n  ⇒ ⊣
  Digits n ? _  ! n  ⇒ Other
  Other    ? ⊣  ⇒ ⊣
  Other    ? _  ⇒ Start ↩

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map ("7 herons, 12 eels" ▷ numbers) decimal) " " ⧺ "\n" @ print
```

Two states that pass the same input back and forth would never end, so the compiler looks for such a circle and refuses it.

## When it cannot go on

A machine can fail, with `✗`, just like a function. What it sent before that stays sent:

```heron run strict
Level = Level ℤ

balanced : Char ⇝¹ 𝟙 ✗ Text
  Level 0
  Level n ? '('  ⇒ Level (n + 1)
  Level 0 ? ')'  ✗ "closed too often"
  Level n ? ')'  ⇒ Level (n - 1)
  Level 0 ? ⊣    ! ()
  Level n ? ⊣    ✗ decimal n ⧺ " left open"
  Level n ? _    ⇒ Level n

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map ["(a (b))", "(a))", "((a)"] judged) "" @ print

judged : Text → Text
  t ↦ t ⧺ ": " ⧺ (t ▷ balanced ▷ (() ↦ "fine"; ✗ why ↦ why)) ⧺ "\n"
```

> [!TRY]
> Extend `balanced` to square brackets. A number is no longer enough to remember. What should the state hold?
