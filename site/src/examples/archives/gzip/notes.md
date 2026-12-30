# Compress with gzip

Pack some text and unpack it again.

`pack` and `unpack` work on bytes. `unpack_up_to` stops at a largest size. Use it for anything that comes from others, because a small file can unpack to an enormous one.

`pack_with` takes the effort from 0 to 9. `std/compress/zstd` and `std/compress/brotli` have the same functions, so changing the format means changing the `use` line.
