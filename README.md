# Heron

Heron is a statically typed functional language built around pure functions and state machines. Functions map values to values. Machines process a stream one input at a time, carrying state between steps. The compiler is written in Heron and emits native x86-64 code.

[Website](https://heron.sonstabo.com) | [Language reference](docs/core.md) | [Standard library](docs/std.md) | [Examples](examples/)

## Build and run

Use x86-64 Linux, Node.js 24.11 or later in the 24.x series, and pnpm. From the repository root, build the compiler and run the JSON formatter on the project manifest.

```sh
pnpm install --frozen-lockfile
pnpm run build
build/heron run examples/show_json.heron package.json
```

The build uses the [bootstrap compiler](bootstrap/heron) to prepare the standard library and compile [src/main.heron](src/main.heron). The resulting compiler is `build/heron`.

To check a program or build a standalone executable, run

```sh
build/heron check examples/show_json.heron
build/heron build examples/show_json.heron build/show-json
build/show-json package.json
```

## Functions and laws

The [integer module](src/std/number/integer.heron) defines a function that keeps a number within two bounds.

```heron
clamp : ℤ × ℤ × ℤ → ℤ
  n, least, most ↦ larger least (smaller most n)
```

Its type says it takes three integers and returns an integer. A law states what happens to a number already inside the interval.

```heron
law clamp
  ∀ n, least, most. clamp n least most = n   when least ≤ n ∧ n ≤ most
```

`heron proof` reports which laws hold for every input and which have only been checked on examples. When a law fails, Heron shows the input that breaks it.

## Explore

- [Grammar](docs/grammar.md) and [core language](docs/core.md) cover syntax, types, machines and effects.
- [Memory management](docs/memory.md) explains how immutable values can reuse storage.
- [Guest list server](examples/guests/main.heron) combines HTTP, HTML, JSON and SQL.
- [Calling C](docs/native.md) and [calling Heron from C](docs/exports.md) cover native integration.
- [The landing page](site/index.html) is a self-contained HTML file. Open it directly in a browser.
