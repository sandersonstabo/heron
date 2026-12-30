# Move money in a transaction

Take money from one account and put it in another, or do neither.

`and_then` runs the first plan and gives its rows to the next step. `rows` runs the last one and commits. `abort` undoes everything, here when the balance would go below zero.

A transaction is a value, so `transfer` touches nothing by itself. Only `transaction db` runs it.

`pool` opens at most four connections and shares them between tasks. If the connection breaks during the commit, the failure is `CommitUnknown`. Then look at the balance before you try again.
