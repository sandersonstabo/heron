A machine moves through many states. Some should never be reached: a negative balance, a door that is open while the train moves. A **claim** says so, and the compiler checks every road that leads there.

## Always

`□` is read *always*. A claim stands above the starting state:

```heron run countdown
Go = Go ℤ

countdown : 𝟙 ⇝ ℤ
  □ Go n ⊃ n ≥ 0
  Go 3
  Go n ? ()  ! n  ⇒ Go (n - 1)   when n > 0
  _    ? _   ⇒ ⊣

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map ([(), (), (), (), ()] ▷ countdown) decimal) " " ⧺ "\n" @ print
```

Read it as: always, when the machine is in state `Go n`, then `n` is at least zero. `⊃` means *implies*.

## How it is checked

The compiler does not run the machine for a while and hope. It reasons in two steps:

1. The claim holds in the state where the machine starts.
2. If it holds before a rule, it holds after that rule. For every rule.

Together these cover any input, however long. It is the same thought as a row of dominoes: the first one falls, and each one knocks over the next.

## When it is not true

Take away the guard, and count down in twos:

```heron wrong overshoot
Go = Go ℤ

countdown : 𝟙 ⇝ ℤ
  □ Go n ⊃ n ≥ 0
  Go 3
  Go n ? ()  ! n  ⇒ Go (n - 2)
  _    ? ⊣   ⇒ ⊣
```

You get the shortest input that breaks it. Two steps, and it is below zero.

## Something worth claiming

```heron run account
Order   = Put ℤ ⊎ Take ℤ
Account = Account ℤ

account : Order ⇝ Text
  □ Account n ⊃ n ≥ 0
  Account 0
  Account n ? Put k   ! "ok"       ⇒ Account (n + k)   when k > 0
  Account n ? Take k  ! "ok"       ⇒ Account (n - k)   when k > 0 ∧ k ≤ n
  _         ? ⊣       ⇒ ⊣
  Account n ? _       ! "refused"  ⇒ Account n

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join ([Put 100, Take 30, Take 80, Put (-500)] ▷ account) ", " ⧺ "\n" @ print
```

The rule for `Put` asks for `k > 0`. Leave that out, and the compiler refuses the claim. It is right: someone could put in minus five hundred. It is an easy thing to forget, and the claim does not let you.

Now no order, and no row of orders, can bring this account below zero. The claim is proved before the program runs for the first time.

> [!WHY]
> You could check the balance in every rule. But a check while the program runs tells you that something went wrong. A claim tells you that it cannot.

## True, but not shown

Sometimes a claim is true and does not follow from one step to the next. Then the compiler tries all the states it can reach. If there are too many, it says that it does not know. The usual way out is to claim **more**. A stronger claim gives each step more to work with.

A claim says what never happens. It cannot say that something eventually *does* happen, such as that a lift arrives.

> [!TRY]
> A lift has a floor from 0 to 5 and a door that is open or closed. Claim that it only moves with its door closed. Which states do you need so that the claim can even be written?
