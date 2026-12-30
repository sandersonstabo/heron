# Run a benchmark

Measure how long it takes to sort a thousand numbers.

`timed` calls the function with a new number each time and goes on for the given number of milliseconds. The number makes each input different, so no result can be kept from an earlier run.

`show_timing` shows the middle and the spread. When the spread is wide, something else was using the machine.

`growth` measures several sizes and tells how the time grows with the input. Build with `--profile=release` before you compare numbers.
