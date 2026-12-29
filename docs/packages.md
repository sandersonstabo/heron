# Add a library

Run `heron add` beside your program's `main.heron` or in a folder below it. `add` and `remove` look for the same root as `build` and print the path of the project file they edit. For example, start with the [notes example](../packages/sqlite/example) and run these commands in that directory.

```sh
heron add sqlite
heron check
heron build
./main notes.db "buy milk"
```

Add takes a library name, an archive URL or an archive path. Use the modules with ordinary `use` lines. The compiler reads them from a shared cache. You can still choose a file and output path with `heron build main.heron notes`.

| Command | Some modules you can use | Dependencies |
| --- | --- | --- |
| [`heron add sqlite`](native.md#sqlite-on-a-real-file) | `sqlite` | — |
| [`heron add wayland`](graphics.md) | `window`, `events`, `picture` | — |
| [`heron add vulkan`](graphics.md#draw-with-vulkan) | `drawing`, `screen`, `scene`, `shader` | wayland |
| [`heron add fonts`](fonts.md) | `fonts`, `outlines`, `raster` | — |
| [`heron add paint`](graphics.md#rounded-rectangles-gradients-and-soft-shadows) | `paint`, `lettering`, `paragraph`, `cursor` | fonts, vulkan |

These packages come from the public GitHub repository and need no account. GitHub limits anonymous requests. If it refuses one, or the source is a private repository, give the compiler a token with read access in `GH_TOKEN` or `GITHUB_TOKEN`. With an authenticated GitHub CLI, you can set it for one command.

```sh
GH_TOKEN="$(gh auth token --hostname github.com)" heron add paint
```

Heron sends this credential only to the repository's HTTPS Git blob endpoint. It drops the authorization header on redirects. The project file and cache contain no credentials. Keep tokens out of source addresses. URLs with a user name, query or fragment are refused.

## Commit heron.packages

Each line gives a direct dependency, the SHA-256 of its **archive bytes** and its source. This is the entire lock for the notes example.

```text
use sqlite 0bc80a9e5ead9b18fc7b2b736d242faecd15244d20f862976ad45d03fba11fc2 https://api.github.com/repos/sandersonstabo/heron/git/blobs/cfc503a30fa20b3e48bafc3b4a8afaa886e74a67
```

You can edit the file yourself. Each archive pins its own direct dependencies in the same format. Changing a dependency changes its parent's archive hash. A build checks that every path to a package agrees on its digest. If two digests disagree, Heron names the packages that require them. Two providers of the same module also conflict, including a copy in your own project.

Use `heron remove sqlite` to drop a direct pin. Removing the last one removes the project file. Other projects keep their cached copies. A library needed through another pin stays available. For an upgrade, remove the old pin and add the new release, or replace the reviewed digest and source together.

## Other libraries

```sh
heron add ../releases/colours.tar.gz
heron add https://example.org/releases/shapes-1.tgz
```

Use stable versioned URLs. For a new source, add computes the SHA-256 and pins the first archive it accepts. If you have the publisher's digest, append `#sha256=` and its 64 lower-case hex digits to the argument. This suffix stays local. Heron checks the digest **before** unpacking. Use HTTPS or a trusted digest when getting packages over a network. A hash identifies the bytes. Review the publisher and code before using a library, especially one with native objects.

Pass a local path from your working directory. Heron saves it relative to the project file. A dependency inside an archive is relative to the containing archive's URL or location on disk. A checkout on another computer needs access to the same sources on its first build. Use a shared URL or check the local archive into the project if it has to travel with the sources.

## Cache and offline builds

`check`, `build`, `run` and the other compiler modes read the project file and fetch anything missing. A warm build works offline. Each verified tree lives at `$XDG_CACHE_HOME/heron/packages/DIGEST/files/`, with `$HOME/.cache` as the fallback cache home. A separate index records which modules the tree supplies. Heron trusts this user-owned cache, so leave files there unchanged. Delete the digest directory to fetch a fresh copy. `HERON_CACHE` still controls the compiler's incremental cache separately.

Adds of the same URL reuse the verified download across projects. A fresh install builds a tree in a new directory and renames it into place only after all writes succeed. The project file is replaced last. Installing a package never runs an install script, a compiler from the package or a build command.

## Publish an archive

Put modules and their embedded files in `src/`, using the same paths they use in their imports. Put `heron.packages` beside that folder. Start the file with a name, for example `package colours`, followed by any dependency pins. A library with one top-level module can omit the name and take it from the module. An archive may also place its modules at the root. A single outer folder is allowed, including the version folder and global commit metadata from `git archive --prefix=colours-1.0/ HEAD`. The application owns `main.heron`.

Only importable `.heron` modules claim shared names. A quoted file such as `use "README.md" as readme` or `use wgsl "paint.wgsl" as shader` belongs to the library that reads it. Its path starts at that library's `src/` (or the archive root for a library without `src/`). If the file is missing there, the build fails even if the application or another library has it.

For example, run this in a folder containing `src/colours.heron` and `heron.packages` to make a repeatable archive with GNU tar and gzip.

```sh
LC_ALL=C tar --sort=name --format=ustar --mtime=@0 --owner=0 --group=0 --numeric-owner \
  --mode='u=rwX,go=rX' -cf - . | gzip -n -9 > ../colours.tar.gz
```

Use tar or a single gzip member containing tar. Heron reads both with the standard library. Use only regular files and directories with relative paths. Global pax records may carry metadata such as a comment. They may not override `path`, `linkpath` or `size`. Links, devices, duplicate entries, parent steps and inconsistent sizes are refused. No external unpacker is needed.

For a [native library](native.md), include the frozen objects, their manifests and licences. Put the existing `heron.native` beside `src/` for bindings shared by the whole package, or use `drawing.native` for bindings needed only when importing `drawing.heron`. The installer verifies inner manifest and object hashes too. The compiler combines matching runtimes once. A program can use only one native target, so a static musl binding and a glibc binding need separate executables.

## Update the built-in catalog

The `native-packages` branch holds the archives. The [catalog](../src/tool/packages/releases) is generated from those archives. Each block starts with a dependency line you can copy into another library's `heron.packages`, followed by the files shipped under `src/` and their SHA-256 digests. The compiler uses those names to suggest the right `heron add` command for a missing module.

1. Check out `origin/native-packages` in a separate worktree. Set `HERON_RELEASES` to its absolute path. Start from the pinned archive for each library you are changing. Unpack it into a fresh staging folder. Copy the changed modules and resources from `packages/NAME/src` and review additions and removals. Leave example programs out. For native changes, rebuild and review the affected objects and manifests first.
2. Repack the folder as `$HERON_RELEASES/NAME.tar.gz` with the deterministic tar and gzip command above. Update each dependent's `heron.packages` with the new archive SHA-256 and Git blob ID (`git hash-object` on the same bytes). Repack dependents too. Wayland feeds Vulkan, and Vulkan and fonts feed paint.
3. In the compiler checkout, regenerate the catalog and run the package tests. The release tool checks the archives, native objects and dependency pins. It takes all five archives together.

```sh
export HERON_RELEASES
build/heron run --profile=release src/tool/packages/release.heron "$HERON_RELEASES"/*.tar.gz \
  > build/releases && mv build/releases src/tool/packages/releases
pnpm build
npx vp test run --project tests tests/tool/packages
```

4. Review the diff, commit and push the changed archives on `native-packages` before publishing the matching sources and catalog on the compiler branch. Keep old blobs reachable so existing locks continue to work.

The ordinary suite always compares the shipped files with the checkout. It also reproduces the catalog from local Git blobs when available. Supplying `HERON_RELEASES` makes the archive check mandatory and uses that folder instead. Neither check downloads anything. Locally reviewed `heron.native` and the freeze tools still work independently of installed packages.
