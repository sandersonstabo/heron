# Contributing

## What the compiler aims for

1. Be as lazy as possible. Work that nobody needs is never done.
2. The fast path is the easy path. Plain Heron code gets the fast result
   without annotations, special spellings or a harder way to write it.
3. Use the best instructions the processor has, down to the rarest
   extensions.

## Naming a library operation

Start with the [module list](std.md). Look at neighbouring modules with
`heron show` and reuse their vocabulary and argument order.

- `read_json` reads a document into its own tree. `decode` takes a shape and
  builds a value of that type. `encode` goes the other way.
- Name the representation. Use `json_text` for text, `response_bytes` for wire
  bytes and `explain_field` for a human explanation of a failure. Spell out
  lossy conversions.
- Use `from` for construction or conversion, as in `uuid_from_bytes`. Keep
  incremental readers distinct from reading a whole input.
- Put the collection first and the callback last. Use `item` to look up by
  position, `rank_of` for the reverse direction and `zip_with` to combine.
- Give counts type ℕ. Use a range when a bound matters, a named choice for a
  policy, `Maybe` for absence and a named failure for invalid input.
- Qualify common names with the module when needed. Keep implementation
  helpers in `inner`. Every type in a public signature must itself be public.
  Add the module to the list and put a law beside each operation.
