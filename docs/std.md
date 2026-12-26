# The standard library

The library is written in Heron and lives inside the compiler, so there is nothing to install and no version to choose. `use std/format/json` brings in everything the module gives, `use std/format/json (parse_json)` only the names listed, and `use std/text/text as t` puts them behind a name, as in `t.split`.

A program contains only the functions it reaches. The prelude, with lists, text, files, processes and connections, needs no `use`. The library asks for the outside through ports like any other code, so a signature shows what it can touch.

## Modules

| Module | What it is for |
|---|---|
| `crypto/secret` | Comparing, choosing and looking up with secret numbers, in the same steps for every value |
| `data/list` | Sorting, grouping, searching, cutting and joining lists |
| `data/map` | A map from any keys that can be compared to values, with its entries in order |
| `data/set` | A set of any values that can be compared, in order |
| `data/table` | A table from text to values. `entries` gives them in no useful order |
| `encoding/base64` | Bytes to Base64 and back, also the form for URLs |
| `format/json` | `decode` to a type of your own and `encode` from one, reading and writing without a type, `json⟦ … ⟧` and questions such as `text_in v "name"` |
| `format/layout` | `layout⟦ … ⟧` describes a binary format once, and `pack` and `unpack` write and read it |
| `format/plain` | The tree between a type of your own and a format: numbers, text, bytes, rows and fields. Every format's `decode` and `encode` go through it |
| `hash/sha2` | SHA-256 and HMAC of bytes |
| `language/code` | What a reader gives when it writes code instead of data, as `layout` does |
| `language/guest` | Helpers for writing a reader for a language of your own |
| `language/html` | `html⟦ … ⟧` and pages from files |
| `language/sql` | `sql⟦ … ⟧` for PostgreSQL, with every value kept apart from the text |
| `number/float` | Reading and writing floats in the fewest digits that read back the same, and the comparisons IEEE 754 leaves open |
| `number/ieee` | The bits of a float, worked out exactly from whole numbers |
| `number/integer` | Reading numbers, other bases, powers and roots |
| `protocol/http` | A server, and a client for `http://` |
| `system/arguments` | The words after a program's name: options, flags and the rest |
| `system/path` | File paths as text |
| `text/regex` | `regex⟦ … ⟧`, matches with groups, and replacing |
| `text/text` | Splitting, trimming, padding, replacing and cases |
| `time/date` | Moments, dates and ISO 8601 |

The first line of each file in `src/std` lists what it gives, and the tests in it show how each function is used.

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

A layout is a tag with its fields, or a number form and one case for each tag. `name = Tag` is the case for every other number. The fields stand in the order of the bytes, on lines of their own or with commas between them:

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
- No fractions. JSON keeps a number that is not whole as the text it was written as.
