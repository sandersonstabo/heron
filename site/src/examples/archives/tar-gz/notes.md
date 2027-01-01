# Bundle files as tar.gz

Read some files and write them to one compressed archive.

`gathered` reads the files one after another. `file` makes an entry, `pack` puts them in the tar format, and `gzip.pack` compresses the result.

`use std/compress/gzip as gzip` keeps the two functions called `pack` apart.

`file` leaves the time at 1970 and the owner empty, so the same content always gives the same archive. Change those fields of the `Entry` when they matter.
