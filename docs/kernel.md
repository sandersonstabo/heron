# A kernel for Heron

Nothing here is proved yet. This is a proposed meaning for the total, pure part of [Heron](core.md).
[The executable definition](../src/kernel/term.heron) uses mathematical integers and finite trees.
It has no heap, machine words, ports or step limit.

## Syntax

A bar separates alternatives. A star means zero or more occurrences. A plus means one or more.
A program has sum declarations, an ordered sequence of groups and a closed expression to run.

```
A, B   ::= ℤ | α | (A*) | D A* | A → B ✗ E
E      ::= A*
family ::= D α* = (K A*)*
group  ::= constant g t | definition | recursive m (definition arm)+
definition ::= g [α*] (A → B ✗ E) arm*

k      ::= tuple | K
p      ::= _ | x | n | k(p*)
arm    ::= p ↦ t | p when t ↦ t
t      ::= n | x | global g | k(t*) | [t*]
         | λ arm* | apply t t | match t (arm*) (arm*)
         | raise t | op(t*)
```

Here `n` is any integer. A local `x` and a global `g` are different names.
Each family `D`, constructor `K` and global has a unique name in its own namespace.
A type parameter `α` with a final `=` requires an ordered type at each instantiation. Its scope is one declaration.
The fields of a constructor have well-formed types over its parameters, with no arrow in the declaration.
A field can still receive a function through a parameter. Families may refer to one another.
Data values are finite even when the declaration is recursive.

`()` is the empty product. `𝟘` has no constructors. `Bool` has `False` then `True`.
`List A` has `[]` then `∷(A, List A)`. A list literal builds nested cons ending in `[]`.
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
| `n` | It has type `ℤ` and an empty row. |
| `x` | It has its local type and an empty row. |
| `global g` | It has a fresh instance of the scheme of `g` and an empty row. |
| `tuple(ts)` | Its type is the product of the types of `ts`. |
| `K(ts)` | Instantiate the family once. The arguments have exactly the field types. The result has the instantiated family type. |
| `[ts]` | All item types fit a common type `A`. The result is a `List A`. |
| `λ arms` | Check the arms from `A` to `B` with row `E`. The function has type `A → B ✗ E`. Making it has an empty row. |
| `apply f x` | Give `f` type `A → B ✗ E`. The type of `x` fits `A`. The result has type `B`. Add `E`. |
| `raise x` | The result may have any type. Add the type of `x` to the row. |
| `match x rs hs` | Check `rs` from the type of `x` to `B`. With no `rs`, use the type of `x` for `B`. Check `hs` as below. |
| `op(ts)` | The table of operations below gives the argument and result types. |

A pattern checks against one type. A wildcard binds nothing. A variable binds that type.
A numeral requires `ℤ`. A constructor requires the corresponding result type and checks its fields recursively.
A pattern binds each name at most once. Its bindings shadow outer locals in the guard and body.
The guard has type `Bool`. The body type fits the common output. Add the rows of guard and body.

Ordinary arms must cover their input. An empty set of arms suffices for `𝟘`.
Discard guarded patterns and patterns containing a numeral when testing coverage.
Each remaining pattern tests constructors at field paths. A tuple makes no test of its own.
For every assignment of a tag to each tested path and family, at least one pattern must pass all its tests.
[The checker](../src/kernel/patterns.heron) splits on one such test at a time.

For handlers, consider the distinct failure types of `x`. With several types they must be sums with distinct family names, unless the only handler is an unguarded `_`.
A constructor pattern names its family. A tuple or numeral needs a product or integer respectively.
A wildcard applies to all types. A binder needs a single type, or must be last with exactly one type left unnamed.
Each handler must apply. For each type with applicable handlers they must cover it and give `B`.
Remove these types from the row of `x`. Keep the other types. Add the rows of all the arms, including handlers.

A definition checks its arms under rigid type parameters. Its inferred failures must belong to its declared row.
A single definition sees earlier groups. A constant checks there with an empty row. Generalize its free type variables and give it a unit argument.
A recursive group has a positive width `m`. Its definitions share parameters and comparison requirements up to renaming.
In each body the whole group is available at these same parameters. There is no fresh instantiation on a recursive call.
Each measure arm covers the input, sees only earlier groups and has an empty row. It returns one integer for `m = 1` and a product of `m` integers otherwise.

[Type inference](../src/kernel/typing.heron) uses fresh holes for unknown types. Holes cannot occur in declarations.
Unify by solving the first unequal pair of subterms. A hole may stand for a type that does not contain it.
Substitute each solution throughout the preceding solutions. Check arms and arguments in order. For row membership try equality first, then unification in order.
A call through an unconstrained hole assumes an empty failure row. Unresolved comparison or logical constraints are errors.

## Evaluation

A value is an integer, a constructor with values in its fields, or a closure.
An outcome is a value, a failure carrying a value, or a fault with a reason.
Evaluate operands from left to right. Propagate the first failure or fault unless a handler below takes it.

* Read a numeral as itself. Read a variable or global from its environment.
* Construct a value by evaluating its fields. A lambda closes over its arms and the current environment.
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

* Unary minus, addition, subtraction and multiplication are integer arithmetic.
  Integer `/` rounds down. `x mod y = x - (x / y) * y`. A zero divisor faults with `DivisionByZero`.
* `x^k` multiplies `k` copies of `x`, starting at one. `x ≪ k` multiplies by `2^k` and `x ≫ k` divides by it rounding down.
  A negative `k` faults with `NegativeCount`.
* `¬`, `∧`, `∨` and `⊕` act on infinite two's complement integers.
  The first three also work on booleans. `False ∧ t` and `True ∨ t` skip `t`. Otherwise the binary boolean operators return `t`.
* Compare two values of one ordered type. Integers have their usual order. Compare tags by declaration position, then fields lexicographically.
  Ordered types are integers, parameters requiring comparison and products or sums with ordered arguments.
  `order` returns the sign of the comparison. `= ≠ < ≤ > ≥` return booleans.
* Length counts list items. Reverse and concatenation return lists of the same item type.
  Indexing returns the item at an integer offset starting at zero. Slicing takes an offset and count and returns that sublist.
  A negative or out-of-bounds request faults with `IndexOutside`. The empty slice at the end is valid.
* `scalar` returns its input integer if in `0‥0xD7FF ∪ 0xE000‥0x10FFFF` and faults with `NotAScalar` otherwise.
  `bytes` applies this check to each integer in a list and returns the concatenated UTF-8 octets as integers.
* Structural size counts one for the value plus the sizes of all constructor fields. A closure counts as one.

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
* Lists and arrays become lists. Fixed array patterns bind their slots by index. Text becomes a list of scalar codes.
  Characters become integers. `code` is the identity. `text` makes a singleton. `scalars` counts items and byte length counts encoded octets.
* `ℕ`, `ℤ64` and spans erase to `ℤ`. Their bounds and array lengths remain obligations of the source checker.
  Public residues use integers reduced modulo their positive modulus. The high product divides by `2^64`.
  A left shift before reduction modulo a power of two of at most 64 bits may cap the count at 64.
  Rotation adds the reduced left shift to the right shift by the complementary count.
* Operators use the operations above. `a ⊃ b` becomes `¬a ∨ b`.
  Membership evaluates the item once. A closed interval evaluates both endpoints and compares inclusively.
  Text sets compare characters. Union is disjunction and nonmembership negates the result. Set patterns add guards.
* `shrinks` supplies the measure arm. If the compiler skips a check, require syntactically faultless measures throughout the group.
  For implicit recursion [find a measure](../src/kernel/recursion.heron) that decreases at every call.
  Use a proper subtree's size, the sum of two sizes, a guarded decreasing integer, or the distance to a fixed bound or length.
  A bound must hold on the path to that call. Shadowed names cannot justify a decrease.

`NotCovered` gives a reason for the first unsupported dependency or root.
This includes partial functions, `trust finishes`, other recursion plans, function fields in declarations, nested quantifiers,
nonliteral pattern bounds, nested fixed array patterns, secrets, floats, `T¹`, tasks, scripts, machines, services and ports.
Unexpanded forms, missing bodies and other primitives such as parallel map, hashing, reflection and raw storage access are outside the translation.
Claims, laws and module directives have no evaluation rule. Translation makes no claim about unchecked source or resource exhaustion.

## What remains to prove

Prove that each closed well-typed term evaluates to exactly one outcome.
A value has the stated type. A failure carries a member of its row. A fault has one of the reasons above.
No accepted computation gets stuck. `Stuck` in the executable definition signals a broken invariant.

Prove termination by induction on groups, with a logical relation for function values.
[Lexicographic descent](../src/kernel/measure.heron) is well founded at fixed width. Each decreasing coordinate can pass below zero only once before an earlier decrease.
A faultless measure check witnesses a strict decrease. If computing or checking it faults, the call stops before entering the child.
Prove that [the closure representation](../src/kernel/value.heron) preserves application, including failures carrying functions.
Arrow depth is one plus the greatest depth of the input, output or failure types. Data takes the maximum depth of its arguments, or zero.
Sum the maximum depths of signatures, lambdas and global instances per body, measure and entry, counting a constant as an extra arrow.
Show that this bounds the types crossing a call after instantiation. A level represents a function over the preceding level.
Calls reuse these levels. They never consume a step allowance.
Finally prove that translation preserves outcomes and that each omitted check would succeed.
[The laws](../src/kernel/agreement.heron) compare finite examples with the compiler evaluator and both compilation profiles.
