# Put steps in order

Order build steps so that each comes after what it waits for, and find circles.

`layers` groups the steps that can be done at the same time. An edge from `0` to `1` says that step 0 comes before step 1. `in_order` gives one plain list.

When steps wait for each other in a circle there is no order. The failure `Circle` then holds the steps in it, so you can name them in the message.
