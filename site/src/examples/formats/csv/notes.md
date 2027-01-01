# Read and write CSV

Rank places by the birds seen there.

The first line of the file names the columns, and those names are matched with the fields of `Visit`. The order of the columns does not matter.

Quotes around a value with a comma are taken off when reading and put back when writing. For files with semicolons, use `read_csv_with`.

To go through a file too large for memory, `row_at` reads one row at a time.
