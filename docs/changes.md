# Changes

## Unreleased

- Release builds do less work for the same program. Calling the same function
  twice with the same input runs it once, and a call whose answer nobody reads
  is left out with its loop. A `fold` over a `map` makes no list in between
  when the mapped function calls others that cannot fail. A loop that carries a
  record around keeps its fields apart, and a record of plain values is built
  again in the same place. Work that is the same in every round of a loop is
  done once before it. Asking for the length of a list in each round, or
  adding an item at its end, no longer makes the loop slow on long lists.
- A release build stops again with `DIVISION_BY_ZERO` when a fast loop divides
  by zero and never uses the answer. It used to go on.
- Heron runs on Windows x86-64 and on Macs with an Apple chip, with its whole
  standard library, `heron dev` and the language server.
  [Install it](install.md) with one line in a terminal or
  [in PowerShell](install.md#windows).
- `heron build --target=windows-x86-64` makes a Windows program,
  `--target=mac-arm64` a signed Mac one and `--target=linux-x86-64` a Linux
  one, from any of the three. The same source
  gives the same bytes on every machine that builds it, whichever folder the
  project lies in. Without a target, a build is for the machine it runs on
  and uses everything its CPU can do.
- Heron files may end their lines the way Windows does. The program is the
  same to the last byte, and `heron fmt` and `heron fix` keep the endings a
  file has.
- C libraries work on all three systems too. Programs with `sqlite` or
  `fonts` build for Windows and Macs from any machine, again with the same
  bytes. A package lists objects for [each system it
  supports](native.md#c-on-every-system), and a build for another says which
  package has none.
- `real_path` in `std/system/file` follows every link in a path and gives the
  absolute path of what is really there. `working_folder` gives the folder
  that relative paths start from.
- A server can hand its port and its lock to a newer version of itself.
  `HandedListener` and `HandedFile` give a child process something already
  open, and `take_listener` and `take_output` receive it. This works on Linux
  and Macs.
- `unsent` in `std/quic/connection` tells how many bytes of a stream still
  wait to be sent.
- `connect_unix` also opens the named pipes of Windows, such as
  `\\.\pipe\name`, and `peer_owner` in `std/system/unix` tells whether the
  system, this account or someone else runs the other end.
- A script that waits to read from a connection is no longer woken, as if its
  time were up, when another script may write to the same connection again.
- `interfaces` in `std/system/interfaces` lists the addresses of this computer,
  each with the name of its network interface.
- `outlives = True` in a `Command` lets a child go on after the script or
  program that started it has ended.
- `stay_in_memory` in `std/system/process` keeps a program's own code in memory on
  Linux when the system drops cached files.
- `http.ask_stream` gives an answer as soon as its head arrives and then its
  body piece by piece, for event streams and downloads too large to hold.
- `open_shared_with` in the SQLite package gives a shared connection settings
  that also hold after it had to open the file again.
- The SQLite reader checks nearly every statement SQLite has: `WITH RECURSIVE`,
  unions, subqueries, windows, `CASE`, `CAST`, JSON functions, upserts,
  `UPDATE … FROM`, full-text search and views. A column is no longer a `Maybe`
  after `is not null` in `where`, and the last value of `coalesce`
  has to be there, so the result always is.
- `next_piece` in `std/compress/gzip` and `std/compress/deflate` gives content
  about a megabyte at a time, and `take` in `std/format/tar` reads an archive
  that arrives in parts. A large `.tar.gz` unpacks without being held whole.
- `free_space` in `std/system/file` tells how many bytes the disk of a folder
  has left, on all three systems.
- `clone_file` in `std/system/file` makes a file that shares its bytes with
  another until either changes, on disks that can. It gives `False` and makes
  nothing where the disk can't.
- `encode_with` in `std/format/webp` writes lossy pictures for a quality from
  0 to 100. Photos take about as many bytes as with Google's encoder at the
  same quality.
- `std/format/scaling` gives pictures another size and turns them, and
  `std/format/orientation` reads how a camera held them.
- `map∥` gets help after 0.1 ms even when the first item is still running.
  Before, one slow item had to end first, so a list of two slow items was no
  faster than `map`. Now it takes half the time.
- `map∥` inside `map∥` uses the cores that are free. Before, only the
  outermost one was shared. Two groups of 32 items take about an eighth of the
  time on 16 cores. A call inside another one asks for help after 0.5 ms.
- Items behind a fault are no longer started in `map∥`. A debug build cuts a
  message about a fault through very many cores after 4,000 bytes.
- Fixed a wrong result in release builds. A loop that rebuilds a record with
  one field moved to another place, such as `r {a = r.b, b = r.a * r.a}`,
  could free a big number, text or list that it still needed. The program
  then printed a wrong answer or stopped with `COMPILER_WRONG`. Heron 0.3.0
  has this mistake, debug builds never had it.
- `heron lint` finds dead code across the whole program: functions and types
  nothing reaches from `main`, groups that only use each other, files nobody
  uses, and names in `gives` that no other file needs. `heron fix` takes such
  names out of `gives` and leaves removing code to you. Public modules of a
  library always count as used.
- `heron lint --dead` looks only for that and takes well under a second on
  Heron's own 187,000 lines. Add `--deep` to also see code that only laws and
  tests need.
- `heron fix` joins two imports of one module under the right path.
- `std/system/process` can start a child in a process group of its own or in
  that of another child, and `signal_group` signals the whole group. A
  `Command` also takes a `niceness` and files the child writes itself before
  the program starts, such as `cgroup.procs`.
- A `Mailbox` carries values between running scripts. `post` never waits, and
  `letters` waits for the first one and gives all that have arrived.
- `first_ended` waits for whichever of several started scripts ends first, so
  one loop can react to input, a deadline and a child without polling.
- A script step without its sign now says which one it needs and shows the
  line with it, where it used to say only that it expected `=`. `heron fix`
  turns `x <- task` into `x ← task`.
- `heron build` and `heron check` are fast after a small edit again in
  programs whose `main.heron` holds laws or whose modules embed files.
  Every edit used to start from scratch there. For Heron's own compiler a
  debug build after an edit went from 1.8 to about 0.4 seconds, a check from
  0.85 to 0.1. Edited laws and a changed list of imported names no longer
  start from scratch either.
- Loops look once whether their whole numbers are small and then only watch
  for overflow, where they used to look at every number at every step. Numbers
  the compiler can bound, such as a counter that runs towards a limit, are not
  watched at all. Counting loops run about 2.4 times as fast, loops that read
  an array of `ℤ` 2.2 times and loops that change a record 1.9 times.
- Division, remainders and `and`, `or` and `xor` in loops work on those plain
  numbers too, and a loop keeps its values away from the register that
  division needs. Loops that divide take up to 11% fewer cycles.
- A choice between two short calculations in a loop no longer jumps, so it
  costs the same whether the outcome is easy to predict or not.
- A function that calls itself twice or more, as walks over trees do, looks
  for its simplest case before the call. More than half of such calls ended
  there at once, and those calls are now gone. `fib` takes about 20% fewer
  cycles.
- Loops inside a function borrow the values they only read, as functions did
  already, so they no longer count who holds each value at every step.
  Compiling Heron itself takes 21% fewer instructions.
- Release builds give a function over any `(K =)` its own copy for whole
  numbers and for text, where comparing takes a few instructions. Lookups in
  a `Map` take 27% fewer cycles that way, and maps with number keys 19%.
  Nothing has to be written for it, and a program only holds the copies it
  calls.
- Reading a record, a list or a text from an array only looks at it, without
  counting who holds it. Loops over such arrays take about 28% fewer cycles.
- `count_ones`, `trailing_zeros`, `leading_zeros`, `bytes_turned_around`,
  `spread` and `gathered` from `std/data/bits` take one instruction each in
  release builds when the processor has it. Counting is about 8 times as fast
  and `spread` and `gathered` hundreds of times.
- `decimal` works out eight digits at a time and puts them straight into the
  text. Turning a number into text takes about 35% fewer cycles.
- The code that leaves a loop now stands behind the loop instead of inside it,
  and values that were masked or turned into another form twice are handled
  once. Sorting numbers and texts takes 6 to 8% fewer cycles.
- Adding up to 16 bytes to a text copies them on the spot. Building a text
  from short pieces takes about 18% fewer cycles and `join` 16%.
- Programs that use more than half a megabyte take memory from the system in
  steps of up to 2 MB, and in single large pages as long as the system hands
  those out quickly. Joining, splitting and sorting large inputs takes 5 to
  60% less time, and small programs start as fast as before.
- A function sets up room on the stack only on the paths that need it. A path
  that answers at once, such as the end of a list or a leaf, no longer does.
- Functions start at multiples of 16 bytes. Where a function landed could make
  the same instructions take 50% longer.
- Loops over arrays look at the array once instead of at every step. This now
  also holds for arrays of `F64`, 64-bit words and secrets, and for loops
  inside loops. A loop that changes every number of an `F64` array runs about
  twice as fast.
- `F64` numbers stay in the processor's float registers for a whole loop, and
  constants are loaded before it. Loops over `F64` run two to nine times as
  fast as before.
- Loops that work through `F64` arrays item by item handle eight numbers per
  instruction with AVX-512 and four with AVX2. The rest at the end goes
  through a mask instead of one by one. Results stay the same to the last
  bit. Matrix multiplication runs about 12 times as fast as before.
- Arithmetic and comparisons on whole numbers keep the code for big numbers
  out of the way of small ones, where it used to sit in the middle of every
  loop. Programs that mostly count and call take 20 to 30% fewer cycles.
- Loops that step through plain `ℤ` counters look once whether the counters
  are small and then run on plain machine numbers, which also lets them use
  the array and vector improvements above. Before, only loops did whose
  counters had a limit the compiler could see. A matrix multiplication
  written that way takes about 18 times fewer cycles.
- A loop that walks a list or tree something else still holds no longer counts
  every cell up and down on the way. It holds on to the first cell and lets go
  of it at the end. Working through such a list takes about half as many
  instructions.
- `sorted` on lists and arrays of `ℤ` no longer compares. It sorts by digits
  and stops at the highest digit in use, or counts when the numbers lie close
  together. Sorting a million numbers takes about a fifth of the cycles.
- `sorted` on texts sorts by the first eight bytes and compares only texts
  that share them. It takes about 40% fewer instructions.
- `upper` and `lower` work on eight bytes at a time and give back the same
  text when nothing changes. They take about 15 times fewer instructions.
- `decimal` writes numbers of 10 to 18 digits into one buffer.
- `changed` on a `Map` walks down once instead of twice, and `put` no longer
  reads the parts of the map beside its way.
- A cell that is reused after a branch keeps the fields that stay the same
  instead of writing them again.
- Loops over arrays of whole numbers handle eight items per instruction with
  AVX-512 and four with AVX2: sums, products, remainders, comparisons, the
  largest or smallest item, searches, and loops that write what they work out
  into an array. That also holds for `folded`, `mapped`, `zip_with`,
  `any_item`, `every_item`, `place_of` and `reversed`. A group with a big
  number in it is left to the ordinary loop, so results never change. These
  loops run 5 to 80 times as fast as before, and a matrix multiplication over
  `Array ℤ` takes about 22 times fewer instructions.
- A function value such as `((s, x) ↦ s + x)` takes both parts directly. The
  pair is no longer built only to be taken apart.
- A function that ends in `∧`, `∨` or `⊃` goes on in the last part instead of
  waiting for its answer, so `x = y ∨ among xs y` runs as a loop.
- Copying and freeing an array passes over eight plain numbers at a time.
- Loops over arrays that mix numbers with `and`, `or`, `xor`, `∧`, `∨` or `⊕`
  work on several items at a time in release builds. A loop with `⊕` takes
  about an eighth of the cycles.
- Release builds give a function over any type its own copy for arrays of
  bytes, other small numbers, `F64` and `ℤ mod 2^64` as well, and use what an
  inline function returns to choose the copy. `mapped` over bytes takes about
  a twelfth of the cycles and over `F64` about a fortieth, and arrays made
  that way take up to eight times less memory. Nothing has to be written for
  it.
- `upper` and `lower` take about a sixth of the cycles on long texts in
  release builds.
- `map∥` gives every core its own part of the list, and a core that is done
  takes half of the longest part that is left. Cores no longer wait for each
  other to fetch the next item, so 200,000 very small pieces of work take 27%
  less time. Uneven work is shared as well as before.
- The compiler remembers the size of the items of an array through more steps,
  such as making it writable or shortening it, so writing small numbers into
  it takes one instruction. Picking numbers out of an array with `kept` takes
  43% fewer cycles.
- Loops that keep only some of the items, as `kept` does, work on eight items
  at a time on processors with AVX-512. Choosing from an array of bytes takes
  about an eighth of the cycles.
- Loops over arrays with numbers of four bytes also multiply, divide and take
  remainders eight items at a time. They check while reading whether the
  numbers are small enough for that and go on one by one when they are not.
- Steps that follow each other on a list or an array run as one loop, without
  the lists and arrays in between. This covers `map`, `keep`, `mapped`,
  `kept`, `reversed`, `zip_with`, `array_by`, `range` and `list_of`, followed
  by `fold`, `folded`, `any`, `every`, `any_item`, `every_item`, `count`, `#`
  or another such step. A result in between may have a name, by `where` or
  `▷`, if it is used once. A program that stops with an error stops with the
  same one: steps stay apart when the compiler cannot see that. Work stops as
  soon as the answer is known: `every` after `map` over 10,000 numbers takes
  up to 1,800 times fewer cycles, a `fold` over a `range` 25 times and
  counting after `keep` 10 times.
- A release build works out a name after `where` only in the branches that use
  it, when nothing in it can stop the program. A list or text that one call in
  a hundred needs now costs those calls and no others: 68 and 22 times fewer
  cycles in two small examples. A loop that builds such a value no longer runs
  first either.
  Calls whose result nobody uses are left out under the same condition.
- Only the first item of a list after `keep` or `map` is worked out when
  nothing else of the list is used, as in `keep xs is_good ▷ (x ∷ _ ↦ …)` or
  `first (keep xs is_good)`. The search stops at the first match: 20 times
  fewer cycles for one in the first few hundred of 10,000 numbers.
- Loops over arrays of floats that run eight at a time move fewer counters and
  read straight into the calculation. Multiplying matrices takes 19% fewer
  instructions.
- A script that runs alone goes straight on to its next step, where every step
  used to go through the queue of scripts first. Reading a file of 1.6 million
  lines with `line` takes about 40% less processor time, and printing 200,000
  short texts about a quarter less. Scripts still take turns in the same order.
- Functions that call themselves are faster in release builds. Once a number is
  known to be small, the calls inside pass it on without checking again, and
  small functions hold a few levels of themselves, so fewer real calls are
  left. Most recursive functions that count or add take 30 to 50% fewer cycles.
  Numbers of any size still work as before.
- Fast loops start with fewer steps: each counter is checked once. This counts
  for short loops inside other loops. Multiplying 8 by 8 matrices takes 15%
  fewer cycles.
- Small loops do up to four rounds before they jump back. Reading an array and
  adding numbers take about a third fewer cycles.
- Mistakes that are certain are errors while compiling (`ALWAYS_STOPS`):
  dividing by zero, an index that is never inside the array, as in
  `item_at xs (#xs)`, a negative size for `array`, and a number that is no
  `scalar`. Before, the program stopped when it got there. What only sometimes
  goes wrong is still checked while the program runs.
- Programs jump less: rare work, such as making the heap larger or decoding a
  letter outside ASCII, now sits behind the code that runs often. Programs that
  build trees take about 9% fewer cycles.
- Steps that add, subtract or multiply by a fixed number become one or two
  instructions, and `n mod 2 = 0` becomes one. Loops that do such sums take 4 to
  48% fewer cycles.

## 0.3.0

### Breaking changes since 0.2.0

Run `heron fix` on old imports and names. `heron check` shows the new
spelling at the old name. The following changes may need a decision.

- Use `read_json`, array `zip_with`, map and set `item` and `rank_of`, and
  `word_pieces` for Unicode word boundaries.
- In `std/data/bytes`, use `same_at` for `starts_at`, `little_bytes` for
  `low_bytes` and `big_bytes` for `high_bytes`. Both writers take a number
  and the exact byte count. In `std/format/scan`, match `find_bytes` with
  `Some at` or `None` instead of testing the `place_of` result against the
  input length. Use `quoted_bytes` to get quoted-printable bytes directly.
- Use `timed milliseconds work` and `growth sizes milliseconds prepare work`
  in `std/check/bench`.
- Counts, sizes, capacities and `absolute` now give ℕ. Check that the
  exponent of `power` and the argument of `square_root` are nonnegative
  before calling them. The root also gives ℕ.
- Send `response_bytes` and `std/http/h1`'s `request_bytes` directly. For
  `request_from`, feed bytes to `request_reader` in `std/http/h1`. Handle
  `BadUtf8` from `body_text`, `fetch` and `ask_for`. Use `body_bytes` for
  arbitrary data or `lossy_body_text` to replace invalid sequences.
- Match Redis `BlobFailure bytes` separately from textual failures.
- SQLite and PostgreSQL row decoders, parameter encoding, `required` and
  `converted` use `FieldError` from `std/database/field`. Match it directly
  or call `explain_field` for the message.
- Open files with the PDF, SQLite and Parquet readers. Use `document_limit`,
  `schema` and `row_groups` instead of inspecting parser state. Use
  `is_server` and `opened_count` on a QUIC connection. Build paint elements
  with `artwork`. The radio, stationery, almanac and fjord now live under
  the paint and Vulkan example folders.
- Use the public reader or connection instead of its `inner` modules.
  Import `Doctype` from `std/format/xml/document` and `Attributes` from
  `std/language/html/tokens`. Use `std/quic/header`, `std/quic/settings`,
  `std/tls/config` and `std/ssh/algorithms` for public transport types.
  Use WebP for VP8 and VP8L, the compressors for matching, and the text
  modules for Unicode properties.

Replace policy flags with these choices, in former `False`, `True` order.
Imports for shared choices come from `std/protocol/options`.

- Shared password policies for MySQL and PostgreSQL use `RefusePlain`,
  `AllowPlain`. TLS and QUIC `connect` share `WaitForHandshake`, `TryEarly`.
  HTTP/2 and HTTP/3 sends, HTTP/3 `heard` and QUIC `send` share
  `MoreComing`, `FinalPiece`.
- WebAuthn options use `Preferred`, `Required`. File `lock_file` takes
  `SharedLock`, `ExclusiveLock`, including in port implementations.
- HTTP `response_bytes` takes `KeepOpen`, `CloseAfter`. Cache calls take
  `PrivateCache`, `SharedCache`. `same_tag` uses `WeakMatch`, `StrongMatch`.
  HTTP/2 `open_streams` uses `Peer`, `Local`. WebSocket negotiation uses
  `NoCompression`, `NegotiateCompression`.
- Use `OneWay`, `TwoWay` for QUIC `open_stream` and `NoKeyReply`, `AskPeer`
  for TLS `renew_keys`. SSH requests take `NoReplyWanted`, `WantReply`,
  `turn_away` takes `Rejected`, `PartlyAccepted` and `answer_request` takes
  `RefuseRequest`, `AcceptRequest`.
- JPEG `encode_with` takes `FullChroma`, `HalfChroma`. SQLite file `records`
  takes `ByRowId`, `ByKey`. Huffman `table_of` takes `CompleteTable`,
  `AllowIncomplete`.

### What's new

- [search](search.md) finds text in files and folders. It reads nested
  `.gitignore` files and can show context, counts, paths or JSON.
- `std/data/bytes` adds `fold_matching_lines` and `count_matching_lines`.
  Literal searches check eight positions together. `required_text` in
  `std/text/regex` can rule out lines before matching.
- `std/text/regex` adds `literal`, `whole_words` and `ignoring_case`.
  Matching reuses a bounded cache. Use `matches_bytes` or `count_matches`
  on bytes and `cursor`, `feed` and `finished` across reads. Patterns above
  100,000 expanded steps now give `RegexWrong`.
- `decoded_at` in `std/data/bytes` reads one UTF-8 character and its byte
  length, replacing malformed input as `lossy_text` does.
- Declare short names, clusters and repeatable options with
  `declared_arguments` in `std/system/arguments`. In `search`, try `-iwC2`.
- `write_stdout` in `std/system/terminal` reports failed writes. A broken
  pipe or a full output file now makes `search` stop with status 2.
- `open_below` in `std/system/file` opens a regular file by its byte path
  under an open folder, refusing links and paths outside that folder.
- `heron test examples/usage --profile=release` now works. Put compiler
  options before or after the inputs to `test` and `build`. For `run` and
  `dev`, words after the file still go to the program.
- `checked_arguments` in `std/system/arguments` reports unknown and repeated
  options, missing values and values given to flags. `usage` uses it.
- `clip`, `pad_left` and `pad_right` in `std/text/graphemes` work in terminal
  cells. Compiler excerpts keep combining marks and joined emoji together.
- `std/data/largest` keeps the best entries as they arrive. Equal entries
  keep their original order.
- `std/system/file` can read raw byte names and allocated disk blocks with
  `disk_entry` and `disk_folders`. The [usage example](usage.md) shows which
  files and folders take the most space and estimates how much can be rebuilt.
- HTTP clients can share a bounded pool and set one deadline, a body limit
  and rules for redirects and destinations with `http.ask_with`. A redirect
  never goes from HTTPS to plain HTTP.
- HTTP servers can limit bodies by route and handle uploads in pieces.
- A full `http.start_server` listens briefly after answering 503, so a
  request that arrives late no longer resets the connection and hides it.
- PostgreSQL checks keep column types across row locks. Refreshing asks only
  for missing descriptions and needs no right to create a database.
- `heron upgrade` no longer fails with HTTP 403 on networks where many
  people share one address. It finds the newest version through the
  release page, as the installer does, not through GitHub's limited API. A
  mirror in `HERON_RELEASES` must answer `latest` with a redirect to
  `tag/v1.2.3`. A list of releases is no longer read.
- Read HTML from bytes or pieces of text, parse documents and fragments,
  and write trees with `std/language/html/tree`.
- The compiler proves more on its own. It uses what earlier array operations
  and checks have shown, the lengths of tables, what a function's result
  guarantees and the steps of private loops. In Heron's own code 2,862
  places remain that it cannot prove, down from 3,785. Every program keeps
  its checks at run time.

## 0.2.0

### Breaking changes since 0.1.0

- **Guards.** If a name in `when` has both an outer meaning and a `where`
  binding, you now get `GUARD_SHADOWED`. Run `heron fix --check` to preview
  the rename and `heron fix` to apply it. The guard keeps using the outer
  value, as in 0.1.0. To test the local value instead, use its new name
  in the guard too.
- **Snowflake IDs.** Give `maker` a third argument. Use `None` only for a
  new machine number. Keep one writer per number and the same layout.
  Save each ID durably before sharing it. Restart with `Some last`, using
  the highest reserved ID, so a restart in the same tick cannot repeat it.
  Handle `WrongMachine` if the ID belongs to another machine. If you cannot
  recover the last ID, retire that machine number.
- **Decimal precision.** Give `with_digits` a positive count. Change a
  parameter that holds the count from `ℤ` to `1‥` or check it is at least
  one before calling. Decimal arithmetic and printing keep their types.
- **LZ4 and Snappy.** A single `pack_block` now fails with `TooLarge` above
  2,147,483,647 input bytes. Handle or propagate `BadPack` from
  `std/compress/output`. If the reader accepts framed data, use `pack`
  to split large inputs into blocks.
- **MQTT 3.** `packet_bytes V3` returns `BadPacket` for fields MQTT 3
  cannot send. Remove properties, including those on wills, use zero for
  publish acknowledgements and disconnect reasons, and omit individual
  unsubscribe results. Match the connection and writer versions. For
  MQTT 5 properties or enhanced authentication, use `session_for V5` and
  `packet_bytes V5`. The default `session` uses MQTT 3 and `send` returns
  `None` for messages it cannot write.
- **HTTP server ports.** If you list the ports for `http.serve` or
  `http.serving` individually, add `finish_sending` and `finish_receiving`
  from `std/system/tcp` or use the `http.Server` group. Code that already
  uses the group needs no edit.

### What's new

- [`aside`](core.md#starting) runs a pure calculation while other scripts
  continue. Put the work inside the function you pass to `aside`. Up to
  four calculations can run at once per scheduler. If you freeze your own
  native runtime, [rebuild it](native.md#freeze-a-package) so workers stop
  before C cleanup.
- [`http.start_server`](std.md) limits open connections and replies with 503
  when full. `http.stop_server` closes idle connections and gives active
  requests a deadline to finish.
  The [Links service](service.md#deploy-and-upgrade) uses both server calls
  and runs password hashing with `aside`.
- A guard can use its rule's [`where` bindings](grammar.md#measures).
  Bindings it needs run before the guard starts. Handle a zero divisor in
  an earlier rule if a binding divides by it.
- A [choice](grammar.md#reading-order) on a pure expression that can fail
  can now select a task. Only the selected task runs.
- Give `heron check` or `heron lint` several projects at once. Each uses
  its own packages and native target.

Save this as `square.heron`. The guard shares the digits with the result.
The choice runs the calculation only if the argument is a whole number.

```heron
use std/number/integer (whole)

label : ℤ → Text
  n  ↦ digits   when scalars digits ≤ 6   where digits = decimal n
  _  ↦ "too long"

main : List Text → Task 𝟙 needs print
  args ⇒
    text ← whole (join args "") ▷ (n ↦ aside (_ ↦ label (n^2)); ✗ _ ↦ answer "give a number")
    ← (text ⧺ "\n") @ print
```

These print `144`, `too long` and `give a number`, respectively.

```sh
heron run square.heron 12
heron run square.heron 1000
heron run square.heron abc
```

### Fixes

- [Decimal](std.md#exact-decimals) comparisons avoid expanding distant
  scales. Printing wide values uses less memory. Decimal readers and
  the Arrow and Parquet writers now check scale limits. Use
  `checked_decimal` to set your own bounds on user input.
- Zstandard keeps the full frame length for large inputs and switches to
  raw blocks at 2 GiB. LZ4 checks declared frame sizes and Snappy rejects
  lengths that do not fit in 32 bits.
- MQTT 3 sessions answer unknown packet IDs without MQTT 5 reason codes.
- `heron fmt` finds guest readers in nested projects with their own
  packages. `heron test` runs the prelude's laws when you name it explicitly.
- Method call suggestions keep the whole expression before the dot.
  Editor diagnostics can open related declarations in the standard library.
- Directory listings and file watches stay within the bytes returned by
  the operating system.
- Release pages now use these notes. After publication, Heron checks the
  public installation and build attestation on Debian, Ubuntu, Alpine
  and Fedora.

## 0.1.0

This first release brings the compiler, tools and standard library together
in one executable for Linux x86-64. [Install Heron](install.md), save this
as `hello.heron` and run `heron run hello.heron`.

```heron
main : Text → Text
  _ ↦ "Hello from Heron!\n"
```

- Run `heron check` to find problems in a project. Use `heron explain CODE`
  to read about a diagnostic and `heron fix --check` to preview fixes.
- Connect your editor to `heron lsp` for completion, diagnostics and quick
  fixes. See [Editing Heron](editors.md) for setup.
- Run `heron lint` to check your code against 263 rules.
- Coming from Python or TypeScript? Messages name familiar forms that Heron
  writes differently. [First programs](first-programs.md) builds five small ones.
- Read a complete service with accounts, search and PostgreSQL in
  [Run a team link library](service.md).
- Write laws beside your functions. `heron test` checks them and looks for
  faults. `heron proof` distinguishes proofs from results based on examples.
- Run `heron build --features=x86-64 hello.heron hello` to make a program
  you can copy to another Linux x86-64 machine.
- Use `heron version` to see what you have and `heron upgrade` to look for
  a newer release. Heron only checks for compiler updates when you ask.
