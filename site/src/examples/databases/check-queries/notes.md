# Check queries against a schema

Find a wrong column or type while compiling, without a database.

`schema.sql` holds the `create table` statements. `checked_query schema` makes a reader that knows them, and each query names the record its rows become.

- A misspelled column is a compile error that points at it.
- `note` can be null, so its field must be a `Maybe`.
- The value for `name` must be a `Text`.

A `Plan` is data and has not run yet, so this program can print it. To run it, add the package `sqlite` with `heron add`. For PostgreSQL, use `std/database/pg` in the same way.
