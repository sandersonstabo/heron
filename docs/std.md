# The standard library

The library is written in Heron and lives inside the compiler, so there is nothing to install and no version to choose. `use std/format/json` brings in everything the module gives, `use std/format/json (parse_json)` only the names listed, and `use std/text/text as t` puts them behind a name, as in `t.split`.

A program contains only the functions it reaches. The prelude, with lists, text, files, processes and connections, needs no `use`. The library asks for the outside through ports like any other code, so a signature shows what it can touch.

## Modules

| Module | What it is for |
|---|---|
| `algorithm/components` | Connected and strongly connected parts, bridges, cut points, and groups that grow together |
| `algorithm/edit_distance` | Edit distances with your own costs, the longest common part, and the fewest edits (Myers) |
| `algorithm/flow` | The largest flow, the smallest cut, and the cheapest flow of an amount |
| `algorithm/geometry` | Points with whole coordinates and answers without rounding: hulls, crossings, inside or outside, closest and farthest pairs, and simpler lines |
| `algorithm/matching` | The most pairs between two sides or in any graph, the cheapest assignment, and stable pairs |
| `algorithm/search` | Places in a sorted array, and the first or last number for which something holds |
| `algorithm/select` | The nth smallest, the smallest or largest few and the median, without sorting everything |
| `algorithm/shortest_path` | The cheapest ways: Dijkstra, Bellman-Ford with negative costs, A* over a graph or over states of your own, and between all pairs |
| `algorithm/sort` | `merge_sorted` keeps equal items in their order, `radix_sorted` sorts by a key of 64 bits, `order_of` gives the places instead of the items |
| `algorithm/spanning_tree` | The cheapest and the dearest tree that joins all points |
| `algorithm/string_search` | One pattern (KMP) or many at once (Aho-Corasick) in any array, borders and Z sizes |
| `algorithm/suffix_array` | Every ending of an array in order, what neighbours share, where a pattern stands and the longest repeat |
| `algorithm/topological` | An order, or layers, for things that wait for each other, or the circle that stops it |
| `check/bench` | How long a piece of work takes, measured until it is certain, and how the time grows with the size of the input |
| `compress/deflate`, `compress/gzip`, `compress/zlib` | `pack` and `unpack`, `pack_with` for the effort from 0 to 9, and `unpack_from` for content inside other content, with a largest size |
| `compress/zstd` | Zstandard: `pack` and `unpack`, `pack_with` for the effort from 0 to 9, and `unpack_up_to` with a largest size |
| `compress/brotli` | Brotli: `pack` and `unpack`, `pack_with` for the effort from 0 to 9, and `unpack_up_to` with a largest size |
| `compress/lz4`, `compress/snappy` | The framed forms with `pack` and `unpack`, and single blocks |
| `compress/matches`, `compress/huffman`, `compress/fse`, `compress/bits`, `compress/output` | What a compressor of your own needs: repeats in the content, Huffman and FSE codes, bits in a row, and output that grows |
| `compress/common_words` | The 13,504 words Brotli has built in, and the 121 ways to change them |
| `crypto/secret` | Comparing, choosing and looking up with secret numbers, in the same steps for every value |
| `crypto/hmac`, `crypto/hkdf`, `crypto/pbkdf2` | Keys from keys and passwords, over any hash |
| `data/array` | Arrays from lists and functions, `mapped`, `folded`, `kept`, `sorted`, `windows`, `chunks` and the rest |
| `data/bits` | Counting, finding, turning around, spreading and gathering the bits of a number, and Gray codes |
| `data/bitset` | A set of small whole numbers, one bit each, with counts and the next member |
| `data/bloom` | A Bloom filter: "certainly not" or "probably", in about 10 bits for each value |
| `data/deque` | A queue that takes and gives at both ends |
| `data/graph` | Points and edges with costs in packed arrays: the ways from a point, the steps to every other, and what can be reached |
| `data/heap` | The smallest first: `put`, `first`, `rest`, and two heaps `united` |
| `data/interval` | Ranges with a value each, found by a place inside them or by what they touch |
| `data/list` | Sorting, grouping, searching, cutting and joining lists |
| `data/map` | A map from any keys that can be compared to values, with its entries in order, the nth entry and the nearest one `above` or `below` a key |
| `data/ring` | The newest so many items |
| `data/rope` | Long text that is cut, joined and changed in the middle, by character or by line |
| `data/set` | A set of any values that can be compared, in order, with the nth and the nearest |
| `data/table` | A table from text to values. `entries` gives them in no useful order |
| `data/trie` | Keys that are lists: everything that starts alike, and the longest key at the start of a list |
| `data/words` | Numbers of 2, 4 and 8 bytes at any place in an array, in either byte order |
| `encoding/base64` | Bytes to Base64 and back, also the form for URLs |
| `encoding/hex`, `encoding/base32`, `encoding/base58` | Bytes to text and back |
| `encoding/percent`, `encoding/punycode`, `encoding/utf16` | Text in addresses and forms, in domain names, and in two-byte units |
| `encoding/varint` | LEB128 numbers of any size, with and without a sign, and zigzag |
| `format/json` | `decode` to a type of your own and `encode` from one, reading and writing without a type, `json⟦ … ⟧` and questions such as `text_in v "name"` |
| `format/layout` | `layout⟦ … ⟧` describes a binary format once, and `pack` and `unpack` write and read it |
| `format/plain` | The tree between a type of your own and a format: numbers, text, bytes, rows and fields. Every format's `decode` and `encode` go through it |
| `hash/sha256`, `hash/sha512`, `hash/sha224`, `hash/sha384`, `hash/sha512_256`, `hash/sha1`, `hash/md5` | The SHA-2 family, and SHA-1 and MD5 for formats that still ask for them |
| `hash/sha3_224` to `hash/sha3_512`, `hash/shake128`, `hash/shake256`, `hash/keccak` | SHA-3, hashes of any size, and the sponge below them |
| `hash/blake2b`, `hash/blake2s`, `hash/blake3` | BLAKE2 with a key, a salt and a size of your own, and BLAKE3 with keys, derived keys and any size |
| `hash/crc16`, `hash/crc32`, `hash/crc32c`, `hash/crc64`, `hash/crc`, `hash/adler32` | Checksums. `hash/crc` makes the table for any other polynomial |
| `hash/xxh32`, `hash/xxh64`, `hash/siphash` | Fast hashes for tables, SipHash with a secret key |
| `hash/blocks` | What a hash of your own needs: feeding pieces of any size to a step that takes whole blocks |
| `id/snowflake` | Ids of 64 bits from the time, a machine and a sequence, in any layout |
| `id/ulid` | ULIDs, also in strict order within a millisecond |
| `id/uuid` | UUIDs from chance (4), from names (3 and 5), from the time and in order (7) and of your own (8), and the time inside one |
| `language/code` | What a reader gives when it writes code instead of data, as `layout` does |
| `language/guest` | Helpers for writing a reader for a language of your own |
| `language/html` | `html⟦ … ⟧` and pages from files |
| `language/sql` | `sql⟦ … ⟧` for PostgreSQL, with every value kept apart from the text |
| `number/decimal` | Exact decimals with seven ways of rounding, division and roots to as many places as asked, sharing an amount out, and money-like output |
| `number/elementary` | `exp`, `log`, `sin`, `cos`, `tan`, `pow`, `hypotenuse` and their relatives, rounded to the nearest float |
| `number/exact_matrix` | Matrices of fractions and whole numbers without rounding: determinants, reduced rows, equations, null spaces, characteristic polynomials and the Hermite form |
| `number/float` | Reading and writing floats in the fewest digits that read back the same, the comparisons IEEE 754 leaves open, the next float up or down, powers of two and exact remainders |
| `number/fourier` | Fourier transforms of any length, over floats and modulo a prime, and exact products of long rows of whole numbers |
| `number/ieee` | The bits of a float, worked out exactly from whole numbers |
| `number/integer` | Reading numbers, other bases, powers and roots |
| `number/matrix` | Matrices of floats: products, equations, inverses, Cholesky, QR, least squares, eigenvalues and singular values |
| `number/modular` | Inverses, powers and square roots modulo a number, remainders together, primes, factors, orders and logarithms |
| `number/precise` | Whole-number arithmetic with a known error, for π, roots, exponentials, logarithms and angles to as many bits as asked |
| `number/random` | xoshiro256++, PCG and ChaCha20 behind one type, from a seed: whole numbers without bias, floats, nine distributions, shuffles, samples and weighted choices |
| `number/rational` | Fractions in lowest terms, continued fractions, and the nearest fraction with a small bottom |
| `number/special` | The error function, the normal distribution, gamma and beta, and the shares of gamma and beta that tests in statistics need |
| `number/statistics` | Sums and means that round once, spread, quantiles, ranks, correlation, a fitted line, running summaries that can be joined, and the shares below a value for five distributions |
| `number/tables` | Constants in two floats each, for the functions above |
| `number/twofold` | A number as the sum of two floats, about 32 digits |
| `protocol/http` | A server, and a client for `http://` |
| `system/arguments` | The words after a program's name: options, flags and the rest |
| `system/path` | File paths as text |
| `text/collate` | The order people expect of words, by the Unicode algorithm: sorting, comparing on fewer levels, and keys to store |
| `text/diff` | The fewest changed lines between two texts, as hunks or a unified patch, and patches read, applied and turned back |
| `text/distance` | How far or how alike two words are, and the closest of the known ones for "did you mean" |
| `text/glob` | Patterns for paths: `*`, `?`, `[a-z]`, `{a,b}` and `**`, which also stands for no folder at all |
| `text/graphemes` | What a reader sees as one character, how many there are, and the columns a terminal needs for a text |
| `text/line_breaks` | Where a line may or must break, and text wrapped to a width |
| `text/normalize` | The four normal forms of Unicode, and whether two texts are the same however they are written, with or without case |
| `text/regex` | `regex⟦ … ⟧`, matches with groups, and replacing |
| `text/sentences` | The sentences of a text |
| `text/tables/breaks`, `text/tables/cases`, `text/tables/collation`, `text/tables/normal`, `text/tables/properties`, `text/tables/stages` | The tables of Unicode 18.0, packed, and how to look in them |
| `text/template` | Mustache templates over JSON values, with partials, other delimiters and parents with blocks |
| `text/text` | Splitting, trimming, padding, replacing and cases |
| `text/unicode` | Category, script, width, number and other properties of a character, and upper, lower, title and folded case of a text, also for Turkic languages |
| `text/words` | The words of a text by the rules of Unicode, with or without what stands between them |
| `time/calendar` | Days as numbers and back, weekdays, ISO weeks, the nth weekday of a month, Easter, and adding months, days and time |
| `time/cron` | Schedules of five fields and the next time they are due, also when the clocks change |
| `time/date` | Moments, dates and ISO 8601 |
| `time/duration` | Exact lengths of time in nanoseconds, written like `1h30m` |
| `time/instant` | Moments that are the same everywhere, in nanoseconds from 1970, and the seconds added to the clocks of the world |
| `time/iso8601` | Days, moments, periods and spans read and written by ISO 8601 and RFC 3339 |
| `time/zone` | Time zones from the files of the system or from a rule: the offset at a moment, local times that come twice or never, and the next change |

The first line of each file in `src/std` lists what it gives, and the tests in it show how each function is used.

## Hashes and keys

Every hash has the same shape. `digest` takes all the bytes at once, and `start`, `add` and `finish` take them in pieces of any size:

```
use std/hash/sha256 as sha256
use std/crypto/hmac

whole    = sha256.digest (bytes "abc")
pieces   = sha256.finish (sha256.add (sha256.add sha256.start (bytes "a")) (bytes "bc"))
answer   = hmac sha256.method (bytes "key") (bytes "content")
```

`method` is the hash as a value, for everything that works over any hash. `add_secret` and `finish_secret` do the same with secret bytes. SHAKE and BLAKE3 also take the size of the answer, and a CRC, xxHash or SipHash gives a number.

## Languages inside Heron

`html`, `json`, `layout`, `sql` and `regex` are readers of guest languages. What stands between `⟦` and `⟧` is read while the program is compiled, and a mistake in it is an ordinary error that points into it. The result is data, never a text that is put together:

- In `html`, a hole that holds `Text` is always escaped, and a hole that holds `Html` is an element. `Html` is given without its tags, so only `html⟦ … ⟧` can make raw markup.
- In `sql`, a hole is a parameter such as `$1`, so a value can never become part of a statement. `Query` is given without its tags too, so a query cannot be put together from text. A hole that holds a `Query` puts that query there and renumbers its parameters. `in ⟨ids⟩` takes a list.
- In `json`, a hole is a whole value.
- In `regex`, a pattern that is wrong is found before the program runs. Matching never goes back, so the time grows in proportion to the text and there is no pattern that hangs a server.

A page can be a file of its own, with the types of its holes in it:

```html
<h1>⟨title : Text⟩</h1>
<ul>⟨names : List Text ↦ map names guest_row⟩</ul>
```

`use html "page.html" as page` makes that the function `page : Text × List Text → Html`. The program in `examples/guests` uses all of this in one small server:

```
routed : Text × Request → Response
  "/", _           ↦ html_response 200 (page "Guests" names)
  "/api", request  ↦ json_response 200 json⟦{"asked": ⟨request.path⟩, "guests": ⟨map names (name ↦ Str name)⟩}⟧
  "/sql", request  ↦ text_response 200 (shown (guests_named (header request.query "name") [1, 2]))
  _, _             ↦ not_found

guests_named : Maybe Text × List ℤ → Query
  name, ids ↦ sql⟦select id, name from guests where ⟨by_name name⟩ and id in ⟨ids⟩ limit ⟨10⟩⟧
```

A reader is an ordinary function, so a program can have its own. `grammar.md` says how one works.

## Binary formats

A layout says once how a value stands in bytes. The compiler turns it into an ordinary function that writes and one that reads, so both always agree, and nothing is interpreted while the program runs:

```
use std/format/layout

Message = Hello {version : 0‥0xffff, names : List Text} ⊎ Data {content : Array Byte} ⊎ Bye

message : Layout Message = layout⟦u8 in u24
  1 = Hello
    version : u16
    names   : list (text in u8) in u16
  2 = Data
    content : bytes
  3 = Bye
⟧
```

`pack x message` gives the bytes and `unpack b message` the value. `unpack_from b at message` also gives the place after it. They fail with `TooShort n` when at least `n` more bytes have to arrive first, and with `BadBytes at why` when more bytes would not help.

A layout is a tag with its fields, or a number form and one case for each tag. `name = Tag` is the case for every other number. `pack` refuses a number there that belongs to another case, because it would be read back as that one. The fields stand in the order of the bytes, on lines of their own or with commas between them:

| Form | Holds |
| --- | --- |
| `u4`, `u16`, `u24 little` | A whole number from 0 up, of any number of bits. The first bit is the highest, and bytes are big-endian unless `little` follows |
| `i8`, `i32 little` | A whole number that can be negative |
| `w8`, `w16`, `w32`, `w64` | A number modulo 2^n, such as `ℤ mod 2^32` |
| `f32`, `f64` | A float |
| `bit` | A `Bool` |
| `bytes 4`, `bytes (words * 4 - 20)` | An `Array Byte` of that size. A size can use the numbers before it |
| `bytes in u16` | An `Array Byte` after its size |
| `bytes` | Every byte that is left |
| `text`, `text 8`, `text in u8`, `text to 0` | A `Text` in UTF-8, by the same rules, or up to a zero byte |
| `list u16`, `list u16 3`, `list u16 in u24`, `list u16 of u8` | A `List`, up to the end, of 3 items, in a space of so many bytes, or after the number of items |
| `varint`, `quic_int` | A whole number in the variable sizes of LEB128 or of QUIC |
| `⟨other⟩`, `⟨other⟩ in u16`, `⟨other⟩ (kind, size)` | Another layout, in a space of its own, or chosen by the numbers before it |
| `_ : u3 = 0`, `_ : "PNG"`, `_ : pad 4` | What always stands there, and zeros up to a multiple of 4 |

A field has to hold exactly what its form can. `n : u16` for a field of type `Byte` is an error, because the bytes can say 300. A layout that holds itself is a function, and stands in its own hole as `⟨later tree⟩`.

## What is missing

- No database client. `sql_text` gives the text and the parameters, and nothing here can send them yet.
- `sql` checks the form of a statement, not whether its tables and columns exist.
- No TLS, so the client cannot fetch `https://`, and a server needs something in front of it that can.
- The client wants an IP address or `localhost`, because names are not looked up yet. It has no time limit of its own.
- JSON keeps a number that is not whole as the text it was written as. `number/decimal` and `number/rational` read it without loss.
