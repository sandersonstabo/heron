# Stop when asked to

Finish cleanly on Ctrl-C, or when the system ends the program.

`signals` says which signals to receive, and from then on they no longer end the program. `next_signal` waits for one.

The work runs beside it, so the program answers at once. Everything after `stop` is the place to save state or say goodbye.
