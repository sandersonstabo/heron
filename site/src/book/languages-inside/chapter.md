Programs are full of other languages. Pages are HTML, databases speak SQL, and patterns have a language of their own. Usually they are written as text, and the compiler has no idea what the text means. In Heron they are part of the program.

## Write HTML as HTML

```heron run page
use std/language/html

main : List Text → Task 𝟙 needs print
  _ ⇒ ← html_text (card "Grey heron" ["reeds", "shallow water"]) ⧺ "\n" @ print

card : Text × List Text → Html
  name, places ↦ html⟦<article><h2>⟨name⟩</h2><ul>⟨map places row⟩</ul></article>⟧

row : Text → Html
  place ↦ html⟦<li>⟨place⟩</li>⟧
```

The word before `⟦` names the language. Between `⟨` and `⟩` you are back in Heron, in a **hole** where a value goes. A hole can hold a text, another piece of HTML, or a list of pieces.

This is not a text with pieces glued in. The compiler reads the HTML, so a mistake in it is a compile error, and the message points inside:

```heron wrong unclosed
use std/language/html

title : Text → Html
  name ↦ html⟦<h1>Hello, ⟨name⟩</h2>⟧
```

## A value stays a value

Here is the oldest trick against web pages. Someone signs up with a name that is really a program:

```heron run attack
use std/language/html

main : List Text → Task 𝟙 needs print
  _ ⇒ ← html_text (welcome "<script>steal()</script>") ⧺ "\n" @ print

welcome : Text → Html
  name ↦ html⟦<p>Welcome, ⟨name⟩</p>⟧
```

The browser shows the strange name and runs nothing. Nobody had to remember to clean it.

> [!WHY]
> `Text` and `Html` are different types. A text in a hole is always shown as text. The only ways to turn text into markup are to write it between `⟦` and `⟧` yourself, or to call `trusted_html`, a name that is easy to find when you review the code. The dangerous thing is possible, and it is never what happens by accident.

## The same for a database

SQL has the same trick, and it has emptied more databases than any other:

```heron run query
use std/language/sql

main : List Text → Task 𝟙 needs print
  _ ⇒ ← shown (find_user "x'; drop table users; --") @ print

find_user : Text → Query
  name ↦ sql⟦select id, name from users where name = ⟨name⟩⟧

shown : Query → Text
  query ↦ t ⧺ "\n" ⧺ decimal (#values) ⧺ " value on the side\n"   where (t, values) = sql_text query
```

The query holds `$1` where the name belongs, and the name travels beside it. The database never reads it as SQL. Since a `Query` cannot be made from plain text, there is no unsafe way to fall into.

## Checked against your tables

Tell Heron what your tables look like, and it checks more than the form:

```file schema.sql
create table bird(id integer primary key, name text not null, note text) strict;
```

```heron wrong column
use std/database/sqlite
use "schema.sql" as schema

reader birds = checked_query schema

Bird = Bird {id : ℤ, name : Text}

all_birds : 𝟙 → Plan Bird
  _ ↦ birds⟦Bird | select id, nam from bird order by id⟧
```

There is no database running. The compiler read `schema.sql`, understood the query, and compared the two. It also checks that the columns fit the fields of `Bird`. The chapter on [databases](/book/databases/) continues from here.

## And others

```heron run others
use std/format/json
use std/text/regex

main : List Text → Task 𝟙 needs print
  _ ⇒
    ← json_text (order "Ada \"the Countess\"" 3) ⧺ "\n" @ print
    ← join (map (all_matches regex⟦\d{4}⟧ "Built 1998, restored 2024") (m ↦ m.found)) ", " ⧺ "\n" @ print

order : Text × ℤ → Json
  name, count ↦ json⟦{"customer": ⟨name⟩, "count": ⟨count⟩, "paid": false}⟧
```

| Language | What the compiler checks | What it protects you from |
|---|---|---|
| `html` | tags are closed and nested | scripts from strangers |
| `sql` | the form of the query | injection |
| `checked_query` | tables, columns and types too | a query that breaks when it runs |
| `json` | the form of the document | broken quotes |
| `regex` | the pattern | a mistake you find out about later |
| `layout` | a binary format | a reader and a writer that disagree |

All of these are ordinary functions in the library. None is built into the compiler, which means that you can add a language of your own. That is the subject of [a later chapter](/book/your-own-language/). To use them, you now know everything you need.

> [!TRY]
> Give `card` a third input, `Maybe Text`, for a note. Write a function `Maybe Text → Html` that gives an empty page part, `html⟦⟧`, when there is none.
