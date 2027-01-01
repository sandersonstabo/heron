# Build an SQL query

Put a query together from parts, without ever joining text.

A hole is always a parameter. The attack in the name arrives at the database as an ordinary value, and the text of the query never contains it.

A hole that holds another `Query` puts that query there and numbers the parameters again. That is how the filter is only there when a name was given. A list after `in` gives one parameter for each item.

This checks the form of the query. To check the tables and columns too, use [a schema](/examples/databases/check-queries/).
