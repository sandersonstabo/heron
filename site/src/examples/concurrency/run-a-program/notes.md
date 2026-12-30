# Run another program

Sort some lines with `sort`, and look at how it ended.

`output_of` starts the program, feeds it input, and collects what it writes until it ends. The words go to the program directly and not through a shell, so spaces and quotes in them mean nothing special.

- A program that does not exist fails with `NoFile`.
- `Exited` has the status, and `Killed` the number of the signal.
- `result.errors` has what the program wrote to standard error.
