Every way to the outside world is a **port**. You have used `print` and `read`. This chapter shows what they really are, and what you gain when they stand in the type.

## A typed question

A port is a question that somebody else answers. `x @ p` asks the question `x` at port `p`, and gives a task:

```heron
port read  : Text → Text ✗ FileError
port print : Text → 𝟙
port now   : 𝟙 → ℤ
```

`read` asks: what is in the file with this name? `now` asks nothing in particular, so its question is `()`.

## The type tells it all

`needs` lists every port that a script can reach, also through what it calls:

```heron run clock
main : List Text → Task 𝟙 needs now, print
  _ ⇒
    a ← () @ now
    b ← () @ now
    ← (b ≥ a ▷ (True ↦ "time goes on\n"; False ↦ "the clock was set\n")) @ print
```

The compiler checks that the list is complete. Leave one out and you get the message from chapter two. So you can trust what is *not* there. If a script does not need `write`, it writes nothing, and neither does anything it calls, at any depth.

> [!WHY]
> Imagine that you add a library for drawing charts, and it says `needs connect`. In most languages you would never know. Here it is the first thing you see.

## Asking for less

Because ports are visible, they push a design in a good direction. This script needs two:

```heron check wide
greeting : 𝟙 → Task 𝟙 needs now, print
  _ ⇒
    time ← () @ now
    ← (time / 3600000 mod 24 < 12 ▷ (True ↦ "good morning"; False ↦ "good day")) @ print
```

The interesting part, choosing the words, needs none. Take it out and you can check it for every hour of the day:

```heron test narrow
gives words_for

words_for : ℤ → Text
  time ↦ time / 3600000 mod 24 < 12 ▷ (True ↦ "good morning"; False ↦ "good day")

law words_for
  ∀ time. words_for (time + 86400000) = words_for time
```

The law says that a day later the greeting is the same.

## Groups

A server needs many ports. A name for the group keeps signatures short:

```heron check group
gives Storage, saved

ports Storage = read, write, remove

saved : Text × Text → Task 𝟙 ✗ FileError needs Storage
  name, t ⇒ ← (name, t) @ write
```

The library does the same. `needs http.Client` stands for everything that fetching a page takes. `heron show std/protocol/http Client` lists it.

## Your own ports

You can declare a port yourself. It says what your program wants to know, without saying where the answer comes from:

```heron check own
port temperature : Text → ℤ

advice : Text → Task Text needs temperature
  town ⇒
    degrees ← town @ temperature
    ! town ⧺ ": " ⧺ (degrees < 0 ▷ (True ↦ "wear wool"; False ↦ "bring a raincoat"))
```

There is no thermometer in sight. Who answers? That is the next chapter.

> [!TRY]
> Look at a program you wrote in another language and list its ports. Which functions need more of them than they should?
