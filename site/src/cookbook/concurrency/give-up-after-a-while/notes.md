# Give up after a while

Limit how long a task may take.

`ended_within` waits at most so many milliseconds and says whether the task is done. Then either `wait` gives the result, or `stop` ends the task.

`within` works for any result, because its type starts with `∀ A.`. Copy it into your own program.

Stopping a task also closes the files and connections it holds, and stops everything it started.
