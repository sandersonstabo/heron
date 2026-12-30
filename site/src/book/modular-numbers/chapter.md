On a clock, five hours after ten is three. Numbers that go round are not a mistake. They are what cryptography, hashing and graphics are made of. The mistake is when *other* numbers go round without telling you.

## A type for the clock

```heron run clock
Clock = ℤ mod 24

main : List Text → Task 𝟙 needs print
  _ ⇒ ← shown (later 22 5) ⧺ " " ⧺ shown (later 3 (-5)) ⧺ "\n" @ print

later : Clock × ℤ → Clock
  now, hours ↦ now + (hours mod Clock)

shown : Clock → Text
  c ↦ decimal (residue c) ⧺ " o'clock"
```

`ℤ mod 24` holds the numbers 0 to 23, and its arithmetic goes round. There are two doors between it and the ordinary numbers. `hours mod Clock` goes in, and `residue c` comes out.

They do not mix by accident:

```heron wrong mixed
Clock = ℤ mod 24
Week  = ℤ mod 7

nonsense : Clock × Week → Clock
  hour, day ↦ hour + day
```

> [!WHY]
> In most languages, `int` goes round at 2³² or 2⁶⁴, and nobody asked for it. A bank balance does not go round. A hash does. These are two kinds of number that happen to look alike, so in Heron they have two types. `ℤ` never goes round, and `ℤ mod n` always does.

## Bits

When the number after `mod` is a power of two, you can work on the bits as well:

| Write | Meaning |
|---|---|
| `a ∧ b`, `a ∨ b`, `a ⊕ b` | and, or, one of the two |
| `¬ a` | all bits turned over |
| `a ≪ 3`, `a ≫ 3` | shift, and drop what falls out |
| `a ⋘ 3`, `a ⋙ 3` | turn, so that what falls out comes in on the other side |

With this, a hash function looks in Heron as it does in its description:

```heron run hash
Word = ℤ mod 2^64

main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (residue (fnv (bytes "heron"))) ⧺ "\n" @ print

fnv : Array Byte → Word
  b ↦ from_byte b 0 0xcbf29ce484222325

from_byte : Array Byte × ℕ × Word → Word
  b, i, h  ↦ from_byte b (i + 1) ((h ⊕ (item_at b i mod Word)) * 0x100000001b3)   when i < #b
  _, _, h  ↦ h
```

Each line becomes a few instructions. There is no overflow to check, since going round is the point.

## Large ones

The number after `mod` can be as large as you like. This is the field in which modern keys live:

```heron
Field = ℤ mod (2^255 - 19)
```

`+`, `-`, `*` and `^` work there as they do on the clock. The compiler picks the way it is stored. You write the mathematics from the paper.

What you do not get is `/`. Dividing on a clock is not what you think it is: 1 divided by 3 on a clock with seven hours is 5, because 5 times 3 is 15, which is 1. That is useful, but it is a function with a name, and not something that a `/` should do behind your back.

> [!TRY]
> On `ℤ mod 256`, what is `¬ a + 1`? Try some numbers, and then write a law for it. With only 256 inputs, it will be checked for all of them.
