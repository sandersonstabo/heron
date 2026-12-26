# The standard library

The library is written in Heron and lives inside the compiler, so there is nothing to install and no version to choose. `use json` brings in everything the module gives, `use json (parse_json)` only the names listed, and `use text as t` puts them behind a name, as in `t.split`. A file of your own starts with `./`.

A program contains only the functions it reaches. The prelude, with lists, text, files, processes and connections, needs no `use`. The library asks for the outside through ports like any other code, so a signature shows what it can touch.

## Modules

| Module | What it is for |
|---|---|
| `arguments` | The words after a program's name: options, flags and the rest |
| `base64` | Base64, also the form for URLs |
| `guest` | Helpers for writing a reader for a language of your own |
| `html` | `html⟦ … ⟧`, pages from files, and elements as data |
| `http` | A server, and a client for `http://` |
| `json` | Reading, writing, `json⟦ … ⟧` and questions such as `text_in v "name"` |
| `list` | Sorting, grouping, searching, cutting and joining lists |
| `number` | Reading numbers, other bases, powers and roots |
| `path` | File paths as text |
| `regex` | `regex⟦ … ⟧`, matches with groups, and replacing |
| `sha256` | SHA-256 and HMAC |
| `sql` | `sql⟦ … ⟧` for PostgreSQL, with every value kept apart from the text |
| `table` | A table from text to values. `entries` gives them in no useful order |
| `text` | Splitting, trimming, padding, replacing and cases |
| `time` | Moments, dates and ISO 8601 |

The first line of each file in `src/std` lists what it gives, and the tests in it show how each function is used.

## Languages inside Heron

`html`, `json`, `sql` and `regex` are readers of guest languages. What stands between `⟦` and `⟧` is read while the program is compiled, and a mistake in it is an ordinary error that points into it. The result is data, never a text that is put together:

- In `html`, a hole that holds `Text` is always escaped, and a hole that holds `Html` is an element.
- In `sql`, a hole is a parameter such as `$1`, so a value can never become part of a statement. A hole that holds a `Query` puts that query there and renumbers its parameters. `in ⟨ids⟩` takes a list.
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

## What is missing

- No database client. `sql_text` gives the text and the parameters, and nothing here can send them yet.
- `sql` checks the form of a statement, not whether its tables and columns exist.
- No TLS, so the client cannot fetch `https://`, and a server needs something in front of it that can.
- The client wants an IP address or `localhost`, because names are not looked up yet. It has no time limit of its own.
- No fractions. JSON keeps a number that is not whole as the text it was written as.
