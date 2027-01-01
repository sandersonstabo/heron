You will spend more time with the compiler than with this book, so get to know it early. It is meant to be asked, not feared.

## Commands you will use every day

| Command | What it does |
|---|---|
| `heron check` | reads your program and reports every problem, without running it |
| `heron run` | checks, builds and runs |
| `heron fmt` | lays out the code the standard way |
| `heron fix` | solves the problems that have only one sensible solution |
| `heron lint` | points out code that is correct but could be better |
| `heron test` | checks laws and looks for inputs that stop your program |
| `heron explain CODE` | tells you what a message means, with an example |
| `heron show` | finds functions in the library |

Without a file name, a command works on the folder you are in.

## Reading a message

Here is a function that forgot something:

```heron wrong forgotten
Weather = Sunny ⊎ Rainy ⊎ Foggy

advice : Weather → Text
  Sunny ↦ "take a hat"
  Rainy ↦ "take a coat"
```

Read it from the top:

1. **The code**, `RULE_MISSING`. It never changes meaning, so you can search for it or ask `heron explain RULE_MISSING`.
2. **One sentence** that says exactly what is wrong.
3. **The place** in your file, with the part that matters underlined.
4. **means**, the same thing for someone who sees it for the first time.
5. **fix**, a change that would solve it.

A misspelled name usually comes with the one you meant:

```heron wrong misspelled
main : List Text → Task 𝟙 needs print
  names ⇒ ← jion names ", " @ print
```

> [!WHY]
> The compiler reports what it knows and does not guess. When there is one certain fix, `heron fix` makes it. When there is a decision to take, such as what to say when it is foggy, it shows the place and leaves the decision to you.

## One way to lay out code

There are no settings for `heron fmt`. Every Heron program looks the same, so nobody has to discuss where the arrows go. It lines them up:

```heron check tidy
size : ℤ → Text
  0             ↦ "none"
  n ∈ 1‥9       ↦ "a few"
  n ∈ 10‥1000   ↦ "many"
  _             ↦ "lots"
```

It never changes what a program does, only its spaces and line breaks.

## Where are the comments?

There are none. Heron has no way to write a comment.

This surprises most people, so here is the reasoning. A comment says what the code should do, and nothing checks it. When the code changes, the comment stays, and now it is wrong. Heron gives you two things that cannot go stale in its place:

- **Names.** A function costs nothing, so give a step its own name when it needs explaining.
- **Laws.** They say what a function does, and the compiler tells you when that stops being true.

## Finding things

You do not have to remember what is in the library. Ask for a word and Heron tells you which modules give it:

```sh
heron show decode
heron show std/text/text
heron show std/text/text split
```

The first finds every module with a `decode`. The second lists a module. The third gives one signature with the names of its inputs.

> [!TRY]
> Run `heron explain` without a code. It lists every message the compiler has, in groups. Skim the group called *rules*. You will meet most of them in the next chapters.
