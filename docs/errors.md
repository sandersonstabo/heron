# Heron errors

Every error has the same shape. The compiler reports one problem for each definition.

```text
[CODE]: one technical sentence, precise enough to act on

  file:line:column
  the source, with the exact expression marked

  why:   the chain of facts that led here, shortest first
  means: the same problem in plain words
  fix:   a change that would resolve it, only when there is one clear choice
```

A code is a name, not a number, so it can be read, searched and remembered. A code never changes meaning. `heron explain CODE` prints its part of `codes.md`: what it means, how to solve it, and a small program with the problem and one without. The tests check that every code has such a part, and that the examples do what they say.

The parts below the source are left out when there is nothing useful to say. The reasons are found only after a check has failed, so a correct program pays nothing for them.

## A missing transition

```text
[TRANSITION_UNDEFINED]: `door` has no rule for `Shut _ ? Lock _`

  door.heron:4:1
  4 | door : Key ⇝ ℤ
    | ^

  why:   the machine starts in `Open`          door.heron:5
         in `Open`, `Lock _` leads to `Shut`   door.heron:7
  means: The machine can be in this state when this input comes, and no rule says what happens.
  fix:   add a rule for it, or a last rule `_ ? _`.
```

The chain is the shortest way through the rules from the starting state to the problem. Guards are not looked at, so a chain can pass a rule whose guard never holds.

## A type mismatch

```text
[TYPE_MISMATCH]: this is List ℤ, but List Text is needed here

  names.heron:2:8
  2 |   us ↦ map us age
    |        ^

  why:   `map` takes (List A × (A → B)) and gives List B   prelude.heron:23
         `age` takes ℤ and gives ℤ                         names.heron:4
         `names` promises List Text                        names.heron:1
  means: A value of one type stands where another type is needed.
```

## Other reasons

- A failure that no type mentions names the function it comes from.
- A port that is missing in `needs` names the call that needs it.
- A `¹` value that is used twice shows every place that uses it.
- An unknown name, type or tag suggests the nearest one that can be seen, or the module of the standard library that gives it.
- A flaw in a guest language points into its text, also when that is a file of its own.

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

It costs nothing until there is a fault: the functions are found by reading the stack, with a table of names inside the program. Values are not shown. A release build has no such table and prints only the first line.

A script that gets `✗ Fault message` from another one gets only the first line, in both profiles, so a program does the same in both.

## For people and for agents

The terminal shows the form above. With `--json` a command prints a list of the same problems, one object for each, and an empty list when `check` or `lint` finds nothing:

```text
{"code", "sentence", "file", "line", "column", "source", "why": [{"text", "file", "line", "column", "source"}], "means", "fix"}
```

A problem that has no place, such as a missing file, leaves out the place.

This split follows Krishnamurthi and Flatt, *Type-Error Ablation and AI Coding Agents*, 2026. In their main experiment agents fixed 47.8% of type errors when shown one location and 52.8% when shown the whole chain. They call the result very preliminary.
