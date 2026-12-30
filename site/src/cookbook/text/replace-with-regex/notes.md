# Replace text with a pattern

Hide all but the last four digits of a card number.

`replaced` calls a function for every match and puts in what it gives. The function gets the whole `Match`, so the new text can depend on the groups.

When the new text is always the same and there is no pattern, `replace` from `std/text/text` is enough.
