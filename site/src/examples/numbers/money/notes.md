# Calculate with money

Add tax to a price and share the total without losing a cent.

A `Decimal` is exact, so `19.99` is not rounded when it is read. You choose where to round, to how many places, and which way. `HalfEven` rounds a half to the nearest even digit, as banks often do.

`shared_out` divides an amount by weights and gives the cents that are left over to some of the parts. The parts always add up to the total.

Never use `F64` for money. It cannot hold most amounts with cents.
