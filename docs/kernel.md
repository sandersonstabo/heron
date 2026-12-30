# A kernel for Heron

Nothing here is proved yet. This is a proposed meaning for the total, pure part of [Heron](core.md).
[The executable definition](../src/kernel/term.heron) uses mathematical integers and finite trees.
It has no heap, machine words, ports or step limit.

## Syntax

A bar separates alternatives. A star means zero or more occurrences. A plus means one or more.
A program has sum declarations, an ordered sequence of groups and a closed expression to run.

```
A, B   ::= ℤ | Secret | F32 | F64 | α | (A*) | D A* | A → B ✗ E | Array A | A¹
E      ::= A*
family ::= D α* = (K A*)*
group  ::= constant g t | definition | recursive m (definition arm)+
definition ::= g [α*] (A → B ✗ E) arm*

k      ::= tuple | K
p      ::= _ | x | n | k(p*)
arm    ::= p ↦ t | p when t ↦ t
t      ::= n | x | global g | k(t*) | [t*] | ⟨t*⟩
         | λ arm* | apply t t | match t (arm*) (arm*)
         | raise t | op(t*)
```

Here `n` is any integer. A local `x` and a global `g` are different names.
Each family `D`, constructor `K` and global has a unique name in its own namespace.
A type parameter `α` with a final `=` requires an ordered type at each instantiation. Its scope is one declaration.
The fields of a constructor have well-formed types over its parameters. Families may refer to one another.
A field may hold a function, but a family may not come back to itself through an arrow. [Levels](../src/kernel/levels.heron) decide this, as said under what remains to prove.
Data values are finite even when the declaration is recursive.

`()` is the empty product. `𝟘` has no constructors. `Bool` has `False` then `True`.
`List A` has `[]` then `∷(A, List A)`. A list literal `[t*]` builds nested cons ending in `[]`, and `⟨t*⟩` builds an array.
In a match the first arms take successes and the second arms take failures.

## Types

Write `Γ ⊢ t : A ! E` when `t` gives an `A` or can fail with a member of `E`.
A fault can stop any judgment. It does not belong to `E`.
`Γ` contains the constructor schemes, global schemes and local types.
Concatenate rows where several expressions can fail. Repetitions have no effect on membership.

Write `A ≤ B` for permission to use an `A` where a `B` is wanted.
Identical types fit. Products fit pointwise at equal arity.
`(A → B ✗ E) ≤ (C → D ✗ F)` requires `C ≤ A`, `B ≤ D` and every member of `E` in `F`.
Other type constructors require equality. All names must exist and have the declared number of arguments.

The following rules add the failures of the immediate expressions they evaluate, unless stated otherwise.

| Term | Rule |
| --- | --- |
| `n` | It has type `ℤ` or `Secret`, as its use requires, and an empty row. Without a requirement it is a `ℤ`. |
| `x` | It has its local type and an empty row. |
| `global g` | It has a fresh instance of the scheme of `g` and an empty row. |
| `tuple(ts)` | Its type is the product of the types of `ts`. |
| `K(ts)` | Instantiate the family once. The arguments fit the field types. The result has the instantiated family type. |
| `[ts]` | All item types fit a common type `A`. The result is a `List A`. |
| `⟨ts⟩` | All item types fit a common unrestricted type `A`. The result is an `Array A`. |
| `λ arms` | Check the arms from `A` to `B` with row `E`. The function has type `A → B ✗ E`. Making it has an empty row. |
| `apply f x` | Give `f` type `A → B ✗ E`. The type of `x` fits `A`. The result has type `B`. Add `E`. |
| `raise x` | The result may have any type. Add the type of `x` to the row. |
| `match x rs hs` | Check `rs` from the type of `x` to `B`. With no `rs`, use the type of `x` for `B`. Check `hs` as below. |
| `op(ts)` | The table of operations below gives the argument and result types. |

A pattern checks against one type. A wildcard binds nothing. A variable binds that type.
A numeral requires `ℤ`, so no choice looks at a `Secret`. A constructor requires the corresponding result type and checks its fields recursively.
A pattern binds each name at most once. Its bindings shadow outer locals in the guard and body.
The guard has type `Bool`. The body type fits the common output. Add the rows of guard and body.

Ordinary arms must cover their input. An empty set of arms suffices for `𝟘`.
Discard guarded patterns and patterns containing a numeral when testing coverage.
Each remaining pattern tests constructors at field paths. A tuple makes no test of its own.
For every assignment of a tag to each tested path and family, at least one pattern must pass all its tests.
[The checker](../src/kernel/patterns.heron) splits on one such test at a time.

### Values used exactly once

A type is linear when it is `A¹`, a product with a linear part, an `Array` of a linear type, or a sum with a linear argument or field.
The [linear families](../src/kernel/linear.heron) are the least set closed under this rule. Arrows and parameters are not linear. Every other type is unrestricted.

Count the uses of a local as a pair of the least and greatest number over all paths to a value.

* `x` counts as `(1, 1)` for itself. Other leaves count as `(0, 0)`. Add the pairs of operands that are all evaluated.
* For the arms of a match take the smaller least and the larger greatest number, then add the subject. Success and failure arms are alternatives of one choice.
  With no success arms, a path without uses is one more alternative.
* The second operand of `∧` and `∨`, a guard and the body of a lambda have least number zero.
* A pattern that binds the same name hides it.

A binder whose type is linear must have no use in its guard and exactly `(1, 1)` in its body. A binder used in any other way needs an unrestricted type.
So do a value matched by a wildcard and each instance of a type parameter. A failure that leaves a term abandons the values it held.
A measure only observes. There a local of type `(Array A)¹` has type `Array A`, wildcards drop anything and only its length and structural size may be taken.

For handlers, consider the distinct failure types of `x`. With several types they must be sums with distinct family names, unless the only handler is an unguarded `_`.
A constructor pattern names its family. A tuple or numeral needs a product or integer respectively.
A wildcard applies to all types. A binder needs a single type, or must be last with exactly one type left unnamed.
Each handler must apply. For each type with applicable handlers they must cover it and give `B`.
Remove these types from the row of `x`. Keep the other types. Add the rows of all the arms, including handlers.

A definition checks its arms under rigid type parameters. Its inferred failures must belong to its declared row.
A single definition sees earlier groups. A constant checks there with an empty row. Generalize its free type variables and give it a unit argument. If it is built only from numerals, each use chooses again between `ℤ` and `Secret`.
A recursive group has a positive width `m`. Its definitions share parameters and comparison requirements up to renaming.
In each body the whole group is available at these same parameters. There is no fresh instantiation on a recursive call.
Each measure arm covers the input, sees only earlier groups and has an empty row. It returns one integer for `m = 1` and a product of `m` integers otherwise.

[Type inference](../src/kernel/typing.heron) uses fresh holes for unknown types. Holes cannot occur in declarations.
Unify by solving the first unequal pair of subterms. A hole may stand for a type that does not contain it.
Substitute each solution throughout the preceding solutions. Check arms and arguments in order. For row membership try equality first, then unification in order.
A call through an unconstrained hole assumes an empty failure row. Unresolved comparison or logical constraints are errors.

## Evaluation

A value is an integer, an array of values, a constructor with values in its fields, or a closure. A value of type `A¹` is a value of type `A`.
An outcome is a value, a failure carrying a value, or a fault with a reason.
Evaluate operands from left to right. Propagate the first failure or fault unless a handler below takes it.

* Read a numeral as itself. Read a variable or global from its environment.
* Construct a value by evaluating its fields. An array evaluates its items the same way. A lambda closes over its arms and the current environment.
* Evaluate the function, then the argument. Apply the closure by selecting an arm in its saved environment.
* To select, take the first pattern that matches and whose guard gives `True`. An absent guard gives `True`.
  A wildcard always matches. A variable binds the value. Numerals must be equal. Constructors must agree and all fields must match.
  Evaluate the guard and body with these bindings. A guard that raises a failure propagates it.
* `raise t` turns the value of `t` into a failure.
* Evaluate the subject of a match once. Select a success arm for a value, or return it unchanged if there are none.
  For a failure select a handler on its payload. If none matches, propagate the original failure.
  Neither set of arms catches failures from the other. Nothing catches a fault.

Install groups in order as closures over the preceding environment. A constant evaluates its term on each use.
For a recursive group install all its names together. The first call can enter its body unconditionally.
Within that body, references to the group remember this call as parent, even when passed as arguments.
Before entering a child, evaluate its argument, then the parent's measure, then the child's measure.
At the first differing coordinate require `old ≥ 0` and `new < old`. Equal tuples or a failed comparison fault with `NotSmaller`.
Equal prefixes may be negative. The tail after a decrease is unrestricted.
Use the child as the new parent in its body. A measure fault stops the check.
[The interpreter](../src/kernel/evaluate.heron) saves the first weight or its fault at entry. A saved fault is observed only if a check needs it.

## Operations

All operations below are strict except boolean conjunction and disjunction. They have no failures.

* `hide` turns a number into a `Secret` and `reveal` turns one into a `ℤ`. Both return their argument, and work on whole arrays too.
  Negation, `+`, `-`, `*`, `¬`, `∧`, `∨` and `⊕` take operands of one type and return it. Shifts do the same with a count in `ℤ`.
  Division and remainder return the type of the dividend if the divisor is a positive numeral, which for division must be a power of two.
  Every other operation that takes a number needs a `ℤ`. A type that contains a `Secret` or an arrow, also in a field of a sum, has no comparison.
* [Floats](../src/kernel/float.heron) are bit patterns of IEEE 754 binary32 or binary64, kept as natural numbers. They have no comparison by `order`, `=` or `≠`.
  A pattern means an exact fraction with a sign, an infinity or no number. Without the sign, larger patterns are larger values.
  An operation works on the exact fractions. It then takes the nearest pattern, and the even one of two that are equally near.
  To round, infinity counts as the power of two after the largest finite value. An exact sum of zero is negative only if both operands are.
  `0 / 0`, `∞ / ∞`, `0 * ∞`, `∞ - ∞` and the root of a negative number give the negative quiet pattern without other bits.
  If an operand is no number, the result is the first such operand made quiet. Unary minus only turns the sign. An ordering with no number is false.
  Rounding to a whole number keeps the sign of zero. Taking the whole number of an infinity or of no number gives 0, but the prelude never asks for it.
* Unary minus, addition, subtraction and multiplication are integer arithmetic.
  Integer `/` rounds down. `x mod y = x - (x / y) * y`. A zero divisor faults with `DivisionByZero`.
* `x^k` multiplies `k` copies of `x`, starting at one. `x ≪ k` multiplies by `2^k` and `x ≫ k` divides by it rounding down.
  A negative `k` faults with `NegativeCount`.
* `¬`, `∧`, `∨` and `⊕` act on infinite two's complement integers.
  The first three also work on booleans. `False ∧ t` and `True ∨ t` skip `t`. Otherwise the binary boolean operators return `t`.
* Compare two values of one ordered type. Integers have their usual order. Compare tags by declaration position, then fields lexicographically.
  Ordered types are unrestricted. They are integers, parameters requiring comparison and arrays, products or sums with ordered arguments.
  `order` returns the sign of the comparison. `= ≠ < ≤ > ≥` return booleans.
* Length counts the items of a list of unrestricted type. Reverse and concatenation return lists of the same item type.
* `once : A → A¹` and `spent : A¹ → A` return their argument. `A` is an unrestricted sum other than a list.
* Arrays have [these operations](../src/kernel/arrays.heron). `A` must be unrestricted, since they may copy or drop an item.

  | Operation | Type | Result |
  | --- | --- | --- |
  | `array n x` | `ℤ × A → (Array A)¹` | `n` items `x`. A negative `n` faults with `SizeNegative` |
  | `item_at a i` | `Array A × ℤ → A` | Item `i` |
  | `look_at a i` | `(Array A)¹ × ℤ → (Array A)¹ × A` | `a` itself and its item `i` |
  | `put_at a i x` | `(Array A)¹ × ℤ × A → (Array A)¹` | A new array with `x` at `i` and the items of `a` elsewhere |
  | `freeze a`, `thaw a` | `(Array A)¹ → Array A` and back | `a` itself |
  | `part a i n` | `Array A × ℤ × ℤ → Array A` | The `n` items from `i` |
  | `#a`, `a ⧺ b` | `Array A → ℤ`, `Array A × Array A → Array A` | The count, and both in order |

  | `word_at a i`, `look_word a i` | as `item_at` and `look_at` | The number written by the `n` bytes from `i`, for a fixed order and `n` |
  | `put_word a i x` | as `put_at` | A new array with the lowest `n` bytes of `x` from `i` |
  | `copy a i b j n` | `(Array A)¹ × ℤ × Array A × ℤ × ℤ → (Array A)¹` | `n` items of `b` from `j` stand at `i` |
  | `repeat a i d n` | `(Array A)¹ × ℤ × ℤ × ℤ → (Array A)¹` | The `n` items at `i` go on with the period of the `d` items before `i` |

  On words `A` is `ℤ` or `Secret`, and items count modulo 256. Every place that is read or written must lie inside the array, with `n ≥ 0` and `d > 0`.
  An index needs `0 ≤ i < #a` and a part needs `0 ≤ i`, `0 ≤ n` and `i + n ≤ #a`. Otherwise they fault with `IndexOutside`.
  All arguments are evaluated before a size or index is tested. Arrays compare like lists.
* `scalar` returns its input integer if in `0‥0xD7FF ∪ 0xE000‥0x10FFFF` and faults with `NotAScalar` otherwise.
  `bytes` applies this check to each integer in a list and returns an array of the concatenated UTF-8 octets as integers.
* [Four operations](../src/kernel/bytes.heron) join text and bytes. `digits : ℤ → List ℤ` writes a number in base ten.
  `is_text : Array ℤ → Bool` tests for valid UTF-8. `characters : Array ℤ → List ℤ` reads it and faults with `NotAScalar` if it is not valid.
  `text_hash : List ℤ → ℤ` starts from the byte count and takes in eight bytes at a time, then the rest one by one. Its result is below `2^60`.
* `hash` takes a value of an ordered type and gives a number from `0` to `2^60 - 1`. The kernel leaves open which one. Read it as any fixed function of the type and the value.
  The compiled number depends on the numbers given to tags, so the interpreter only takes one such function. Translation keeps an outcome that is the same for all of them.
* Structural size counts one for the value plus the sizes of all constructor fields or array items. A closure counts as one.

## From checked Heron

[Translation](../src/kernel/translate.heron) starts at a resolved name and includes its transitive dependencies.
Use `library items` on the checked definitions and `translate` on that library and a resolved name.
Apply `check` to the resulting program and an entry term. Only a successful check gives a program that `evaluate` can run.
Functions in a final result are opaque. Observe them by applying them in the entry term.
A cycle becomes one group. The kernel rechecks the result independently.

* Resolution qualifies imports and expands aliases. Record fields become positional arguments in declaration order.
  Projection matches the tag. An update matches and rebuilds it. Omitted fields in patterns become wildcards.
  Only the expanded Heron expression of a guest form enters translation.
* `𝟙` becomes `()`. Products, sums, tags, `∀` parameters and arrows translate directly. `✗` alternatives form the row.
  A top-level value is a function from unit. A reference applies it to `()`.
* Arguments form one product unless there is just one. Equations become arms. `where` bindings become nested matches in order.
  A choice becomes a lambda. An immediate choice or `▷` with a choice becomes a match. `✗` in a body raises its result.
  A pipe into a function applies it. Function composition expands to a lambda that applies its functions in sequence.
* Lists become lists and arrays become arrays. `T¹` becomes `A¹`. Fixed array patterns bind their slots by index. Text becomes a list of scalar codes.
  Characters become integers. `code` is the identity. `text` makes a singleton. `scalars` counts items and byte length counts encoded octets.
* `decimal`, `text_of_bytes` and `map∥` mean `digits`, `is_text` with `characters`, and `map`. Their bodies use the representation of values and are not translated.
  The kernel describes a processor without instructions for AES or SHA. Asking for them gives no, and the four functions that use them fault. That they agree with the portable code is not covered, and no law compares them, because the machine model has no such instructions.
  A byte of a text is an item of its bytes. A slice reads the characters of a part of them.
  A compiled program does not test the places of either, nor that a slice ends between characters. The source checker must show it.
  A word read from an array of secrets is a `Secret`, and storing one needs no `reveal`.
* `ℕ`, `ℤ64` and spans erase to `ℤ`. Their bounds and array lengths remain obligations of the source checker.
  Public residues use integers reduced modulo their positive modulus. Secret residues become `Secret` and are reduced in the same way.
  Making a residue public applies `reveal`, which changes nothing on a `ℤ`. The high product divides by `2^64`.
  A left shift before reduction modulo a power of two of at most 64 bits may cap the count at 64.
  Rotation adds the reduced left shift to the right shift by the complementary count.
* Operators use the operations above. `a ⊃ b` becomes `¬a ∨ b`.
  Membership evaluates the item once. A closed interval evaluates both endpoints and compares inclusively.
  Text sets compare characters. Union is disjunction and nonmembership negates the result. Set patterns add guards.
* [A machine](../src/kernel/machines.heron) `A ⇝ B ✗ E` becomes a function `List A × Bool → List B × (𝟙 → Bool ✗ E)`. The flag says that `⊣` follows the items.
  It returns what was sent and how the run ended: `True` after halting, `False` when it waits for more input, or the failure.
  Each state tag becomes one function of the fields, the items left and the flag, in the group of the machine.
  An expression that may fail is matched with a handler `_`. This keeps what was sent before and lets the ending raise the failure again.
  The types of state fields are not written in the source. They are found by unification, starting from holes, and the result is checked without holes.
  Running a machine on a list gives it the flag `True`, asks for the ending and returns what was sent. For `⇝¹` this is the only item, and reading it from an empty array faults if there is none.
  `m ⨟ n` runs `m`, then `n` on what `m` sent, with the flag `True` if `m` halted. It has halted if `n` has, and otherwise ends as `m` does.
* `shrinks` supplies the measure arm. If the compiler skips a check, require syntactically faultless measures throughout the group.
  The bytes of a text count as faultless, because a text of the source only holds scalar values.
  If they are not, or nothing is supplied, [search for a measure](../src/kernel/recursion.heron). `trust finishes` is no evidence, so it is dropped and the same search runs.
  [Follow every path](../src/kernel/paths.heron) through the bodies and collect linear facts about integers, lengths and structural sizes.
  They come from guards, patterns and the meaning of the operations. Each recursive call is recorded with the facts on its path.
  A component of the measure is a sum or difference of an input, a length, a size or a literal. At every call it stays equal or goes down from at least zero.
  Calls where it certainly goes down are settled. Repeat for the others, at most four times. A constant rank settles calls between parts that do not call back.
  [Integer elimination](../src/kernel/inequality.heron) decides the facts. A group whose function is used as a value has no such measure.
  A function handed to a call sees items of the size of the argument that holds their type parameter, since the callee cannot make others.
  This does not hold if an argument could make some, so none may have a function that returns the parameter or data that holds functions over it.
  [Relations between inputs and results](../src/kernel/summaries.heron) of earlier functions are guessed, then dropped until the rest follow from themselves by induction. A relation about the content of a `Maybe` counts only where a pattern finds `Some`.
  The search only proposes. Evaluation still compares the measures at each call, and the proof must show that this never faults.

`NotCovered` gives a reason for the first unsupported dependency or root.
This includes partial functions, recursion without a measure, families over themselves through an arrow, nested quantifiers,
nonliteral pattern bounds, nested fixed array patterns, tasks, scripts, machines used as values, services and ports.
Unexpanded forms, missing bodies and other primitives such as reflection and raw storage access are outside the translation.
Claims, laws and module directives have no evaluation rule. Translation makes no claim about unchecked source or resource exhaustion.

## What remains to prove

Prove that each closed well-typed term evaluates to exactly one outcome.
A value has the stated type. A failure carries a member of its row. A fault has one of the reasons above.
No accepted computation gets stuck. `Stuck` in the executable definition signals a broken invariant.

Prove termination by induction on groups, with a logical relation for function values.
[Lexicographic descent](../src/kernel/measure.heron) is well founded at fixed width. Each decreasing coordinate can pass below zero only once before an earlier decrease.
A faultless measure check witnesses a strict decrease. If computing or checking it faults, the call stops before entering the child.
Prove that [the closure representation](../src/kernel/value.heron) preserves application, including failures carrying functions.
Arrow depth is one plus the greatest depth of the input, output or failure types.
Each family has an own depth, the greatest of its fields, and a rise, the most arrows around a parameter. Data takes the greater of the own depth and the rise plus the greatest depth of its arguments.
These numbers are the least solution over all families, found by repetition from zero. A family that comes back to itself through an arrow has none and is refused.
Sum the maximum depths of signatures, lambdas and global instances per body, measure and entry, counting a constant as an extra arrow.
Show that this bounds the types crossing a call after instantiation. A level represents a function over the preceding level.
Calls reuse these levels. They never consume a step allowance.

Prove that changing an array in place cannot be told apart from making a new one. The kernel has no memory, so give compiled programs one.
A store maps addresses to arrays with a count of references. `put_at` overwrites a slot of its argument and returns the same address.
`thaw` returns its address when it holds the only reference to the array and to the items it may share with a part, and otherwise a fresh copy.
Relate a store and an address to the kernel value read from it. The invariant is that each address held as an `(Array A)¹` has exactly one reference.
That reference comes from the running term or from a linear field with this property itself. Closures and items of arrays hold none.
Show that every step keeps the relation and the invariant for all other live addresses. It follows that both sides give the same value, failure or fault.
The steps rest on three facts about typing. No path uses a linear value twice, no unrestricted value contains a linear one, and an instance of a parameter is unrestricted.
Sharing after `freeze` is harmless because no operation writes to an `Array A`. A failure or fault may abandon an address but never duplicates one.

Prove that secrets stay secret. Take two environments that differ only in values of type `Secret`, and a term that never applies `reveal` to one.
Both evaluations end the same way, with results that are equal except at type `Secret`. The proof relates function values by what they return for related arguments.
No operation on a `Secret` can fault, and its choices and indices never depend on one. This says nothing yet about the time of the compiled program.

Finally prove that translation preserves outcomes and that each omitted check would succeed.
[The laws](../src/kernel/agreement.heron) compare finite examples with the compiler evaluator and both compilation profiles.
They cover [machines](../src/kernel/agreement/machines.heron), [measures and relations that were found](../src/kernel/agreement/recursion.heron), [kept, dropped and interrupted arrays](../src/kernel/agreement/arrays.heron), [which programs both type checkers accept](../src/kernel/agreement/uses.heron), [words and text](../src/kernel/agreement/bytes.heron), [secrets](../src/kernel/agreement/secrets.heron) and [floats](../src/kernel/agreement/floats.heron).
Both sides start from the same elaborated tree, so these laws cannot find a mistake in the elaboration of operators or in the rounding of a float literal.
