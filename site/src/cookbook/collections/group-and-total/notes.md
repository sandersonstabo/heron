# Group records and add them up

Total the sales of each region.

`changed` starts from an empty list when a region is new, and puts the amount in front of what is there. A map keeps its keys in order, so `entries` gives the regions sorted by name.

When only the total matters, keep a number in the map in place of the list: `changed totals s.region 0 (n ↦ n + s.cents)`.

When the keys are text, `grouped_by` from `std/data/list` does the same for a list in one call.
