The world is full of good C libraries. This chapter is about opening a door to them without taking the walls down.

## C can do anything

That is the problem. A function in C can write anywhere in memory, start a thread, or call you back at the worst moment. No type of Heron can promise what a C function does. So Heron does three things: it makes the door narrow, it makes it visible, and it makes someone look.

## The door is a port

You already know how a program reaches the outside. C is outside too:

```heron
use std/language/c (c, NativeError)

port byte_count : Text → 0‥18446744073709551615 ✗ NativeError

binding = c⟦
  use letters
  byte_count = strlen
⟧

main : List Text → Task 𝟙 ✗ Text needs byte_count, print
  _ ⇒
    n ← "naïve" @ byte_count ▷ (✗ e ✗ e.message)
    ← decimal n ⧺ "\n" @ print
```

`c⟦ … ⟧` is a language like the others in this book. It ties a port to a name in C. The compiler compares the type of the port with the type in C, and a mistake is an ordinary error.

Because it is a port, everything follows that you know about ports. Whoever calls it says `needs byte_count`. A test can answer it with `given`, and no C runs at all. And no C function is ever taken for a pure one.

## Someone has to look

A line in a file cannot turn a stranger's C code into your program. The compiled C code lies in the project as files. `heron.native` names each one with its hash, and next to it is a small adapter in C that you can read.

> [!WHY]
> A hash does not say that code is good. It says that it is still the code that somebody looked at. More than that a computer cannot promise about C, and it is better to say so than to pretend.

A program without any C stays what it was: one file that needs no libraries, not even the C library.

## Things that must be closed

A database connection in C is a pointer that you have to close, once, and not use afterwards. You know the type for that. The port for closing takes a `Handle Cursor` and gives nothing back, and each use gives you the next handle. Using it after closing is a type error.

Each such thing lives on one thread of its own. Opening, using and closing all happen there, since many C libraries insist on it.

## The other direction

You can also write a library in Heron and use it from C, or from anything that can call C:

```heron
use std/language/c (c)

label : Text → Text ✗ Text
  "" ✗ "empty label"
  t  ↦ "#" ⧺ t

api = c⟦
  package labels
  export label
⟧
```

```sh
heron build --library labels.heron out
```

You get a header, an object and a shared library. On the C side it looks as a C programmer would expect:

```text
int32_t labels_label(const char *t, size_t t_size, labels_text *out, labels_text *error);
void    labels_drop(labels_text *owned);
```

The number that comes back says what happened. A failure of your own, a fault, a text that was not UTF-8 and too little memory each have their own. A fault in Heron comes back as such a number, and the C program goes on.

Only pure functions can be exported. That makes them easy to live with: any thread may call them, at any time, and none has to wait for another.

## What is still up to C

- A bug in the C code is a bug in your program. It can crash it.
- A shared library that is not there is a failure of the port if you asked for it to be loaded late. Otherwise the program does not start.
- What the types of C do not say, such as *this may be null*, has to be said by the adapter.

> [!TRY]
> Look for a small C library you know, and write down the types its functions would have in Heron, with `✗` and `¹`. What did its documentation tell you that its header did not?
