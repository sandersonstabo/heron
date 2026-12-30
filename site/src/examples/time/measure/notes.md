# Measure how long something takes

Time a calculation with a clock that never goes back.

`steady_time` counts nanoseconds since the computer started. Do not use `wall_time` for this, because it jumps when the clock is set.

Both `←` steps happen in the order they are written. The total is printed before the second reading, so the time includes that.

To compare small pieces of code, [run a benchmark](/examples/testing/benchmark/). A single measurement says little.
