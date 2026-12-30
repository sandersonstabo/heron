# Take the most urgent first

Serve patients by urgency, and by arrival when the urgency is equal.

A `Heap` gives the smallest key first. The key here is a tuple of urgency and arrival number, so two patients with the same urgency are served in the order they came.

`shrinks` tells the compiler that the queue gets smaller with every call, which shows that `served` finishes. It cannot see that by itself, because `taken` gives back a different heap.
