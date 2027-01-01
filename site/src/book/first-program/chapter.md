A program needs a place to start and a way to say something. This chapter has both, and explains every mark in the smallest Heron program.

## Saying hello

```heron run hello
main : List Text → Task 𝟙 needs print
  _ ⇒ ← "Hello, world!\n" @ print
```

Save it as `hello.heron` and run it:

```sh
heron run hello.heron
```

Two lines, and quite a few symbols. Take them from left to right.

- `main` is where a program starts.
- `:` means *has the type*. What follows says what `main` takes and gives.
- `List Text` is what it takes: the words you typed after the program's name.
- `→` separates what goes in from what comes out.
- `Task 𝟙` is something to do that has nothing to report afterwards. `𝟙` is the type with a single value, so it carries no news.
- `needs print` lists what the task may use. Here it may write to the terminal, and that is all.

The second line is a **rule**. `_` accepts any words and ignores them. `⇒` leads to what should be done. `←` does it. `@ print` sends the text to the terminal.

> [!WHY]
> Many languages let any line of code print, delete a file or open a connection. In Heron the first line of a program is an honest list. If `main` tried to read a file, the compiler would stop you until the type said `needs read`.

That is easy to try:

```heron wrong sneaky
main : List Text → Task 𝟙 ✗ Text needs print
  _ ⇒
    t ← "diary.txt" @ read ▷ (✗ e ✗ explained e)
    ← t @ print
```

The message has the same shape as every message in Heron. It has a code you can look up, the exact place, what it means in plain words, and a fix. This one is certain enough that `heron fix` applies it for you.

## Typing the symbols

You do not need a special keyboard. Each symbol has a plain spelling, and `heron fmt` turns it into the symbol:

| You type | You get | | You type | You get |
|---|---|---|---|---|
| `->` | `→` | | `\|->` | `↦` |
| `=>` | `⇒` | | `\|<` | `←` |
| `\|>` | `▷` | | `++` | `⧺` |
| `/=` | `≠` | | `<=` | `≤` |

The [Syntax page](/syntax/) has them all, with an example for each.

## Using the words

A rule can look at what it was given. This program has two:

```heron run greet Ada Bo
main : List Text → Task 𝟙 needs print
  []    ⇒ ← "Hello, whoever you are!\n" @ print
  names ⇒ ← "Hello, " ⧺ join names " and " ⧺ "!\n" @ print
```

`[]` is the empty list, so the first rule is for when there are no words. Otherwise the second rule calls them `names`. `join` puts `" and "` between them, and `⧺` joins two texts.

## When there is nothing to do

Many programs take text in and give text back. For those, `main` can be a plain function. Heron reads the input, calls it, and prints the answer:

```input shout
stand still
```

```heron run shout
use std/text/text (upper)

main : Text → Text
  input ↦ upper input
```

Notice the arrow in the rule. A function gives a value with `↦`. A script goes on to do something with `⇒`. You will see the difference everywhere in this book.

`use` brings in a function from the standard library, which is part of the compiler. There is nothing to install.

> [!TRY]
> Change `greet` so that it says "Hello, Ada, you are first!" when there is exactly one name. A pattern such as `[name]` matches a list with one item.
