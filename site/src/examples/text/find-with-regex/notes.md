# Find text with a pattern

Pull every date out of a sentence and write it in another order.

What stands between `⟦` and `⟧` is read while the program is compiled. A mistake in the pattern is a compile error that points into it.

Each `Match` has the text it `found`, its place, and its `groups`. A group can be missing when it stands in an optional part, so each one is a `Maybe Text`.

Matching never goes back, so the time grows in proportion to the text. No pattern can hang the program. To use a pattern that arrives while the program runs, call `regex_from`, which can fail.
