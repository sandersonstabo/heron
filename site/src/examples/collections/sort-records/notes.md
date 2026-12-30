# Sort records

Sort birds by name, and by wingspan with the largest first.

`sorted` uses the order of the type. Records are compared by their first field, then by the next one, so these birds go by name.

`sorted_by` takes a function that says whether `a` goes before `b`. Items that are equal keep their order, which is why Heron still stands before Stork in the second list.

To sort by several things, compare tuples: `(a.wingspan, a.name) < (b.wingspan, b.name)`.
