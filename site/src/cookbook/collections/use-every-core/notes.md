# Use every core

Count primes in twenty blocks, spread over all cores.

`map∥` gives exactly what `map` gives, in the same order. The function it calls is pure, so it cannot matter which block is done first.

Work is only shared once it has lasted a tenth of a millisecond, so a short list costs nothing extra. Divide the work into blocks that each take a while, because results have to be moved between the cores.
