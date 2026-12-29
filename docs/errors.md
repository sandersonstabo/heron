# Heron errors

Every error has the same shape. The compiler reports one problem for each definition.

```text
[CODE]: one technical sentence, precise enough to act on

  ╭─ file:line:column
4 │ the source
  │     ━━━━━━ what is wrong exactly here
  │ ────── a related place, and what it has to do with it
  ╵
  why:   facts from other places that led here, with their place
  means: the same problem in plain words
  fix:   a change that would resolve it

4 - the line as it is
4 + the line with the change

1 problem. The most useful next step.
```

A code is a name, not a number, so it can be read, searched and remembered. A code never changes meaning. `heron explain` lists them all, and `heron explain CODE` prints its part of `codes.md`: what it means, how to solve it, and a small program with the problem and one without. The tests check that every code has such a part, and that the examples do what they say.

The parts below the source are left out when there is nothing useful to say. The reasons are found only after a check has failed, so a correct program pays nothing for them.

## A missing transition

```text
[TRANSITION_UNDEFINED]: `door` has no rule for `Shut ? Lock`

  ╭─ door.heron:3:1
3 │ door : Key ⇝ ℤ
  │ ━━━━ no rule for `Shut ? Lock`
4 │   Ajar
  │   ──── the machine starts in `Ajar`
5 │   Ajar ? Lock ⇒ Shut
  │   ──── in `Ajar`, `Lock` leads to `Shut`
  ╵
  means: The machine can be in this state when this input comes, and no rule says what happens.
  fix:   add a rule for it, or a last rule `_ ? _`.
```

The chain is the shortest way through the rules from the starting state to the problem. Guards are not looked at, so a chain can pass a rule whose guard never holds.

## A type mismatch

```text
[TYPE_MISMATCH]: this is List ℤ, but List Text is needed here

  ╭─ names.heron:2:8
1 │ names : List ℤ → List Text
  │                  ───────── `names` promises List Text
2 │   us ↦ map us age
  │        ━━━━━━━━━━ this is List ℤ
3 │
4 │ age : ℤ → ℤ
  │ ─── `age` takes ℤ and gives ℤ
  ╵
  why:   `map` takes (List A × (A → B)) and gives List B   prelude.heron:224
  means: A value of one type stands where another type is needed.
```

Two long types are also written one above the other, with a line under the part that differs.

## Other reasons

- A failure that no type mentions names the function it comes from.
- A port that is missing in `needs` names the call that needs it.
- A `¹` value that is used twice shows every place that uses it.
- An unknown name, type or tag suggests the nearest one that can be seen, or the module of the standard library that gives it.
- A flaw in a guest language points into its text, also when that is a file of its own.

## Certain fixes

`heron fix` applies the changes that the reports show, and shows each one. `heron fix --check` shows them and changes nothing. A change is applied only when the problem is gone after it and the definitions it touches have no new problem. A change that needs a decision, such as a rule for a missing case, is shown in the report but never applied.

The same check decides what the last line of `heron check` says, so it promises only what `heron fix` does.

## Repeated problems

One name that is wrong in several places is one problem, and the report marks the places. Problems come in the order of the files and the lines.

## While running

A program that stops on a fault was built correctly, so the compiler cannot explain it beforehand. A debug build says which functions were running, the innermost first:

```text
[DIVISION_BY_ZERO]: a number was divided by zero

  share  a.heron:1
  deep   a.heron:4   30 times
  main   a.heron:25
```

- The line is where the function is defined, not the place inside it.
- A function that ended by calling another one had already left, and is not shown.
- Functions of the standard library are left out.
- When the stack is full, only the innermost part is read, and the list ends with `and more`.
- A fault on another core shows what ran there, followed by what waited for it.

In a terminal the message is red and the places are blue, by the same rules as above. A fault that a script catches has no colour in its text. It costs nothing until there is a fault: the functions are found by reading the stack, with a table of names inside the program. Values are not shown. A release build has no such table and prints only the first line.

A script that gets `✗ Fault message` from another one gets only the first line, in both profiles, so a program does the same in both.

## For people and for agents

The terminal shows the form above, with colours that the theme of the terminal chooses. Colour never says anything that the text does not say too. It is left out when the output is not a terminal, when `NO_COLOR` is set and when `TERM` is `dumb`. `--color=always` and `--color=never` decide it by hand. Lines fit the width of the terminal, and a wide line is cut around the marked part.

With `--json` a command prints a list of the same problems, one object for each, and an empty list when `check` or `lint` finds nothing:

```text
{"code", "sentence", "file", "line", "column", "source", "end_line", "end_column", "label", "why": [{"text", "file", "line", "column", "source"}], "means", "fix", "edits": [{"file", "line", "column", "end_line", "end_column", "text"}]}
```

The `edits` are the change that `fix` describes: each one replaces a part of a file by `text`. A problem that has no place, such as a missing file, leaves out the place.

This split follows Krishnamurthi and Flatt, *Type-Error Ablation and AI Coding Agents*, 2026. In their main experiment agents fixed 47.8% of type errors when shown one location and 52.8% when shown the whole chain. They call the result very preliminary.
