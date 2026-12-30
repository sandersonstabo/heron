# Suggest the right word

Find the known command that is closest to a misspelled one.

`closest` gives the words that are at most so many changes away, nearest first. A change adds, removes or replaces a letter, or swaps two neighbours.

Two changes suit short words. With more, unrelated words start to match. `std/text/distance` also has `similarity` and `jaro_winkler`, which give a number between 0 and 1.
