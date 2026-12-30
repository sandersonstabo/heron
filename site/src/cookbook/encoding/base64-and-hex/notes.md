# Write bytes as text

Turn bytes into hexadecimal and Base64, and back.

`to_base64_url` uses `-` and `_` and leaves out the `=` at the end, so the result can stand in an address or a file name.

Reading fails with the place of the first wrong character. `use … as hex` keeps `hex.from_hex` apart from the function of the same name that every program has.
