# Five first programs

Save each block in the file named in its command. Check it with `heron check` before running it. Use `heron show` to find a name and see what it takes, for example `heron show std/data/list item`. See also [spellings from other languages](grammar.md#coming-from-another-language).

## Count the words in a file

Run `heron run count.heron words.txt`. With `one two` on the first line and `three` on the second it prints `3`.

`args[0]` gave a function type error. Brackets make a list, so Heron read this as a call with the list `[0]`. Match `[path]` for exactly one argument. For a general index use `item xs i` from `std/data/list` and handle `Some x` and `None`. Replace `len(words(t))` with `#(words t)`.

A failed read gives `FileError`. Adding it to the failures of `main` leaves the system with a value it cannot print. Use `explained` in the failure branch to give it text.

```heron
use std/text/text (words)

main : List Text → Task 𝟙 ✗ Text needs read, print
  [path] ⇒
    t ← path @ read ▷ (✗ e ✗ explained e)
    ⇒ decimal (#(words t)) ⧺ "\n" @ print
  _ ⇒ ✗ "give a file"
```

## Keep a to-do list in JSON

Start with `[]` in `todo.json`. Run `heron run todo.heron "buy milk"` and then `heron run todo.heron "return books"`. Run without arguments to see the list. The program rewrites the file each time.

`let tasks = …` gave “expected `=`” at `tasks`. A local step starts with the name itself. In `tasks + args` the request for an integer meant that `+` was the wrong operation. Join lists with `⧺`.

```heron
use std/format/json (decode_at, encode)

main : List Text → Task 𝟙 ✗ Text needs read, write, print
  args ⇒
    t     ← "todo.json" @ read ▷ (✗ e ✗ explained e)
    tasks = decode_at "todo.json" t shape
    more  = tasks ⧺ args
    ← ("todo.json", encode more shape) @ write ▷ (✗ e ✗ explained e)
    ⇒ join more "\n" @ print
```

## Total a CSV column

Give `sales.csv` a header `name,count` and two lines `book,3` and `pen,4`. Run `heron run report.heron sales.csv` to get `total: 7`. The type of `total` tells `decode_at` which columns to read and which one needs a number.

`"total: " + decimal (total rows)` asked for an integer even though both parts were text. Keep `+` inside the sum and use `⧺` for the output.

```heron
use std/format/csv (decode_at)

Sale = Sale {name : Text, count : ℤ}

main : List Text → Task 𝟙 ✗ Text needs read, print
  [file] ⇒
    source ← file @ read ▷ (✗ e ✗ explained e)
    rows   = decode_at file source shape
    ⇒ "total: " ⧺ decimal (total rows) @ print
  _ ⇒ ✗ "give a CSV file"

total : List Sale → ℤ
  rows ↦ fold rows 0 (n, sale ↦ n + sale.count)
```

## Serve a page on this machine

Run `heron run server.heron` and leave it running for the next program. Stop it with Ctrl+C.

`_ => http.serve …` led to “expected `=`”. The ASCII spelling `=>` starts a script. Put the final task on the next line after `⇒`. Turn `NetError` into text with `net_explained`. The handler I wrote first returned `http.Response`. A port handler returns a task even if it has no effects of its own. Use `⇒ !` to return the value.

```heron
use std/protocol/http as http

main : List Text → Task 𝟙 ✗ Text needs listen, http.Server
  _ ⇒
    ⇒ (http.serve "127.0.0.1" 18763 given http.respond = route) ▷ (✗ e ✗ net_explained e)

route : http.Request → Task http.Response
  req ⇒ ! req.path = "/" ▷ (
      True  ↦ http.text_response 200 "<a href=\"/notes\">Notes</a>";
      False ↦ http.text_response 404 "missing")
```

## Fetch the page and print its links

Run `heron run links.heron http://127.0.0.1:18763/`. It prints `/notes`. This small reader assumes the double-quoted `href="…"` spelling used by the server. It does not parse arbitrary HTML or resolve relative URLs.

`std/http/client` was missing. Both ends use `std/protocol/http`. Matching the response tags by hand after the error on `page.body` is unnecessary. `http.body_text page` reads either a text or a byte response.

```heron
use std/protocol/http as http
use std/data/list (drop, flat_map)
use std/text/text (split, split_once)

main : List Text → Task 𝟙 ✗ Text needs print, http.Client
  [url] ⇒
    page ← http.fetch url ▷ (✗ http.BadUtf8 ✗ "invalid UTF-8"; ✗ e ✗ http.explain_http e)
    body = http.body_text page ▷ (t ↦ t; ✗ _ ✗ "invalid UTF-8")
    ⇒ join (links body) "\n" @ print
  _ ⇒ ✗ "give a URL"

links : Text → List Text
  page ↦ flat_map (drop (split page "href=\"") 1) (part ↦ split_once part "\"" ▷ (
      Some (url, _) ↦ [url];
      None          ↦ []))
```
