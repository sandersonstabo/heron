# Solve equations

Solve `2x + y = 5` and `x + 3y = 10`.

`solve` takes the numbers on the left as one matrix and those on the right as another. It fails with `NoAnswer` when the equations contradict or repeat each other.

`std/number/matrix` works with floats. When the answer has to be exact, use `std/number/exact_matrix`, which works with fractions.
