A language that talks so much about being certain owes you a list of what it is *not* certain of. Here it is.

## Not proved

- **That a well typed program never gets stuck.** The kernel says what has to be shown, and tests look for a counterexample. There is no proof.
- **That the check for finishing is right.** The method is known and has been proved. Heron's version has two kinds of size and an argument about polymorphic types, and those are not covered by that proof.
- **That a secret stays secret.** The rules are strict, and the reasoning is well known, but it is not written out for Heron.
- **That replacing a function in a running program is safe.**
- **That the grouping of machines in a row does not matter.** `(a ⨟ b) ⨟ c` and `a ⨟ (b ⨟ c)` should do the same thing. The rules only speak of neighbours, which is a good reason to believe it.
- **That the compiler is right.** It checks itself in many ways: laws, two evaluators, two profiles, a compiler that builds itself. No one has proved it.

## Taken on trust

`heron proof` shows these for your own program. In the part that every program uses, seven functions are trusted to finish. Some operations in there still need a proof that they are safe. The numbers are printed every time, also when they are not flattering.

## Not checked, and you should know

- **Order from outside.** When two scripts wait for the network, which one goes on first depends on the network. The result of your program can depend on that, and nothing warns you.
- **Faults.** The compiler does not stop you from dividing by something that could be zero. It looks for an input that does it, and it lists what it could not rule out. That is less than a proof.
- **Memory.** A program can use too much. No type says how much a function needs.
- **Time.** *It finishes* does not mean *it finishes today*. A function with a `→` can take a thousand years.
- **That it does what you meant.** A law can be wrong, and then the program is wrong with it, and proved to be.

## Not there yet

- Another target than 64-bit Linux on x86.
- Values that live on the stack and never touch the heap.
- Memory for a group of scripts that is given back all at once.
- Promises such as *this function allocates nothing*, checked by the compiler.
- A statement that something *will* happen. Claims only say what never does.

> [!WHY]
> Why put this in a book that is meant to win you over? Because a promise is only worth something if you know where it ends. If someone tells you that their system is completely safe, you learn nothing. If they show you the edge, you can decide on which side of it you want to build.

> [!TRY]
> Pick one thing from this list that matters for something you are working on. What could you do about it yourself: a law, a claim, a range, a limit?
