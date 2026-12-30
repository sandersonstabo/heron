Heron is a small language with one large promise: when your program compiles, a whole class of things has already been ruled out. No case was forgotten. No function runs forever by accident. Nothing reads a file unless its type says so.

That promise shapes everything else, so it is worth knowing where it comes from before you write any code.

## Two kinds of thing

Most programs mix two very different activities. They **work things out**, such as a price, a layout or the next move in a game. And they **do things**, such as reading a file, sending a reply or waiting for a second.

Working something out is easy to reason about. The same input gives the same answer, today and tomorrow. Doing something is harder, because the world can change, fail or be slow.

Heron keeps the two apart, in the types:

- A **function** works something out. It has no way to touch the world.
- A **script** does things. Its type lists every kind of thing it can do.
- Between them sits the **machine**, which remembers something from one input to the next, but still touches nothing.

> [!WHY]
> When the two are mixed, you can only find out what a piece of code does by reading all of it, and all that it calls. When they are apart, the first line tells you.

## A first look

You are not expected to follow this yet. Just notice how much of it reads like a description.

```heron run glance
clamp : ℤ × ℤ × ℤ → ℤ
  n, lo, _  ↦ lo   when n < lo
  n, _, hi  ↦ hi   when n > hi
  n, _, _   ↦ n

law clamp
  ∀ n, lo, hi. lo ≤ clamp n lo hi ∧ clamp n lo hi ≤ hi   when lo ≤ hi

main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (clamp 300 0 255) ⧺ "\n" @ print
```

`clamp` keeps a number between two others. The `law` below it says what must be true of every answer, and Heron does not merely test that. It proves it, for all whole numbers.

## And one thing to look forward to

Heron can hold other languages inside it. This is a web page, written as a web page, checked while your program is compiled:

```heron run teaser
use std/language/html

greeting : Text → Html
  name ↦ html⟦<h1>Hello, ⟨name⟩</h1>⟧

main : List Text → Task 𝟙 needs print
  _ ⇒ ← html_text (greeting "Ada <3") ⧺ "\n" @ print
```

Look at what happened to `<3`. Nobody had to remember to make it safe. The chapter [Languages inside Heron](/book/languages-inside/) shows this for HTML, SQL and more.

## How to read this book

The book goes from the simplest ideas to the machinery inside the compiler. Each chapter uses only what came before it.

- **Parts 1 and 2** are the core: values, functions, data and being certain.
- **Parts 3 and 4** add memory and the outside world.
- **Part 5** is about larger programs, and ends with a complete web service.
- **Part 6** goes under the surface: how termination is checked, how memory is given back, and how source becomes machine code. You can write Heron for years without it.

The programs are there to prove the point being made. Each one was compiled and run, and what you see below it is what it printed. When a program is marked *does not compile*, the message is what the compiler said.

> [!NOTE]
> Heron is young. It builds programs for Linux on x86-64, and the language still changes. The book says so when something is not finished.
