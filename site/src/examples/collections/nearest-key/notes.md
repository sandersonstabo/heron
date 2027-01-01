# Look up the nearest key

Turn points into grades with a table of lower limits.

`at_or_below` finds the largest key that is not above the one you ask for. This replaces a chain of comparisons, and the limits stay together as data.

The same functions work for tax bands, price lists by quantity, and the last reading before a moment. `at_or_above`, `below` and `above` look the other way, and `between` gives a whole range of entries.
