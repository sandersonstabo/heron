# Use chance

Roll dice and shuffle cards, with the same result every time.

A random source is a value. Each function gives its answer together with the next source, and you pass that one on. The same seed therefore gives the same dice, which makes tests and simulations repeatable.

For a different result on each run, take the seed from `entropy` as in [make unique ids](/examples/encoding/unique-ids/). For keys and tokens, take the bytes from `secret_entropy` directly.
