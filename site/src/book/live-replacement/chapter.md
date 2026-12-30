`heron dev` changes a program while it runs. You save a file, and the server that is running does something else from now on, with its state still there. That sounds dangerous. This chapter shows why it is not.

## What happens when you save

```sh
heron dev main.heron
```

1. The new version is checked, all of it. If something is wrong, you see the message, and the old version goes on as if nothing had happened.
2. The program reaches the end of a turn, a `←`. No function is half done at such a moment.
3. All definitions change at once. No turn ever sees two versions.

A half-finished thought in your editor therefore never reaches the running program.

## The dangerous case

You change a function so that it takes something else. Somewhere there is still old code, waiting, that holds a value of the old kind. When it goes on, it will hand it over. This is what makes changing a running program so risky in most languages.

Heron looks at the **shape** of each function: its type, with everything that its data types say written out.

| The shape is | Then |
|---|---|
| the same | it is replaced, and everyone gets the new one from the next call on |
| different | it is *not* replaced. It is a new function that happens to have the same name |

Old code goes on calling the old function with old values. New code calls the new one. A value of the old kind can only ever reach old code. The mixture is safe, because the two never meet.

> [!WHY]
> The type is what makes this possible. In a language without types, you find out that an old value met a new function when it goes wrong. Here the question "does it still fit?" is the same as "is the type still the same?", and the compiler can answer that.

## State

A running machine keeps its state and gets new rules. You can correct how a counter counts, and it goes on from 41.

But if the *states* look different now, there is no right way to go on. What would `Go 41` be, if there is no `Go` any more? Then the program starts again, and tells you that it did, and why. It does the same when you change `main`, since that has already been called and will not be again.

## Where the edges are

- A script that is waiting finishes the rule it is in with the old steps. It gets the new ones the next time it calls itself. So a loop such as a server picks up changes with the next request.
- A constant is worked out anew each time it is used, since it can change.

`heron dev` is for writing programs. For a real server, build a release. It has no table that could be changed, and it is faster.

> [!NOTE]
> That replacing functions of the same shape keeps a running program well typed is an argument, and a convincing one, but not a proof. It stands in the list in the next chapter.

> [!TRY]
> Start the web service from [the project](/book/web-service/) with `heron dev`. Report a bird. Now change the text of the page, then the number of birds that are kept, then the fields of `Sighting`. Say before each one whether the birds will still be there.
