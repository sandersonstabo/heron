# Read options and flags

Take options, flags and a name from the command line, and refuse misspelled ones.

`arguments_from` gets the words and the names of the options that take a value. Every other word that starts with a dash is a flag.

- `option` finds a value such as the one in `--output=card.txt`.
- `has_flag` tells whether a flag was given.
- `unknown_names` finds options that the program does not know, so a typing mistake is reported and not ignored.

The result is a `Settings` record. The rest of the program works with that and never sees the raw words. A failure of `main` with a `Text` goes to standard error, and the program stops with status 1.
