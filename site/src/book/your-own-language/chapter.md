`html`, `sql` and `regex` are not built into the compiler. They are functions in the library. This chapter shows how such a function works by making a small language of our own.

## A language is a function

Say your program holds many small tables. As lists of lists they are hard to read. We would like to write this:

```text
table⟦
  heron | 95
  egret | 60
⟧
```

The name before `⟦` is a **reader**: a function that gets what stands between the brackets, and gives back data.

```file table.heron
gives table

use std/text/text (split, trim)

table : List Part → List (List Text) ✗ Flaw
  [Raw t]  ↦ map (keep (split t "\n") (line ↦ trim line ≠ "")) cells
  _        ✗ Flaw 1 0 "a table has no holes"

cells : Text → List Text
  line ↦ map (split line "|") trim
```

```heron run heights
use table

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map birds told) "" @ print

told : List Text → Text
  [name, height]  ↦ name ⧺ " is " ⧺ height ⧺ " cm\n"
  _               ↦ "?\n"

birds : List (List Text) = table⟦
  heron | 95
  egret | 60
⟧
```

The compiler ran `table` while it checked the program, and put the result where the brackets stood. When the program starts, there is no text left to read. It costs nothing.

## Saying what is wrong

A table where one row is longer than the others is surely a mistake. The reader can say so. It fails with a `Flaw`, which holds the number of the part, the place in it, and a sentence:

```file strict_table.heron
gives rows

use std/text/text (split, trim)

rows : List Part → List (List Text) ✗ Flaw
  [Raw t]  ↦ checked (split t "\n") 0 []
  _        ✗ Flaw 1 0 "a table has no holes"

checked : List Text × ℤ × List (List Text) → List (List Text) ✗ Flaw
  [], _, found            ↦ reverse found
  line ∷ rest, at, found  ↦ checked rest (at + scalars line + 1) (trim line = "" ▷ (
      True  ↦ found;
      False ↦ pair line (at + scalars line - scalars (trim line)) ∷ found))

pair : Text × ℤ → List Text ✗ Flaw
  line, at ↦ split line "|" ▷ (
      [name, height] ↦ [trim name, trim height];
      _              ✗ Flaw 0 at "a row has a name, a `|` and a height")
```

```heron wrong uneven
use strict_table

birds : List (List Text) = rows⟦
  heron | 95
  egret
⟧
```

This is an ordinary error of the compiler. It has a place, a line, and *your* words. Whoever uses your language never has to know that it was not there from the beginning.

> [!WHY]
> The reader is a total function without ports. So it always finishes, and it cannot read your disk while you compile. In many languages a macro can do anything a program can, and opening a project in an editor is enough to run a stranger's code. Here compiling someone else's code is only ever compiling.

## Holes

When there are holes, the reader gets more parts. For `greet⟦hello ⟨name⟩!⟧` they are:

```text
[Raw "hello ", Hole 0 "Text", Raw "!"]
```

You get the number of the hole and the name of its type. You do **not** get the code in it, and you do not get a value either, because there is none yet. What you can do is say where the value goes, with `hole 0`:

```file greeting.heron
gives greet

use std/data/list (try_map)

greet : List Part → List Text ✗ Flaw
  parts ↦ try_map parts piece

piece : Part → Text ✗ Flaw
  Raw t          ↦ t
  Hole n "Text"  ↦ hole n
  Hole n kind    ✗ Flaw n 0 ("a greeting takes a text here, not " ⧺ kind)
```

```heron run welcome
use greeting

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (hello "Ada") "" @ print

hello : Text → List Text
  name ↦ greet⟦Good morning, ⟨name⟩!
⟧
```

The compiler checks the data that comes back as if you had written it by hand. So a reader cannot make a program with a type error in it, and it cannot hide a call to something dangerous.

This is also how `html` keeps text and markup apart. It looks at the type of the hole. For a `Text` it puts in "a text, shown as text". For an `Html` it puts in the element itself.

## Languages that need to know something

`checked_query schema` was a reader with an input of its own. You can make those too:

```heron
reader birds = checked_query schema
```

All inputs but the last are given here, and the compiler gives the last one.

## Tidy on the inside

`heron fmt` can lay out your language as well. Write a function with the name of the reader and `_layout` behind it, which gives the lines as you would like to see them.

The formatter does not trust you. It runs the reader on the text before and after, and uses your layout only if both give the same data. A bug in a layout can make something ugly. It cannot change what a program means.

## When to make one

Not often. A function is easier to read for someone who is new, and good enough most of the time. A language is worth it when people already know it, like SQL, or when the thing you describe has a form that code hides, like a table, a grammar or a piece of music.

> [!TRY]
> Let `rows` refuse a height that is not a number. Then let it give `List (Text × ℤ)`, so that nobody has to read the number again.
