# Changes

## Unreleased

- **Breaking change.** A guard cannot use a `where` name that also has an outer meaning.
  Rename the binding to make the choice explicit. See `heron explain GUARD_SHADOWED`.
- Use `aside` to run expensive pure work while other scripts continue.
- `http.start_server` limits open connections and `http.stop_server` lets running requests finish up to a deadline.
- Decimal comparisons work even when the decimal point is billions of
  places away. Arithmetic and fixed-point output that would expand the
  scale too far now return `TooManyPlaces`. Use `show_scientific` for
  compact output and give `with_digits` a positive precision.
- Decimal comparisons no longer expand distant scales. Decimal readers
  check the scale before arithmetic, and `checked_decimal` lets you set
  [your own limits](std.md#exact-decimals). Arithmetic and printing keep
  their existing types. Give `with_digits` a positive precision.
- Snowflake makers now take the last reserved id. Use `None` only for a
  new machine. Save each id before sharing it and pass `Some last` after
  a restart. See [the library guide](std.md) for the storage rules.
- For LZ4 and Snappy, use framed `pack` for large inputs. A single
  `pack_block` now returns `TooLarge` above 2³¹ − 1 bytes. Zstandard uses
  raw blocks beyond that limit and keeps the full frame length.
- The MQTT 3 writer returns `BadPacket` for MQTT 5 properties, including
  those on a will. Use `session_for V5` to send them. The default MQTT 3
  session now answers unknown packet ids without MQTT 5 reason codes.
- Running `heron fmt` from a parent directory now finds guest readers
  and their packages in nested projects.

## 0.1.0

This first release brings the compiler, tools and standard library together
in one executable for Linux x86-64. [Install Heron](install.md), save this
as `hello.heron` and run `heron run hello.heron`.

```heron
main : Text → Text
  _ ↦ "Hello from Heron!\n"
```

- Run `heron check` to find problems in a project. Use `heron explain CODE`
  to read about a diagnostic and `heron fix --check` to preview fixes.
- Connect your editor to `heron lsp` for completion, diagnostics and quick
  fixes. See [Editing Heron](editors.md) for setup.
- Run `heron lint` to check your code against 263 rules.
- Coming from Python or TypeScript? Messages name familiar forms that Heron
  writes differently. [First programs](first-programs.md) builds five small ones.
- Read a complete service with accounts, search and PostgreSQL in
  [Run a team link library](service.md).
- Write laws beside your functions. `heron test` checks them and looks for
  faults. `heron proof` distinguishes proofs from results based on examples.
- Run `heron build --features=x86-64 hello.heron hello` to make a program
  you can copy to another Linux x86-64 machine.
- Use `heron version` to see what you have and `heron upgrade` to look for
  a newer release. Heron only checks for compiler updates when you ask.
