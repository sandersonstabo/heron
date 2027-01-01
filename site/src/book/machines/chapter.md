A function forgets everything between two calls. A door does not: whether a push opens it depends on whether it was unlocked before. For things that remember, Heron has machines.

## Mealy's idea

In 1955 George Mealy described a machine with a handful of states. It receives inputs one at a time. For each it sends an output and moves to a next state, and both depend only on the state it is in and the input that came. That is all, and it describes a surprising part of the world: doors, lifts, games, connections, forms, orders.

Heron writes such a machine down directly:

```heron run turnstile
Event = Coin ⊎ Push
Gate  = Locked ⊎ Unlocked

turnstile : Event ⇝ Text
  Locked
  Locked   ? Coin  ! "unlocked"      ⇒ Unlocked
  Locked   ? Push  ! "pay first"     ⇒ Locked
  Unlocked ? Push  ! "walk through"  ⇒ Locked
  Unlocked ? Coin  ! "already paid"  ⇒ Unlocked
  _        ? ⊣     ⇒ ⊣

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join ([Push, Coin, Push, Push] ▷ turnstile) "\n" ⧺ "\n" @ print
```

`⇝` is the arrow of a machine. This one receives an `Event` and sends a `Text`.

The first line below the type is the state it **starts** in. Then come the rules, and each reads as a sentence:

```text
Locked     ?  Coin       !  "unlocked"   ⇒  Unlocked
in state      on input      send            go to state
```

`⊣` is the end of the input. The last rule says that in any state, the machine stops there.

`▷` runs it on a list, and gives the list of what it sent.

## The missing case

What makes this more than a nice notation? Take one rule away:

```heron wrong stuck
Event = Coin ⊎ Push
Gate  = Locked ⊎ Unlocked

turnstile : Event ⇝ Text
  Locked
  Locked   ? Coin  ! "unlocked"      ⇒ Unlocked
  Locked   ? Push  ! "pay first"     ⇒ Locked
  Unlocked ? Push  ! "walk through"  ⇒ Locked
  _        ? ⊣     ⇒ ⊣
```

The message names the pair that is missing, and the shortest way to get there. *What if someone throws in a second coin?* That is the question that a careful colleague would ask in a review. Here the compiler asks it, about every state and every input.

> [!WHY]
> Most programs have states without naming them. They are spread over a few flags: `is_loading`, `has_error`, `is_open`. Nobody can say how many combinations there are, or what should happen in each. A machine makes you say, and then holds you to it.

## States that carry something

A state is ordinary data, so it can have fields. This machine counts coins until there are enough:

```heron run vending
Coin  = Coin (1‥)
State = Paid ℤ

vending : Coin ⇝ Text
  Paid 0
  Paid n ? Coin c  ! "here you are"               ⇒ Paid (n + c - 30)   when n + c ≥ 30
  Paid n ? Coin c  ! decimal (30 - n - c) ⧺ " to go"  ⇒ Paid (n + c)
  _      ? ⊣       ⇒ ⊣

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join ([Coin 10, Coin 5, Coin 20, Coin 25] ▷ vending) "\n" ⧺ "\n" @ print
```

There are endlessly many states now, one for each amount, and still only two kinds of rule.

## Sending more, or nothing

A rule may send several values, or none. This one takes the repeats out of a list:

```heron run changes
Last = Nothing ⊎ Seen ℤ

changes : ℤ ⇝ ℤ
  Nothing
  Nothing ? n  ! n  ⇒ Seen n
  Seen m  ? n  ⇒ Seen m         when n = m
  Seen _  ? n  ! n  ⇒ Seen n
  _       ? ⊣  ⇒ ⊣

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map ([4, 4, 7, 7, 7, 4] ▷ changes) decimal) " " ⧺ "\n" @ print
```

> [!TRY]
> A traffic light goes green, yellow, red, and then red with yellow. Write it as a machine that receives ticks. Then add a button for pedestrians. Which new rules does the compiler ask for?
