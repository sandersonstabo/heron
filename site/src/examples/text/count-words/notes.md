# Count words

List the most common words in a text.

`fold` walks through the words with a map of counts. `changed` looks up a word, starts from `0` if it is new, and stores what the function gives.

`sorted_by` takes a function that says whether one item goes before another. Here the larger count goes first, and words with the same count go in alphabetical order, so the answer is always the same.

`words` splits at white space only. For text with punctuation, use `std/text/words`, which follows the rules of Unicode.
