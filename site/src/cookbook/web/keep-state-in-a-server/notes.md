# Keep state in a server

Count visits in a server that answers many people at once.

The count lives in a machine. `start` gives a `Service`, and every request asks it a question with `@`. It answers one question at a time, so two visits at the same moment are both counted.

There is no variable that is shared, and no lock. The only things that can happen to the count are the rules of `counter`.

The state is gone when the program stops. Keep it in a [database](/cookbook/databases/postgres-transaction/) when it has to last.
