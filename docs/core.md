# Heron core

Heron has three kinds of runtime value: data, functions and machines. Every construct in the surface language translates into the core described here. A feature that cannot be translated does not belong in the language.

Nothing here is proved yet. Statements that still need a proof, or that the compiler does not check yet, are listed at the end.

## Types

| Form | Meaning |
|---|---|
| `𝟙`, `𝟘` | The type with the single value `()`, and the type with no value |
| `A × B` | Product |
| `T = X A ⊎ Y B` | Tagged disjoint union, in a data definition only |
| `List A` | Finite sequence |
| `A → B` | Total function |
| `A ⇀ B` | Partial function, which may not return |
| `A ⇝ B` | Machine that receives values of `A` and sends values of `B` |
| `A ⇝¹ B` | Machine that sends exactly one `B` over its whole run and then halts, unless it fails |
| `T ✗ E` | The result may fail with an `E` |
| `T¹` | A `T` that must be used exactly once |
| `T needs R` | The machine uses the ports in `R` |
| `∀ A. T` | Polymorphic type. `∀` stands only at the start of a signature |

`∪` is for sets, and `∅` is the empty set. The empty list is `[]`. A set is not a value. It stands only to the right of `∈`, `∉` or a definition's `=`. Its members come from ranges of integers or characters, and a text there means the set of its characters.

### Data in the total part

Data may refer to itself, but not to the left of an arrow. `D = Pack (D → 𝟘)` is rejected, because a total function could then call itself through the data and never return, without any visible recursion.

### Equality

`=` works on data built from integers, characters and text. It does not work on functions, machines, `F64`, any data that holds one of them, or a type variable. A polymorphic function that compares takes the comparison as an argument.

## Numbers

- `ℤ` is unbounded. An implementation stores it in a machine word when the value fits.
- `ℕ` is the subset of `ℤ` with `n ≥ 0`. `a‥b` is the set of integers from `a` to `b` inclusive.
- `ℤ64` is the subset from -2⁶³ to 2⁶³ - 1. Its arithmetic must be proved to stay in range, or the program must name how it overflows. That includes dividing the smallest value by -1.
- `/` rounds down and `mod` takes the sign of the divisor, so `(a / b) * b + a mod b = a`. The divisor must be proved not to be zero.
- `scalar n` must be given a proof that `n` is a Unicode scalar value.
- `F64` is IEEE 754 binary64. It has no `=`, because IEEE equality is not reflexive. Programs name the comparison they want.

## Text

`Text` is a sequence of Unicode scalar values. `#` is not defined on `Text`. A program asks for `bytes`, `scalars` or `graphemes`. A machine that receives `Char` can be given a `Text`, which it receives one scalar at a time.

## Functions

A function is a list of rules tried from top to bottom. Rules are not equations, because a later rule applies only where no earlier one was chosen. The rules must cover the argument type. A rule that no value can reach is an error.

Evaluation is strict and goes from left to right. Choosing a rule and running it are separate steps:

1. The pattern is matched. If it does not match, the next rule is tried.
2. The guard is evaluated. If it is `False`, the next rule is tried.
3. The rule is chosen. The names in `where` are computed in order, and then the result.

A failure in any step is a failure of the whole function. It never causes another rule to be tried.

`f a b` abbreviates `(a, b) ▷ f`. For functions `x ▷ (f ⨟ g) = (x ▷ f) ▷ g`.

A `→` function must terminate for every argument of its type, including every function it could be passed. It terminates by recursion on a structurally smaller argument, or by a measure that decreases in a well-founded order. A decreasing integer is not enough without a lower bound. Otherwise its type is `⇀`. A `→` function cannot call a `⇀` function or be given one. The check covers functions and the machines they run as one call graph.

The compiler shows this by size-change termination: along every endless chain of calls, something would have to get smaller endlessly. It knows these measures:

- An argument is a part of the one before.
- An argument is less deeply nested. The length of a list does not count towards its depth, so a filtered or regrouped list is not deeper.
- A whole number, or a difference of numbers, goes down while a guard keeps it above a bound.

What a polymorphic function hands to a function argument must come from its other arguments, because its type lets it make nothing else. This is how `map ts f` is known to call `f` on parts of `ts`.

A function that finishes for a reason outside these can say so:

```
settle : Type × Solved → Type
  trust finishes
```

`trust` is an assumption, not a proof. If it is wrong, the program can run forever, and nothing else goes wrong.

## Failures

The part after `✗` is a set of data types. `✗ E ⊎ F` means a failure is an `E` or an `F`. The tags of different data types are different, so the two can always be told apart, and naming the same type twice changes nothing. A function that fails less than a type allows can be used there.

A choice directly after `▷` can handle failures:

```
from_hex t ▷ (n ↦ n; ✗ NotHex _ ↦ 0)
```

A rule that starts with `✗` receives a failure of the expression to the left of `▷`. The other rules receive its value. The rules for one failure type must cover it, and that type then leaves the row. A type that no rule names stays in the row. `✗ _` handles everything. A failure raised inside the choice itself is not caught by it.

## Values used exactly once

`T¹` is the type of a `T` that must be used exactly once on every path. Data that holds one must be used exactly once too. The compiler rejects a rule that drops it, uses it twice, or uses it in only some choices, and a function kept for later cannot hold it. A function with type variables cannot be given one, because its type does not say whether it copies.

`once` makes a `T¹` from a value of a data type and `spent` takes it back. A file that gives neither the tags of `T` nor a function that skips a step decides in this way how its `T¹` may be used.

An array is made as `(Array A)¹`. Since there is only one user, `put_at` changes it in place and is still a function: nobody can see the old array. `freeze` gives an `Array A`, which can be shared and no longer changes. An index outside the array stops the program.

A failure that passes through a function abandons the values it held.

## Machines

A machine is a tuple `(S, s₀, δ)`. The states `S` are tagged data and may be infinite. This extends Mealy's machines, which are finite and send exactly one output per input. For a machine of type `A ⇝ B ✗ E needs R`:

```
Input  = A ⊎ {⊣}
Event  = B ⊎ {(p, v) | p ∈ R, v a value p accepts}
δ      : S × Input → List Event × Ending
Ending = continue s ⊎ again s ⊎ halt ⊎ fail e
```

`δ` is a total function, so a step always finishes. A rule writes it like this:

| Marks, in this order | Meaning |
|---|---|
| `! v` and `! v @ p`, any number | The events, in order |
| `⇒ s` | `continue s`: wait for the next input in state `s` |
| `⇒ s ↩` | `again s`: handle the same input again in state `s` |
| `⇒ ⊣`, or no ending after a `!` | `halt` |
| `✗ e` | `fail e`. The events before it have already happened |

- Every input sequence is followed by `⊣`, once. `⊣` is not a value, so a variable never matches it. `⊣` and `_` do.
- Every pair of state and input must have a rule. A missing pair is a compile error that names the pair, and so is a rule that can never apply.
- A step on `⊣` must halt, fail or go again. No machine waits for input after `⊣`.
- Going again must make progress. The compiler rejects a cycle of state tags joined by `↩`. That also rejects some machines that would finish, and those need a measure.

Together these mean that a machine given finite input stops. A machine that uses no ports can then be applied like a function. Applying `A ⇝ B` to a `List A` gives a `List B`, and applying `A ⇝¹ B` gives a `B`.

A machine is `⇝¹` when every ending that halts follows exactly one `B`, and no rule that continues, goes again or fails sends a `B`. Port traffic does not count. On endless input it may never send. `⇝¹` counts over the whole run. It does not mean one output per input.

### In sequence

`m ⨟ n` is driven by its events. Each `B` that `m` sends is handled by `n` completely before `m` does anything else.

- When `m` halts, `n` receives `⊣`.
- When `n` halts, `m` is stopped at once and does nothing more. The composition has halted.
- When either fails first, the composition fails with that failure. `n` does not receive `⊣`.

The three rules only mention neighbours, so the grouping in `a ⨟ b ⨟ c` does not matter: both ways give the same events in the same order. `m ⨟ n` is `⇝¹` when `n` is.

`t ▷ (m ⨟ n)` and `(t ▷ m) ▷ n` are different programs. The second runs `m` to its end first. They agree when `m` does not fail and has no ports.

### In parallel

`m ∥ n` takes two `⇝¹` machines with the same input and is `⇝¹` itself. Each receives every input until it halts. When both have halted, the pair of their results is sent. For one input `m` goes first, so its failure wins. Machines that send many values have no such pairing, and need an operator that says how their outputs are matched.

### Equality of machines

Two machines are equal when every input sequence gives the same events, requests for input, halt or failure, in the same order. Machines are deterministic, so this is equality of what they do and no branching needs to be compared. Halting is part of it, because `⨟` can observe it. This is a law for reasoning, not something `=` can compute.

### Ownership

A state owns the machines it starts, and leaving the state cancels them. A state is left when its tag changes. A field that names a running machine keeps that machine, and replacing the field cancels it. How machines are started, how several event sources join into one input, and how cancellation is confirmed are not designed yet.

## Claims

`□ P` states that `P` holds in every reachable state of a machine. It is used only for that. Costs, uniqueness and ranges of arguments are contracts of a function and get their own notation.

`P` is a proposition, not an expression. It is built from comparisons of total functions that cannot fail, `∧`, `∨`, `¬` and `⊃`. A state pattern in it, such as `Go n`, is the proposition that the machine is in that state, and it binds `n` in what follows `⊃`.

The compiler checks that `P` holds in the initial state and that each transition preserves it. A true claim that is not preserved step by step is rejected until it is strengthened. The compiler reads claims of the form `□ Go n ⊃ P`, joined with `∧`, and `□ Bad ⊃ False` says that a state is never entered. It may use the guard of the rule, the guards of earlier rules that were not chosen, ranges of input and the names in `where`. `heron proof` lists what is proved, what is trusted, and what is checked while running. Claims cover safety only. They do not say that anything eventually happens.

Checking claims and guards is undecidable in general. The compiler decides a fixed fragment: patterns, and linear arithmetic over integers with constant bounds. Outside it the answer is "not shown". The compiler does not tell "not shown" from "false" yet, and gives no counterexample. A guard never counts towards covering a case, so a rule without one must follow.

## Separate checking

A definition is checked against the signatures of what it uses, never their bodies. Anything a caller may rely on, including totality, borrowing and facts used to remove a check, is part of the signature. A definition is checked again when a signature it uses changes. Definitions that call each other in a circle are checked for termination together.

## Programs

A program is a file with a `main`. The full form is a machine:

```
main : Event ⇝ Request

Event   = Arguments (List Text) ⊎ Found Text Text ⊎ Missing Text ⊎ NotText Text ⊎ Refused Text
Request = Read Text ⊎ Write Text (List ℤ) ⊎ WriteProgram Text (List ℤ) ⊎ Print Text ⊎ Report Text ⊎ Exit ℤ
```

The machine receives `Arguments` first. It sends requests, which are carried out in the order it sends them, and what comes back arrives as the next input. The program is a value that describes its effects, and nothing in it can reach a file in any other way. The compiler is itself such a machine.

A program that only transforms its input can be a function from `Text` to `Text`, or to `List ℤ` for raw bytes.

A file can be used as data: `use "page.html" as page` makes `page` the `Text` the file held when the program was compiled.

## Replacing code while it runs

Replacement swaps a whole set of definitions between two inputs, never one at a time. Two versions can each be total while a mixture of them is not.

- The new version must type check as a whole, including its connections. A machine whose input or output type changes is replaced together with its neighbours.
- A state is kept when it converts to the new state type and satisfies the new claims, which are checked on the actual value. Otherwise the machine restarts, and its owner is told, because a restart can repeat a visible effect.
- A call that is running finishes in the version it started in.
- `heron dev` keeps every check that a release build would remove with a proof.

## Not proved or not checked yet

- That a well typed program never reaches a state in which no rule applies, and that replacement preserves this
- That grouping does not matter for `⨟`
- That the termination check is right. It follows a known method, but the version here, with the two measures and the use of polymorphic types, has no written proof
- Ports, `∥` and `F64` are not in the compiler
- `ℤ` stops the program past 63 bits instead of growing
- A compiled program stops where the core asks for a proof: a zero divisor and a `scalar` out of range
