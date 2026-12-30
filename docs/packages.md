# Libraries

A library is a git repository. Add one by its address.

```sh
heron add github.com/artisanstreet/aqua
```

Then import its modules, as in `use aqua`. There is no registry, no account and nothing to publish to.

## Make your own library

Write a module.

```heron
gives warm

warm : Text → Text
  t ↦ "\u{1b}[33m" ⧺ t ⧺ "\u{1b}[0m"
```

Save it as `colours.heron` in a folder `colours`, commit and push. Everyone can now run `heron add github.com/you/colours`. To give out a version, push a tag such as `v1.0.0`.

The library is called after its repository. A `heron.packages` with the line `package colours` gives it another name. Modules can also stand in `src/`, with tests, examples and pictures outside it. Only `src/` is fetched then, together with `heron.packages` and the files of [native code](native.md).

## Add

| Command | What you get |
| --- | --- |
| `heron add github.com/you/colours` | the highest version, or the newest commit when there are no version tags |
| `heron add github.com/you/colours@v1.2` | that version, branch or commit |
| `heron add github.com/you/kit pen` | one of several libraries in a repository |
| `heron add github.com/you/colours as paint` | the library under a name of your own |
| `heron add ../colours` | a folder on disk, read as it is now at every build and by `heron dev` |

Every host that speaks git over HTTPS works. `heron add` prints the commit, the size, the modules, the libraries it uses and whether it holds native code. It never runs anything from a library.

`use palette` finds the module in whichever library gives it. When two do, write `use colours/palette`. In messages, `colours//palette.heron` is a file of the library `colours`.

When a build misses one of Heron's own libraries, it shows the line that adds it. They are `fonts`, `paint`, `sqlite`, `vulkan` and `wayland`.

```sh
heron add github.com/sandersonstabo/heron sqlite
```

## The lock

`heron.packages` stands beside `main.heron`. Commit it. Each line names a library, its address, its version, the commit and a hash of its files, so every computer builds the same program.

```text
use colours github.com/you/colours v1.0.0 b0820b777eb43cfd38a38a13cf5dda248d122342 bb2ac7573238c99f31274ddadf2fcf5d58a30fddf69d950b480d2b758576d018
use drafts ../drafts
```

`heron remove colours` takes a line out. `heron update` moves every library to its newest version, and `heron update colours` only that one and others from the same repository. Of the modules that your program uses, it shows which names are gone or have another type.

```text
  colours  v1.0.0 → v2.0.0
           gone    `red` of `colours`
           changed `mixed : ℤ × ℤ → ℤ`
           now     `mixed : ℤ × ℤ × ℤ → ℤ`
```

A program holds one version of each library. Your own line decides which. Without one, Heron takes the highest version that its users ask for, as long as the first number is the same. Otherwise it names who asks for what and gives the line that settles it.

## Several libraries in one repository

Give each its own folder with a `heron.packages`. One can use its neighbour by folder.

```text
package pen
use ink ../ink
```

In a checkout that is the folder on disk. For someone who adds `pen` from the repository it is `ink` at the same commit, so the two always fit. A folder outside the repository works only on your own computer, and `heron add` says so to others.

## Keep copies

`heron vendor` puts every library in the folder `libraries` of your project. Commit it, and builds need no network and no server. `heron vendor --remove` undoes it.

If a repository moves, one line in `heron.packages` sends all its users to the new address, also those inside other libraries. The hash stays the same.

```text
moved github.com/you/colours codeberg.org/you/colours
```

## Private repositories

Put a name and a token for the host in `~/.netrc`. For github.com `GH_TOKEN` or `GITHUB_TOKEN` also works. Heron sends them only to that host, not along a redirect to another one, and never writes them to a file or a message.

## When something is in the way

- **No network.** What was fetched once builds without it. Otherwise the message names the library that is missing.
- **The hash differs.** Nothing is used. The message shows both hashes.
- **A tag now names another commit.** `heron update` says so and keeps your files.
- **The pinned commit is gone**, because a branch was rewritten. Computers that have it keep building. Others can use `heron update`, or a copy from `heron vendor`.
- **An interrupted download** leaves nothing behind that a build could use, and two commands at once do not disturb each other. Run the command again.
- **A very large repository.** Heron asks only for the files of the library. It stops at 128 MB for one file or 512 MB together.
- **A library needs a newer Heron.** An error inside a library names the library and says that this may be the reason.
- **Links, submodules and paths that leave the folder** are refused.
- **Lines from the old archives** still build. `heron update` turns those of Heron's own libraries into the new form.

Fetched libraries are kept in `heron/packages` in your cache folder, which is `$XDG_CACHE_HOME` or `~/.cache`. You can delete it at any time.
