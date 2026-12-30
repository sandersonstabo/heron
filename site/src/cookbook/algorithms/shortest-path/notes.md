# Find the shortest way

Find the shortest way from Bergen to Oslo and list the towns on it.

A graph has numbered points and edges with a cost. `both_ways` adds each road in the other direction too. `cheapest_from` works out the way to every point at once, so asking for a second town costs almost nothing.

It uses Dijkstra's method, which needs costs that are not negative. For debts and gains use `cheapest_with_debts`. For one destination with a good estimate of the distance left, use `cheapest_between`.
