# Share state between tasks

Let two tasks save to one account.

The account is a machine that answers every order with one reply. `start` makes a `Service` of it, and any task that holds the service can ask it something.

The service handles one order at a time. A withdrawal checks the balance and lowers it in a single step, so the account can never go below zero because two tasks looked at the same time.
