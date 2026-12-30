So far our programs have mostly worked things out. Now they do things: read, write, ask and wait. The surprise is that a Heron program never really *does* anything. It describes what to do, very precisely.

## Steps in order

```heron run copy
main : List Text → Task 𝟙 ✗ Text needs read, write, print
  _ ⇒
    ← ("note.txt", "stand still\n") @ write ▷ (✗ e ✗ explained e)
    size ← copied "note.txt" "copy.txt" ▷ (✗ e ✗ explained e)
    ← "copied " ⧺ decimal size ⧺ " characters\n" @ print

copied : Text × Text → Task ℤ ✗ FileError needs read, write
  from, to ⇒
    t ← from @ read
    ← (to, t) @ write
    ! scalars t
```

A rule of a **script** uses `⇒`, and below it stand steps, one on each line, done in order:

| Step | What it does |
|---|---|
| `t ← task` | does the task, and calls its result `t` |
| `← task` | does a task that has nothing to tell |
| `x = value` | names a value, nothing is done |
| `! value` | ends, and gives the value |
| `⇒ task` | ends by doing one last task |
| `✗ value` | ends with a failure |

If `read` fails, `copied` stops there and fails too. Its type says so.

## A task is a value

Look at the type of `copied`. It gives a `Task ℤ`. Calling it does not copy a file. It gives a **description** of copying, which is a value like a number or a list. `←` is what makes it happen.

That sounds like splitting hairs until you use it:

```heron run later
main : List Text → Task 𝟙 needs print
  words ⇒
    ← both (say "one") (say "two") @ print
    ← chosen words

both : Text × Text → Text
  a, b ↦ a ⧺ b

say : Text → Text
  t ↦ t ⧺ "\n"

chosen : List Text → Task 𝟙 needs print
  words ⇒
    farewell = "goodbye\n" @ print
    question = "are you still there?\n" @ print
    ⇒ words ▷ ([] ↦ farewell; _ ↦ question)
```

`farewell` and `question` were both made. Only one was done. You can keep tasks in a list, pass them to a function, or decide not to do them.

> [!WHY]
> A function promises the same answer for the same input. A clock cannot promise that. But the *description* "look at the clock" is always the same. By working with descriptions, Heron can have both: every function stays honest, and programs still do things.

## Functions inside, scripts outside

A script can call functions. A function cannot do a task. So the doing gathers at the edge of a program, and the thinking in the middle:

```heron run report
use std/data/list (sum)

main : List Text → Task 𝟙 needs print
  _ ⇒ ← report [3, 0, 12] @ print

report : List ℤ → Text
  counts ↦ join (map counts row) "" ⧺ "total " ⧺ decimal (sum counts) ⧺ "\n"

row : ℤ → Text
  0 ↦ "none\n"
  n ↦ decimal n ⧺ "\n"
```

`report` can be tried on any list, needs no files, and can have laws. `main` is so thin that there is little to get wrong. Keep it that way as a program grows. It is the best advice in this chapter.

## Handling a failure with another task

A choice after a task may do something in turn, with `⇒`:

```heron run fallback
main : List Text → Task 𝟙 needs read, print
  _ ⇒
    t ← "missing.txt" @ read ▷ (✗ e ⇒ noted e)
    ← t @ print

noted : FileError → Task Text needs print
  e ⇒
    ← explained e ⧺ "\n" @ print
    ! "using the usual settings\n"
```

> [!TRY]
> Write a script that reads two files and prints the longer one. Which part of it can be a function?
