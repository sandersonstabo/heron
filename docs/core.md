# Heron core

Heron has four kinds of runtime value: data, functions, machines and tasks. Every construct in the surface language translates into the core described here. A feature that cannot be translated does not belong in the language.

[The kernel](kernel.md) gives typing and evaluation rules for a smaller part of the language.

Nothing here is proved yet. Statements that still need a proof, or that the compiler does not check yet, are listed at the end.

## Types

| Form | Meaning |
|---|---|
| `𝟙`, `𝟘` | The type with the single value `()`, and the type with no value |
| `A × B` | Product |
| `T = X A ⊎ Y B` | Tagged disjoint union, in a data definition only |
| `List A` | Finite sequence |
| `Array A`, `A^32` | Items side by side in memory, any number of them or exactly 32 |
| `A → B` | A total function. It finishes, possibly with a fault |
| `A ⇀ B` | A partial function. It may run forever |
| `A ⇝ B` | A machine that receives values of `A` and sends values of `B` |
| `A ⇝¹ B` | A machine that sends exactly one `B` over its whole run and then halts, unless it fails |
| `Task B ✗ E` | A task that gives a `B` or fails with an `E` when run |
| `A → Task B` | A script. It takes an `A` and gives a task |
| `Service A B` | A started machine that answers each `A` with one `B` |
| `T ✗ E` | The result may fail with an `E` |
| `T¹` | A `T` that must be used exactly once |
| `T needs R` | What has this type can reach the outside through the ports in `R`, and no others |
| `∀ A. T` | Polymorphic type. `∀` stands only at the start of a signature |

`∪` is for sets, and `∅` is the empty set. The empty list is `[]`. A set is not a value. It stands only to the right of `∈`, `∉` or a definition's `=`. Its members come from ranges of integers or characters, and a text there means the set of its characters.

### Ranges and names for types

`0‥255` is the type of the integers from 0 to 255. Either end can be left out, so `1‥` has no largest member. `ℕ` is `0‥`. A type can be given a name:

```
Byte = 0‥255
Row  = List Byte
```

A definition names a type when it starts with a number, a range, a parenthesis, a type with a size such as `Byte^32`, or one of `ℤ`, `Text`, `Char`, `List` and `Array`. Every other definition makes a data type. A name for a type is only short for it, so it cannot stand for itself.

A value of a range can be used wherever a wider range or `ℤ` is wanted. In the other direction the compiler must show that the value is in the range. It uses the types of the parts, the patterns with `∈`, the guard, the guards of earlier rules that were not chosen, the left side of `∧`, `∨` and `⊃`, the names in `where`, and what `mod`, `/`, `≫` and `∧` with a constant can give. When it cannot show it, that is an error, and nothing is checked while the program runs. Arithmetic itself gives `ℤ`.

### Numbers modulo n

`ℤ mod n` is the type of the numbers from 0 to n - 1 in which arithmetic goes round:

```
W32   = ℤ mod 2^32
Field = ℤ mod (2^255 - 19)
```

`+`, `-`, `*` and `^` stay inside the type, so `x - 1` is the largest member when `x` is 0. When n is a power of 2, `∧`, `∨`, `⊕`, `¬`, `≪` and `≫` work on the bits, and `⋘` and `⋙` turn them. `/` and `mod` have no meaning here. Comparisons compare the numbers from 0 to n - 1. `high_product a b` is the upper half of the product of two numbers modulo 2^64.

Two such types never mix, with each other or with `ℤ`, unless n is the same. A number that is written out takes the type it needs, and must be in it. `k mod W32` brings any number into `W32`, and `residue x` gives the number from 0 to n - 1.

### Secret numbers

`Secret (ℤ mod 2^32)` is a number that a program can work with and never tell. It is for keys and for everything that is computed from them. The sizes are 2^8, 2^16, 2^32 and 2^64.

```heron
Word = Secret (ℤ mod 2^32)

mixed : Word × Word × ℤ mod 2^32 → Word
  key, a, public ↦ ((a + key) ⋘ 7) ⊕ secret public
```

- `+`, `-`, `*`, `∧`, `∨`, `⊕`, `¬`, `high_product` and the shifts and turns by a public count work, and give a secret. A literal can be secret too. `a mod W` changes the size.
- `secret n` hides a number, and `revealed n` is the only way back. `secret_bytes` and `revealed_bytes` do this for a whole array of bytes without copying it.
- Everything whose time or memory could depend on the value is an error: comparing, dividing, choosing a rule, a place in an array, and becoming a whole number. `std/crypto/secret` has the usual questions, and answers them with another secret.

The machine code takes the same instructions in the same order for every value, in debug and release builds. The compiler never adds a choice of its own, so a secret modulo 2^64 is stored in one way, where a public one is stored by its size. A secret is not wiped from memory when it is dropped, and what a processor does with it inside one instruction is outside of what Heron can promise.

### Named fields

The fields of a tag may have names. The names are part of the data definition and add no new kind of value:

```
Person = Person {name : Text, age : ℤ}
```

| Form | Meaning |
|---|---|
| `Person {name = "Ada", age = 36}` | Builds the value. Every field is named once, in any order. `{name}` is short for `{name = name}` |
| `p.name` | The field of `p` |
| `p {age = 37}` | A value like `p` with another `age` |
| `Person {name}` as a pattern | Matches a `Person` and names the fields it mentions. The others may be anything |

`p.name` and `p {name = x}` need every tag of the type to have the field with the same type, so they never fail. The type of `p` must be known where the field is used. Both are short for a choice over the tags. Fields can still be given and matched by position.

### Data in the total part

Data may refer to itself, but not to the left of an arrow. `D = Pack (D → 𝟘)` is rejected, because a total function could then call itself through the data and never return, without any visible recursion.

### Equality, order and hashing

`=`, `<`, `≤`, `>` and `≥` work on data built from integers, characters and text. They do not work on functions, machines, any data that holds one of them, or a type variable. Floats have an order but no `=`, and data that holds one has neither.

- Text is in the order of its scalar values. A pair, a list or an array is in the order of its first item that differs, and a shorter list comes before a longer one that starts the same.
- The tags of a type are in the order they are written, so `False < True` and `None < Some x`. Two values with the same tag are in the order of their fields.
- `order a b` is -1, 0 or 1. `hash x` is the same number for equal values, in every build. It is not for keeping secrets.

A type variable in brackets with `=` stands only for types that can be compared, and the compiler checks that at each use:

```
best : ∀ (A =). List A × A → A
  [], x      ↦ x
  y ∷ ys, x  ↦ best ys (y > x ▷ (True ↦ y; False ↦ x))
```

### Shapes

`shape : Shape A` is a value that describes the type `A`: its tags, the names and types of its fields, and its ranges. The compiler makes it from the type that is needed where `shape` stands, so nothing is written by hand and nothing has to be kept in step with the type.

```heron
use std/format/json (decode, encode, JsonWrong)

Person = Person {name : Text, age : 0‥150, tags : List Text}

older : Text → Text ✗ JsonWrong ⊎ Unfit
  t ↦ encode (person {age = 150}) shape   where person = person_from t

person_from : Text → Person ✗ JsonWrong ⊎ Unfit
  t ↦ decode t shape
```

A shape is ordinary data that functions can take. `taken_apart x shape` gives a `Value`, a tree with the names of the tags and fields in it, and `put_together value shape` goes the other way. It fails with `Unfit path why` when the value does not fit the type, so what it gives always is a real `A`, inside its ranges. `description` gives the description itself. The standard formats are written with these three and need nothing else from the compiler.

Functions and machines have no shape. A type whose tags a file does not give has none outside of that file, so what such a type promises about its values cannot be got around by decoding one.

## Numbers

- `ℤ` is unbounded. It is stored in a machine word between -2⁶² and 2⁶² - 1, and as a list of digits outside that.
- `ℕ` is the range `0‥`. `a‥b` is the set of integers from `a` to `b` inclusive.
- `ℤ64` is the range from -2⁶³ to 2⁶³ - 1. Its arithmetic must be proved to stay in range. That includes dividing the smallest value by -1.
- `∧`, `∨`, `⊕` and `¬` on `ℤ` work on the bits of two's complement without an end, so `¬ x` is `-x - 1`. `x ≪ k` is `x * 2^k` and `x ≫ k` is `x / 2^k`. `x^k` needs k to be at least 0.
- `/` rounds down and `mod` takes the sign of the divisor, so `(a / b) * b + a mod b = a`. A zero divisor causes a fault.
- `scalar n` causes a fault unless `n` is in `0‥0xD7FF` or `0xE000‥0x10FFFF`.
- `F64` is IEEE 754 binary64 and `F32` is binary32. `1.5` and `2.5e-3` are fractions, which are an `F64` unless an `F32` is asked for. A whole number such as `2` is a float where one is asked for. Every literal is rounded once, to the nearest float.
- `+`, `-`, `*`, `/`, `<`, `≤`, `>` and `≥` on floats follow IEEE 754, so dividing by zero gives an infinity or no number at all, and never stops the program. ℤ, `F32` and `F64` do not mix by themselves: `float n`, `single x` and `double x` go from one to another, and `whole_part x` gives the whole number if there is one.
- Floats have no `=`, because IEEE equality is not reflexive. Programs name the comparison they want, such as `same` or `equal` in `std/number/float`. A law or a test uses one of those, or compares the bits.
- A float that gets smaller proves nothing about finishing, because `x - 1` can be `x`.

## Text

`Text` is a sequence of Unicode scalar values. `#` is not defined on `Text`. A program asks for `bytes`, `scalars` or `graphemes`. A machine that receives `Char` can be given a `Text`, which it receives one scalar at a time.

## Arrays

An `Array A` has its items side by side in memory. Items of a type with at most 32 bits take 1, 2 or 4 bytes each, so an `Array Byte` is as small as a text. Items modulo 2⁶⁴ and `F64` take 8 bytes, `F32` takes 4, and other items take a word each.

| Form | Meaning |
|---|---|
| `[1, 2, 3]` | An array where one is asked for, and a list everywhere else |
| `#a` | The count of items |
| `item_at a i` | Item `i`, counted from 0. An index outside the array causes a fault |
| `a ⧺ b` | Both, one after the other |
| `part a i n` | The `n` items from `i`. This needs `0 ≤ i`, `0 ≤ n` and `i + n ≤ #a`. It shares the memory of `a` if the items take less than a word |
| `array n x` | A new array of `n` times `x`, ready to be filled. A negative size causes a fault |
| `bytes t`, `text_of_bytes b` | A text as UTF-8, and back if the bytes are valid UTF-8 |

An expected array type reaches inside a list, tuple or tag. For example, `chunks : List (Maybe (Array Byte)) = [None, Some [0, 128, 255]]` stores three bytes in the inner array. With no expected type the same brackets make a list.

`A^32` is the type of the arrays of exactly 32 items, and is accepted where an `Array A` is asked for. The other way needs a reason, such as `when #a = 32`. The compiler adds the sizes for `⧺` and takes the count from `part`. A pattern `[a, b, c]` matches every `A^3`. A function that works for any size and keeps it says so with `∀ N. A^N → A^N`.

A value outside every function can be given a type, which decides what a literal means:

```
starting : W32^4 = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
```

## Functions

A function is a list of rules tried from top to bottom. Rules are not equations, because a later rule applies only where no earlier one was chosen. The rules must cover the argument type. A rule that no value can reach is an error.

Evaluation is strict and goes from left to right. Choosing a rule and running it are separate steps:

1. The pattern is matched. If it does not match, the next rule is tried.
2. The guard is evaluated. If it is `False`, the next rule is tried.
3. The rule is chosen. The names in `where` are computed in order, and then the result.

A failure in any step is a failure of the whole function. It never causes another rule to be tried.

Commas separate the names after `where`. They can stand on lines of their own, each one after a name it uses. The guard is evaluated first, so it cannot use them. A release build works a name out only in the branches that use it, as long as nothing in it can stop the program.

```
shown_total : List ℤ × Text → Text
  prices, currency ↦ amount ⧺ " " ⧺ currency
      where total = fold prices 0 (sum, price ↦ sum + price),
            amount = decimal total
```

`f a b` abbreviates `(a, b) ▷ f`. For functions `x ▷ (f ⨟ g) = (x ▷ f) ▷ g`.

A tag with fields is also the function that makes its values. With `Shape = Dot ⊎ Box ℤ ℤ`, `Box : ℤ × ℤ → Shape`, so `map sizes Box` gives a list of boxes.

A `→` function must terminate for every argument of its type, including every function it could be passed. It terminates by recursion on a structurally smaller argument, or by a measure that decreases in a well-founded order. A decreasing integer is not enough without a lower bound. Otherwise its type is `⇀`. A `→` function cannot call a `⇀` function or be given one. The check covers functions and the machines they run as one call graph.

The compiler shows this by size-change termination: along every endless chain of calls, something would have to get smaller endlessly. It knows these measures:

- An argument is a part of the one before.
- An argument is less deeply nested. The length of a list does not count towards its depth, so a filtered or regrouped list is not deeper.
- A whole number, or a difference of numbers, goes down while a guard keeps it above a bound.

What a polymorphic function hands to a function argument must come from its other arguments, because its type lets it make nothing else. This is how `map ts f` is known to call `f` on parts of `ts`.

A function can name its own measure. Write `shrinks` just below the type, before the rules that give the answer.

```
count_zeros : Array Byte × ℤ × ℤ → ℤ
  shrinks b, at, _ ↦ #b - at
  b, at, n  ↦ count_zeros b (at + 1) (n + extra)   when 0 ≤ at ∧ at < #b
      where extra = item_at b at ▷ (0 ↦ 1; _ ↦ 0)
  _, _, n   ↦ n
```

The measure takes the same arguments as the function. One rule must cover them all. It can use `where`. It must finish without calling this function or any function in its circle. It may read the length of an array of type `(Array A)¹` with `#`, but must leave the array for the function to use.

At a recursive call the old measure is the value for the running call. The new measure is the value for the arguments about to be passed. For whole numbers the rule is `old ≥ 0 ∧ new < old`. A step from zero to a negative number is allowed. A further step from that negative number is impossible.

A tuple of whole numbers is compared from the left. For `shrinks xs, i ↦ (#xs, i)`, a shorter list permits any new `i`. If the lengths are equal then `i` must decrease from a nonnegative value. In general the first part that differs must decrease from a nonnegative value. Equal parts can be negative. Equal tuples fail the check.

This rules out an endless chain. The first part can decrease only finitely often, so eventually it stays fixed. The same argument then applies to the second part and so on. Once every part stays fixed, there can be no next call.

In a circle the caller uses its own measure and the next function uses its measure. Use the same number of parts in each. Every member of a circle that the compiler cannot already show to finish needs a measure. If one member has a measure, `trust finishes` on a different member cannot replace that proof. A script can give a measure for calls up to and including the task in its first `←`. Later steps run after the script has returned that task.

`heron proof` lists the calls where the compiler cannot show the decrease. Each such call checks it while running and stops with `[NOT_SMALLER]` if it fails. The running call computes its measure only when a check needs it, and at most once. A proved call pays nothing for the rule. Passing a recursive function to another function, as in `map xs visit`, checks each call made through that argument. Keeping the recursive name in data is refused.

A function can instead make an explicit assumption when its reason for finishing is hard to express.

```
settle : Type × Solved → Type
  trust finishes
```

Use only one of `shrinks` and `trust finishes`. If the assumption is wrong, the program can run forever.

## Failures

The part after `✗` is a set of data types. `✗ E ⊎ F` means a failure is an `E` or an `F`. The tags of different data types are different, so the two can always be told apart, and naming the same type twice changes nothing. A function that fails less than a type allows can be used there.

A choice directly after `▷` can handle failures:

```
from_hex t ▷ (n ↦ n; ✗ NotHex _ ↦ 0)
```

A rule that starts with `✗` receives a failure of the expression to the left of `▷`. The other rules receive its value. The rules for one failure type must cover it, and that type then leaves the row. A type that no rule names stays in the row. A single `✗ _` rule handles everything, even failures that cannot otherwise be told apart, such as `Text` and a data type. A failure raised inside the choice itself is not caught by it. If the choice has only failure rules, a success passes through unchanged. Once the rules have covered every failure type but one, the last rule may bind the remaining failure by name.

## Values used exactly once

`T¹` is the type of a `T` that must be used exactly once on every path. Data that holds one must be used exactly once too. The compiler rejects a rule that drops it, uses it twice, or uses it in only some choices, and a function kept for later cannot hold it. A function with type variables cannot be given one, because its type does not say whether it copies.

`once` makes a `T¹` from a value of a data type and `spent` takes it back. A file that gives neither the tags of `T` nor a function that skips a step decides in this way how its `T¹` may be used.

`once` and `spent` therefore work only in a file that sees the tags of `T`. Reading a field, `#`, a comparison or a machine that stops early would lose such a value, so the compiler refuses them where one would be lost. An array cannot hold one.

An array that is being filled is an `(Array A)¹`. Since there is only one user, `put_at` changes it in place and is still a function: nobody can see the old array. `freeze` gives an `Array A`, which can be shared and no longer changes, and `thaw` goes back. It copies the array only if something else still uses it.

A failure that passes through a function abandons the values it held.

Stopping abandons values in the same way. `stop r` abandons what the started script held, and so does the end of the script that owns it. In `m ⨟ n`, when `n` halts first, what the state of `m` held is abandoned. The function that finishes such a value is then never called. Memory is freed, and files and connections close with the script that holds them, but any other last step is skipped. Let a task end by itself, and use `wait`, when its last step matters.

## Machines

A machine is a tuple `(S, s₀, δ)`. The states `S` are tagged data and may be infinite. This extends Mealy's machines, which are finite and send exactly one output per input. For a machine of type `A ⇝ B ✗ E`:

```
Input  = A ⊎ {⊣}
δ      : S × Input → List B × Ending
Ending = continue s ⊎ again s ⊎ halt ⊎ fail e
```

`δ` is a total function, so a step always finishes. A rule writes it like this:

| Marks, in this order | Meaning |
|---|---|
| `! v`, any number | What the step sends, in order |
| `⇒ s` | `continue s`: wait for the next input in state `s` |
| `⇒ s ↩` | `again s`: handle the same input again in state `s` |
| `⇒ ⊣`, or no ending after a `!` | `halt` |
| `✗ e` | `fail e`. What was sent before it stays sent |

- Every input sequence is followed by `⊣`, once. `⊣` is not a value, so a variable never matches it. `⊣` and `_` do.
- Every pair of state and input must have a rule. A missing pair is a compile error that names the pair, and so is a rule that can never apply.
- A step on `⊣` must halt, fail or go again. No machine waits for input after `⊣`.
- Going again must make progress. The compiler rejects a cycle of state tags joined by `↩`. That also rejects some machines that would finish, and those need a measure.

Together these mean that a machine given finite input stops. A machine can therefore be applied like a function. Applying `A ⇝ B` to a `List A` gives a `List B`, and applying `A ⇝¹ B` gives a `B`.

A machine is `⇝¹` when every ending that halts follows exactly one `B`, and no rule that continues, goes again or fails sends a `B`. On endless input it may never send. `⇝¹` counts over the whole run. A machine that answers every input once can be started as a [service](#starting).

Both machine arrows describe machines before they are started. They can be passed as values. For example, `(A ⇝¹ B) × List A → B` takes a machine and a list to run it on. A machine has states and `?` rules, or is a composition of machines. Its signature never has `needs`.

### In sequence

`m ⨟ n` is driven by what `m` sends. Each `B` that `m` sends is handled by `n` completely before `m` does anything else.

- When `m` halts, `n` receives `⊣`.
- When `n` halts, `m` is stopped at once and does nothing more. The composition has halted.
- When either fails first, the composition fails with that failure. `n` does not receive `⊣`.

The three rules only mention neighbours, so the grouping in `a ⨟ b ⨟ c` does not matter: both ways send the same values in the same order. `m ⨟ n` is `⇝¹` when `n` is.

`t ▷ (m ⨟ n)` and `(t ▷ m) ▷ n` are different programs. The second runs `m` to its end first. They agree when `m` does not fail.

### Equality of machines

Two machines are equal when every input sequence gives the same sent values, requests for input, halt or failure, in the same order. Machines are deterministic, so this is equality of what they do and no branching needs to be compared. Halting is part of it, because `⨟` can observe it. This is a law for reasoning, not something `=` can compute.

## Scripts

A script is a function that gives a task. Its rules say what to do, in order. For example, `copy` reads one file, writes another and gives the number of characters copied.

```
copy : Text × Text → Task ℤ ✗ FileError needs read, write
  from, to ⇒
    t ← from @ read
    ← (to, t) @ write
    ! scalars t
```

| Step | Meaning |
|---|---|
| `p ← task` | Do the task and match what it gives with `p` |
| `← task` | The same for a task that gives `()` |
| `p = e` | Name a value |
| `! e` | End, and give `e` |
| `⇒ task` | End by doing `task`, and give what it gives |
| `✗ e` | End with a failure |

A script that has no ending gives `()`. A failure of a task is a failure of the script, unless the step handles it with a choice after `▷`. A step that gives something else than `()` must name it or drop it with `_`.

A choice handling a task can give a value with `↦`, fail with `✗`, or run another task with `⇒`. All the successful paths give the same kind of value. It can differ from the original result. For example, this step turns a number into text on success and runs a cleanup script returning text on failure.

```
result ← work item ▷ (n ↦ decimal n; ✗ e ⇒ cleanup e)
```

A choice or a function in parentheses holds one task and no steps. Put several steps in a script of their own and name it there.

When the value before `▷` is ordinary data and not a task, choose the task with `↦` and then do it.

```
closing = found ▷ (Some name ↦ name @ print; None ↦ answer ())
← closing
```

Only the selected rule runs. A success rule can also continue with a task, as in `value ← work item ▷ (n ⇒ store n)`. A failure of `cleanup` reaches the surrounding script. The same choice works at the end of a script in `⇒ work item ▷ (✗ e ⇒ cleanup e)` when both tasks give the same type. A script that is stopped does not enter a failure rule.

For a script `f : A → Task B ✗ E`, computing `f x` finishes. The result is a **task**, a value that says what to do. Running it can give a `B`, fail with an `E` or go on forever. Each step must finish, so every call of the script itself must stand after a step that hands over control with `←`.

Tasks can be chosen, passed and returned like other values. `answer x` is the task that does nothing and gives `x`. A choice that can fail gives a task that can fail. The single `✗` in the signature belongs to the task. Join different failures with `⊎`.

Put parentheses around a task inside another type. For example, `List (Task B ✗ E)` is a list of tasks and `A → Task (List B) ✗ E` is a script whose task gives a list. A parameter of type `(A → Task B)` accepts a script.

### Ports

A port is a typed question to the outside, and `x @ p` is the task that asks it:

```
port price : Text → ℤ ✗ Unknown
```

`needs` lists every port that what is written can reach, also through the scripts it mentions. The compiler checks that the list is complete. A signature without `needs` therefore promises that nothing outside is touched.

A [C binding](native.md) can supply the default answer to a port. The caller uses the same `needs`, `@` and `given` as for a port answered in Heron.

A name can stand for several ports. Give it a capital letter and list the ports once, in the file that knows them.

```heron
gives FileCopy, copy

ports FileCopy = read, write

copy : Text × Text → Task 𝟙 ✗ FileError needs FileCopy
  from, to ⇒
    t ← from @ read
    ← (to, t) @ write
```

With `use files as f`, a caller can say `needs f.FileCopy, print` or name its own group with `ports Report = f.FileCopy, print`. Groups can overlap. Each name in a group means what it meant where the group was defined. A group cannot include itself. Changing the group changes every signature that names it. A caller that wants to keep a narrower promise can list individual ports.

A handler replaces one port at a time. For example, `http.serving door given http.respond = route` needs the ports of `http.Server` and whatever `route` needs.

`task given p = f` does `task` with `f` answering every question to `p`, where `f` is a script. Inside `f` the old answer applies again. A port with rules has an answer of its own, and one without rules must be given an answer before `main` needs it. A law or a test must give every port the script needs, so none of them reaches the outside.

`given` answers a port only while its task runs, so what the task gives, or fails with, cannot hold another task. When a port takes a task as its question, that task runs where the port is answered, and the ports it asks stay in `needs`.

This is the deep handler of algebraic effects, restricted so that every question is answered exactly once.

The prelude has ports for the terminal (`print`, `report`, `line`, `input_bytes`, `print_bytes`), files (`read`, `write`, `read_bytes`, `write_bytes`, `write_program`, `remove`, `folder`, `scratch`, `discard`, `watcher`, `watch`, `changed`), other programs (`run`), time (`now`, `sleep`) and the network (`listen`, `accept`, `connect`, `receive`, `send`, `receive_bytes`, `send_bytes`, `close`). They are written in Heron over the system calls of Linux, which only the prelude and the standard library can use. `std/system` has the ports for everything else.

To react to changes in files, make a watcher with `w ← () @ watcher`, name the folders with `← (w, folders) @ watch` and wait with `← w @ changed`. It returns shortly after a file was written, moved or removed or a folder was made. It does not say what changed. `watch` covers the entries of the folders you name and not the folders inside them, so name those too, and call it again when there are new ones. A folder that does not exist is ignored.

A pure `main` reads standard input to the end only if a rule inspects it. When every rule uses `_` or an unused name, the program can answer even with standard input closed. A text pattern, a guard or a local binding that uses the input still needs the whole text. The `input_bytes` port always reads to the end. If a read fails, the program reports it on standard error and stops with a non-zero status. To handle a read failure in a script, use `line`. It returns `None` at the end of input and fails with `FileError` on a read error.

A file write can fail after some bytes have arrived, even on close. Handle `FileError` on `write`, `write_bytes`, and `write_program`. Use `explained` to get a sentence naming the path. A program that cannot write its answer, `print`, or `print_bytes` stops with a non-zero status. It tells you why on standard error unless the reader closed the pipe.

### Starting

`start task` does a task beside the script, and gives a `Running B`. In `start (f a)` the owner works out `a`, and the started script does everything `f` does, also what comes before its first `←`. `wait` is the task that gives its result, and `stop` ends it. `ended_within r time` waits at most `time` milliseconds and says whether `r` has ended, so `stop` or `wait` can follow. `first_ended rs` waits until one of the list has ended and gives its place, counted from 0, or `None` for an empty list. A loop that must react to input, a deadline and a child at once starts a script for each, handles whichever ends first with `wait` and starts that one again. The others keep what they have received so far. A script that reads from a file or pipe has to give it back with what it read, or the file is closed when the script ends. Everything started belongs to the script that started it and ends with it, together with the files and connections it holds. An open file or connection belongs to the script that used it last. When that script ends, what its result still holds passes to its owner, and the rest is closed.

A `Mailbox A` carries values from any number of scripts to the one that reads it. `box ← mailbox ()` makes one, `← post box x` puts a value in and never waits, and `letters box` waits until there is at least one and gives all that have arrived, oldest first. `letters_within box time` gives an empty list when nothing came for `time` milliseconds. A reader that is stopped leaves the letters where they are. Nothing limits how many can pile up, so a sender that can outrun its reader needs an answer from it now and then. A mailbox with no reader and no sender left is freed like any other value. Use a service when every question has an answer at once, and a mailbox when the other side has to wait.

For expensive pure work, write `hashed ← aside (_ ↦ password_hash password salt)`. The script waits while other scripts keep running. Put the calculation inside the function. A value computed before the call still takes time on the calling thread. A failure with `✗` becomes the same failure of the task. Use `start` around the task if the caller also has work to do.

At most four calculations run at once per scheduler. The oldest waiting call goes first. Stopping the caller drops a queued call. Work that has begun finishes privately and holds its place until then. Its faults are discarded. While the caller is waiting, worker heap exhaustion reaches `wait` as a `Fault`. The program exits without waiting for outstanding calculations. On one core the scheduler and worker share processor time. If a worker cannot be started, or the heap has a pending delayed computation, the caller computes the answer itself.

For a machine `m : A ⇝ B`, the step `s ← start m` gives a `Service A B`. The task `x @ s` sends the service one `A` and gives its answer. The compiler checks that every rule for an input sends exactly one value and goes on, or fails. When `m` can fail with `E`, the service has type `(Service A B ✗ E)`. A failure leaves the state as it was. The service takes one question at a time, so nobody sees a state in between.

Scripts take turns. A turn ends at a `←`, and never inside an expression, so what runs between two arrows is never interrupted.

### Several cores

`map∥ xs f` gives exactly what `map xs f` gives, and computes the items on every core. Nothing else can be seen: the result has the same order, and if an item has a fault, the program stops with the fault of the first item that has one. `f` is pure, so it cannot matter which item is computed first.

The caller starts alone and gets help when the work has lasted 0.1 ms, also in the middle of the first item, so a short list costs almost nothing extra. Each core has its own memory, and the results are moved to the caller's when all are done.

Work inside work shares the same cores. When items use `map∥` themselves, free cores help there too, and the outermost list that still has items left gets help first. An inner list asks for help after 0.5 ms. Everything together uses at most as many cores as the program may run on, and at most 16. Calls that are more than 256 deep inside each other get no more help.

After a fault the items behind it no longer matter. They are not started, and a helper that is working on one stops at its next `map∥`.

For very small items plain `map` is faster, because sharing a list has a cost for each item. The same goes for a function that calls itself through `map∥` down to its smallest cases. Let it use `map` there.

### Faults

A fault is a defect that no type mentions: a number divided by zero, an index outside an array, a stack or memory that is used up. A fault ends the script it happens in, and no handler in that script sees it. Whoever waits for the script gets `✗ Fault message`. A fault in `main` ends the program with status 70, and a debug build then shows which functions were running (`errors.md`). If a started script fails and nobody waits for it, that is reported when its owner ends, or at once if the owner dropped it with `_ ←`. When `main` ends, every such failure that has not been reported yet is reported first. Scripts that are still running then stop without a word, and the exit status is that of `main`.

`→` promises that the computation finishes. A function that stops with a fault has finished. Use `⇀` for a computation that can run forever.

An operation that would cause a fault every time it runs is an error while compiling: dividing by zero, an index that is never inside the array, a negative size for `array` and a number that is no `scalar`. The compiler tries to show this for divisors that are a name or zero, and for indexes that are written as a number, below zero or counted from the size of the array.

`heron proof` names each operation in the requested files whose safety the range checker could not show, with its file, line and column. It uses the types, patterns, guards and local bindings available at the operation. It relies on callers meeting the declared input types. For example, it leaves out `item_at a i` under `when 0 ≤ i ∧ i < #a`. A listed operation may be safe for a reason the checker cannot see. If a trial finds an input that causes a fault, the report also gives that input.

| Operation | What must hold |
|---|---|
| Integer `/` and `mod` | The divisor is nonzero |
| `array` | The size is nonnegative |
| `item_at`, `look_at` and `put_at` | The index is at least zero and less than the length |
| `part` | The start and count are nonnegative and the whole part fits, including an empty part at the end |
| `scalar` | The number is a Unicode scalar value |
| Word reads and writes, copies and repeats in the standard library | All bytes or items fit. A repeat looks back a positive distance no greater than its start |

The prelude and standard library can also read a byte of text with `system_byte`, take a slice with `system_part` or read a field by number, starting at 1, with `system_field`. The report lists these separately. The evaluator checks the byte offsets, that a slice is valid UTF-8 and that the field exists. Native code relies on its caller to get them right.

The list of locations covers the files you asked about. The totals include every loaded module, even if its count is zero. They include the prelude and imported libraries. When a local copy of a standard module has the same source as the built-in copy, it counts once.

The report covers checks on the values supplied to operations. It leaves out running out of memory or stack, errors on standard input or output and a mapped file becoming shorter.

## Claims

`□ P` states that `P` holds in every reachable state of a machine. It is used only for that. Costs, uniqueness and ranges of arguments are contracts of a function and get their own notation.

`P` is a proposition, not an expression. It is built from comparisons of total functions that cannot fail, `∧`, `∨`, `¬` and `⊃`. A state pattern in it, such as `Go n`, is the proposition that the machine is in that state, and it binds `n` in what follows `⊃`.

The compiler checks that `P` holds in the initial state and that each transition preserves it. A true claim that is not preserved step by step is rejected until it is strengthened. The compiler reads claims of the form `□ Go n ⊃ P`, joined with `∧`, and `□ Bad ⊃ False` says that a state is never entered. It may use the guard of the rule, the guards of earlier rules that were not chosen, ranges of input and the names in `where`. `heron proof` lists what is proved, what was only tried, what is trusted, and what is checked while running. Claims cover safety only. They do not say that anything eventually happens.

When a claim does not follow step by step, the compiler starts the machine and walks through its states, those reached with the fewest inputs first. There are three outcomes:

- A state breaks the claim. The error shows the shortest input that leads there, as in "after `Set 11, Tick` it is in `Go 12`".
- Every state was visited, and none breaks the claim. This happens only when the inputs and the states are few enough to try them all, and then the claim is proved.
- Nothing was found, but there are more states. The claim is still not shown, and the error says how many states were tried.

Checking claims and guards is undecidable in general. The compiler decides a fixed fragment: patterns, and linear arithmetic over integers with constant bounds. Outside it, only the walk above can settle a claim. A guard never counts towards covering a case, so a rule without one must follow.

## Laws

A law says something about a function that holds for every input:

```
clamp : ℤ × ℤ × ℤ → ℤ
  low, high, n  ↦ low    when n < low
  low, high, n  ↦ high   when n > high
  _, _, n       ↦ n

law clamp
  ∀ low, high, n. low ≤ clamp low high n ∧ clamp low high n ≤ high   when low ≤ high
  ∀ low, high, n. clamp low high n = n                               when low ≤ n ∧ n ≤ high
```

The names after `∀` are the inputs. Their types are inferred, or written as in `∀ n : 0‥9.`. A type belongs to the name before it and to every name before that one that has no type of its own, so `∀ a, b : 0‥9, c.` gives `a` and `b` the type `0‥9` and leaves the type of `c` to be inferred. `when` limits the law to some inputs, and `where` names values. There is no generator to write and nothing to set up.

`heron test` settles each law in one of three ways, and `heron proof` tells which:

| Outcome | What it means |
|---|---|
| proved | It follows from the rules of the functions, for every input |
| all tried | There are at most 2000 inputs, and it holds for all of them |
| tried | It holds for the inputs that were tried. That is evidence and not a proof. When the inputs can be counted, `heron proof` says how many there are, as in `112 of 4096 inputs` |

### Where inputs come from

Inputs are made from the types: the ends of a range, small numbers, numbers around 2⁶¹ and other sizes where machine code changes, every tag, numbers and texts that stand in the same file, and functions as small tables. A type that is given without its tags is built only with the functions its file gives, so a law never sees a value that a program could not make. An input that reaches a rule no earlier input reached is kept and changed further. When a condition is linear, the numbers are moved until it holds.

A failing input is made as small as possible before it is shown. The same seed is used every time, so `heron test` gives the same answer for the same program. `heron fuzz` goes on with new seeds until it is stopped or finds something, and then adds the input to `found.cases` in the folder of `main.heron`. `heron test` tries the inputs in that file first.

### Checks without a law

`heron test` also runs every function a file gives, and every script with made-up answers from its ports, failures included. An input that causes a fault is an error. The most interesting inputs without a fault are run again in the compiled program, so the compiler is checked against the evaluator inside it. A function with `trust finishes` that does not seem to finish gives a warning.

### Laws that say nothing

An input that takes very many steps is tried in the compiled program that `heron test` builds. That program also runs when a function in the same files has a fault, so a known fault never hides a law. When such an input cannot be written into the program, the summary names the law and says how many of its inputs did not run, and does not count the law among those that hold. A law is an error when it cannot tell a right function from a wrong one: when it holds whatever the function does, when it is the function's rule once more, when a name after `∀` is not used, when no input meets its condition or only one that was tried does, or when the other side of `=` calls the function itself. The compiler also changes the function in small ways, such as `<` to `≤`, and a law block that notices none of the changes is an error.

`heron break` does this for all code. It shows each change that no law notices, with an input that would get another answer. It also names functions that no law reaches, which is not an error.

### Tests

`test f from "RFC 4648"` gives inputs with their answers. It is for answers that are decided elsewhere, so it has to name the standard, book or page that decides. Everything else is a law.

## Separate checking

A definition is checked against the signatures of what it uses, never their bodies. Anything a caller may rely on when it is checked, such as totality, is part of the signature. What the compiler finds out on its own, such as which arguments are only looked at, changes the machine code and never whether a program is correct. A definition is checked again when a signature it uses changes. Definitions that call each other in a circle are checked for termination together.

## Programs

A program is a file with a `main`. It is a script that takes the words after the program's name:

```
main : List Text → Task ℤ ✗ Text needs read, print
```

What it gives is the exit status, or `𝟙` for status 0. A failure is written to the error output, on a line of its own, and gives status 1. The compiler is itself such a script.

A program that only transforms its input can be a function from `Text` to `Text`, or to `List ℤ` for raw bytes.

`use orders/price` brings in another file of the program, and `use std/format/json` a module of the standard library (`std.md`). [Add a library](packages.md) with `heron add` to import its modules in the same way. See [files, folders and modules](grammar.md#files-folders-and-modules) for where paths start and what a module keeps to itself.

A file can be used as data: `use "page.html" as page` makes `page` the `Text` the file held when the program was compiled. `use html "page.html" as page` has it read by the guest language `html`, and `page` is then a function from the values of its holes, or the data itself when it has none. Guest languages are described in `grammar.md`.

## Building

`heron build --library labels.heron out` writes a [C header, object and shared library](exports.md) for the functions the module chooses to export.

`heron build` checks `main.heron` and writes the executable `main`, or `main.exe` on Windows. Choose another input or output with `heron build program.heron output`. Heron needs no external build tools. Programs using only the standard library are self-contained. The two profiles differ only in speed and size, never in what a program does.

| `--profile=` | What it does |
|---|---|
| `debug`, the default | Translates each function by itself, and adds names for debuggers and for faults |
| `release` | Also computes constants while compiling, puts small functions into their callers, makes a copy of a function for each function it is given, removes tests whose answer is known, and writes memory operations out in place |

Both reuse memory, compile loops as loops and keep values in registers. The tests build the compiler in both profiles and check that each builds the same compiler.

A constant is computed by running its definition inside the compiler, for at most 100,000 steps. One that takes longer, has a fault or gets larger than 2⁶¹ is computed when the program first uses it, as in a debug build, and kept from then on. Under `heron dev` it is computed at every use, because the program can change while it runs.

### Building for another system

Every Heron compiler can build for every system it knows, and needs nothing from that system to do so.

| `--target=` | What it makes |
|---|---|
| `linux-x86-64` | A static executable for x86-64 Linux |
| `windows-x86-64` | A console program for 64-bit Windows 10 or newer. `.exe` is added to an output name without an ending. |
| `mac-arm64` | A program for Macs with an Apple chip and macOS 11 or newer |

The result depends only on the compiler's version, the source, the profile and the target. The building machine, its system, the folder the project lies in and the way its path is written make no difference to a single byte. Without `--target` a program is for the system the compiler runs on. `heron run`, `heron dev` and `heron test` start the program, so they accept only that system.

A program reads its system at run time the same way everywhere, because the ports keep their meaning:

- On Windows a full path is written `/C:/Users/ada/notes.txt`, and a shared folder `/UNC/server/share/notes.txt`. `here` and the other ports give paths in this form, so `std/system/path` works on them. Ports that take a path also accept `C:\Users\ada`, as a user would type it.
- macOS refuses to run a program whose signature is missing, so a Mac program carries one. It is made from the program's own bytes, needs no Apple account and is the same whoever builds it. Changing a byte of the file breaks it.
- A Mac refuses to make a file whose name is not UTF-8. `map_file` there keeps the bytes a file had when somebody makes it shorter, where Linux stops the program with `FILE_SHRANK`.
- Heron files can have Windows line endings, which Git on Windows adds by default. Files that a program embeds or a package pins are taken byte for byte, so mark those with `-text` in `.gitattributes`.
- Windows has no access bits. `set_mode` succeeds and changes nothing, and `file_facts` tells whether a file is read-only.
- On Windows and Macs, `map∥` gets help each time an item is done. On Linux it also gets help while an item is running, so one slow item with a `map∥` of its own is shared sooner there.
- Windows has no signals. Ctrl+C arrives as `Interrupt`, Ctrl+Break as `Quit`, and closing the window as `Hangup`. Sending another program a signal ends it.
- `HOME` is the user's folder on every system. Trusted certificates, name servers and time zones come from the system.
- A program that uses a [C library](native.md) can be built for each system the library has objects for. `sqlite` and `fonts` have them for all three. `wayland`, `vulkan` and `paint` draw through Linux libraries and are for Linux only.
- [`--library`](exports.md) makes a library for C programs on Linux only.

### Choosing a CPU

`heron build`, `heron run` and `heron dev` default to `--features=native`. The compiler asks the processor which instructions it supports and checks which vector registers the operating system saves. It also reads the vendor, family and model to choose between equivalent instructions. Building on the machine that will run the program lets the compiler tune for that CPU.

`--features` is about x86-64 processors. A Mac program uses what every Apple chip has, so it is the same with and without them.

An x86-64 `--target` starts from the baseline and ignores the CPU that runs the compiler. Add `--features` to allow more instructions, for example `--target=linux-x86-64 --features=v3`. `--features=native` follows the building machine and cannot go with a target.

For another machine, give `--features` before the source path, for example `heron build --features=avx2,bmi2 main.heron`. `build` also accepts it after the path. With `run` and `dev`, words after the path go to the program.

| Target | Instructions the compiler can use |
|---|---|
| `x86-64` | The baseline, including SSE2. Use this for a portable executable. |
| `x86-64-v2` or `v2` | Also CX16, LAHF, POPCNT, SSE3, SSSE3, SSE4.1 and SSE4.2 |
| `x86-64-v3` or `v3` | Also AVX, AVX2, BMI1, BMI2, F16C, FMA, LZCNT, MOVBE and XSAVE |
| `x86-64-v4` or `v4` | Also AVX-512 F, BW, CD, DQ and VL |
| `avx512` | The five AVX-512 extensions above, plus AVX2, FMA, F16C and their prerequisites |
| `avx2,bmi2` | The named extensions and their prerequisites. Use lowercase names such as `sse4.1` and `avx512bw`. |

AVX includes SSE4.2, which includes POPCNT and the earlier SSE levels. The native target requires the CPU to report each prerequisite separately. Only instructions used in the linked program add requirements. A program needing extra instructions checks them at startup. If any are unavailable, it names them and stops. A change of target leaves the results of checking intact. It cannot change arithmetic, floating-point evaluation order, hashes or iteration order.

## Replacing code while it runs

`heron dev` puts a new version into the running program between two turns. All definitions change at once, so no turn sees two versions.

- The new version must be a correct program as a whole. Until it is, the old one keeps running and the errors are shown.
- A function whose shape is the same is replaced. Its shape is its type, with everything its data types say written out. Whoever calls it gets the new code from the next call on, also from code that is waiting.
- A function whose shape changed is not replaced, because old code may still hand it old values. New code calls the new one. Values of the old shape therefore only ever reach old code, and that is why the mixture is safe.
- A started machine keeps its state and gets its new rules. If its states changed shape, the program starts again.
- `main` is never called again, so a change in it also starts the program again. The program says which of the two happened, and why.

A script whose steps are waiting finishes the rule it is in with the old steps. A loop picks up its new steps the next time it calls itself.

## Not proved or not checked yet

- That a well typed program never reaches a state in which no rule applies
- That replacing functions of the same shape keeps a running program well typed
- That grouping does not matter for `⨟`
- That the termination check is right. It follows a known method, but the version here, with the two measures and the use of polymorphic types, has no written proof
- That scripts taking turns give the same results for every order in which the outside answers. They do not, and nothing warns about it
- That every operation is safe from [faults](#faults). `heron proof` lists the integer divisions and remainders, array sizes and accesses, text byte offsets, field numbers and `scalar` conversions still to prove safe
