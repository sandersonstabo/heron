# Heron error codes

Every error starts with one of these codes. `heron explain CODE` prints its part of this file.

## ADDRESS_TAKEN

Another program already listens at this address.

Fix: stop the other program, or use another port number.

## ANSWERS_ONCE

A started machine answers every message with one value, so each of its rules has to send exactly one.

Fix: send once in every rule, or use the machine on a list instead of starting it.

## ARGUMENT_COUNT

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

A program read bytes that do not follow the layout they were read with, or wrote a value the layout has no room for.

Fix: correct the bytes or the value, or change the layout to match the format.

## BAD_DATA

A program read data in a binary format, such as CBOR or Protocol Buffers, and the bytes are damaged, cut short, or in another format. The number is the place of the byte, counted from 0.

Fix: get the data again, or check that it is in the format it is read as.

## BAD_PACK

A program unpacked content that is damaged, cut short, or larger than the limit it was given.

Fix: get the content again, check that it is in the format it is read as, or raise the limit.

## BAD_TEXT

A program read a text in a format such as TOML or YAML, and the text breaks a rule of that format at the place shown.

Fix: change the text at that place.

## CHANGE_UNNOTICED

The code was changed in this small way, and every law and test that reaches it still held. A mistake like it would not be noticed.

Fix: write a law that gives another answer for the input that is shown. If the difference does not matter, leave it.

## CLAIM_FALSE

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

## COMPILER_WRONG

This is a mistake in the compiler, not in your program.

Fix: please report it with the program that shows it.

## COMPOSITION_MIXED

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

## CPU_UNSUPPORTED

The running program would need instructions this CPU or operating system cannot use.

Fix: build on this machine to use its CPU automatically, or rebuild with `--features=x86-64` to run on any x86-64 CPU.

## DATA_NOT_POSITIVE

A type that holds a function from itself could be used to loop forever without any recursion in sight.

Fix: let the function take something else, or hold what it needs as data.

```wrong
T = T (T → ℤ)
```

```right
T = T (ℤ → ℤ)
```

## DISCONNECTED

The other side ended the connection.

## DIVISION_BY_ZERO

A number was divided by zero while the program ran.

Fix: check the divisor with a guard first.

## ENDING_WRONG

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

## FAILURES_ALIKE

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

A CPU target names one level or a comma-separated list of features.

Fix: use `--features=native` for this machine, `--features=x86-64` for portability, or a list such as `--features=avx2,bmi2`.

## FIELD_COUNT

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

The fields of a type belong to its tags, and those are not given to this file.

Fix: let the file that makes the type give a function for it, or write `⊎` after the type in `gives`.

## FIELD_MISSING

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

A file that the program uses is not where it says.

Fix: write the path from the folder of `main.heron`.

## FILE_NAME

A path in `use` is written like a name, so files and folders are named like values.

Fix: rename the file or folder, as in `stock_count.heron`.

## FILE_NOT_TEXT

A text is UTF-8, and this file is not.

Fix: use the file as it was meant, or convert it.

## FILE_REFUSED

The system does not let this program use the file.

Fix: change the permissions of the file.

## FILE_SHRANK

A file that was mapped with `map_file` or `map_at` became shorter, and the program looked at a byte that is gone.

Fix: let nothing shorten the file while it is mapped, or read it with `read_bytes`.

## FILE_TROUBLE

A file operation failed. The message includes the reason or the error number from the system.

## FILE_WRONG

The file cannot be used until its own problem is solved.

Fix: solve the problem in that file first.

## FOLDER_MISSING

The folder of the file does not exist.

Fix: make the folder first.

## GUARD_MAY_FAIL

A condition in a script only decides which rule applies, so it cannot fail.

Fix: ask or compute it in a step, and handle the failure there.

## GUEST_NOT_READY

The compiler runs the reader of a guest language, and this one cannot run yet.

Fix: solve the problem in the reader, and write it without guest languages.

## GUEST_RESULT_WRONG

What the reader gave has to be written into the program as data.

Fix: give numbers, texts, lists and data types, and no functions with values inside them.

## GUEST_STOPPED

The reader divided by zero, looked at the value of a hole or used the system.

Fix: change the reader, which can only know the type of a hole.

## GUEST_TOO_LONG

The compiler stops a reader that takes too many steps.

Fix: split the text, or look for a loop in the reader.

## GUEST_UNKNOWN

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

The text is not correct in the language it is written in.

```wrong
use std/language/html

page = html⟦<b>hi</i>⟧
```

```right
use std/language/html

page = html⟦<b>hi</b>⟧
```

## SCRIPT_ARM

A choice in a pure expression cannot run a task.

Fix: handle a task directly in a step with `← task ▷ (✗ e ⇒ recover e)`, or give a value with `↦`.

## HANDLER_ALONE

A choice that handles failures belongs to the value before it.

Fix: write it straight after `▷`.

## HANDLER_UNCLEAR

Several failures are possible, and the pattern has to say which one it handles.

Fix: start the pattern with a tag of that failure, or use `_` for all of them.

## HOLE_EMPTY

`hole` has a value only while the compiler reads a guest language.

Fix: call the reader with `⟦…⟧` instead of as an ordinary function.

## HOST_UNANSWERED

No name server in `/etc/resolv.conf` gave a useful answer in time.

Fix: check the network, or ask with servers of your own in `Resolving`.

## HOST_UNKNOWN

No name server knows an address for this host.

Fix: check the spelling of the name, and `/etc/hosts` if it is a name of your own.

## HOST_WRONG

This text cannot be the name of a host.

Fix: a name has labels of 1 to 63 bytes with dots between them, and 255 bytes at most.

## HTTP_WRONG

The address, the request or the answer does not follow HTTP.

## INDEX_OUTSIDE

The index is below zero, or not smaller than the size of the array.

Fix: compare it with `size` first.

## INPUT_NOT_TEXT

`main` takes a Text, and the input is not UTF-8.

Fix: convert the input before it is sent to the program.

## JSON_UNFIT

The JSON is correct, but a member is missing or is of another kind.

## JSON_WRONG

The text is not JSON at this place.

## LAW_BROKEN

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

## LAW_REPEATS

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

The law was not tried for any input, because no input can be made or each one takes too long. A law without a condition is tried in the compiled program when its inputs take long.

Fix: use types that a law can make values of, or limit the law to smaller inputs.

## LAW_WEAK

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

## MAIN_MISSING

A program starts at `main`, and this file has none.

Fix: write `main : List Text → Task 𝟙`, or build the file that has it.

## MAIN_TWICE

A project is the folder with `main.heron` and everything below it, so two of them cannot lie inside each other.

Fix: give the inner program another name, such as `import.heron`. A program can be any file with a `main`.

## MAIN_WRONG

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

## MAY_NOT_RETURN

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

## MEASURE_MISPLACED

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

The program used all the memory it may have.

Fix: keep less at a time, or look for a list that only grows.

## MEMORY_REFUSED

The system has no memory for this program.

## MISFIT

A program read data that does not fit the type it was read as. The message names the place in the data, such as `people.3.age`.

Fix: correct the data, or change the type to match what the data really holds.

## MODULE_CIRCLE

Modules that need each other can only be read, changed and moved together.

Fix: move what both need into a file of its own, or join the two.

## MODULE_CLOSED

A folder with a file of the same name is a module, and only that file speaks for it.

## MODULE_UNKNOWN

The standard library has no module with this name.

Fix: look at the list in `docs/std.md`.

## NAME_AMBIGUOUS

Two files give the same name, and nothing says which one is meant.

Fix: name what you need from each file, as in `use file (name)`, or write `use file as f` and `f.name`.

## NAME_MISSING

A text from a file needs a name of its own.

Fix: write `as name` after the path.

## NAME_NOT_GIVEN

A name is private to its file until `gives` lists it.

Fix: add the name to `gives` in that file.

## NAME_REPEATED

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

Nothing with this name can be seen from here.

```wrong
x = lenght [1]
```

```right
x = #[1]
```

## NATIVE_BINDING

A C binding pairs a port with one reviewed function. Its contents must be known at compile time.

Fix: put the binding at the top of the file, start with `use package` and write one `port_name = c_name` per line.

## NATIVE_CONSTANT

Only constants declared in the package are available to a Heron program.

Fix: use the name of a constant from the reviewed interface, including its capitalization.

## NATIVE_EXPORT

A C entry needs a concrete Heron signature. Its result and its declared refusal each have one layout in the generated header.

Fix: export a pure function from the module that defines it. Choose fixed-width numbers, Text, Array Byte or named records of numbers.

## NATIVE_LINK

The native objects and the startup code could not form one executable.

Fix: check the missing symbol, object or relocation named in the error against the selected runtime and target.

## NATIVE_PACKAGE

Native packages are an explicit project choice. Installed libraries include reviewed manifests. For a local build, each line of heron.native pins one manifest.

Fix: check the target, package name, paths and hashes. Review changed inputs before accepting a new pin.

## NATIVE_PORT

The binding needs a port declaration in the same module.

Fix: copy the suggested declaration and import its types from `std/language/c`.

## NATIVE_SYMBOL

The reviewed package does not declare this function.

Fix: use a function name from the package or review and freeze an updated interface.

## NATIVE_TYPE

The Heron port and the frozen C declaration disagree about a type, ownership or failure.

Fix: use the suggested port signature, including the native error and any returned handle.

## NEEDLESS_CHOICE

The choice gives the value it looked at.

Fix: write the condition itself.

## NEEDLESS_COMPARISON

The value is already True or False.

Fix: leave out the comparison.

## NETWORK_TROUBLE

The system refused to work with the connection, and gave a number that says why.

## NOTHING_CONTINUES

Every script waits for another one.

Fix: find the two scripts that wait for each other, and let one of them go first.

## NOTHING_FAILS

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

A machine `⇝¹` came to the end of its input without sending an answer.

Fix: send something in the rule for `⊣`.

## NOT_A_MACHINE

`⨟` joins machines here, and this is something else.

Fix: name a machine.

## NOT_A_PORT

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

The number is no Unicode character.

Fix: check that it is below 0x110000 and not from 0xD800 to 0xDFFF.

## NOT_A_SCRIPT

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

After `∈` comes a range, a text of characters or a union of them.

Fix: use `'a'‥'z' ∪ "_"`, or write a function that decides.

## NOT_COMPARABLE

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

## NOT_IN_RANGE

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

`⧺` joins two texts or two lists.

Fix: turn a number into text with `decimal`.

```wrong
x = 1 ⧺ 2
```

```right
x = decimal 1 ⧺ decimal 2
```

## NOT_MODULAR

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

Only what `start` gave can be waited for.

Fix: start the script first.

## NOT_SHOWN_TO_FINISH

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

No law and no test uses this function, also not through another function, so nothing notices when it changes.

Fix: write a law about it, or about a function that uses it.

## ONCE_IN_GENERAL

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

A function that is kept may run many times or never, so it cannot hold a value that is used once.

Fix: use the value outside the function.

## ONCE_NAMED

A name outside every function can be used any number of times, so it cannot stand for a value that must be used exactly once.

Fix: `freeze` the array, or make the value inside the function that uses it.

```wrong
zeros = array 4 0
```

```right
zeros = freeze (array 4 0)
```

## ONCE_NOT_DATA

Only a value of a data type of your own can be made to be used once.

Fix: wrap it in a data type.

## ONCE_REPEATED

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

Every way through the function has to use the value once.

Fix: use it in the other choices too.

## ONCE_UNUSED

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

## ORACLE_SHARED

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

## PACKAGE

Heron could not read a package description or archive.

Fix: use one `use name sha256 source` line per library in heron.packages. Supply a tar or gzip-compressed tar of regular files and directories with relative names. Keep credentials out of URLs.

## PACKAGE_CONFLICT

Two libraries need different contents under the same name, or a source file is supplied twice.

Fix: choose releases that agree on the same SHA-256 for the shared dependency. If the project already has a copy of a module, keep just one provider.

## PACKAGE_HASH

The archive has a different SHA-256 from the one the project requested. Heron stopped before unpacking it.

Fix: recover the pinned archive from its publisher. For an intentional upgrade, review the new contents and digest before changing the pin.

## PACKAGE_OFFLINE

Heron needs an archive that is missing from the shared package cache and could not download it.

Fix: check the connection and server, or populate the cache with a verified local copy using `heron add ./library.tar.gz#sha256=DIGEST`.

## PACKAGE_UNKNOWN

The name does not match a built-in library or a local archive.

Fix: try sqlite, wayland, vulkan, fonts or paint. For another library give the URL or path of its archive.

## PATH_WRONG

Every path starts at the folder of `main.heron`, so it means the same in every file.

Fix: write the whole path from there, without `..` or a first `/`.

```wrong
use "../page.html" as page

x = 1
```

## PATTERN_PARTIAL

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

## PORT_ALONE

A port is a question to the outside, not a function.

Fix: ask it with `@`.

## PORT_NOT_GIVEN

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

## PORT_CIRCULAR

A port group includes itself, directly or through another group. List the underlying ports once.

```wrong
ports Files = read, Files
```

```right
ports Files = read, write
```

## PORT_ESCAPES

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

## PORT_UNKNOWN

There is no port or group of ports with this name.

Fix: check the spelling and the names given by the module. With `use std/protocol/http as http`, write `needs http.Server` to use a group or `given http.respond = route` to replace one port.

## PROFILE_UNKNOWN

There are two profiles, debug and release.

Fix: write `--profile=debug` or `--profile=release`.

## QUANTIFIER_INSIDE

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

## RANGE_EMPTY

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

A key, a nonce, a point, a signature or sealed content was not taken. The sentence beside the code says which. Content that was changed on the way gives the same code as content sealed with another key, because nobody can tell them apart.

## RESULT_DROPPED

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

## RULE_INCOMPLETE

A rule of a function gives a value after `↦`, and a rule of a script goes on after `⇒`.

Fix: add the arrow and what follows it.

## RULE_MISPLACED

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

## SCRIPT_FAILED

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

The script was stopped before it had a result.

## SECRET_UNFIT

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

## SET_AS_VALUE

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

## SIZE_NEGATIVE

An array cannot have fewer than zero places.

## SIZE_UNKNOWN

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

Every step copies all the text that comes after it, so the time grows with the square of the length.

Fix: build the text from the left, or join a list of parts.

## STACK_EXHAUSTED

A function called itself too many times before the first call was done.

Fix: let the last thing a rule does be the call, and carry the result along as an input.

## START_MISSING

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

A sealed connection closed without the message that ends it, so what came may not be everything.

Fix: ask again, and do not use what came as if it were whole.

## STREAM_LATE

The other side said nothing in the time that was given.

Fix: ask again, or give more time.

## SYNTAX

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

A type given without `⊎` can be passed around, and only the file that makes it can build it or look inside.

## TAG_UNKNOWN

No data type that can be seen from here has this tag.

```wrong
x = Som 1
```

```right
x = Some 1
```

## TASK_GROUP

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

The TLS connection ended because of what the other side sent, such as a certificate that is not trusted. The number is the alert that was sent back.

Fix: read the sentence that comes with it. For a private authority, name its certificate in `SSL_CERT_FILE`.

## TLS_REFUSED

The other side ended the TLS connection with this alert.

Fix: look the number up in RFC 8446, section 6. Number 40 means that both sides share no way to speak, and 116 that a certificate of yours is wanted.

## TRANSITION_UNDEFINED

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

The function has `trust finishes`, and was still working after very many steps. It may never finish.

Fix: look at the input that is shown. If it can happen, give the function a rule that ends it. If it only takes long, nothing has to change.

## TRUST_UNKNOWN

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

## TYPE_CIRCULAR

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

The type of a value has to be known before its fields can be read.

Fix: put the value in a function of its own, whose type names it.

## TYPE_UNKNOWN

No type with this name can be seen from here.

```wrong
f : Txt → ℤ
  _ ↦ 1
```

```right
f : Text → ℤ
  _ ↦ 1
```

## UNREACHABLE

Nothing answers at this address.

Fix: check that the server runs, and that the address is right.

## UNSUPPORTED

This is written correctly, but the compiler cannot do it.

## UNUSED_DEFINITION

Nothing in the program reaches this definition.

Fix: remove it, or list it in `gives`.

## UNUSED_FILE

The file is used without taking anything from it.

Fix: remove the line.

## UNUSED_NAME

The value is named, and the name never appears again.

Fix: write `_` instead of the name.

## VALUE_CIRCULAR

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
