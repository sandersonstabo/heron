Someone has already solved half of your problem. This chapter is about using their half without being surprised by it later.

## A library is a git repository

```sh
heron add github.com/artisanstreet/aqua
```

That is all. There is no registry, no account and nothing to publish to. `use aqua` now works as if the module stood in your own folder.

| Command | What you get |
|---|---|
| `heron add github.com/you/colours` | the highest version, or the newest commit |
| `heron add github.com/you/colours@v1.2` | that version, branch or commit |
| `heron add github.com/you/colours as paint` | the library under a name of your own |
| `heron add ../colours` | a folder on your disk, read as it is now |

> [!WHY]
> A registry is one more party you have to trust, and one more thing that can be down. Your code already lives in a repository with a history, tags and people who may write to it. A library needs nothing more.

## The lock

`heron add` writes a line in `heron.packages`, next to `main.heron`:

```text
use colours github.com/you/colours v1.0.0 b0820b777eb43cfd38a38a13cf5dda248d122342 bb2ac7573238c99f31274ddadf2fcf5d58a30fddf69d950b480d2b758576d018
```

The name, the address, the version, the exact commit, and a hash of the files. Commit this file. Everyone who builds your program then gets the same bytes. If someone moves the tag `v1.0.0` to other code, the hash does not fit, and Heron uses nothing and says so.

There is only this one file. In many languages there are two, one for what you want and one for what you got, and they can disagree.

## What a library can do to you

`heron add` prints the commit, the size, the modules, and whether the library holds native code. It never *runs* anything from it. There are no install scripts.

After that, the types do the work. Say you add a library that colours text:

```text
warm : Text → Text
```

There is no `needs` in this type, so `warm` cannot read your files or open a connection. You do not have to read its code to know that. If the next version wants the network, its type has to say so, and your program stops compiling where you use it.

> [!NOTE]
> The one exception is a library with native code. C can do whatever it likes, so `heron add` tells you, and the parts are pinned one by one. The chapter on [calling C](/book/calling-c/) says more.

## Moving to a new version

```sh
heron update
```

You do not only hear that there is a new version. You hear what changed for *you*. Of the names your program uses, Heron shows which are gone, and which have another type:

```text
  colours  v1.0.0 → v2.0.0
           gone    `red` of `colours`
           changed `mixed : ℤ × ℤ → ℤ`
           now     `mixed : ℤ × ℤ × ℤ → ℤ`
```

A program holds **one** version of each library. If two libraries ask for different ones, Heron takes the higher, as long as the first number is the same. Otherwise it tells you who asks for what, and which line settles it. It does not quietly put two versions in your program, because then a value from one would not fit the other.

## Without a network

What was fetched once builds without a connection. `heron vendor` goes further and puts every library in your project, so that a build needs nobody else's server, now or in ten years.

## Give one away

Write a module, put it in a repository, push. If you want versions, push a tag such as `v1.0.0`.

Before you do, look once at your first line. What stands after `gives` is what you promise to others. Everything you leave out, you can still change.

> [!TRY]
> Run `heron show std/text/text`. It lists every function with its type and nothing else. How far do you get with only that? It is the same view that others have of your library.
