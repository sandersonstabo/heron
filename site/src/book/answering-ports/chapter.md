If a port is a question, then you can be the one who answers it. That single idea replaces mocks, dependency injection and a good deal of configuration.

## Given

`given` answers a port while a task runs:

```heron run weather
port temperature : Text → ℤ

main : List Text → Task 𝟙 needs print
  _ ⇒
    cold ← advice "Røros" given temperature = (_ ↦ answer (-12))
    mild ← advice "Bergen" given temperature = (_ ↦ answer 11)
    ← cold ⧺ "\n" ⧺ mild ⧺ "\n" @ print

advice : Text → Task Text needs temperature
  town ⇒
    degrees ← town @ temperature
    ! town ⧺ ": " ⧺ (degrees < 0 ▷ (True ↦ "wear wool"; False ↦ "bring a raincoat"))
```

The answer is itself a script. `answer 11` is the simplest one: it does nothing and gives 11.

Now look at the type of `main`. It needs `print` and nothing else. `temperature` is gone, because it was answered. The compiler guarantees that no real thermometer is asked.

## Testing without the world

Ports of the library can be answered in the same way. This saves a file without a disk:

```heron run no_disk
main : List Text → Task 𝟙 needs print
  _ ⇒
    result ← backed_up "notes" given read = stored given write = (_, _ ↦ answer ())
    ← result ⧺ "\n" @ print

stored : Text → Task Text ✗ FileError
  "notes" ⇒ ! "stand still"
  name    ⇒ ✗ NoFile name

backed_up : Text → Task Text needs read, write
  name ⇒ ⇒ copied name ▷ (() ↦ "saved " ⧺ name; ✗ e ↦ explained e)

copied : Text → Task 𝟙 ✗ FileError needs read, write
  name ⇒
    t ← name @ read
    ← (name ⧺ ".bak", t) @ write
```

You can answer with a full disk, a missing file or a slow server, all of which are hard to arrange for real.

`heron test` does this by itself. It runs every script that a file gives, with made-up answers from all its ports, failures included, and reports the ones that stop your program.

> [!WHY]
> The usual way to test such code is to wrap the file system in an object, pass it through ten functions, and write a fake one. Here nothing has to be prepared. `backed_up` was written without a thought for testing.

## Changing the answer on the way

Inside an answer, the old answer still applies. So you can stand in between and pass the question on:

```heron run prefixed
main : List Text → Task 𝟙 needs print
  _ ⇒
    ← work () given print = labelled
    ← "done\n" @ print

labelled : Text → Task 𝟙 needs print
  t ⇒ ← "[work] " ⧺ t @ print

work : 𝟙 → Task 𝟙 needs print
  _ ⇒
    ← "looking for fish\n" @ print
    ← "found one\n" @ print
```

`work` knows nothing about labels. The same works for logging, counting, caching, or refusing to write outside a folder.

## Choosing how your program is wired

This is also how a web server gets its pages. `http.serve` asks the port `http.respond` what to answer to each request, and you give it your function:

```heron
http.serve "127.0.0.1" 8080 given http.respond = route
```

There is nothing to register and no object to inherit from. A library asks, and you answer.

> [!TRY]
> Give `no_disk` a `write` that always fails with `NoAccess`. What does `backed_up` say? Did you have to change it?
