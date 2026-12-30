Several tasks want to use the same thing: a counter, a cache, the messages in a chat. Heron has no shared variables. It has a machine that everyone can ask.

## A machine that is running

In [Part 3](/book/machines/) you applied machines to lists. You can also `start` one. It then waits for questions, and answers them one at a time:

```heron run counter
Command = Visit ⊎ Look
Counter = Counter ℤ

counter : Command ⇝ ℤ
  Counter 0
  Counter n ? Visit  ! n + 1  ⇒ Counter (n + 1)
  Counter n ? Look   ! n      ⇒ Counter n
  _         ? ⊣      ⇒ ⊣

main : List Text → Task 𝟙 ✗ Text needs print
  _ ⇒
    visits ← start counter
    ada    ← start (arrives visits 3)
    bo     ← start (arrives visits 2)
    ← wait ada ▷ (✗ Fault why ✗ why)
    ← wait bo ▷ (✗ Fault why ✗ why)
    n ← Look @ visits
    ← decimal n ⧺ " visits\n" @ print

arrives : Service Command ℤ × ℤ → Task 𝟙
  _, 0      ⇒ ! ()
  visits, n ⇒
    _ ← Visit @ visits
    ⇒ arrives visits (n - 1)
```

`start counter` gives a `Service Command ℤ`: something you can send a `Command` and that answers with an `ℤ`. You ask it with `@`, like a port. Any task that holds the service can use it.

A service answers each question exactly once, so the compiler checks that each rule of the machine sends exactly one value.

## No race

Two people take the last 80 from the same account at the same time. With a shared variable, both look, both see enough money, and both take it. Here, looking and taking are one step:

```heron run last_money
Order   = Put ℤ ⊎ Take ℤ
Reply   = Balance ℤ ⊎ Refused ℤ
Account = Account ℤ

account : Order ⇝ Reply
  □ Account n ⊃ n ≥ 0
  Account 100
  Account n ? Put k   ! Balance (n + k)  ⇒ Account (n + k)   when k > 0
  Account n ? Take k  ! Balance (n - k)  ⇒ Account (n - k)   when k > 0 ∧ k ≤ n
  _         ? ⊣       ⇒ ⊣
  Account n ? _       ! Refused n        ⇒ Account n

main : List Text → Task 𝟙 needs print
  _ ⇒
    shared ← start account
    a ← Take 80 @ shared
    b ← Take 80 @ shared
    ← told a ⧺ told b @ print

told : Reply → Text
  Balance n ↦ "you have " ⧺ decimal n ⧺ " left\n"
  Refused n ↦ "only " ⧺ decimal n ⧺ " there\n"
```

The claim from the chapter on claims came along for free. It holds for the running service as well, no matter who asks what, and in which order.

> [!WHY]
> The rules of a machine are the only things that can happen to its state. To know how the account can change, you read four lines, not the whole program.

## Function, machine or service?

You now have all the parts, so here is how to choose:

| If it | Use |
|---|---|
| gives the same answer for the same input | a function |
| remembers something from one input to the next | a machine |
| is a machine that several tasks share | a service |
| reaches the outside world | a script |

Prefer the one that stands higher in the table. A function is the easiest to understand, to check and to reuse.

> [!TRY]
> Write a service that hands out numbers, a different one to everybody who asks. Can you claim that it never gives the same number twice? Claims speak about a single state. What would the state have to hold?
