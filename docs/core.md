# Heron core

Heron has three kinds of thing: data, functions and machines. Every construct in the surface language translates into the core described here. A feature that cannot be translated does not belong in the language.

## Types

| Form | Meaning |
|---|---|
| `𝟙`, `𝟘` | The type with one value, and the type with none |
| `A × B` | Product |
| `A ⊎ B` | Disjoint union. In a data definition each summand carries a tag |
| `List A` | Finite sequence |
| `A → B` | Total function |
| `A ⇀ B` | Partial function, which may not return |
| `A ⇝ B` | Machine that receives values of `A` and sends values of `B` |
| `A ⇝¹ B` | Machine that sends exactly one `B` and then halts, unless it fails |
| `T ✗ E` | The result may fail with an `E` |
| `T needs R` | The machine uses the ports in `R` |
| `∀ A. T` | Polymorphic type |

`✗` and `needs` are rows. A type that wraps another function or machine must carry its rows, so `retry : ∀ A B E R. ℕ × (A ⇝ B ✗ E needs R) → (A ⇝ B ✗ E needs R)`.

`∪` is reserved for sets, and `∅` is the empty set. The empty list is `[]`.

## Numbers

- `ℤ` is unbounded. An implementation stores it in a machine word when the value fits.
- `ℕ` is the subset of `ℤ` with `n ≥ 0`. `a‥b` is the set of integers from `a` to `b` inclusive.
- `ℤ64` is the subset `-2⁶³‥2⁶³-1`. Its arithmetic must be proved to stay in range, or the program must name how it overflows.
- Division requires a proof that the divisor is not zero, or returns a failure.
- `F64` is IEEE 754 binary64. It has no `=`, because IEEE equality is not reflexive. Programs name the comparison they want.

## Text

`Text` is a sequence of Unicode scalar values. `#` is not defined on `Text`. A program asks for `bytes`, `scalars` or `graphemes`.

## Functions

A function is a list of rules tried from top to bottom. Rules are not equations, because a later rule applies only where every earlier one failed. The rules must cover the argument type.

`f a b` abbreviates `(a, b) ▷ f`. Application is `x ▷ f`, and `f ⨟ g` is composition, so `x ▷ (f ⨟ g)` is `(x ▷ f) ▷ g`.

`where` names intermediate results. The guard is decided first, then each name is computed in order, and later ones may use earlier ones. If one fails, the rule fails. The pattern on the left must cover every value it can be given.

A `→` function must be shown to terminate, by recursion on a structurally smaller argument or by a decreasing measure. Otherwise its type is `⇀`. Only `→` functions may appear in a claim.

## Machines

A machine is a labelled transition system `(S, s₀, δ)`. The states `S` are tagged data and may be infinite. This extends Mealy's machines, which are finite and send exactly one output per input.

In state `s`, receiving `x`, the first matching rule fires. It may:

| Mark | Effect |
|---|---|
| `! v` | Send `v` |
| `! v @ p` | Send `v` to port `p` |
| `⇒ s'` | Continue in `s'`. Without it the machine halts |
| `↩ x` | Receive `x` again before the next input |
| `✗ e` | Fail with `e` and halt |

- `⊣` is the input received once, after the last value. A variable pattern matches any input that earlier rules left over, including `⊣`.
- `⇒ ⊣` halts without sending.
- Every pair of state and input must have a rule. A missing pair is a compile error that names the pair.
- A cycle of transitions that only hands input back is a compile error.
- A state owns the machines it starts. Leaving the state cancels them.

`m ⨟ n` sends each output of `m` to `n`. When `m` halts, `n` receives `⊣`. When either fails, the composition fails. `m ∥ n` gives each input to both and sends the pair of their outputs.

Two machines are equal when no observer of their inputs, outputs, failures and port traffic can tell them apart, which is weak bisimilarity. Composition is associative up to this equality.

A machine that uses no ports, given finite input, may be applied like a function. Applying `A ⇝ B` gives a `List B`, and applying `A ⇝¹ B` gives a `B`. The compiler accepts `⇝¹` only when every rule that sends also halts and no rule halts silently. `m ⨟ n` is `⇝¹` whenever `n` is.

## Claims

`□ P` states that `P` holds in every reachable state. `⊃` is implication. The compiler checks that `P` holds in the initial state and that each transition preserves it. A true claim that is not preserved step by step is rejected until it is strengthened. Claims cover safety only. They do not say that anything eventually happens.

## Replacing code while it runs

A running machine may be replaced between two inputs when its current state, and every value waiting to be received, converts to the types of the new version. A field with the same name and type is kept. A new field needs a default. Otherwise the machine restarts.

## Soundness

A well typed program never reaches a state in which no rule applies, and replacement preserves this. The proof is not written yet.
