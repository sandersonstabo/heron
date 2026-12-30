# Write a state machine

Model a turnstile that takes a coin and lets one person through.

`⇝` is the type of a machine. It receives events one at a time and sends an answer to each. The first line below the type is the state it starts in.

Read a rule from left to right: in state `Locked`, on input `Coin`, send `"unlocked"` and go to `Unlocked`. `⊣` is the end of the input.

Every state needs a rule for every input. Remove one and the program does not compile. The error names the missing pair and shows the shortest way to reach it.

A machine can be applied to a list, as here. It can also be started and [shared between tasks](/examples/concurrency/share-state/).
