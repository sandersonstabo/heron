In the chapter on [languages inside Heron](/book/languages-inside/), a query was checked against a table while no database was running. This chapter looks at how that works, and at what happens when a real one is.

## Tables are part of the program

```file schema.sql
create table bird(id integer primary key, name text not null, note text) strict;
create table sighting(
  id integer primary key,
  bird integer not null,
  place text not null
) strict;
```

```heron run asked
use std/database/sqlite
use "schema.sql" as schema

reader birds = checked_query schema

Seen = Seen {name : Text, place : Text}

main : List Text → Task 𝟙 needs print
  _ ⇒
    question = request (seen_at "Vadsø")
    ← question.sql ⧺ "\n" @ print
    ← decimal (#question.args) ⧺ " value, columns " ⧺ join question.columns ", " ⧺ "\n" @ print

seen_at : Text → Plan Seen
  place ↦ birds⟦Seen | select b.name, s.place from sighting s join bird b on b.id = s.bird where s.place = ⟨place⟩ order by b.name⟧
```

Three things came together while compiling. `schema.sql` was read as a text. `checked_query schema` made a reader that knows these tables. And that reader looked at your query and at the fields of `Seen`.

The result is a `Plan Seen`. A plan is data: the SQL, the values on the side, and a way to turn each row into a `Seen`. Nothing has happened yet, which is why this program runs without a database.

## Nothing, in a table

A column that is not `not null` can be empty. In most languages you find out in production. Here the note of a bird may be missing, and the type did not say so:

```heron wrong forgotten_null
use std/database/sqlite
use "schema.sql" as schema

reader birds = checked_query schema

Noted = Noted {name : Text, note : Text}

notes : 𝟙 → Plan Noted
  _ ↦ birds⟦Noted | select name, note from bird order by name⟧
```

The answer is `note : Maybe Text`. The reader also knows the less obvious cases. After a `left join`, every column of the table on the right can be empty, even one that is `not null` in the schema. A `sum` over no rows is empty too, and a `count` never is.

> [!WHY]
> The schema already says what can be missing. Without this check you would have to read it, remember it, and repeat it in your code. Then the schema changes. A program should not hold the same fact twice, unless something compares the two.

## Running a plan

To ask a real database you need one line more. Heron's own SQLite library holds the whole engine:

```sh
heron add github.com/sandersonstabo/heron sqlite
```

```heron
rows ← with_database "birds.db" () everything ▷ (✗ e ✗ explain e)
```

`with_database` opens the file, does what you ask, and closes it again, whatever happens. PostgreSQL needs no library. Heron speaks its protocol by itself, over TLS if you like.

## All or nothing

Moving money is two changes. If only the first one happens, money is gone. That is what a transaction is for, and in Heron a transaction is a value too:

```heron
transfer : Plan Account × Plan Account → Transaction (List Account)
  debit, credit ↦ and_then debit ([_] ↦ rows credit; _ ↦ abort "expected one debit")
```

It says: do the first plan. If it changed exactly one row, do the second and commit. If not, undo everything. `transaction db (transfer a b)` runs it.

> [!WHY]
> Because a transaction is data, it cannot hold on to the connection, cannot forget to commit, and cannot send an e-mail halfway through. The step in between is a pure function. There is no `needs` in it, so there is nothing in it that could not be undone.

## The honest corner

Say the connection breaks in the very moment you commit. Did it happen? Nobody on your side can know. Most libraries give you an ordinary error here, and programs then try again and pay twice. Heron has a failure with its own name for this, `CommitUnknown`, and since failures stand in the type, you have to write down what your program does about it.

## What is not checked

The compiler checks your query against the file `schema.sql`. If the real database looks different, the query can still fail. The driver compares the names and types of the columns before it reads a row, so you get a clear failure and not a wrong value.

It does not check rules such as `unique` or `check`. The database does that, when it runs.

> [!TRY]
> In the first program, change `integer` to `text` in the line for `bird` in the schema. Which query notices? Which program would have noticed in the language you used before this one?
