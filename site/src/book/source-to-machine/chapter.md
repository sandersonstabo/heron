`heron build` takes a text and makes a file that the processor can run. There is no other program involved: no C compiler, no assembler, no linker. This chapter follows a function on its way.

## The stations

```text
text ─▶ tokens ─▶ tree ─▶ names ─▶ checked ─▶ core ─▶ ledger ─▶ instructions ─▶ file
```

| Station | What happens | What can go wrong here |
|---|---|---|
| **tokens** | the text is cut into words and signs | `[SYNTAX]` |
| **tree** | words become definitions, rules and expressions | `[SYNTAX]` |
| **names** | every name finds the thing it means | `[NAME_UNKNOWN]` |
| **checked** | types, ranges, missing rules, endings, claims | almost everything else |
| **core** | everything becomes one small language | nothing |
| **ledger** | who frees what, and what can be written in place | nothing |
| **instructions** | numbers that the processor understands | nothing |
| **file** | one program with all that it needs | nothing |

From *core* on, nothing can go wrong any more. If your program is refused, it is because of something that you wrote, and never because of something the compiler came up with later.

## Everything becomes small

The language you write has rules, guards, records, machines, scripts, pipes and guest languages. The core has only a few things: values, functions, choices and calls. A machine becomes a function from a state and an input. A record becomes a tag with fields in order. A script becomes a value that says what to do next.

> [!WHY]
> This is why Heron can have many features without many surprises. A feature that could not be translated into the core would not be in the language. And everything after this point has to be right for a few cases only.

## One function, all the way

```heron
Word = ℤ mod 2^64

mixed : Word × Word → Word
  a, b ↦ (a ⋘ 13) ⊕ b * 5
```

These are the instructions that do the work, taken from a release build:

```text
rol  rax, 13               turn a by 13 bits
lea  rsi, [rsi + rsi*4]    b times 5, without multiplying
xor  rdi, rsi              put them together
```

Three operations, three instructions. The type said *modulo 2⁶⁴*, and that is what the processor does by itself. With `ℤ` there would be a check behind the multiplication, to see whether the result still fits in one word.

## Two profiles

| | `debug` | `release` |
|---|---|---|
| made for | building quickly, many times a day | running quickly |
| how | each function by itself | the whole program together |
| a fault shows | which functions were running | the first line only |

A release build does more work. It computes constants while compiling. It puts small functions into the places that call them. `map xs f` becomes a loop with `f` inside it, made for this one `f`. A test whose answer is already known is taken out.

The two **never** differ in what a program does. That is not a hope. The compiler is built in both, and the tests check that each of the two then builds the same compiler.

## Written by itself

Heron's compiler is a Heron program of about 170 thousand lines, with the library and the tools. So everything in this book was used to make it. The machines read tokens. The laws check the encoder of the instructions. The promise that functions finish is what makes it safe to run your readers inside the compiler.

There is the old question of the chicken and the egg: a compiler that is written in its own language has to be compiled by something. The answer is a finished compiler in the repository, called `bootstrap`. It builds the next one.

## Your processor, or any

`heron build` asks your processor what it can do and uses all of it. For a program that has to run elsewhere, say so:

```sh
heron build --profile=release --features=x86-64 main.heron
```

A program checks when it starts whether the processor has what it needs. If not, it says what is missing, and stops. It does not crash an hour later on an instruction that nobody knows.

What you build is one file, with nothing next to it. It speaks to Linux directly.

> [!NOTE]
> At the moment there is one target, 64-bit Linux on x86. The encoder and the linker are written for it.

> [!TRY]
> Build a small program in both profiles and compare the sizes with `ls -l`. Which one is larger, and what is in it that the other does not need?
