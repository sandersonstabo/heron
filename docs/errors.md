# Heron errors

Every error has the same shape. The compiler prints the sentence, the place and the marked source. It reports one problem for each definition. The `why`, `means` and `fix` lines, `heron explain`, `--json` and traces of running programs are designed and not built.

```text
[CODE]: one technical sentence, precise enough to act on

  file:line:column
  the source, with the exact expression marked

  why:   the chain of facts that led here, shortest first
  means: the same problem in plain words
  fix:   a change that would resolve it, only when there is one clear choice
```

A code is a name, not a number, so it can be read, searched and remembered. A code never changes meaning. `heron explain CODE` prints its rule from the core and a small example.

## A missing transition

```text
[TRANSITION_UNDEFINED]: δ is not total for `door`: no rule covers (Shut 2, Lock 0)

  door.heron:7:3
  7 |   Shut 1 ? Lock _   ⇒ Open
    |        ^ covers Shut 1 only

  why:   Open ─ Lock 2 → Shut 2      door.heron:5
         Shut 2 ─ Lock 0 → nothing
  means: once `door` is shut with anything but 1, a Lock has nowhere to go
```

Each line of the chain starts in the state where the line before it ended. It is the shortest sequence the search found that leads from the starting state to the problem. When the search finds none, the error shows the state and input alone and says so. A rule that is only not shown to hold gets a different code from one with a counterexample.

## A type mismatch

```text
[TYPE_MISMATCH]: cannot unify List ℤ with List Text in the result of `names`

  users.heron:12:9
  12 |   us ↦ map us age
     |        ^^^^^^^^^^ List ℤ

  why:   `age` gives ℤ                      users.heron:4
         `map` gives a List of what `age` gives
         `names` promises List Text         users.heron:11
```

## While running

```text
[FAILURE_UNHANDLED]: `load` failed with NotFound "config.json" and `main` does not handle it

  load ? p                 config.heron:8    p = "config.json"
  main                     app.heron:3
  2 calls inside std.disk hidden, --full shows them
```

A trace shows the program's own code only. Runs of library calls and repeated recursion fold into one line that says how many were hidden. For a machine, the trace is the last inputs it received and the states it went through, because those explain its state and a call stack does not. The number of inputs kept is fixed, and `heron dev` keeps more than a release build.

## For people and for agents

The terminal shows the form above. `--json` gives the same error with every step of the chain, each with its place and type, and nothing folded.

This split follows Krishnamurthi and Flatt, *Type-Error Ablation and AI Coding Agents*, 2026. In their main experiment agents fixed 47.8% of type errors when shown one location and 52.8% when shown the whole chain. They call the result very preliminary.
