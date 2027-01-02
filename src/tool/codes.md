# Heron error codes

Every error starts with one of these codes. `heron explain CODE` prints its part of this file.

## ABSOLUTE_BY_HAND

Group: simpler

This choice gives a number without its sign.

Fix: use `absolute`.

```wrong in heron lint
gives example

example : ℤ → ℤ
  x ↦ x < 0 ▷ (True ↦ -x; False ↦ x)
```

```right in heron lint
gives example

use std/number/integer (absolute)

example : ℤ → ℤ
  x ↦ absolute x
```

## ABSOLUTE_TWICE

Group: simpler

The size of a number does not depend on its sign.

Fix: use `absolute` once, without the `-`.

```wrong in heron lint
gives example

use std/number/integer (absolute)

example : ℤ → ℤ
  x ↦ absolute (-x)
```

```right in heron lint
gives example

use std/number/integer (absolute)

example : ℤ → ℤ
  x ↦ absolute x
```

## ABSORBED_CONDITION

Group: simpler

The second condition cannot change the answer.

Fix: keep the first one.

```wrong in heron lint
gives example

example : Bool × Bool → Bool
  a, b ↦ a ∧ (a ∨ b)
```

```right in heron lint
gives example

example : Bool × Bool → Bool
  a, _ ↦ a
```

## ADDED_AND_TAKEN

Group: simpler

A number is added and the same number is taken away again.

Fix: leave both out.

```wrong in heron lint
gives example

example : ℤ × ℤ → ℤ
  a, b ↦ a + b - b
```

```right in heron lint
gives example

example : ℤ × ℤ → ℤ
  a, _ ↦ a
```

## ADDRESS_TAKEN

Group: running programs

Another program already listens at this address.

Fix: stop the other program, or use another port number.

## ALWAYS_STOPS

Group: types

Every time this part of the program runs, it stops the program: it divides by zero, or it asks for an item that the array never has. The compiler can show that without running it.

A place that only sometimes stops is not an error. It is checked while the program runs, and `heron proof` lists it.

Fix: change the number, or leave the operation out.

```wrong
last : Array ℤ → ℤ
  xs ↦ item_at xs (#xs)
```

```right
last : Array ℤ → ℤ
  xs ↦ item_at xs (#xs - 1)   when #xs > 0
  _  ↦ 0
```

## ANSWERS_ONCE

Group: machines and scripts

A started machine answers every message with one value, so each of its rules has to send exactly one.

Fix: send once in every rule, or use the machine on a list instead of starting it.

## APPENDED_AT_THE_END

Group: faster

Every step copies the list made so far, so the time grows with the square of the length.

Fix: use `map` or `flat_map`.

```wrong in heron lint
gives example

example : ∀ A B. List A × (A → B) → List B
  xs, f ↦ fold xs [] (ys, x ↦ ys ⧺ [f x])
```

```right in heron lint
gives example

example : ∀ A B. List A × (A → B) → List B
  xs, f ↦ map xs f
```

## ARGUMENT_COUNT

Group: types

A rule has to name as many values as the type before the arrow has.

Fix: write one pattern for each value, separated by commas.

```wrong
f : ℤ × ℤ × ℤ → ℤ
  a, b ↦ a + b
```

```right
f : ℤ × ℤ × ℤ → ℤ
  a, b, _ ↦ a + b
```

## ARROW_MISSING

Group: types

A name with rules is a function, a machine or a script, and its type says which with an arrow.

Fix: give the type an arrow, or write `name = value` for a plain value.

```wrong
f : ℤ
  1 ↦ 2
```

```right
f : ℤ → ℤ
  _ ↦ 2
```

## BAD_BYTES

Group: running programs

A program read bytes that do not follow the layout they were read with, or wrote a value the layout has no room for.

Fix: correct the bytes or the value, or change the layout to match the format.

## BAD_DATA

Group: running programs

A program read data in a binary format, such as CBOR or Protocol Buffers, and the bytes are damaged, cut short, or in another format. The number is the place of the byte, counted from 0.

Fix: get the data again, or check that it is in the format it is read as.

## BAD_PACK

Group: running programs

A program unpacked content that is damaged, cut short, or larger than the limit it was given.

Fix: get the content again, check that it is in the format it is read as, or raise the limit.

## BAD_TEXT

Group: running programs

A program read a text in a format such as TOML or YAML, and the text breaks a rule of that format at the place shown.

Fix: change the text at that place.

## BOTH_SIDES_MOVED

Group: clearer

Both sides of the comparison hold a constant.

Fix: work out the constants once.

```wrong in heron lint --deep
gives example

example : ℤ → Bool
  x ↦ x + 3 < 5
```

```right in heron lint --deep
gives example

example : ℤ → Bool
  x ↦ x < 2
```

## CHANGE_UNNOTICED

Group: laws and tests

The code was changed in this small way, and every law and test that reaches it still held. A mistake like it would not be noticed.

Fix: write a law that gives another answer for the input that is shown. If the difference does not matter, leave it.

## CHARACTERS_REJOINED

Group: faster

A text is taken apart and put together again.

Fix: write the text.

```wrong in heron lint
gives example

use std/text/text (characters, from_characters)

example : Text → Text
  t ↦ from_characters (characters t)
```

```right in heron lint
gives example

example : Text → Text
  t ↦ t
```

## CHOICE_OF_TRUTH

Group: simpler

This choice between True and False is `∧` or `∨` written out.

Fix: join the two conditions.

```wrong in heron lint --deep
gives example

example : Bool × Bool → Bool
  a, b ↦ a ▷ (True ↦ False; False ↦ b)
```

```right in heron lint --deep
gives example

example : Bool × Bool → Bool
  a, b ↦ ¬ a ∧ b
```

## CLAIM_FALSE

Group: machines and scripts

The machine can reach a state in which the claim does not hold. The input that is shown is the shortest one that leads there.

Fix: change the rule that takes the last step, or claim less.

```wrong
m : Bool ⇝ ℤ
  □ Go n ⊃ n ≤ 2
  Go 0
  Go _ ? ⊣  ⇒ ⊣
  Go n ? _  ⇒ Go (n + 1)
```

```right
m : Bool ⇝ ℤ
  □ Go n ⊃ n ≤ 2
  Go 0
  Go _ ? ⊣  ⇒ ⊣
  Go n ? _  ⇒ Go (n + 1)   when n < 2
  Go n ? _  ⇒ Go n
```

## CLAIM_NOT_SHOWN

Group: machines and scripts

The claim may be true, but it does not follow from one step of the machine to the next, and there are too many states to try them all.

Fix: claim something stronger that every step keeps, or put a guard on the rule that breaks it.

```wrong
m : ℤ ⇝ ℤ
  □ Go n ⊃ n * n ≥ 0
  Go 0
  Go _ ? ⊣  ⇒ ⊣
  Go n ? _  ⇒ Go (n + 1)
```

```right
m : ℤ ⇝ ℤ
  □ Go n ⊃ n ≥ 0
  Go 0
  Go _ ? ⊣  ⇒ ⊣
  Go n ? _  ⇒ Go (n + 1)
```

## CLAIM_UNCLEAR

Group: machines and scripts

A claim is about the fields of one state, and names them.

Fix: write it as `□ State a b ⊃ …`.

```wrong
m : ℤ ⇝ ℤ
  □ 1 < 2
  Go
  Go ? _  ⇒ ⊣
```

```right
m : ℤ ⇝ ℤ
  □ Go n ⊃ n = 0
  Go 0
  Go _ ? _  ⇒ ⊣
```

## CLAMPED_BY_HAND

Group: clearer

This keeps a number between two others.

Fix: use `clamp`.

```wrong in heron lint --deep
gives example

use std/number/integer (larger, smaller)

example : ℤ × ℤ × ℤ → ℤ
  x, low, high ↦ larger low (smaller high x)
```

```right in heron lint --deep
gives example

use std/number/integer (clamp)

example : ℤ × ℤ × ℤ → ℤ
  x, low, high ↦ clamp x low high
```

## CLOSED_FORM

Group: faster

It looks as if a short formula gives the results of this loop.

Fix: write a law that compares the two. When it is proved, write the formula, which takes the same time for every input.

```wrong in heron lint --deep
gives handshakes

handshakes : (0‥) → 0‥
  0  ↦ 0
  n  ↦ n + handshakes (n - 1)

law handshakes
  ∀ n : 0‥9. handshakes n * 2 = n * n + n
```

```right in heron lint --deep
gives handshakes

handshakes : (0‥) → 0‥
  n ↦ n * (n + 1) / 2

law handshakes
  ∀ n : 0‥9. handshakes n * 2 = n * n + n
```

## COMMAND_UNKNOWN

Group: commands

The first word after `heron` names what to do, and there is no such command.

Fix: `heron help` shows every command.

## COMMAND_WRONG

Group: commands

The command needs other words than the ones it was given.

Fix: `heron help` and the name of the command show what it takes.

## COMPARED_WITH_ITSELF

Group: simpler

A value is compared with itself, so the answer is always the same.

Fix: compare it with the value that was meant.

```wrong in heron lint
gives example

example : ∀ (A =). A → Bool
  a ↦ a = a
```

```right in heron lint
gives example

example : ∀ (A =). A → Bool
  _ ↦ True
```

## COMPARISON_IN_TWO

Group: simpler

Two comparisons of the same numbers say what one comparison says.

Fix: write the one comparison.

```wrong in heron lint
gives example

example : ℤ × ℤ → Bool
  a, b ↦ a < b ∨ a = b
```

```right in heron lint
gives example

example : ℤ × ℤ → Bool
  a, b ↦ a ≤ b
```

## COMPILER_WRONG

Group: laws and tests

This is a mistake in the compiler, not in your program.

Fix: please report it with the program that shows it.

## COMPOSITION_MIXED

Group: machines and scripts

`⨟` joins two functions or two machines, and here there is one of each.

Fix: apply them one after the other with `▷`.

```wrong
m : Char ⇝ Char
  Go
  Go ? ⊣  ⇒ ⊣
  Go ? c  ! c  ⇒ Go

f : Text → ℤ
  t ↦ t ▷ m ⨟ size_of

size_of : List Char → ℤ
  cs ↦ #cs
```

```right
m : Char ⇝ Char
  Go
  Go ? ⊣  ⇒ ⊣
  Go ? c  ! c  ⇒ Go

f : Text → ℤ
  t ↦ t ▷ m ▷ size_of

size_of : List Char → ℤ
  cs ↦ #cs
```

## CONSTANT_FIELD

Group: simpler

This field gets the same value everywhere.

Fix: leave the field out, and write the value where it is read.

```wrong in heron lint
gives cost

Order = Order {price : ℤ, count : ℤ}

ordered : ℤ → Order
  0  ↦ Order {price = 1, count = 1}
  n  ↦ Order {price = n, count = 1}

cost : ℤ → ℤ
  n ↦ ordered n ▷ (order ↦ order.price * order.count)
```

```right in heron lint
gives cost

Order = Order {price : ℤ, count : ℤ}

ordered : ℤ → Order
  0  ↦ Order {price = 1, count = 3}
  n  ↦ Order {price = n, count = n}

cost : ℤ → ℤ
  n ↦ ordered n ▷ (order ↦ order.price * order.count)
```

## CONSTANT_PARAMETER

Group: simpler

Every call gives the same value for this input.

Fix: leave the input out, and write the value in the function.

```wrong in heron lint --deep
gives table

padded : Text × ℤ → Text
  t, width ↦ scalars t ≥ width ▷ (True ↦ t; False ↦ t ⧺ " ")

table : Text × Text × Bool → Text
  a, b, _ ↦ padded a 8 ⧺ padded b 8
```

```right in heron lint --deep
gives table

padded : Text × Bool → Text
  t, wide ↦ wide ∨ scalars t ≥ 8 ▷ (True ↦ t; False ↦ t ⧺ " ")

table : Text × Text × Bool → Text
  a, b, wide ↦ padded a wide ⧺ padded b False
```

## CONSTANT_RESULT

Group: simpler

The result is the same whatever the value is.

Fix: write the result, or correct the mistake that made both sides alike.

```wrong in heron lint
gives example

example : ℤ → ℤ
  x ↦ x * 0
```

```right in heron lint
gives example

example : ℤ → ℤ
  _ ↦ 0
```

## COUNT_TO_ASK

Group: faster

Every item is counted only to see whether there is one.

Fix: use `any`, which stops at the first.

```wrong in heron lint
gives example

use std/data/list (count)

example : List ℤ → Bool
  xs ↦ count xs (x ↦ x > 3) > 0
```

```right in heron lint
gives example

use std/data/list (any)

example : List ℤ → Bool
  xs ↦ any xs (x ↦ x > 3)
```

## CPU_UNSUPPORTED

Group: commands

The running program would need instructions this CPU or operating system cannot use.

Fix: build on this machine to use its CPU automatically, or rebuild with `--features=x86-64` to run on any x86-64 CPU.

## DATA_NOT_POSITIVE

Group: types

A type that holds a function from itself could be used to loop forever without any recursion in sight.

Fix: let the function take something else, or hold what it needs as data.

```wrong
T = T (T → ℤ)
```

```right
T = T (ℤ → ℤ)
```

## DEAD_CODE

Group: clearer

Nothing that runs reaches this code. `heron lint` starts at every `main` and at what a library gives, and follows every use from there. Laws and tests of a definition do not count as uses of it.

Fix: remove it, or use it.

## DIFFERENCE_TO_COMPARE

Group: simpler

Two numbers are taken from each other only to see which is larger.

Fix: compare the two numbers.

```wrong in heron lint
gives example

example : ℤ × ℤ → Bool
  a, b ↦ a - b > 0
```

```right in heron lint
gives example

example : ℤ × ℤ → Bool
  a, b ↦ a > b
```

## DISCONNECTED

Group: running programs

The other side ended the connection.

## DIVIDED_TWICE

Group: faster

Two divisions by constants are one division by their product.

Fix: divide once.

```wrong in heron lint
gives example

example : ℤ → ℤ
  x ↦ x / 3 / 5
```

```right in heron lint
gives example

example : ℤ → ℤ
  x ↦ x / 15
```

## DIVISION_BY_ZERO

Group: running programs

A number was divided by zero while the program ran.

Fix: check the divisor with a guard first.

## DOUBLE_NEGATION

Group: simpler

`¬` twice gives the value itself.

Fix: leave out both.

```wrong in heron lint
gives example

example : Bool → Bool
  a ↦ ¬ (¬ a)
```

```right in heron lint
gives example

example : Bool → Bool
  a ↦ a
```

## DOUBLE_REVERSE

Group: simpler

Turning a list around twice gives the list itself.

Fix: use the list itself.

```wrong in heron lint
gives example

example : ∀ A. List A → List A
  xs ↦ reverse (reverse xs)
```

```right in heron lint
gives example

example : ∀ A. List A → List A
  xs ↦ xs
```

## DROP_NOTHING

Group: simpler

Leaving out the first 0 items gives the whole list.

Fix: write the list.

```wrong in heron lint
gives example

use std/data/list (drop)

example : List ℤ → List ℤ
  xs ↦ drop xs 0
```

```right in heron lint
gives example

example : List ℤ → List ℤ
  xs ↦ xs
```

## DROPPED_TWICE

Group: faster

Items are dropped in two walks from the start.

Fix: drop them in one.

```wrong in heron lint
gives example

use std/data/list (drop)

example : ∀ A. List A → List A
  xs ↦ drop (drop xs 3) 5
```

```right in heron lint
gives example

use std/data/list (drop)

example : ∀ A. List A → List A
  xs ↦ drop xs 8
```

## EMPTY_AFTER_CHANGE

Group: faster

The list is changed only to ask whether it is empty, and the change keeps the number of items.

Fix: ask it of the list itself.

```wrong in heron lint
gives example

use std/data/list (is_empty)

example : List ℤ → Bool
  xs ↦ is_empty (reverse xs)
```

```right in heron lint
gives example

use std/data/list (is_empty)

example : List ℤ → Bool
  xs ↦ is_empty xs
```

## EMPTY_BY_COUNTING

Group: faster

The whole list is walked to count it, and only the first item matters.

Fix: use `is_empty`, which looks at the start.

```wrong in heron lint
gives example

example : ∀ A. List A → Bool
  xs ↦ #xs = 0
```

```right in heron lint
gives example

use std/data/list (is_empty)

example : ∀ A. List A → Bool
  xs ↦ is_empty xs
```

## EMPTY_TEXT_BY_COUNTING

Group: faster

The whole text is read to count its characters, and only the first matters.

Fix: compare it with `""`.

```wrong in heron lint
gives example

example : Text → Bool
  t ↦ scalars t = 0
```

```right in heron lint
gives example

example : Text → Bool
  t ↦ t = ""
```

## ENDING_WRONG

Group: syntax

A rule of a machine sends first and then ends in one way. A script ends with one step.

Fix: put what is sent before `⇒`, and keep one ending.

```wrong
m : ℤ ⇝ ℤ
  Go
  Go ? _  ⇒ Go  ! 1
```

```right
m : ℤ ⇝ ℤ
  Go
  Go ? ⊣  ⇒ ⊣
  Go ? _  ! 1  ⇒ Go
```

## END_MISPLACED

Group: syntax

`⊣` is the end of the input of a machine, and nothing else can be matched with it.

Fix: use `[]` for the end of a list.

```wrong
f : List ℤ → ℤ
  ⊣  ↦ 0
  _  ↦ 1
```

```right
f : List ℤ → ℤ
  []  ↦ 0
  _   ↦ 1
```

## EQUAL_FIELDS

Group: simpler

These two fields always get the same value.

Fix: keep one of the two.

```wrong in heron lint
gives cost

Order = Order {price : ℤ, total : ℤ}

ordered : ℤ → Order
  0  ↦ Order {price = 1, total = 1}
  n  ↦ Order {price = n, total = n}

cost : ℤ → ℤ
  n ↦ ordered n ▷ (order ↦ order.price + order.total)
```

```right in heron lint
gives cost

Order = Order {price : ℤ, total : ℤ}

ordered : ℤ → Order
  0  ↦ Order {price = 1, total = 2}
  n  ↦ Order {price = n, total = n}

cost : ℤ → ℤ
  n ↦ ordered n ▷ (order ↦ order.price + order.total)
```

## EVEN_BY_HAND

Group: clearer

This asks whether a number is even.

Fix: use `is_even`.

```wrong in heron lint --deep
gives example

example : ℤ → Bool
  n ↦ n mod 2 = 0
```

```right in heron lint --deep
gives example

use std/number/integer (is_even)

example : ℤ → Bool
  n ↦ is_even n
```

## EXAMPLE_FAILED

Group: laws and tests

The function gives another value for this input than the row of the test says. Either the function or the row is wrong.

Fix: decide which of the two is right, and change the other.

```wrong in heron test
twice : ℤ → ℤ
  n ↦ n * n

test twice from "the 2 times table"
  2 ↦ 4
  3 ↦ 6
```

```right in heron test
twice : ℤ → ℤ
  n ↦ n * 2

test twice from "the 2 times table"
  2 ↦ 4
  3 ↦ 6
```

## EXCLUSIVE_OF_EQUALS

Group: simpler

`⊕` gives 0 only for two equal numbers.

Fix: compare them with `=`.

```wrong in heron lint
gives example

example : ℤ × ℤ → Bool
  a, b ↦ a ⊕ b = 0
```

```right in heron lint
gives example

example : ℤ × ℤ → Bool
  a, b ↦ a = b
```

## FAILURES_ALIKE

Group: failures

Whoever handles a failure tells it apart by its data type, so two failures need two different ones.

Fix: join them into one data type with a tag for each. To handle every failure of an expression the same way, write one `✗ _` rule.

```wrong
f : ℤ → ℤ ✗ Text ⊎ Text
  n ↦ n
```

```right
Wrong = Small Text ⊎ Large Text

f : ℤ → ℤ ✗ Wrong
  0  ✗ Small "no"
  n  ↦ n
```

## FAILURE_UNDECLARED

Group: failures

Something here can fail, and the type has to say so or the failure has to be handled.

Fix: add the failure after `✗` in the type, or handle it with `▷ (x ↦ …; ✗ e ↦ …)`.

```wrong
f : Text → ℤ
  t ↦ from_hex t
```

```right
f : Text → ℤ
  t ↦ from_hex t ▷ (n ↦ n; ✗ _ ↦ 0)
```

## FAULT_FOUND

Group: laws and tests

The function stops the whole program for the input that is shown, and its type does not say so.

Fix: let the type of the input leave out that value, or give a failure with `✗` for it.

```wrong in heron test
share : ℤ × ℤ → ℤ
  all, people ↦ all / people
```

```right in heron test
share : ℤ × 1‥ → ℤ
  all, people ↦ all / people
```

## FEATURE_UNKNOWN

Group: commands

A CPU target names one level or a comma-separated list of features.

Fix: use `--features=native` for this machine, `--features=x86-64` for portability, or a list such as `--features=avx2,bmi2`.

## FIELD_COUNT

Group: types

A tag always has the same number of fields.

Fix: give each field a value, or `_` in a pattern.

```wrong
P = P ℤ ℤ

f : P → ℤ
  P a ↦ a
```

```right
P = P ℤ ℤ

f : P → ℤ
  P a _ ↦ a
```

## FIELD_DIFFERS

Group: types

`x.name` has one type, so the field must have that type in every tag.

Fix: match the tags one by one.

```wrong
P = A {x : ℤ} ⊎ B {x : Text}

f : P → ℤ
  p ↦ p.x
```

```right
P = A {x : ℤ} ⊎ B {x : Text}

f : P → ℤ
  A {x}  ↦ x
  B _    ↦ 0
```

## FIELD_HIDDEN

Group: types

The fields of a type belong to its tags, and those are not given to this file.

Fix: let the file that makes the type give a function for it, or write `⊎` after the type in `gives`.

## FIELD_MISSING

Group: types

Data is always built with all of its fields.

Fix: give the missing field a value.

```wrong
P = P {x : ℤ, y : ℤ}

f : ℤ → P
  x ↦ P {x}
```

```right
P = P {x : ℤ, y : ℤ}

f : ℤ → P
  x ↦ P {x, y = 0}
```

## FIELD_PARTIAL

Group: types

The value may have a tag that does not have this field.

Fix: match the tags, and say what happens for the others.

```wrong
P = A {x : ℤ} ⊎ B

f : P → ℤ
  p ↦ p.x
```

```right
P = A {x : ℤ} ⊎ B

f : P → ℤ
  A {x}  ↦ x
  B      ↦ 0
```

## FIELD_REPEATED

Group: types

A field gets one value.

Fix: remove one of the two.

```wrong
P = P {x : ℤ}

f : ℤ → P
  x ↦ P {x, x = 1}
```

```right
P = P {x : ℤ}

f : ℤ → P
  x ↦ P {x}
```

## FIELD_UNKNOWN

Group: types

The data has no field with this name.

```wrong
P = P {x : ℤ}

f : P → ℤ
  p ↦ p.y
```

```right
P = P {x : ℤ}

f : P → ℤ
  p ↦ p.x
```

## FIELD_UNNAMED

Group: types

The fields of this tag have no names, so they are given in their order.

Fix: name the fields where the type is defined, or write the values without names.

```wrong
P = P ℤ

f : ℤ → P
  n ↦ P {x = n}
```

```right
P = P ℤ

f : ℤ → P
  n ↦ P n
```

## FILE_MISSING

Group: names

A file that the program uses is not where it says.

Fix: write the path from the folder of `main.heron`.

## FILE_NAME

Group: syntax

A path in `use` is written like a name, so files and folders are named like values.

Fix: rename the file or folder, as in `stock_count.heron`.

## FILE_NOT_TEXT

Group: running programs

A text is UTF-8, and this file is not.

Fix: use the file as it was meant, or convert it.

## FILE_REFUSED

Group: running programs

The system does not let this program use the file.

Fix: change the permissions of the file.

## FILE_SHRANK

Group: running programs

A file that was mapped with `map_file` or `map_at` became shorter, and the program looked at a byte that is gone.

Fix: let nothing shorten the file while it is mapped, or read it with `read_bytes`.

## FILE_TROUBLE

Group: running programs

A file operation failed. The message includes the reason or the error number from the system.

## FILE_WRONG

Group: running programs

The file cannot be used until its own problem is solved.

Fix: solve the problem in that file first.

## FIND_TO_ASK

Group: faster

An item is looked for only to see whether there is one.

Fix: use `any`.

```wrong in heron lint
gives example

use std/data/list (find_first)

example : List ℤ → Bool
  xs ↦ find_first xs (x ↦ x > 3) ≠ None
```

```right in heron lint
gives example

use std/data/list (any)

example : List ℤ → Bool
  xs ↦ any xs (x ↦ x > 3)
```

## FLAGS_TOGETHER

Group: simpler

Two fields of true or false are never seen in every combination.

Fix: write one type with a tag for each case that can happen.

```wrong in heron lint
gives cost

Order = Order {price : ℤ, is_paid : Bool, is_open : Bool}

ordered : ℤ → Order
  0  ↦ Order {price = 1, is_paid = True, is_open = False}
  n  ↦ Order {price = n, is_paid = False, is_open = True}

cost : ℤ → ℤ
  n ↦ ordered n ▷ (order ↦ order.is_paid ∨ order.is_open ▷ (True ↦ order.price; False ↦ 0))
```

```right in heron lint
gives cost

State = Paid ⊎ Open
Order = Order {price : ℤ, state : State}

ordered : ℤ → Order
  0  ↦ Order {price = 1, state = Paid}
  n  ↦ Order {price = n, state = Open}

cost : ℤ → ℤ
  n ↦ ordered n ▷ (order ↦ order.state = Open ▷ (True ↦ order.price; False ↦ 0))
```

## FLAG_UNKNOWN

Group: commands

A flag changes how a command works, and this command has no such flag.

Fix: `heron help` and the name of the command show its flags. A program gets the words after its file, as in `heron run main.heron --flag`.

## FLATTEN_MAP

Group: clearer

A list of lists is made only to be joined.

Fix: use `flat_map`.

```wrong in heron lint --deep
gives example

use std/data/list (flatten)

example : ∀ A B. List A × (A → List B) → List B
  xs, f ↦ flatten (map xs f)
```

```right in heron lint --deep
gives example

use std/data/list (flat_map)

example : ∀ A B. List A × (A → List B) → List B
  xs, f ↦ flat_map xs f
```

## FLIPPED_AND_ADDED

Group: simpler

Turning all bits over and adding one gives the opposite number.

Fix: write `-x`.

```wrong in heron lint
gives example

example : ℤ → ℤ
  x ↦ (¬ x) + 1
```

```right in heron lint
gives example

example : ℤ → ℤ
  x ↦ -x
```

## FOLDER_MISSING

Group: running programs

The folder of the file does not exist.

Fix: make the folder first.

## FOLD_TO_ANY

Group: faster

The fold goes on after the answer is known.

Fix: use `any`, which stops at the first match.

```wrong in heron lint
gives example

example : List ℤ → Bool
  xs ↦ fold xs False (found, x ↦ found ∨ x > 3)
```

```right in heron lint
gives example

use std/data/list (any)

example : List ℤ → Bool
  xs ↦ any xs (x ↦ x > 3)
```

## FOLD_TO_COUNT

Group: clearer

This fold counts the items that pass a question.

Fix: use `count`.

```wrong in heron lint --deep
gives example

example : ∀ A. List A × (A → Bool) → ℤ
  xs, f ↦ fold xs 0 (n, x ↦ f x ▷ (True ↦ n + 1; False ↦ n))
```

```right in heron lint --deep
gives example

use std/data/list (count)

example : ∀ A. List A × (A → Bool) → ℤ
  xs, f ↦ count xs f
```

## FOLD_TO_EVERY

Group: faster

The fold goes on after the answer is known.

Fix: use `every`, which stops at the first failure.

```wrong in heron lint
gives example

example : List ℤ → Bool
  xs ↦ fold xs True (found, x ↦ found ∧ x > 3)
```

```right in heron lint
gives example

use std/data/list (every)

example : List ℤ → Bool
  xs ↦ every xs (x ↦ x > 3)
```

## FOLD_TO_SUM

Group: clearer

This fold adds the numbers of a list.

Fix: use `sum`.

```wrong in heron lint --deep
gives example

example : List ℤ → ℤ
  xs ↦ fold xs 0 (a, b ↦ a + b)
```

```right in heron lint --deep
gives example

use std/data/list (sum)

example : List ℤ → ℤ
  xs ↦ sum xs
```

## GROUPING_DOES_NOT_MATTER

Group: safer

It looks as if a row of calls of this function can be grouped in any way, and no law says so.

Fix: write it down as a law. It allows a fold to be split into parts that run at the same time.

```wrong in heron lint --deep
gives shorter

shorter : List ℤ × List ℤ → List ℤ
  a, b ↦ #b < #a ▷ (True ↦ b; False ↦ a)
```

```right in heron lint --deep
gives shorter

shorter : List ℤ × List ℤ → List ℤ
  a, b ↦ #b < #a ▷ (True ↦ b; False ↦ a)

law shorter
  ∀ a, b, c. shorter (shorter a b) c = shorter a (shorter b c)
```

## GROWS_SQUARED

Group: faster

The work grew with the square of the number of items when it was measured.

Fix: add at the front and reverse at the end, or look things up in a `Table` or a `Set`.

```wrong in heron lint --deep
gives squares_back

squares_back : List ℤ → List ℤ
  []        ↦ []
  x ∷ rest  ↦ squares_back rest ⧺ [x * x]

law squares_back
  ∀ n : 0‥9. squares_back [n, 3] = [9, n * n]
```

```right in heron lint --deep
gives squares_back

squares_back : List ℤ × List ℤ → List ℤ
  [], made        ↦ made
  x ∷ rest, made  ↦ squares_back rest (x * x ∷ made)

law squares_back
  ∀ n : 0‥9. squares_back [n, 3] [] = [9, n * n]
```

## GUARD_MAY_FAIL

Group: rules

A condition in a script only decides which rule applies, so it cannot fail.

Fix: ask or compute it in a step, and handle the failure there.

## GUARD_SHADOWED

Group: names

A guard and its result see the same names. A name used in the guard cannot mean both an outer value and a `where` binding.

```wrong
double : ℤ → ℤ
  n ↦ n when n > 0 where n = n + n
  _ ↦ 0
```

```right
double : ℤ → ℤ
  n ↦ doubled when n > 0 where doubled = n + n
  _ ↦ 0
```

Fix: rename the `where` binding and its uses. Use the new name in the guard if the guard needs the local value.

## GUEST_NOT_READY

Group: guest languages

The compiler runs the reader of a guest language, and this one cannot run yet.

Fix: solve the problem in the reader, and write it without guest languages.

## GUEST_RESULT_WRONG

Group: guest languages

What the reader gave has to be written into the program as data.

Fix: give numbers, texts, lists and data types, and no functions with values inside them.

## GUEST_STOPPED

Group: guest languages

The reader divided by zero, looked at the value of a hole or used the system.

Fix: change the reader, which can only know the type of a hole.

## GUEST_TOO_LONG

Group: guest languages

The compiler stops a reader that takes too many steps.

Fix: split the text, or look for a loop in the reader.

## GUEST_UNKNOWN

Group: guest languages

Only a function that reads parts can stand before `⟦`.

Fix: give the function the type `List Part → … ✗ Flaw`. For a function with other inputs before `List Part`, bind them first with `reader pg = checked_query schema ""`.

```wrong
f : Text → Text
  t ↦ t

x = f⟦a⟧
```

```right
f : List Part → ℤ
  parts ↦ #parts

x = f⟦a⟧
```

## GUEST_WRONG

Group: guest languages

The text is not correct in the language it is written in.

```wrong
use std/language/html

page = html⟦<b>hi</i>⟧
```

```right
use std/language/html

page = html⟦<b>hi</b>⟧
```

## HANDLER_ALONE

Group: syntax

A choice that handles failures belongs to the value before it.

Fix: write it straight after `▷`.

## HANDLER_UNCLEAR

Group: syntax

Several failures are possible, and the pattern has to say which one it handles.

Fix: start the pattern with a tag of that failure, or use `_` for all of them.

## HIGH_HALF_BY_HAND

Group: simpler

The upper half of a product is made with numbers of unlimited size.

Fix: use `high_product`, which is one instruction.

```wrong in heron lint
gives example

Word = ℤ mod 2^64

example : ℤ mod 2^64 × ℤ mod 2^64 → ℤ mod 2^64
  a, b ↦ ((residue a * residue b) ≫ 64) mod Word
```

```right in heron lint
gives example

example : ℤ mod 2^64 × ℤ mod 2^64 → ℤ mod 2^64
  a, b ↦ high_product a b
```

## HOLE_EMPTY

Group: guest languages

`hole` has a value only while the compiler reads a guest language.

Fix: call the reader with `⟦…⟧` instead of as an ordinary function.

## HOST_UNANSWERED

Group: running programs

No name server in `/etc/resolv.conf` gave a useful answer in time.

Fix: check the network, or ask with servers of your own in `Resolving`.

## HOST_UNKNOWN

Group: running programs

No name server knows an address for this host.

Fix: check the spelling of the name, and `/etc/hosts` if it is a name of your own.

## HOST_WRONG

Group: running programs

This text cannot be the name of a host.

Fix: a name has labels of 1 to 63 bytes with dots between them, and 255 bytes at most.

## HTTP_WRONG

Group: running programs

The address, the request or the answer does not follow HTTP.

## IDLE_PARAMETER

Group: simpler

This input is only handed on to the next call and never used.

Fix: leave the input out.

```wrong in heron lint
gives longest

use std/number/integer (larger)

longest : List Text × Text × ℤ → ℤ
  [], _, most             ↦ most
  t ∷ rest, label, most  ↦ longest rest label (larger most (scalars t))
```

```right in heron lint
gives longest

use std/number/integer (larger)

longest : List Text × ℤ → ℤ
  [], most        ↦ most
  t ∷ rest, most  ↦ longest rest (larger most (scalars t))
```

## IMPLIED_OTHER_SIDE

Group: simpler

The right side is only reached when the left side is False, so it does not have to say so.

Fix: leave out the repeated condition.

```wrong in heron lint
gives example

example : Bool × Bool → Bool
  a, b ↦ a ∨ ¬ a ∧ b
```

```right in heron lint
gives example

example : Bool × Bool → Bool
  a, b ↦ a ∨ b
```

## INDEX_OUTSIDE

Group: running programs

The index is below zero, or not smaller than the size of the array.

Fix: compare it with `size` first.

## INPUT_NOT_TEXT

Group: running programs

`main` takes a Text, and the input is not UTF-8.

Fix: convert the input before it is sent to the program.

## JOINED_PAIR

Group: simpler

Two texts are put in a list only to be joined.

Fix: use `⧺`.

```wrong in heron lint
gives example

example : Text × Text → Text
  a, b ↦ join [a, b] ""
```

```right in heron lint
gives example

example : Text × Text → Text
  a, b ↦ a ⧺ b
```

## JSON_UNFIT

Group: running programs

The JSON is correct, but a member is missing or is of another kind.

## JSON_WRONG

Group: running programs

The text is not JSON at this place.

## KEEP_EVERYTHING

Group: simpler

The question is always answered with True, so every item is kept.

Fix: use the list itself.

```wrong in heron lint
gives example

example : ∀ A. List A → List A
  xs ↦ keep xs (_ ↦ True)
```

```right in heron lint
gives example

example : ∀ A. List A → List A
  xs ↦ xs
```

## KEEP_NOTHING

Group: simpler

The question is always answered with False, so nothing is kept.

Fix: write `[]`.

```wrong in heron lint
gives example

example : ∀ A. List A → List A
  xs ↦ keep xs (_ ↦ False)
```

```right in heron lint
gives example

example : ∀ A. List A → List A
  _ ↦ []
```

## KEEP_THEN_ANY

Group: faster

A list is made only to ask about its items.

Fix: join the two conditions with `∧`.

```wrong in heron lint
gives example

use std/data/list (any)

example : List ℤ → Bool
  xs ↦ any (keep xs (x ↦ x > 3)) (x ↦ x < 9)
```

```right in heron lint
gives example

use std/data/list (any)

example : List ℤ → Bool
  xs ↦ any xs (x ↦ x > 3 ∧ x < 9)
```

## KEEP_THEN_COUNT

Group: faster

A list is made only to be counted.

Fix: use `count`, which makes no list.

```wrong in heron lint
gives example

example : ∀ A. List A × (A → Bool) → ℤ
  xs, f ↦ #(keep xs f)
```

```right in heron lint
gives example

use std/data/list (count)

example : ∀ A. List A × (A → Bool) → ℤ
  xs, f ↦ count xs f
```

## KEEP_THEN_EMPTY

Group: faster

A whole list is made only to ask whether it has an item.

Fix: use `any`, which stops at the first.

```wrong in heron lint
gives example

example : List ℤ → Bool
  xs ↦ keep xs (x ↦ x > 3) ≠ []
```

```right in heron lint
gives example

use std/data/list (any)

example : List ℤ → Bool
  xs ↦ any xs (x ↦ x > 3)
```

## KEEP_THEN_FIRST

Group: faster

The whole list is searched, and only the first match is used.

Fix: use `find_first`, which stops there.

```wrong in heron lint
gives example

use std/data/list (first)

example : List ℤ → Maybe ℤ
  xs ↦ first (keep xs (x ↦ x > 3))
```

```right in heron lint
gives example

use std/data/list (find_first)

example : List ℤ → Maybe ℤ
  xs ↦ find_first xs (x ↦ x > 3)
```

## KEEP_THEN_MAP_NOTHING

Group: faster

A list is made only to ask about all of its items.

Fix: ask one question about the first list.

```wrong in heron lint
gives example

use std/data/list (every)

example : List ℤ → Bool
  xs ↦ every (keep xs (x ↦ x > 3)) (x ↦ x < 9)
```

```right in heron lint
gives example

use std/data/list (every)

example : List ℤ → Bool
  xs ↦ every xs (x ↦ x ≤ 3 ∨ x < 9)
```

## KEEP_TWICE

Group: faster

Two passes over a list can be one, without the list in between.

Fix: join the two conditions with `∧`.

```wrong in heron lint
gives example

example : List ℤ → List ℤ
  xs ↦ keep (keep xs (x ↦ x > 3)) (x ↦ x < 9)
```

```right in heron lint
gives example

example : List ℤ → List ℤ
  xs ↦ keep xs (x ↦ x > 3 ∧ x < 9)
```

## KNOWN_FUNCTION

Group: simpler

It looks as if this function does the same as one that exists already.

Fix: write a law that compares the two. When it is proved, use the function that exists.

```wrong in heron lint --deep
gives shared

shared : (0‥) × (0‥) → 0‥
  shrinks _, b ↦ b
  a, 0  ↦ a
  a, b  ↦ shared b (a mod b)
```

```right in heron lint --deep
gives shared

use std/number/integer (greatest_divisor)

shared : (0‥) × (0‥) → ℤ
  a, b ↦ greatest_divisor a b

law shared
  ∀ a : 0‥, b : 0‥. shared a b = shared b a
```

## KNOWN_NUMBER

Group: clearer

This number is a famous constant without a name.

Fix: give the number a name, and use the name here.

```wrong in heron lint --deep
gives mixed

mixed : ℤ mod 2^32 × ℤ mod 2^32 → ℤ mod 2^32
  sum, item ↦ (sum ⊕ item) * 0x01000193 + item
```

```right in heron lint --deep
gives mixed

prime : ℤ mod 2^32 = 0x01000193

mixed : ℤ mod 2^32 × ℤ mod 2^32 → ℤ mod 2^32
  sum, item ↦ (sum ⊕ item) * prime + item
```

## LARGER_BY_HAND

Group: simpler

This choice gives the larger of two numbers.

Fix: use `larger`.

```wrong in heron lint
gives example

example : ℤ × ℤ → ℤ
  a, b ↦ a > b ▷ (True ↦ a; False ↦ b)
```

```right in heron lint
gives example

use std/number/integer (larger)

example : ℤ × ℤ → ℤ
  a, b ↦ larger a b
```

## LARGEST_BY_BITS

Group: simpler

Half of the sum with the distance is the larger number.

Fix: use `larger`.

```wrong in heron lint
gives example

use std/number/integer (absolute)

example : ℤ × ℤ → ℤ
  a, b ↦ (a + b + absolute (a - b)) / 2
```

```right in heron lint
gives example

use std/number/integer (larger)

example : ℤ × ℤ → ℤ
  a, b ↦ larger a b
```

## LAW_BROKEN

Group: laws and tests

The law does not hold for the input that is shown. Either the function or the law is wrong.

Fix: decide which of the two is right, and change the other.

```wrong in heron test
twice : ℤ → ℤ
  n ↦ n * n

law twice
  ∀ n. twice n = n + n
```

```right in heron test
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n = n + n
```

## LAW_EMPTY

Group: laws and tests

The law is true for every function, so it says nothing about this one.

Fix: compare the result with something that the function does not decide.

```wrong
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n = twice n
```

```right
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n = n + n
```

## LAW_NARROW

Group: laws and tests

Only one of the inputs that were tried meets the condition after `when`, or only one could be made. The law looks general, and is a single example.

Fix: make the condition easier to meet, or build an input that meets it inside the law.

```wrong in heron test
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n * n = n * n * 2   when n * n = 49 ∧ n > 0
```

```right in heron test
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n * n = n * n * 2   when n > 0
```

## LAW_REPEATS

Group: laws and tests

The law is the only rule of the function, written once more. A mistake in the rule would be in the law too.

Fix: say what is true of the result, or work it out in another way.

```wrong
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n = n * 2
```

```right
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n - n = n
```

## LAW_UNFINISHED

Group: laws and tests

For the input that is shown, the law was still being worked out after very many steps. A function that is trusted to finish may never do so, and then nothing is known about the law for that input.

Fix: look at the input. If a function never ends for it, give that function a rule that ends it. If it only takes long, limit the law to smaller inputs.

```wrong in heron test
halved : ℤ → ℤ
  trust finishes
  0  ↦ 0
  n  ↦ halved (n / 2)

law halved
  ∀ n. halved n = 0
```

```right in heron test
halved : ℤ → ℤ
  trust finishes
  n  ↦ 0              when n ≤ 0
  n  ↦ halved (n / 2)

law halved
  ∀ n : -100‥100. halved n = 0
```

## LAW_UNREACHED

Group: laws and tests

No input meets the condition after `when`, so the law was never tried.

Fix: make the condition easier to meet, or build an input that meets it inside the law.

```wrong
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n > n   when n > 0 ∧ n < 0
```

```right
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n > n   when n > 0
```

## LAW_UNRELATED

Group: laws and tests

A law stands under the name of the function it is about, and this one does not use that function.

Fix: use the function in the law, or put the law under the name of the function it does use.

```wrong
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. n + n = n * 2
```

```right
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n = n + n
```

## LAW_UNTRIED

Group: laws and tests

Inputs of the law were not tried, because none can be made or they take too long. An input that takes long is tried in the compiled program when it can be written there. With `--json` that program does not start after another problem.

Fix: use types that a law can make values of, or limit the law to smaller inputs.

## LAW_UNUSED

Group: laws and tests

A name after `∀` appears in neither the claim nor its condition, so the law tries the same thing again for each of its values.

Fix: use the name in the law, or remove it.

```wrong
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n, m. twice n = n + n
```

```right
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n, m. twice (n + m) = twice n + twice m
```

## LAW_WEAK

Group: laws and tests

The function was changed in several small ways, and the laws about it noticed none of them. They would hold for a wrong function too.

Fix: say what the result is. If the law only says how large the result is, give the function that type, and the compiler proves it for every input.

```wrong in heron test
length : List ℤ → ℤ
  []      ↦ 0
  _ ∷ xs  ↦ 1 + length xs

law length
  ∀ xs. length xs = length (reverse xs)
```

```right in heron test
length : List ℤ → ℤ
  []      ↦ 0
  _ ∷ xs  ↦ 1 + length xs

law length
  ∀ xs, x. length (x ∷ xs) = length xs + 1
  ∀ x. length [x] = 1
```

## LETTERS_COUNTED

Group: faster

A list of all characters is made only to be counted.

Fix: use `scalars`.

```wrong in heron lint
gives example

use std/text/text (characters)

example : Text → ℤ
  t ↦ #(characters t)
```

```right in heron lint
gives example

example : Text → ℤ
  t ↦ scalars t
```

## MAIN_MISSING

Group: names

A program starts at `main`, and this file has none.

Fix: write `main : List Text → Task 𝟙`, or build the file that has it.

## MAIN_TWICE

Group: names

A project is the folder with `main.heron` and everything below it, so two of them cannot lie inside each other.

Fix: give the inner program another name, such as `import.heron`. A program can be any file with a `main`.

## MAIN_WRONG

Group: names

The system can only start a program and read its result in a few ways.

Fix: give `main` the type `List Text → Task 𝟙 ✗ Text` or `Text → Text`.

```wrong
main : ℤ → ℤ
  n ↦ n
```

```right
main : Text → Text
  t ↦ t
```

## MAP_NOTHING

Group: simpler

This gives every item back unchanged, so the list is copied for nothing.

Fix: use the list itself.

```wrong in heron lint
gives example

example : ∀ A. List A → List A
  xs ↦ map xs (x ↦ x)
```

```right in heron lint
gives example

example : ∀ A. List A → List A
  xs ↦ xs
```

## MAP_THEN_ANY

Group: faster

A list is made only to ask about its items.

Fix: ask about the first list, which also stops at the first match.

```wrong in heron lint
gives example

use std/data/list (any)

example : List ℤ → Bool
  xs ↦ any (map xs (x ↦ x + 1)) (x ↦ x > 3)
```

```right in heron lint
gives example

use std/data/list (any)

example : List ℤ → Bool
  xs ↦ any xs (x ↦ x + 1 > 3)
```

## MAP_THEN_COUNT

Group: faster

Changing the items does not change how many there are.

Fix: count the list itself.

```wrong in heron lint
gives example

example : List ℤ → ℤ
  xs ↦ #(map xs (x ↦ x + 1))
```

```right in heron lint
gives example

example : List ℤ → ℤ
  xs ↦ #xs
```

## MAP_THEN_EVERY

Group: faster

A list is made only to ask about its items.

Fix: ask about the first list, which also stops at the first failure.

```wrong in heron lint
gives example

use std/data/list (every)

example : List ℤ → Bool
  xs ↦ every (map xs (x ↦ x + 1)) (x ↦ x > 3)
```

```right in heron lint
gives example

use std/data/list (every)

example : List ℤ → Bool
  xs ↦ every xs (x ↦ x + 1 > 3)
```

## MAP_THEN_FOLD

Group: faster

A whole new list is made only to go through it once.

Fix: change each item in the step of the `fold`.

```wrong in heron lint
gives example

example : List ℤ → ℤ
  xs ↦ fold (map xs (x ↦ x + 1)) 1 (t, x ↦ t * x)
```

```right in heron lint
gives example

example : List ℤ → ℤ
  xs ↦ fold xs 1 (t, x ↦ t * (x + 1))
```

## MAP_TWICE

Group: faster

Two passes over a list can be one, without the list in between.

Fix: do both steps in one function.

```wrong in heron lint
gives example

example : List Text → List ℤ
  xs ↦ map (map xs (t ↦ t ⧺ "!")) (t ↦ scalars t)
```

```right in heron lint
gives example

example : List Text → List ℤ
  xs ↦ map xs (t ↦ scalars (t ⧺ "!"))
```

## MASKED_TWICE

Group: faster

Two masks are one mask.

Fix: join the constants.

```wrong in heron lint
gives example

example : ℤ → ℤ
  x ↦ x ∧ 3 ∧ 5
```

```right in heron lint
gives example

example : ℤ → ℤ
  x ↦ x ∧ 1
```

## MAYBE_REBUILT

Group: simpler

The choice takes a value apart and builds the same value again.

Fix: use the value itself.

```wrong in heron lint
gives example

example : ∀ A. Maybe A → Maybe A
  m ↦ m ▷ (Some x ↦ Some x; None ↦ None)
```

```right in heron lint
gives example

example : ∀ A. Maybe A → Maybe A
  m ↦ m
```

## MAY_NOT_RETURN

Group: finishing

A function with `→` always gives an answer, so it cannot rely on one with `⇀`.

Fix: write `⇀` in this type too.

```wrong
f : ℤ ⇀ ℤ
  n ↦ f n

g : ℤ → ℤ
  n ↦ f n
```

```right
f : ℤ ⇀ ℤ
  n ↦ f n

g : ℤ ⇀ ℤ
  n ↦ f n
```

## MEASURE_CIRCULAR

Group: finishing

The measure can call the function that it is checking, directly or through another definition. Computing it could repeat the very call it should prevent.

Fix: count the work from the arguments alone.

```wrong
down : ℤ → ℤ
  shrinks n ↦ down n
  n ↦ n
```

```right
down : ℤ → ℤ
  shrinks n ↦ n
  n ↦ n
```

## MEASURE_CONSUMES

Group: finishing

The measure uses a value of type `T¹` that belongs to the function.

Fix: use `_` to ignore it or read the length of an array with `#`.

```wrong
fill : (Array Byte)¹ × ℤ → Array Byte
  shrinks b, i ↦ #(freeze b) - i
  b, _ ↦ freeze b
```

```right
fill : (Array Byte)¹ × ℤ → Array Byte
  shrinks b, i ↦ #b - i
  b, _ ↦ freeze b
```

## MEASURE_FOUND

Group: safer

This function promises to finish, and there is a number that is proved to get smaller at every call.

Fix: say what gets smaller instead of asking for trust.

```wrong in heron lint --deep
gives root_between

root_between : ℤ × ℤ × ℤ → ℤ
  trust finishes
  low, high, _  ↦ low   when high - low ≤ 1
  low, high, n  ↦ (low + high) / 2 ▷ (middle ↦ middle * middle > n ▷ (True ↦ root_between low middle n; False ↦ root_between middle high n))
```

```right in heron lint --deep
gives root_between

root_between : ℤ × ℤ × ℤ → ℤ
  shrinks low, high, _ ↦ high - low
  low, high, _  ↦ low   when high - low ≤ 1
  low, high, n  ↦ (low + high) / 2 ▷ (middle ↦ middle * middle > n ▷ (True ↦ root_between low middle n; False ↦ root_between middle high n))
```

## MEASURE_MISPLACED

Group: finishing

Only the first rule of a total function or script can say what shrinks. It cannot also say `trust finishes`.

Fix: keep one `shrinks` rule just below the type.

```wrong
down : ℤ → ℤ
  trust finishes
  shrinks n ↦ n
  n ↦ n
```

```right
down : ℤ → ℤ
  shrinks n ↦ n
  n ↦ n
```

## MEASURE_MISSING

Group: finishing

A call can come back through a function with no measure, and the compiler cannot show that the circle ends.

Fix: give the missing function a measure that counts the same work.

```wrong
down : ℤ → ℤ
  shrinks n ↦ 2 * n
  n ↦ next n

next : ℤ → ℤ
  n ↦ down (n - 1)
```

```right
down : ℤ → ℤ
  shrinks n ↦ 2 * n
  n ↦ next n when n > 0
  n ↦ n

next : ℤ → ℤ
  shrinks n ↦ 2 * n - 1
  n ↦ down (n - 1) when n > 0
  n ↦ n
```

## MEASURE_PARTIAL

Group: finishing

One set of patterns must give a measure for every possible input.

Fix: replace a pattern that can fail with a name or `_`.

```wrong
down : ℤ → ℤ
  shrinks 0 ↦ 0
  n ↦ n
```

```right
down : ℤ → ℤ
  shrinks n ↦ n
  n ↦ n
```

## MEASURE_UNSAFE

Group: finishing

A measure must finish and give a value. A call in the measure can run forever or leave a failure unhandled.

Fix: compute the measure from the arguments with a total function.

```wrong
work : ℤ ⇀ ℤ
  n ↦ work n

down : ℤ → ℤ
  shrinks n ↦ work n
  n ↦ down (n - 1) when n > 0
  n ↦ n
```

```right
down : ℤ → ℤ
  shrinks n ↦ n
  n ↦ down (n - 1) when n > 0
  n ↦ n
```

## MEASURE_WIDTH

Group: finishing

The measures in a circle have different numbers of parts. They cannot be compared.

Fix: use one number throughout the circle, or use tuples of the same length.

```wrong
down : ℤ → ℤ
  shrinks n ↦ (n, 1)
  n ↦ next n

next : ℤ → ℤ
  shrinks n ↦ n
  n ↦ down (n - 1) when n > 0
  n ↦ n
```

```right
down : ℤ → ℤ
  shrinks n ↦ (n, 1)
  n ↦ next n

next : ℤ → ℤ
  shrinks n ↦ (n, 0)
  n ↦ down (n - 1) when n > 0
  n ↦ n
```

## MEASURE_WRONG

Group: finishing

The result of a measure must be a whole number or a tuple of whole numbers.

Fix: count the work left, for example with the length of a list.

```wrong
length : List ℤ → ℤ
  shrinks xs ↦ xs
  xs ↦ #xs
```

```right
length : List ℤ → ℤ
  shrinks xs ↦ #xs
  xs ↦ #xs
```

## MEMORY_EXHAUSTED

Group: running programs

The program used all the memory it may have.

Fix: keep less at a time, or look for a list that only grows.

## MEMORY_REFUSED

Group: running programs

The system has no memory for this program.

## MISFIT

Group: running programs

A program read data that does not fit the type it was read as. The message names the place in the data, such as `people.3.age`.

Fix: correct the data, or change the type to match what the data really holds.

## MODULE_CIRCLE

Group: names

Modules that need each other can only be read, changed and moved together.

Fix: move what both need into a file of its own, or join the two.

## MODULE_CLOSED

Group: names

A folder with a file of the same name is a module, and only that file speaks for it. A folder called `inner` belongs to the files beside it and below it, whose checks its functions may count on.

## MODULE_SHARED

Group: packages and C

Several libraries give a module with this name, so the short name does not say which one is meant.

Fix: write the name of the library before the module, as in `use colours/palette`.

## MODULE_UNKNOWN

Group: names

The standard library has no module with this name.

Fix: look at the list in `docs/std.md`.

## MULTIPLIED_THEN_DIVIDED

Group: simpler

The division takes back what the multiplication did.

Fix: leave both out, or divide the numbers here.

```wrong in heron lint
gives example

example : ℤ → ℤ
  x ↦ x * 6 / 2
```

```right in heron lint
gives example

example : ℤ → ℤ
  x ↦ x * 3
```

## NAME_AMBIGUOUS

Group: names

Two files give the same name, and nothing says which one is meant.

Fix: name what you need from each file, as in `use file (name)`, or write `use file as f` and `f.name`.

## NAME_MISSING

Group: names

A text from a file needs a name of its own.

Fix: write `as name` after the path.

## NAME_NOT_GIVEN

Group: names

A name is private to its file until `gives` lists it.

Fix: add the name to `gives` in that file.

## NAME_REPEATED

Group: names

Each name in a pattern stands for one value.

Fix: use two names, and compare them after `when`.

```wrong
f : ℤ × ℤ → ℤ
  a, a ↦ a
```

```right
f : ℤ × ℤ → ℤ
  a, b  ↦ a   when a = b
  _, _  ↦ 0
```

## NAME_TWICE

Group: names

One name means one thing in a file.

Fix: rename one of them.

```wrong
a = 1
a = 2
```

```right
a = 1
b = 2
```

## NAME_UNKNOWN

Group: names

Nothing with this name can be seen from here.

```wrong
x = lenght [1]
```

```right
x = #[1]
```

## NARROWER_RESULT

Group: safer

The result of this function is shown to lie in a smaller range than its type says.

Fix: write the smaller range, so that callers need no test.

```wrong in heron lint --deep
gives last_digit

last_digit : ℤ × Text → ℤ
  n, _ ↦ n mod 10
```

```right in heron lint --deep
gives last_digit

last_digit : ℤ × Text → 0‥9
  n, _ ↦ n mod 10
```

## NATIVE_BINDING

Group: packages and C

A C binding pairs a port with one reviewed function. Its contents must be known at compile time.

Fix: put the binding at the top of the file, start with `use package` and write one `port_name = c_name` per line.

## NATIVE_CONSTANT

Group: packages and C

Only constants declared in the package are available to a Heron program.

Fix: use the name of a constant from the reviewed interface, including its capitalization.

## NATIVE_EXPORT

Group: packages and C

A C entry needs a concrete Heron signature. Its result and its declared refusal each have one layout in the generated header.

Fix: export a pure function from the module that defines it. Choose fixed-width numbers, Text, Array Byte or named records of numbers.

## NATIVE_LINK

Group: packages and C

The native objects and the startup code could not form one executable.

Fix: check the missing symbol, object or relocation named in the error against the selected runtime and target.

## NATIVE_PACKAGE

Group: packages and C

Native packages are an explicit project choice. Installed libraries include reviewed manifests. For a local build, each line of heron.native pins one manifest.

Fix: check the target, package name, paths and hashes. Review changed inputs before accepting a new pin.

## NATIVE_PORT

Group: packages and C

The binding needs a port declaration in the same module.

Fix: copy the suggested declaration and import its types from `std/language/c`.

## NATIVE_SYMBOL

Group: packages and C

The reviewed package does not declare this function.

Fix: use a function name from the package or review and freeze an updated interface.

## NATIVE_TYPE

Group: packages and C

The Heron port and the frozen C declaration disagree about a type, ownership or failure.

Fix: use the suggested port signature, including the native error and any returned handle.

## NEARLY_KNOWN_NUMBER

Group: safer

This number is one digit away from a famous constant.

Fix: check the digits. A wrong one makes a hash that no other program agrees with.

```wrong in heron lint
gives round_constants

round_constants = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dab5]
```

```right in heron lint
gives round_constants

round_constants = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5]
```

## NEEDLESS_CHOICE

Group: simpler

The choice gives the value it looked at.

Fix: write the condition itself.

## NEEDLESS_COMPARISON

Group: simpler

The value is already True or False.

Fix: leave out the comparison.

## NEEDLESS_EXPORT

Group: clearer

`gives` offers a name that no other file of the program uses. Without it, the name can change without a look at the other files.

Fix: leave the name out of `gives`.

## NEGATED_CHOICE

Group: simpler

The choice looks at the opposite of a condition.

Fix: look at the condition itself and swap the two answers.

```wrong in heron lint --deep
gives example

example : ∀ A. Bool × A × A → A
  c, a, b ↦ (¬ c) ▷ (True ↦ a; False ↦ b)
```

```right in heron lint --deep
gives example

example : ∀ A. Bool × A × A → A
  c, a, b ↦ c ▷ (True ↦ b; False ↦ a)
```

## NEGATED_COMPARISON

Group: simpler

A comparison with `¬` in front is another comparison.

Fix: write the opposite sign.

```wrong in heron lint
gives example

example : ∀ (A =). A × A → Bool
  a, b ↦ ¬ a = b
```

```right in heron lint
gives example

example : ∀ (A =). A × A → Bool
  a, b ↦ a ≠ b
```

## NEITHER_OF_TWO

Group: clearer

Two conditions with `¬` can share one.

Fix: write `¬ (a ∨ b)`.

```wrong in heron lint --deep
gives example

example : Bool × Bool → Bool
  a, b ↦ ¬ a ∧ ¬ b
```

```right in heron lint --deep
gives example

example : Bool × Bool → Bool
  a, b ↦ ¬ (a ∨ b)
```

## NETWORK_TROUBLE

Group: running programs

The system refused to work with the connection, and gave a number that says why.

## NEUTRAL_PART

Group: simpler

This part never changes the result.

Fix: leave it out.

```wrong in heron lint
gives example

example : ℤ → ℤ
  x ↦ x + 0
```

```right in heron lint
gives example

example : ℤ → ℤ
  x ↦ x
```

## NEUTRAL_VALUE

Group: safer

It looks as if this value changes nothing on either side of the function, and no law says so.

Fix: write it down as a law. It is the value to start a fold with.

```wrong in heron lint --deep
gives spoken

spoken : Text × Text → Text
  "", b  ↦ b
  a, ""  ↦ a
  a, b   ↦ a ⧺ " and also " ⧺ b ⧺ "."
```

```right in heron lint --deep
gives spoken

spoken : Text × Text → Text
  "", b  ↦ b
  a, ""  ↦ a
  a, b   ↦ a ⧺ " and also " ⧺ b ⧺ "."

law spoken
  ∀ a. spoken "" a = a ∧ spoken a "" = a
```

## NEVER_DECREASES

Group: safer

It looks as if a larger input never gives a smaller result, and no law says so.

Fix: write it down as a law.

```wrong in heron lint --deep
gives fare

fare : ℤ → 0‥
  n  ↦ 250   when n < 5
  n  ↦ 200 + n * 10
```

```right in heron lint --deep
gives fare

fare : ℤ → 0‥
  n  ↦ 250   when n < 5
  n  ↦ 200 + n * 10

law fare
  ∀ a, b. a ≤ b ⊃ fare a ≤ fare b
```

## NEVER_NONE

Group: simpler

This function gives a `Maybe`, and it is never `None`.

Fix: give the value itself, and leave out the case for `None` at the calls.

```wrong in heron lint --deep
gives shown

name_of : ℤ × Text → Maybe Text
  0, _  ↦ Some "nobody"
  _, t  ↦ Some t

shown : ℤ × Text → Text
  n, t ↦ name_of n t ▷ (Some w ↦ w; None ↦ "")
```

```right in heron lint --deep
gives shown

name_of : ℤ × Text → Maybe Text
  0, _  ↦ None
  _, t  ↦ Some t

shown : ℤ × Text → Text
  n, t ↦ name_of n t ▷ (Some w ↦ w; None ↦ "")
```

## NOTHING_CONTINUES

Group: machines and scripts

Every script waits for another one.

Fix: find the two scripts that wait for each other, and let one of them go first.

## NOTHING_FAILS

Group: failures

The value before `▷` cannot fail, so the handler would never run.

Fix: remove the rule that starts with `✗`.

```wrong
f : ℤ → ℤ
  n ↦ n + 1 ▷ (m ↦ m; ✗ _ ↦ 0)
```

```right
f : ℤ → ℤ
  n ↦ n + 1
```

## NOTHING_SENT

Group: machines and scripts

A machine `⇝¹` came to the end of its input without sending an answer.

Fix: send something in the rule for `⊣`.

## NOT_ANY

Group: simpler

No item passes when every item fails, and `every` asks for that directly.

Fix: use `every`.

```wrong in heron lint
gives example

use std/data/list (any)

example : ∀ A. List A × (A → Bool) → Bool
  xs, f ↦ ¬ any xs (x ↦ ¬ f x)
```

```right in heron lint
gives example

use std/data/list (every)

example : ∀ A. List A × (A → Bool) → Bool
  xs, f ↦ every xs f
```

## NOT_A_MACHINE

Group: machines and scripts

`⨟` joins machines here, and this is something else.

Fix: name a machine.

## NOT_A_PORT

Group: machines and scripts

After `@` comes a port, or a machine that was started.

Fix: use `▷` for a function.

```wrong
f : ℤ → Task ℤ
  n ⇒ ⇒ n @ 1
```

```right
f : ℤ → Task ℤ
  n ⇒ ⇒ answer n
```

## NOT_A_SCALAR

Group: running programs

The number is no Unicode character.

Fix: check that it is below 0x110000 and not from 0xD800 to 0xDFFF.

## NOT_A_SCRIPT

Group: machines and scripts

A step waits for a script or for the answer of a port, and this is an ordinary value.

Fix: write `x = …` instead of `x ← …`.

```wrong
f : ℤ → Task ℤ
  n ⇒
    m ← n + 1
    ! m
```

```right
f : ℤ → Task ℤ
  n ⇒
    m = n + 1
    ! m
```

## NOT_A_SET

Group: types

After `∈` comes a range, a text of characters or a union of them.

Fix: use `'a'‥'z' ∪ "_"`, or write a function that decides.

## NOT_COMPARABLE

Group: types

Functions, scripts and values of a type that is not known have no equality and no order. A type variable written as in `∀ (A =).` stands only for types that have both. Floats have no `=`, because one that is not a number would not equal itself. `std/number/float` has `same` and `equal`.

Fix: compare the parts that matter, or pass a function that compares.

```wrong
f : ∀ A. A × A → Bool
  a, b ↦ a < b
```

```right
f : ∀ (A =). A × A → Bool
  a, b ↦ a < b
```

## NOT_EVERY

Group: simpler

Not every item passes when some item fails, and `any` asks for that one.

Fix: use `any`.

```wrong in heron lint
gives example

use std/data/list (every)

example : ∀ A. List A × (A → Bool) → Bool
  xs, f ↦ ¬ every xs (x ↦ ¬ f x)
```

```right in heron lint
gives example

use std/data/list (any)

example : ∀ A. List A × (A → Bool) → Bool
  xs, f ↦ any xs f
```

## NOT_IN_RANGE

Group: types

A type such as `0‥255` holds only the numbers in it, and the compiler could not show that this value is one of them.

Fix: test the value with a guard or with `∈`, or bring it into the range with `mod`.

```wrong
f : ℤ → 0‥255
  n ↦ n + 1
```

```right
f : ℤ → 0‥255
  n ↦ (n + 1) mod 256
```

## NOT_JOINABLE

Group: types

`⧺` joins two texts or two lists.

Fix: turn a number into text with `decimal`.

```wrong
x = 1 ⧺ 2
```

```right
x = decimal 1 ⧺ decimal 2
```

## NOT_MODULAR

Group: types

`ℤ mod n` has `+`, `-`, `*` and `^`, and also the operators on bits when n is a power of 2. Only such a number has a fixed count of bits that `⋘` and `⋙` can turn. Floats have `+`, `-`, `*` and `/`.

Fix: divide the number that `residue` gives, or use a type such as `ℤ mod 2^32`.

```wrong
f : ℤ mod 2^32 → ℤ
  x ↦ residue (x / 2)
```

```right
f : ℤ mod 2^32 → ℤ
  x ↦ residue x / 2
```

## NOT_RUNNING

Group: machines and scripts

Only what `start` gave can be waited for.

Fix: start the script first.

## NOT_SHOWN_TO_FINISH

Group: finishing

The compiler could not see that this ends.

Fix: go on with a part of the input or count down to a guard. Give the work left with a first rule such as `shrinks n ↦ n`. If it may never end, write `⇀`.

```wrong
f : ℤ → ℤ
  0  ↦ 0
  n  ↦ f (n - 1)
```

```right
f : ℤ → ℤ
  n  ↦ 0   when n ≤ 0
  n  ↦ f (n - 1)
```

## NOT_SMALLER

Group: finishing

A recursive call failed its `shrinks` rule. The first part that changes must go down from a nonnegative value. At least one part must change.

Fix: check the stopping rule and the arguments at the call. For example, use `down (n - 1)` when `n > 0` with `shrinks n ↦ n`. For an index that goes up, use `shrinks b, i ↦ #b - i`.

```wrong in heron test
down : ℤ → ℤ
  shrinks n ↦ n
  n ↦ down n when n > 0
  n ↦ n
```

```right
down : ℤ → ℤ
  shrinks n ↦ n
  n ↦ down (n - 1) when n > 0
  n ↦ n
```

## NO_HALT_AT_END

Group: machines and scripts

After `⊣` there is no more input, so the machine has to stop there.

Fix: write `⇒ ⊣`, or handle `⊣` in a rule before this one.

```wrong
m : ℤ ⇝ ℤ
  Go
  Go ? _  ⇒ Go
```

```right
m : ℤ ⇝ ℤ
  Go
  Go ? ⊣  ⇒ ⊣
  Go ? _  ⇒ Go
```

## NO_LAW

Group: laws and tests

No law and no test uses this function, also not through another function, so nothing notices when it changes.

Fix: write a law about it, or about a function that uses it.

## ONCE_IN_GENERAL

Group: values used once

A general function may use its input twice or not at all, and this value must be used once.

Fix: write a function for exactly this type.

```wrong
H = H ℤ

twice : ∀ A. A → A × A
  a ↦ (a, a)

f : H¹ → H¹ × H¹
  h ↦ twice h
```

## ONCE_KEPT

Group: values used once

A function that is kept may run many times or never, so it cannot hold a value that is used once.

Fix: use the value outside the function.

## ONCE_NAMED

Group: values used once

A name outside every function can be used any number of times, so it cannot stand for a value that must be used exactly once.

Fix: `freeze` the array, or make the value inside the function that uses it.

```wrong
zeros = array 4 0
```

```right
zeros = freeze (array 4 0)
```

## ONCE_NOT_DATA

Group: values used once

Only a value of a data type of your own can be made to be used once.

Fix: wrap it in a data type.

## ONCE_REPEATED

Group: values used once

A `¹` value is gone after its first use.

Fix: use what the first use gives back.

```wrong
H = H ℤ

f : H¹ → H¹ × H¹
  h ↦ (h, h)
```

```right
H = H ℤ

f : H¹ → H¹
  h ↦ h
```

## ONCE_SOMETIMES

Group: values used once

Every way through the function has to use the value once.

Fix: use it in the other choices too.

## ONCE_UNUSED

Group: values used once

A `¹` value stands for something that has to be finished, so it cannot be forgotten.

Fix: hand it to the function that finishes it.

```wrong
H = H ℤ

f : H¹ → ℤ
  _ ↦ 1
```

```right
H = H ℤ

f : H¹ → H
  h ↦ spent h
```

## ONE_IN_A_LIST

Group: simpler

One item is put in front of an empty list.

Fix: write a list with one item.

```wrong in heron lint
gives example

example : ℤ → List ℤ
  x ↦ x ∷ []
```

```right in heron lint
gives example

example : ℤ → List ℤ
  x ↦ [x]
```

## ONE_OFF_COMPARISON

Group: clearer

A comparison of whole numbers with 1 added or taken away has a shorter form.

Fix: use `<` in place of `≤`, or `≤` in place of `<`.

```wrong in heron lint --deep
gives example

example : ℤ × ℤ → Bool
  a, b ↦ a + 1 ≤ b
```

```right in heron lint --deep
gives example

example : ℤ × ℤ → Bool
  a, b ↦ a < b
```

## ONE_PUT_FIRST

Group: clearer

A list of one item is joined to another list.

Fix: put the item in front with `∷`.

```wrong in heron lint --deep
gives example

example : ∀ A. A × List A → List A
  x, xs ↦ [x] ⧺ xs
```

```right in heron lint --deep
gives example

example : ∀ A. A × List A → List A
  x, xs ↦ x ∷ xs
```

## ONLY_TESTED

Group: clearer

Only laws and tests reach this code, and they also test code that runs. It may be a helper of theirs or a function the program no longer uses. Only `heron lint --dead --deep` tells.

Fix: remove it if no law or test needs it.

## ORACLE_SHARED

Group: laws and tests

The two sides of `=` are meant to find the answer in two ways, but one of them calls the function that is judged.

Fix: work out the other side without that function.

```wrong
twice : ℤ → ℤ
  n ↦ n * 2

other : ℤ → ℤ
  n ↦ twice n + 0

law twice
  ∀ n. twice n = other n
```

```right
twice : ℤ → ℤ
  n ↦ n * 2

other : ℤ → ℤ
  n ↦ n + n

law twice
  ∀ n. twice n = other n
```

## ORDER_DOES_NOT_MATTER

Group: safer

It looks as if the two inputs of this function can change places, and no law says so.

Fix: write it down as a law, so that a change that breaks it is noticed.

```wrong in heron lint --deep
gives distance

distance : ℤ × ℤ → 0‥
  a, b ↦ a > b ▷ (True ↦ (a - b) * 3; False ↦ (b - a) * 3)
```

```right in heron lint --deep
gives distance

distance : ℤ × ℤ → 0‥
  a, b ↦ a > b ▷ (True ↦ (a - b) * 3; False ↦ (b - a) * 3)

law distance
  ∀ a, b. distance a b = distance b a
```

## OUTSIDE_BY_HAND

Group: clearer

Two comparisons say that a number lies outside a range.

Fix: use `∉`.

```wrong in heron lint --deep
gives example

example : ℤ → Bool
  x ↦ x < 10 ∨ x > 20
```

```right in heron lint --deep
gives example

example : ℤ → Bool
  x ↦ x ∉ 10‥20
```

## PACKAGE_CHOICE

Group: packages and C

A repository can hold several libraries, each in its own folder.

Fix: add one of them by its name.

## PACKAGE_CONFLICT

Group: packages and C

The libraries of a project share each library they have in common, so all of them have to go together with one version of it.

Fix: pin the version that all should use. The pin of the project decides.

## PACKAGE_GONE

Group: packages and C

The pinned commit is no longer in its repository. That happens when an author rewrites a branch.

Fix: pin what the repository has now, or bring a copy back with `heron vendor` on a computer that still has the files.

## PACKAGE_HASH

Group: packages and C

The files of a library do not match the hash in `heron.packages`. Heron never uses files that changed after they were pinned.

Fix: find out why they changed before you pin them anew.

## PACKAGE_LARGE

Group: packages and C

A repository is larger than Heron takes: 128 MB for one file and 512 MB together.

Fix: ask the author to keep large files elsewhere.

## PACKAGE_MISSING

Group: packages and C

There is no library, repository or version here with this name, or it holds no modules.

Fix: check the name and the address.

## PACKAGE_MOVED

Group: packages and C

A version tag names other files than when it was pinned. The pinned files stay in use.

Fix: ask the author why, and pin the new files if you trust them.

## PACKAGE_OFFLINE

Group: packages and C

A library is not in the cache of this computer, and its server does not answer.

Fix: connect to the network once. A project with its libraries in it, made by `heron vendor`, needs none.

## PACKAGE_SERVER

Group: packages and C

The server answers in a way that git does not.

Fix: check the address, and try again later.

## PACKAGE_UNSAFE

Group: packages and C

A library holds a file that could reach outside its folder or that cannot exist on every computer: a link, a submodule, a path with `..`, or two names that differ only in capital letters.

Fix: ask its author to take that file out.

## PACKAGE_WRONG

Group: packages and C

A line of `heron.packages`, an address or a name is not in the form that Heron reads.

Fix: write it as the message shows.

## PAIRS_REBUILT

Group: simpler

Every pair is taken apart and built again, so the list is copied for nothing.

Fix: use the list itself.

```wrong in heron lint
gives example

example : ∀ A B. List (A × B) → List (A × B)
  xs ↦ map xs (a, b ↦ (a, b))
```

```right in heron lint
gives example

example : ∀ A B. List (A × B) → List (A × B)
  xs ↦ xs
```

## PATH_WRONG

Group: syntax

Every path starts at the folder of `main.heron`, so it means the same in every file.

Fix: write the whole path from there, without `..` or a first `/`.

```wrong
use "../page.html" as page

x = 1
```

## PATTERN_PARTIAL

Group: rules

A pattern after `where` or `←` has no other rule to fall back on.

Fix: use `▷ (…; …)` with a rule for each case.

```wrong
f : List ℤ → ℤ
  ns ↦ n   where [n] = ns
```

```right
f : List ℤ → ℤ
  ns ↦ ns ▷ ([n] ↦ n; _ ↦ 0)
```

## PIECES_TO_FIND

Group: faster

The text is cut into pieces only to see whether something is in it.

Fix: use `holds`.

```wrong in heron lint
gives example

use std/text/text (split)

example : Text → Bool
  t ↦ #(split t "-") > 1
```

```right in heron lint
gives example

use std/text/text (holds)

example : Text → Bool
  t ↦ holds t "-"
```

## PORT_ALONE

Group: syntax

A port is a question to the outside, not a function.

Fix: ask it with `@`.

## PORT_CIRCULAR

Group: machines and scripts

A port group includes itself, directly or through another group. List the underlying ports once.

```wrong
ports Files = read, Files
```

```right
ports Files = read, write
```

## PORT_ESCAPES

Group: machines and scripts

`given` answers a port only while its task runs. A task that comes out of it would ask the port again, after `given` has ended.

Fix: put `given` around the place where the inner task runs.

```wrong
inner : 𝟙 → Task (Task 𝟙) needs print
  _ ⇒
    ! ("hello" @ print)

f : 𝟙 → Task 𝟙
  _ ⇒
    t ← inner () given print = (_ ↦ answer ())
    ⇒ t
```

```right
inner : 𝟙 → Task (Task 𝟙) needs print
  _ ⇒
    ! ("hello" @ print)

f : 𝟙 → Task 𝟙 needs print
  _ ⇒
    t ← inner ()
    ⇒ t given print = (_ ↦ answer ())
```

## PORT_NOT_GIVEN

Group: machines and scripts

A test never reaches the outside, and a program needs an answer for each of its ports.

Fix: write `given port = function` after the call.

```wrong
f : ℤ → Task 𝟙 needs print
  n ⇒ ⇒ decimal n @ print

test f from "docs/core.md"
  1 ↦ ()
```

```right
f : ℤ → Task 𝟙 needs print
  n ⇒ ⇒ decimal n @ print

test f from "docs/core.md"
  1 given print = (_ ↦ answer ()) ↦ ()
```

## PORT_UNDECLARED

Group: machines and scripts

The type of a script says everything outside that it can reach.

Fix: add the port to `needs`.

```wrong
f : ℤ → Task 𝟙
  n ⇒ ⇒ decimal n @ print
```

```right
f : ℤ → Task 𝟙 needs print
  n ⇒ ⇒ decimal n @ print
```

## PORT_UNKNOWN

Group: machines and scripts

There is no port or group of ports with this name.

Fix: check the spelling and the names given by the module. With `use std/protocol/http as http`, write `needs http.Server` to use a group or `given http.respond = route` to replace one port.

## POWER_OF_TWO_TEST

Group: simpler

This asks whether a number is a power of two.

Fix: use `is_power_of_two`, which says so.

```wrong in heron lint
gives example

example : ℤ → Bool
  n ↦ n > 0 ∧ (n ∧ (n - 1)) = 0
```

```right in heron lint
gives example

use std/data/bits (is_power_of_two)

example : ℤ → Bool
  n ↦ is_power_of_two n
```

## PROFILE_UNKNOWN

Group: commands

There are two profiles, debug and release.

Fix: write `--profile=debug` or `--profile=release`.

## QUANTIFIER_INSIDE

Group: syntax

`∀` belongs at the start of a signature.

Fix: move it to the front.

```wrong
f : (∀ A. A → A) → ℤ
  _ ↦ 1
```

```right
f : ∀ A. (A → A) → ℤ
  _ ↦ 1
```

## RANGE_BY_HAND

Group: clearer

Two comparisons say that a number lies in a range.

Fix: use `∈`.

```wrong in heron lint --deep
gives example

example : ℤ → Bool
  x ↦ 10 ≤ x ∧ x ≤ 20
```

```right in heron lint --deep
gives example

example : ℤ → Bool
  x ↦ x ∈ 10‥20
```

## RANGE_EMPTY

Group: types

The range starts after its end, so no number is in it.

Fix: write the smaller number first.

```wrong
f : 9‥1 → ℤ
  n ↦ n
```

```right
f : 1‥9 → ℤ
  n ↦ n
```

## RECURSION_KEPT

Group: finishing

The recursive name is kept as a value or called inside a pattern. That call cannot be compared with the running call.

Fix: call the function directly or pass it as an argument at the point of use. Test its result in a guard after `when`, not in a pattern.

```wrong
down : ℤ → ℤ
  shrinks n ↦ n
  n ↦ step (n - 1) when n > 0 where step = down
  n ↦ n
```

```right
down : ℤ → ℤ
  shrinks n ↦ n
  n ↦ down (n - 1) when n > 0
  n ↦ n
```

## REFUSED

Group: running programs

A key, a nonce, a point, a signature or sealed content was not taken. The sentence beside the code says which. Content that was changed on the way gives the same code as content sealed with another key, because nobody can tell them apart.

## REMAINDER_BY_HAND

Group: faster

A number without the whole times another fits in it is the remainder.

Fix: use `mod`.

```wrong in heron lint
gives example

example : ℤ × 1‥ → ℤ
  a, b ↦ a - a / b * b
```

```right in heron lint
gives example

example : ℤ × 1‥ → ℤ
  a, b ↦ a mod b
```

## REMAINDER_OF_SUM

Group: simpler

A multiple of the divisor does not change the remainder.

Fix: leave the multiple out.

```wrong in heron lint
gives example

example : ℤ → ℤ
  x ↦ (x + 7) mod 7
```

```right in heron lint
gives example

example : ℤ → ℤ
  x ↦ x mod 7
```

## REMAINDER_TWICE

Group: simpler

The remainder is already below the divisor.

Fix: take it once.

```wrong in heron lint
gives example

example : ℤ × 1‥ → ℤ
  x, n ↦ x mod n mod n
```

```right in heron lint
gives example

example : ℤ × 1‥ → ℤ
  x, n ↦ x mod n
```

## REPEATED_USE

Group: clearer

Two `use` lines take names from the same module.

Fix: take the names together, as in `use std/number/integer (smaller, larger)`.

## RESULT_DROPPED

Group: rules

A step gives a value that nothing looks at, which is often a mistake.

Fix: name it, or write `_ ←`.

```wrong
f : 𝟙 → Task 𝟙 needs now
  () ⇒
    ← () @ now
    ! ()
```

```right
f : 𝟙 → Task 𝟙 needs now
  () ⇒
    _ ← () @ now
    ! ()
```

## RETURNS_FOREVER

Group: finishing

`↩` hands the same input to the next state, and these states pass it round in a circle.

Fix: take the input in one of them.

```wrong
m : ℤ ⇝ ℤ
  A
  _ ? ⊣  ⇒ ⊣
  A ? _  ⇒ B ↩
  B ? _  ⇒ A ↩
```

```right
m : ℤ ⇝ ℤ
  A
  _ ? ⊣  ⇒ ⊣
  A ? _  ⇒ B ↩
  B ? _  ⇒ A
```

## REVERSE_THEN_LAST

Group: faster

The last item of the list turned around is the first item.

Fix: use `first`.

```wrong in heron lint
gives example

use std/data/list (last)

example : List ℤ → Maybe ℤ
  xs ↦ last (reverse xs)
```

```right in heron lint
gives example

use std/data/list (first)

example : List ℤ → Maybe ℤ
  xs ↦ first xs
```

## REVERSE_THEN_SUM

Group: faster

The order of the items does not change their sum.

Fix: leave `reverse` out.

```wrong in heron lint
gives example

use std/data/list (sum)

example : List ℤ → ℤ
  xs ↦ sum (reverse xs)
```

```right in heron lint
gives example

use std/data/list (sum)

example : List ℤ → ℤ
  xs ↦ sum xs
```

## REVERSED_BY_HAND

Group: simpler

Putting every item in front of the ones before it turns the list around.

Fix: use `reverse`.

```wrong in heron lint
gives example

example : ∀ A. List A → List A
  xs ↦ fold xs [] (ys, x ↦ x ∷ ys)
```

```right in heron lint
gives example

example : ∀ A. List A → List A
  xs ↦ reverse xs
```

## REVERSE_THEN_COUNT

Group: faster

Turning a list around does not change its length.

Fix: count the list itself.

```wrong in heron lint
gives example

example : ∀ A. List A → ℤ
  xs ↦ #(reverse xs)
```

```right in heron lint
gives example

example : ∀ A. List A → ℤ
  xs ↦ #xs
```

## REVERSE_THEN_FIRST

Group: simpler

The first item of the reversed list is the last one.

Fix: use `last`.

```wrong in heron lint
gives example

use std/data/list (first)

example : ∀ A. List A → Maybe A
  xs ↦ first (reverse xs)
```

```right in heron lint
gives example

use std/data/list (last)

example : ∀ A. List A → Maybe A
  xs ↦ last xs
```

## REVERSE_THEN_SORT

Group: faster

Sorting ends in the same order whatever the order was before.

Fix: sort the list as it is.

```wrong in heron lint
gives example

use std/data/list (sorted)

example : ∀ (A =). List A → List A
  xs ↦ sorted (reverse xs)
```

```right in heron lint
gives example

use std/data/list (sorted)

example : ∀ (A =). List A → List A
  xs ↦ sorted xs
```

## RULE_INCOMPLETE

Group: rules

A rule of a function gives a value after `↦`, and a rule of a script goes on after `⇒`.

Fix: add the arrow and what follows it.

## RULE_MISPLACED

Group: syntax

This kind of rule belongs to another kind of definition.

Fix: use `→ Task` for steps with `⇒`, and `⇝` or `⇝¹` for machine states with `?`.

```wrong
f : ℤ → ℤ
  Go ? _  ⇒ Go
```

```right
f : ℤ → ℤ
  n ↦ n
```

## RULE_MISSING

Group: rules

The rules together have to cover every value of the type.

Fix: add a rule for it, or a last rule with `_`.

```wrong
f : List ℤ → ℤ
  n ∷ _ ↦ n
```

```right
f : List ℤ → ℤ
  n ∷ _  ↦ n
  []     ↦ 0
```

## RULE_UNREACHABLE

Group: rules

Rules are tried from the top, and an earlier one takes everything this one would.

Fix: move this rule up, or remove it.

```wrong
f : ℤ → ℤ
  _  ↦ 0
  1  ↦ 1
```

```right
f : ℤ → ℤ
  1  ↦ 1
  _  ↦ 0
```

## SAID_TWICE

Group: simpler

The same condition stands on both sides.

Fix: leave one out, or write the condition that was meant.

```wrong in heron lint
gives example

example : Bool → Bool
  a ↦ a ∧ a
```

```right in heron lint
gives example

example : Bool → Bool
  a ↦ a
```

## SAME_EITHER_WAY

Group: simpler

Both answers of this choice are the same, so the condition decides nothing.

Fix: write the answer without the choice.

```wrong in heron lint
gives example

example : ∀ A. Bool × A → A
  c, a ↦ c ▷ (True ↦ a; False ↦ a)
```

```right in heron lint
gives example

example : ∀ A. Bool × A → A
  _, a ↦ a
```

## SAME_OF_TWO

Group: simpler

The smaller or larger of a number and itself is that number.

Fix: write the number.

```wrong in heron lint
gives example

use std/number/integer (smaller)

example : ℤ → ℤ
  x ↦ smaller x x
```

```right in heron lint
gives example

example : ℤ → ℤ
  x ↦ x
```

## SAME_ON_BOTH_SIDES

Group: simpler

The same number is added on both sides of a comparison.

Fix: leave it out on both sides.

```wrong in heron lint
gives example

example : ℤ × ℤ × ℤ → Bool
  a, b, c ↦ a + c < b + c
```

```right in heron lint
gives example

example : ℤ × ℤ × ℤ → Bool
  a, b, _ ↦ a < b
```

## SCRIPT_ARM

Group: syntax

A choice in a pure expression cannot run a task.

Fix: handle a task directly in a step with `← task ▷ (✗ e ⇒ recover e)`, or give a value with `↦`.

## SCRIPT_FAILED

Group: running programs

A script that was started failed, and nothing waited for it. The report includes the failure when the started script says in its type that it fails with `Text`, `FileError` or `NetError`.

Fix: wait for it and handle the failure there, or start a script that handles its own failures and prints why it failed.

```right
port work : 𝟙 → 𝟙 ✗ Text

all : 𝟙 → Task 𝟙 needs work, report
  () ⇒
    _ ← start (guarded ())
    ! ()

guarded : 𝟙 → Task 𝟙 needs work, report
  () ⇒ ⇒ () @ work ▷ (✗ why ⇒ why ⧺ "\n" @ report)
```

## SCRIPT_STOPPED

Group: running programs

The script was stopped before it had a result.

## SECRET_UNFIT

Group: types

Only a number modulo 2^8, 2^16, 2^32 or 2^64 can be secret, because arithmetic on those takes the same steps for every value.

Fix: hold the secret in such numbers. Text and bytes become an array of them with `secret_bytes`.

```wrong
f : Secret ℤ → ℤ
  _ ↦ 1
```

```right
f : Secret (ℤ mod 2^32) → ℤ
  _ ↦ 1
```

## SECRET_USED

Group: types

What a program does can never depend on a secret number, because how long it takes and what memory it reads can be measured from outside. So a secret cannot be compared, divided, chosen on, or become a whole number.

Fix: use the functions in `std/crypto/secret`, which answer with another secret, or write `revealed` where the value may become known.

```wrong
f : Secret (ℤ mod 2^32) → ℤ
  a ↦ residue a
```

```right
f : Secret (ℤ mod 2^32) → ℤ
  a ↦ residue (revealed a)
```

## SENDS_ONCE

Group: machines and scripts

A machine with `⇝¹` gives one answer, and stops when it has given it.

Fix: write `!` only in the rules that end, or use `⇝`.

```wrong
m : ℤ ⇝¹ ℤ
  Go
  Go ? n  ! n  ⇒ Go
```

```right
m : ℤ ⇝¹ ℤ
  Go
  Go ? ⊣  ! 0
  Go ? n  ! n
```

## SETTLED_CONDITION

Group: safer

This comparison always has the same outcome here.

Fix: leave the comparison out, or correct it.

```wrong in heron lint
gives half

half : 0‥100 → ℤ
  n  ↦ n / 2   when n ≥ 0
  _  ↦ 0
```

```right in heron lint
gives half

half : 0‥100 → ℤ
  n ↦ n / 2
```

## SET_AS_VALUE

Group: types

A range or a union only stands after `∈`.

Fix: write a list, or use the set in a condition.

```wrong
f : ℤ → List ℤ
  n ↦ 1‥n
```

```right
use std/data/list

f : ℤ → List ℤ
  n ↦ range 1 n
```

## SHAPE_UNKNOWN

Group: types

`shape` describes data built from numbers, characters and text. A function or a machine has no shape, and neither has a type variable.

Fix: take the shape as an argument when the type is a variable, or keep functions out of the data.

```wrong
use std/format/json (encode)

report : ∀ A. A → Text
  x ↦ encode x shape
```

```right
use std/format/json (encode)

report : ∀ A. A × Shape A → Text
  x, wanted ↦ encode x wanted
```

## SHARED_CONDITION

Group: simpler

Both sides ask the same question.

Fix: ask it once, in front.

```wrong in heron lint
gives example

example : Bool × Bool × Bool → Bool
  a, b, c ↦ a ∧ b ∨ a ∧ c
```

```right in heron lint
gives example

example : Bool × Bool × Bool → Bool
  a, b, c ↦ a ∧ (b ∨ c)
```

## SHARED_FACTOR

Group: faster

The same factor is multiplied twice.

Fix: add first, and multiply once.

```wrong in heron lint
gives example

example : ℤ × ℤ × ℤ → ℤ
  a, b, c ↦ a * b + a * c
```

```right in heron lint
gives example

example : ℤ × ℤ × ℤ → ℤ
  a, b, c ↦ a * (b + c)
```

## SHIFTED_BACK

Group: simpler

The bits move up and then back to where they were.

Fix: leave both shifts out.

```wrong in heron lint
gives example

example : ℤ → ℤ
  x ↦ (x ≪ 5) ≫ 5
```

```right in heron lint
gives example

example : ℤ → ℤ
  x ↦ x
```

## SHIFTED_TWICE

Group: clearer

Two shifts by constants are one shift.

Fix: shift once.

```wrong in heron lint --deep
gives example

example : ℤ → ℤ
  x ↦ (x ≫ 3) ≫ 5
```

```right in heron lint --deep
gives example

example : ℤ → ℤ
  x ↦ x ≫ 8
```

## SIGN_SAID_TWICE

Group: simpler

A minus sign meets another minus sign, or adds what could be taken away.

Fix: write one `-` or one `+`.

```wrong in heron lint
gives example

example : ℤ × ℤ → ℤ
  a, b ↦ a - (-b)
```

```right in heron lint
gives example

example : ℤ × ℤ → ℤ
  a, b ↦ a + b
```

## SINGLE_ITEMS

Group: faster

Every item gives a list with one item, and the lists are joined.

Fix: use `map`.

```wrong in heron lint
gives example

use std/data/list (flat_map)

example : List ℤ → List ℤ
  xs ↦ flat_map xs (x ↦ [x + 1])
```

```right in heron lint
gives example

example : List ℤ → List ℤ
  xs ↦ map xs (x ↦ x + 1)
```

## SIZE_NEGATIVE

Group: running programs

An array cannot have fewer than zero places.

## SIZE_UNKNOWN

Group: types

The size of an array is part of its type, so it is a number, or a name that stands for any size.

Fix: write the number, or name the size after `∀`.

```wrong
f : (0‥255)^N → ℤ
  a ↦ #a
```

```right
f : ∀ N. (0‥255)^N → ℤ
  a ↦ #a
```

## SLOW_APPEND

Group: faster

Every step copies all the text that comes after it, so the time grows with the square of the length.

Fix: build the text from the left, or join a list of parts.

## SMALLER_BY_HAND

Group: simpler

This choice gives the smaller of two numbers.

Fix: use `smaller`.

```wrong in heron lint
gives example

example : ℤ × ℤ → ℤ
  a, b ↦ a < b ▷ (True ↦ a; False ↦ b)
```

```right in heron lint
gives example

use std/number/integer (smaller)

example : ℤ × ℤ → ℤ
  a, b ↦ smaller a b
```

## SMALLEST_BY_BITS

Group: simpler

Half of the sum without the distance is the smaller number.

Fix: use `smaller`.

```wrong in heron lint
gives example

use std/number/integer (absolute)

example : ℤ × ℤ → ℤ
  a, b ↦ (a + b - absolute (a - b)) / 2
```

```right in heron lint
gives example

use std/number/integer (smaller)

example : ℤ × ℤ → ℤ
  a, b ↦ smaller a b
```

## SORTED_THEN_FIRST

Group: faster

The whole list is sorted for its smallest item.

Fix: use `smallest`, which looks at each item once.

```wrong in heron lint
gives example

use std/data/list (first, sorted)

example : ∀ (A =). List A → Maybe A
  xs ↦ first (sorted xs)
```

```right in heron lint
gives example

use std/data/list (smallest)

example : ∀ (A =). List A → Maybe A
  xs ↦ smallest xs
```

## SORTED_THEN_LAST

Group: faster

The whole list is sorted for its largest item.

Fix: use `largest`, which looks at each item once.

```wrong in heron lint
gives example

use std/data/list (last, sorted)

example : ∀ (A =). List A → Maybe A
  xs ↦ last (sorted xs)
```

```right in heron lint
gives example

use std/data/list (largest)

example : ∀ (A =). List A → Maybe A
  xs ↦ largest xs
```

## SORTED_TWICE

Group: faster

The list is already sorted.

Fix: sort it once.

```wrong in heron lint
gives example

use std/data/list (sorted)

example : ∀ (A =). List A → List A
  xs ↦ sorted (sorted xs)
```

```right in heron lint
gives example

use std/data/list (sorted)

example : ∀ (A =). List A → List A
  xs ↦ sorted xs
```

## STACK_EXHAUSTED

Group: running programs

A function called itself too many times before the first call was done.

Fix: let the last thing a rule does be the call, and carry the result along as an input.

## START_CUT_TO_COMPARE

Group: clearer

A new text is made only to be compared with the start of another.

Fix: use `starts_with`.

```wrong in heron lint --deep
gives example

use std/text/text as texts

example : Text × Text → Bool
  t, s ↦ texts.take t (scalars s) = s
```

```right in heron lint --deep
gives example

use std/text/text as texts

example : Text × Text → Bool
  t, s ↦ texts.starts_with t s
```

## START_MISSING

Group: machines and scripts

A machine starts in one state, written on a line of its own.

Fix: write the first state above the rules.

```wrong
m : ℤ ⇝ ℤ
  Go ? _  ⇒ ⊣
```

```right
m : ℤ ⇝ ℤ
  Go
  Go ? _  ⇒ ⊣
```

## STATE_NEVER_ENTERED

Group: machines and scripts

No rule leads to this state, so its rules can never apply.

Fix: lead to it from another state, or remove it.

```wrong
m : ℤ ⇝ ℤ
  A
  A ? _  ⇒ ⊣
  B ? _  ⇒ ⊣
```

```right
m : ℤ ⇝ ℤ
  A
  A ? 0  ⇒ B
  A ? _  ⇒ ⊣
  B ? _  ⇒ ⊣
```

## STATE_NOT_A_TAG

Group: machines and scripts

A state is a tag with its fields, so that the compiler can follow where the machine goes.

Fix: choose between states with a guard on two rules.

```wrong
m : ℤ ⇝ ℤ
  Go
  n ? _  ⇒ ⊣
```

```right
m : ℤ ⇝ ℤ
  Go
  _ ? _  ⇒ ⊣
```

## STREAM_CUT

Group: running programs

A sealed connection closed without the message that ends it, so what came may not be everything.

Fix: ask again, and do not use what came as if it were whole.

## STREAM_LATE

Group: running programs

The other side said nothing in the time that was given.

Fix: ask again, or give more time.

## SUM_FROM_BITS

Group: simpler

The bits that differ, and twice the bits that are shared, make the sum.

Fix: add the numbers.

```wrong in heron lint
gives example

example : ℤ × ℤ → ℤ
  a, b ↦ (a ⊕ b) + 2 * (a ∧ b)
```

```right in heron lint
gives example

example : ℤ × ℤ → ℤ
  a, b ↦ a + b
```

## SUM_OF_A_RANGE

Group: simpler

The numbers from 1 to n add up to n * (n + 1) / 2, as Gauss found at school.

Fix: work out the sum without the list.

```wrong in heron lint
gives example

use std/data/list (range, sum)

example : ℕ → ℤ
  n ↦ sum (range 1 n)
```

```right in heron lint
gives example

example : ℕ → ℤ
  n ↦ n * (n + 1) / 2
```

## SUM_OF_CUBES

Group: simpler

The cubes from 1 to n add up to the square of the sum of the numbers from 1 to n.

Fix: work out the sum without the list.

```wrong in heron lint
gives example

use std/data/list (range, sum)

example : ℕ → ℤ
  n ↦ sum (map (range 1 n) (x ↦ x^3))
```

```right in heron lint
gives example

example : ℕ → ℤ
  n ↦ (n * (n + 1) / 2)^2
```

## SUM_OF_ODD_NUMBERS

Group: simpler

The first n odd numbers add up to the square of n.

Fix: write `n * n`.

```wrong in heron lint
gives example

use std/data/list (range, sum)

example : ℕ → ℤ
  n ↦ sum (map (range 1 n) (x ↦ 2 * x - 1))
```

```right in heron lint
gives example

example : ℕ → ℤ
  n ↦ n * n
```

## SUM_OF_SQUARES

Group: simpler

The squares from 1 to n add up to n * (n + 1) * (2 * n + 1) / 6.

Fix: work out the sum without the list.

```wrong in heron lint
gives example

use std/data/list (range, sum)

example : ℕ → ℤ
  n ↦ sum (map (range 1 n) (x ↦ x * x))
```

```right in heron lint
gives example

example : ℕ → ℤ
  n ↦ n * (n + 1) * (2 * n + 1) / 6
```

## SYNTAX

Group: syntax

The text is not a Heron program at this place.

```wrong
f : ℤ → ℤ
  n ↦ (n
```

```right
f : ℤ → ℤ
  n ↦ (n)
```

## TAG_HIDDEN

Group: names

A type given without `⊎` can be passed around, and only the file that makes it can build it or look inside.

## TAG_UNKNOWN

Group: names

No data type that can be seen from here has this tag.

```wrong
x = Som 1
```

```right
x = Some 1
```

## TAKE_NOTHING

Group: simpler

The first 0 items are no items.

Fix: write `[]`, or `""` for a text.

```wrong in heron lint
gives example

use std/data/list (take)

example : List ℤ → List ℤ
  xs ↦ take xs 0
```

```right in heron lint
gives example

example : List ℤ → List ℤ
  _ ↦ []
```

## TAKEN_AND_DROPPED

Group: simpler

The first items of a list, followed by the others, are the whole list.

Fix: use the list itself.

```wrong in heron lint
gives example

use std/data/list (drop, take)

example : ∀ A. List A × ℤ → List A
  xs, n ↦ take xs n ⧺ drop xs n
```

```right in heron lint
gives example

example : ∀ A. List A × ℤ → List A
  xs, _ ↦ xs
```

## TAKEN_TWICE

Group: faster

The start of the start of a list is a start of the list.

Fix: take the smaller number of items once.

```wrong in heron lint
gives example

use std/data/list (take)

example : List ℤ → List ℤ
  xs ↦ take (take xs 9) 4
```

```right in heron lint
gives example

use std/data/list (take)

example : List ℤ → List ℤ
  xs ↦ take xs 4
```

## TARGET_FOREIGN

Group: commands

`heron run`, `heron dev` and `heron test` start the program they build, so it has to be for the system the compiler is running on.

Fix: leave `--target` out to run the program here, or use `heron build --target=...` and take the program to a computer with that system.

## TARGET_LIBRARY

Group: commands

`heron build --library` writes an ELF object and a shared library, which Linux programs can load. Windows and macOS programs cannot.

Fix: add `--target=linux-x86-64`, or use `heron build --target=...` without `--library` to make a program for the other system.

## TARGET_UNKNOWN

Group: commands

A target names the system and processor that run the program. It starts from the baseline of that processor, so the same source gives the same bytes wherever it is built.

Fix: use `--target=linux-x86-64`, `--target=windows-x86-64` or `--target=mac-arm64`, and add `--features=avx2,bmi2` when an x86-64 program may need more than the baseline.

## TASK_GROUP

Group: syntax

A task inside another type needs parentheses so its failures stay with it.

Fix: put parentheses around the whole task, including its failures.

```wrong
f : Task ℤ × ℤ → ℤ
  _, n ↦ n
```

```right
f : (Task ℤ) × ℤ → ℤ
  _, n ↦ n
```

## TEST_UNSOURCED

Group: syntax

A test holds answers that were decided somewhere else, and has to say where.

Fix: write a law instead, or name the standard, book or page that decides, as in `test f from "RFC 4648"`.

```wrong
twice : ℤ → ℤ
  n ↦ n * 2

test twice
  2 ↦ 4
```

```right
twice : ℤ → ℤ
  n ↦ n * 2

law twice
  ∀ n. twice n = n + n
```

## TLS_BROKEN

Group: running programs

The TLS connection ended because of what the other side sent, such as a certificate that is not trusted. The number is the alert that was sent back.

Fix: read the sentence that comes with it. For a private authority, name its certificate in `SSL_CERT_FILE`.

## TLS_REFUSED

Group: running programs

The other side ended the TLS connection with this alert.

Fix: look the number up in RFC 8446, section 6. Number 40 means that both sides share no way to speak, and 116 that a certificate of yours is wanted.

## TRANSITION_UNDEFINED

Group: machines and scripts

The machine can be in this state when this input comes, and no rule says what happens.

Fix: add a rule for it, or a last rule `_ ? _`.

```wrong
Door = Open ⊎ Shut ℤ
Key  = Turn ⊎ Lock ℤ

door : Key ⇝ ℤ
  Open
  _      ? ⊣       ⇒ ⊣
  Open   ? Lock n  ⇒ Shut n
  Open   ? Turn    ⇒ Open
  Shut _ ? Turn    ⇒ Open
```

```right
Door = Open ⊎ Shut ℤ
Key  = Turn ⊎ Lock ℤ

door : Key ⇝ ℤ
  Open
  _      ? ⊣       ⇒ ⊣
  Open   ? Lock n  ⇒ Shut n
  Open   ? Turn    ⇒ Open
  Shut _ ? Turn    ⇒ Open
  Shut n ? Lock _  ⇒ Shut n
```

## TRUST_DOUBTED

Group: finishing

The function has `trust finishes`, and was still working after very many steps. It may never finish.

Fix: look at the input that is shown. If it can happen, give the function a rule that ends it. If it only takes long, nothing has to change.

## TRUST_NOT_NEEDED

Group: safer

This function promises to finish, and the compiler can prove it.

Fix: leave the promise out, so that a later mistake is noticed.

```wrong in heron lint --deep
gives total

total : List (List ℤ) × (0‥) → 0‥
  trust finishes
  [], sum          ↦ sum
  row ∷ rest, sum  ↦ total rest (sum + #row)
```

```right in heron lint --deep
gives total

total : List (List ℤ) × (0‥) → 0‥
  [], sum          ↦ sum
  row ∷ rest, sum  ↦ total rest (sum + #row)
```

## TRUST_UNKNOWN

Group: finishing

The compiler can be told one thing without a proof: that a function finishes.

Fix: write `trust finishes`.

```wrong
f : ℤ → ℤ
  trust me
  n ↦ n
```

```right
f : ℤ → ℤ
  trust finishes
  n ↦ n
```

## TURNED_BY_HAND

Group: simpler

Two shifts and a join turn a number round, which the processor does in one instruction.

Fix: use `⋘`.

```wrong in heron lint
gives example

example : ℤ mod 2^32 → ℤ mod 2^32
  x ↦ (x ≪ 7) ∨ (x ≫ 25)
```

```right in heron lint
gives example

example : ℤ mod 2^32 → ℤ mod 2^32
  x ↦ x ⋘ 7
```

## TWICE_IS_ONCE

Group: safer

It looks as if doing this a second time changes nothing, and no law says so.

Fix: write it down as a law.

```wrong in heron lint --deep
gives marked

marked : ℤ → ℤ
  n  ↦ -60   when n > 200
  n  ↦ -50   when n > 100
  n  ↦ n
```

```right in heron lint --deep
gives marked

marked : ℤ → ℤ
  n  ↦ -60   when n > 200
  n  ↦ -50   when n > 100
  n  ↦ n

law marked
  ∀ x. marked (marked x) = marked x
```

## TYPE_CIRCULAR

Group: types

A name for a type is short for what stands after `=`, so it cannot stand for itself.

Fix: make it a data type with a tag.

```wrong
Row = List Row

f : Row → ℤ
  r ↦ #r
```

```right
Row = Row (List Row)

f : Row → ℤ
  Row rs ↦ #rs
```

## TYPE_MISMATCH

Group: types

A value of one type stands where another type is needed.

```wrong
f : ℤ → Text
  n ↦ n + 1
```

```right
f : ℤ → Text
  n ↦ decimal (n + 1)
```

## TYPE_SIZE

Group: types

A type that holds others always takes the same number of them.

Fix: give it the right number of types.

```wrong
f : List → ℤ
  _ ↦ 1
```

```right
f : List ℤ → ℤ
  _ ↦ 1
```

## TYPE_UNCLEAR

Group: types

The type of a value has to be known before its fields can be read.

Fix: put the value in a function of its own, whose type names it.

## TYPE_UNKNOWN

Group: names

No type with this name can be seen from here.

```wrong
f : Txt → ℤ
  _ ↦ 1
```

```right
f : Text → ℤ
  _ ↦ 1
```

## UNDOES_ANOTHER

Group: safer

It looks as if one function gives back what the other was given, and no law says so.

Fix: write it down as a law. It finds most mistakes in a reader and its writer.

```wrong in heron lint --deep
gives sealed, opened

sealed : List ℤ → List ℤ
  xs ↦ #xs ∷ xs

opened : List ℤ → List ℤ
  []        ↦ []
  _ ∷ rest  ↦ rest
```

```right in heron lint --deep
gives sealed, opened

sealed : List ℤ → List ℤ
  xs ↦ #xs ∷ xs

opened : List ℤ → List ℤ
  []        ↦ []
  _ ∷ rest  ↦ rest

law sealed
  ∀ x. opened (sealed x) = x
```

## UNDOES_ITSELF

Group: safer

It looks as if doing this twice gives back the input, and no law says so.

Fix: write it down as a law.

```wrong in heron lint --deep
gives mirrored

mirrored : ℤ → ℤ
  n  ↦ 100 - n   when n > 0 ∧ n < 100
  n  ↦ n
```

```right in heron lint --deep
gives mirrored

mirrored : ℤ → ℤ
  n  ↦ 100 - n   when n > 0 ∧ n < 100
  n  ↦ n

law mirrored
  ∀ x. mirrored (mirrored x) = x
```

## UNION_FROM_BITS

Group: simpler

The sum without the shared bits is the union of the bits.

Fix: use `∨`.

```wrong in heron lint
gives example

example : ℤ × ℤ → ℤ
  a, b ↦ a + b - (a ∧ b)
```

```right in heron lint
gives example

example : ℤ × ℤ → ℤ
  a, b ↦ a ∨ b
```

## UNMADE_TAG

Group: simpler

Nothing makes a value with this tag, so no value of the type can have it.

Fix: take the tag out of the type, and its rules out of the functions.

```wrong in heron lint
gives area

Shape = Square ℤ ⊎ Circle ℤ

area : ℤ → ℤ
  n ↦ Square n ▷ (Square side ↦ side * side; Circle size ↦ size * size * 3)
```

```right in heron lint
gives area

Shape = Square ℤ ⊎ Circle ℤ

area : ℤ → ℤ
  n ↦ (n > 9 ▷ (True ↦ Circle n; False ↦ Square n)) ▷ (Square side ↦ side * side; Circle size ↦ size * size * 3)
```

## UNREACHABLE

Group: running programs

Nothing answers at this address.

Fix: check that the server runs, and that the address is right.

## UNREAD_FIELD

Group: simpler

Nothing reads this field.

Fix: leave the field out.

```wrong in heron lint
gives cost

Order = Order {price : ℤ, count : ℤ}

ordered : ℤ → Order
  0  ↦ Order {price = 1, count = 1}
  n  ↦ Order {price = n, count = 2}

cost : ℤ → ℤ
  n ↦ ordered n ▷ (order ↦ order.price)
```

```right in heron lint
gives cost

Order = Order {price : ℤ, count : ℤ}

ordered : ℤ → Order
  0  ↦ Order {price = 1, count = 1}
  n  ↦ Order {price = n, count = 2}

cost : ℤ → ℤ
  n ↦ ordered n ▷ (order ↦ order.price * order.count)
```

```right in heron lint
gives saved

Order = Order {price : ℤ, count : ℤ}

ordered : ℤ → Order
  0  ↦ Order {price = 1, count = 1}
  n  ↦ Order {price = n, count = 2}

saved : ℤ → Value
  n ↦ taken_apart (ordered n) shape
```

## UNSUPPORTED

Group: commands

This is written correctly, but the compiler cannot do it.

## UNUSED_DEFINITION

Group: clearer

Nothing in the program reaches this definition.

Fix: remove it, or list it in `gives`.

## UNUSED_FILE

Group: clearer

The file is used without taking anything from it.

Fix: remove the line.

## UNUSED_NAME

Group: clearer

The value is named, and the name never appears again.

Fix: write `_` instead of the name, or leave it out after `where` and between `{` and `}`.

## UPGRADE_FAILED

Group: running programs

Heron could not find or verify a release. Check the version and the network connection. The installed program is unchanged.

## VALUE_CIRCULAR

Group: types

The value needs itself before it exists.

Fix: write a function, or start from a value that is known.

```wrong
a = b + 1
b = a + 1
```

```right
a = 1
b = a + 1
```

## VARIABLE_IS_TYPE

Group: names

A type variable stands for any type, so it cannot have the name of one.

Fix: use another capital letter.

```wrong
f : ∀ Text. Text → Text
  t ↦ t
```

```right
f : ∀ A. A → A
  a ↦ a
```

## WORKS_ON_PARTS

Group: safer

It looks as if this can be worked out for the parts of a list and put together, and no law says so.

Fix: write it down as a law. It allows the work to be split.

```wrong in heron lint --deep
gives weight

weight : List ℤ → ℤ
  []        ↦ 0
  x ∷ rest  ↦ x * 3 + weight rest
```

```right in heron lint --deep
gives weight

weight : List ℤ → ℤ
  []        ↦ 0
  x ∷ rest  ↦ x * 3 + weight rest

law weight
  ∀ a, b. weight (a ⧺ b) = weight a + weight b
```

## ZIPPED_THEN_MAPPED

Group: faster

Pairs are made only to be taken apart again.

Fix: use `zip_with`.

```wrong in heron lint
gives example

use std/data/list (zip)

example : ∀ A B C. List A × List B × (A × B → C) → List C
  xs, ys, f ↦ map (zip xs ys) (x, y ↦ f x y)
```

```right in heron lint
gives example

use std/data/list (zip_with)

example : ∀ A B C. List A × List B × (A × B → C) → List C
  xs, ys, f ↦ zip_with xs ys f
```
