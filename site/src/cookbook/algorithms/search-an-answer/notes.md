# Search for the smallest answer

Find the slowest reading pace that finishes a book in time.

The question "is this pace fast enough?" is no for all small numbers and yes from some number on. `first_true` finds that number by halving the range, so even a huge range takes few steps.

The same idea answers how many servers are enough, or how large a box has to be. All you write is the check for a single number.
