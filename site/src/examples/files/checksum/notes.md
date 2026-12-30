# Checksum files

Print the SHA-256 of files, like `sha256sum`.

`digest` takes all the bytes at once. For a very large file, read it in parts and feed them through `start`, `add` and `finish`, which give the same answer.

The other hashes have the same functions. Change the `use` line to `std/hash/sha512` or `std/hash/blake3`, and the rest stays as it is.
