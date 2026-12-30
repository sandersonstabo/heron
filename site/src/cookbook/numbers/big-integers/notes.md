# Work with large numbers

Calculate a factorial and test a number of 39 digits.

`ℤ` has no largest number. Small ones are kept in a machine word, and larger ones grow by themselves, so there is no overflow to think about.

`factorial` takes an `ℕ`, a whole number from 0 up. The compiler uses that to show that the recursion reaches `0`. Calling it with a number that could be negative is a compile error.
