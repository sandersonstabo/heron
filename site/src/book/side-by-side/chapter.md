A program often has to wait for several things: a file, a visitor, a clock. This chapter shows how to do things at the same time, and how to stop them again.

## Start and wait

```heron run two
main : List Text → Task 𝟙 ✗ Text needs sleep, print
  _ ⇒
    total ← both () ▷ (✗ Fault why ✗ why)
    ← decimal total ⧺ " birds\n" @ print

both : 𝟙 → Task ℤ ✗ Fault needs sleep, print
  _ ⇒
    reeds ← start (counted "reeds" 60 12)
    water ← start (counted "water" 10 5)
    a     ← wait reeds
    b     ← wait water
    ! a + b

counted : Text × ℤ × ℤ → Task ℤ needs sleep, print
  place, time, birds ⇒
    ← time @ sleep
    ← place ⧺ " counted\n" @ print
    ! birds
```

`start` takes a task and lets it run beside the script. It gives a `Running`, which you can `wait` for. The water was counted first, although the reeds were started first. Together they took as long as the slower one.

`wait` can fail with a `Fault`. If the started task divides by zero, its owner hears about it here, and can go on.

## Taking turns

Tasks do not really run at the same moment. They take turns, and a turn ends at a `←`. What stands between two arrows is never interrupted.

> [!WHY]
> In many languages two threads can touch the same variable in the middle of each other's work, and the result depends on luck. Heron has no variables to touch, and no "middle" either. There is nothing to lock.

Calculations that need a lot of power can use every core with `map∥`. That is a different thing, and has [a chapter of its own](/book/arrays-and-cores/).

## Giving up

`ended_within` waits for at most so many milliseconds, and says whether the task has ended. `stop` ends it:

```heron run patience
main : List Text → Task 𝟙 ✗ Text needs sleep, print
  _ ⇒
    quick ← within 200 (reply 10) ▷ (✗ Fault why ✗ why)
    slow  ← within 50 (reply 5000) ▷ (✗ Fault why ✗ why)
    ← told quick ⧺ told slow @ print

reply : ℤ → Task ℤ needs sleep
  time ⇒
    ← time @ sleep
    ! 42

within : ∀ A. ℤ × (Task A) → Task (Maybe A) ✗ Fault
  limit, work ⇒
    running ← start work
    done    ← ended_within running limit
    ⇒ done ▷ (True ↦ finished running; False ↦ given_up running)

finished : ∀ A. Running A → Task (Maybe A) ✗ Fault
  running ⇒
    result ← wait running
    ! Some result

given_up : ∀ A. Running A → Task (Maybe A)
  running ⇒
    ← stop running
    ! None

told : Maybe ℤ → Text
  Some n ↦ "answered " ⧺ decimal n ⧺ "\n"
  None   ↦ "gave up\n"
```

`within` works for any task. `∀ A.` says that the result may have any type, which [a later chapter](/book/any-type/) explains.

## Everything has an owner

A started task belongs to the script that started it. When that script ends, whatever it started is stopped, and the files and connections it held are closed. Nothing is left running by accident, and you never write code to clean up.

If a last step matters, such as writing a final line, let the task end by itself and `wait` for it. A task that is stopped does not get to finish its steps.

> [!TRY]
> Write `first_of`, which starts two tasks, and gives the result of the one that ends first. What should happen to the other?
