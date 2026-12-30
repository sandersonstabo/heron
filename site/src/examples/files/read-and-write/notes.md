# Read and write a file

Copy a file in capital letters.

`read` gives the whole file as `Text`, and `write` replaces what was there. Both fail with a `FileError` that says what was wrong. `explained` turns it into a sentence with the path in it.

`read` fails with `NotUnicode` when the content is not UTF-8. Use `read_bytes` and `write_bytes` for pictures and other binary files.

The signature lists `read`, `write` and `print`, so whoever calls `main` knows that it cannot delete anything or open a connection.
