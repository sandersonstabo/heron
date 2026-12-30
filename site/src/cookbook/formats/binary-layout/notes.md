# Describe a binary format

Write and read messages of a small protocol from one description.

`layout⟦…⟧` says how each tag stands in bytes. The first byte tells which message it is. `Said` then has 7 empty bits, one bit for `urgent`, and a list of names with the size of the whole list before it.

`pack` and `unpack` come from the same text, so they cannot disagree. Each field has to fit the type it fills. A `u16` for a field of type `0‥255` is a compile error.

When bytes are missing, the failure says how many more are needed, so a program that reads from a connection knows how long to wait. Use `unpack_from` when more messages follow.
