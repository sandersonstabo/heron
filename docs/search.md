# Find text in files

[search](../examples/search/main.heron) looks for a pattern one line at a
time. Give it files or folders. With no paths it starts here.

## Build and run

Use Linux x86-64 with `openat2` (Linux 5.6 or later) and a compiler built
from this checkout. Run these commands from the repository root.

```sh
mkdir -p build
heron test examples/search
heron build --features=x86-64 --profile=release examples/search/main.heron build/search
build/search -iw 'task' examples/search
build/search -C 2 '^(law|test) ' examples/search
```

In a terminal, each file has a heading. A colon marks a matching line and
a dash marks its neighbours. `-C 2` includes two lines on either side.
Overlapping groups share their lines. Long lines are clipped to the terminal
width. Set `NO_COLOR` to turn off colour.

In a pipe, expect `path:line:text` and `path-line-text` for context, without
colour or clipping. Line numbers start at one. A line with just `--` marks
a gap between groups of context lines.

## Choose what to search

```sh
build/search -F 'o.mode' examples/search
build/search -g '*.heron' -g '!display.heron' -c 'True|False' examples/search
build/search -l -- '--json' examples
build/search --json -C1 'law ' examples/search
```

- Use [Heron regular expressions](std.md#searching-text) or `-F` for literal
  text. Use `--` before a pattern that starts with a dash. Patterns cannot
  span lines. `-i` ignores case and `-w` requires whole words.
- `-c` counts matching lines once each. `-l` lists matching files once each.
  Only files with matches appear. If you use both, the last one wins.
- `-g` selects names by glob. A glob with a slash matches the path,
  including any starting folder you named. Use `**/src/*.c` to match at
  any depth. Quote globs so the shell leaves them alone. Prefix a glob
  with `!` to exclude. The last matching glob wins.
- By default the walk skips hidden names and reads `.gitignore` starting in
  each search root, even outside a Git repository. A leading slash anchors
  a rule to its folder, a trailing slash selects folders and `!` brings a
  name back. Later rules and rules in deeper folders take precedence.
  A matching command-line glob overrides those rules. The walk never sees
  children of a skipped folder. It skips symbolic links below the start.
  You can name a file explicitly to search it regardless of these filters.
- A zero byte anywhere makes the whole file binary. Search reads blocks
  and keeps unfinished lines and selected output for one file until it
  knows the file is text. For many matches use `-c` or `-l` to save space.

## Read results in another program

`--json` writes one object per matching file. Each has a `path`, a `count`
of matching lines and a `lines` array. Each line has a `number`, a Boolean
`match` and its `text`. With `-c` the array is omitted. With `-l` only the
path remains.

Paths and lines are strings if valid UTF-8. Otherwise the field is an
object with a `base64` string holding the original bytes. Pipe output also
keeps the bytes. Regular expressions see malformed UTF-8 as replacement
characters, so a dot can match one. File contents are never transcoded
from UTF-16.

If writing standard output fails, search stops and returns 2.
The exit status is 0 for a match, 1 for no matches and 2 for an error.
Search reports unreadable paths on standard error and continues. An error
takes precedence even if another file matches.
