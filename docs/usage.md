# Find what takes up disk space

[usage](../examples/usage/main.heron) shows the largest folders and files under a path. It reads directory entries and metadata. It never opens file contents or deletes anything.

## Build and run

Use Linux x86-64 with `openat2` (Linux 5.6 or later) and a Heron compiler built from this checkout. Run these commands from the repository root.

```sh
mkdir -p build
heron test examples/usage
heron build --features=x86-64 --profile=release examples/usage/main.heron build/usage
build/usage /usr
```

Without a path, `usage` starts in the current folder. Use `--` before a path that starts with a dash. A slash after a name marks a folder and `@` marks a symbolic link.

Read the first row for the total. Each bar shows a share of that total, even several levels down. **Files** counts everything except folders, including links. Each folder includes its own blocks and all its descendants, even the ones the tree leaves out. The largest entries come first, with ties in name order.

## Narrow the search

```sh
build/usage /usr --depth 1 --top 10
build/usage /usr --depth 1 --all
build/usage /usr --older-than 30d --json
```

By default you see two levels and up to five entries per folder. Use `--depth 0` for totals or `--all` instead of `--top` to show every entry down to the chosen depth. These choices limit the display. The walk still visits the whole tree.

Use `--older-than` to count only files last modified more than the given time ago. Give a whole number of hours (`6h`), days (`30d` or `30`) or weeks (`2w`). This leaves out the space used by directories themselves and hides branches with no matching files. The folder count still includes the folders visited.

**Rebuildable** estimates how much of the total lies in folders named `node_modules`, `target`, `.cache`, `build`, `dist` and [other common output folders](../examples/usage/summary.heron). A `build` inside `target` counts only towards `target`. Check what you keep there. A name alone cannot tell you whether you can recover the files.

## Check the numbers

Sizes use allocated blocks of 512 bytes, as in `du -x`. A sparse file can take much less space than its length. Hard links to the same file count once, under the first name encountered. To include entries on other devices, add `--cross-file-systems`.

You can start through a symbolic link. For example, `usage link/project` follows `link`. If `/bin` is a link, `usage /bin` counts the link itself and `usage /bin/` measures the folder it points to. A broken link or a loop in the starting path gives an error naming that path.

Once the starting folder is open, the walk stays anchored there. Links below it count only their own blocks, even if they point to folders. If a link replaces a queued folder, the walk skips it and reports a warning. The root and warnings keep the path you typed.

Folders are read in parallel in batches of up to 32. The result is a live view. If a folder is unreadable or an entry disappears, check the warnings at the end on standard error. The rest of the report is still useful. If the starting path cannot be inspected, the command exits with an error.

The tree fits the terminal. Set `NO_COLOR` to turn off colour. A pipe gets plain text with full names. Backslashes are doubled, controls are escaped and a name with invalid UTF-8 shows its non-ASCII bytes as `\xHH`.

Use `--json` for one object with `tree`, `rebuildable` and `warnings`. Each node has a `name`, a `kind`, a `total` with exact `bytes`, `files` and `folders`, and a list of `children`. The root folder counts towards `folders`. Each warning has a `path` and a `problem`.
