import { expect, test } from "vitest";
import { answers_of } from "../heron.ts";

const program = String.raw`use std/data/array (array_of, folded)
use std/number/integer (whole)
use std/text/text (lines, words)

Ledger = Ledger {left : ℤ, right : ℤ, paid : ℤ, owed : ℤ, count : ℤ, owner : Text}

posted : ℤ × Ledger → Ledger
  x, s  ↦ s {paid = s.paid + x}   when x > 0
  x, s  ↦ s {owed = s.owed - x}

step : Ledger × ℤ → Ledger
  s, 0  ↦ s
  s, 1  ↦ s {left = s.right, right = s.left}
  s, x  ↦ posted x (s {count = s.count + 1, left = s.left + x, right = s.right - x})

show : Ledger → Text
  s ↦ join (s.owner ∷ map [s.left, s.right, s.paid, s.owed, s.count] decimal) " "

row : Text → Text
  text ↦ map (words text) (w ↦ whole w ▷ (n ↦ n; ✗ _ ↦ 0)) ▷ (
      a ∷ b ∷ xs ↦ show (folded (array_of xs) initial step) ⧺ "|" ⧺ show initial
          where initial = Ledger a b 0 0 0 text;
      _ ↦ "")

main : Text → Text
  t ↦ join (map (lines t) row) "\n"
`;

test.each(["debug", "release"])("keeps simultaneous field updates, shared inputs and large balances across fold branches in %s", (profile) => {
  const limit = 1n << 62n;
  const entries = [2n, 1n, 0n, -3n, limit, -limit, 1n, 1n << 103n, 1n, 0n, -(1n << 103n), -limit, 1n];
  const cases = entries.map((_, i) => entries.slice(0, i));
  cases.push(...entries.map((_, i) => entries.slice(i)));
  const rows = cases.map((xs) => [limit - 1n, -limit, ...xs].join(" "));
  const expected = cases.map((xs, i) => {
    let left = limit - 1n;
    let right = -limit;
    let paid = 0n;
    let owed = 0n;
    let count = 0;
    for (const x of xs) {
      if (x === 0n) continue;
      if (x === 1n) {
        [left, right] = [right, left];
        continue;
      }
      left += x;
      right -= x;
      count += 1;
      if (x > 0n) paid += x;
      else owed -= x;
    }
    return [rows[i], left, right, paid, owed, count].join(" ") + "|" + [rows[i], limit - 1n, -limit, 0, 0, 0].join(" ");
  });
  expect(answers_of(program, profile)(rows)).toEqual(expected);
});

const swapping = String.raw`use std/text/text (lines)

Pair  = Pair {a : ℤ, b : ℤ}
Point = Point {x : Char, y : Char, name : Text}
Shape = Square {side : ℤ, turns : ℤ} ⊎ Dot

swapped : Pair × ℤ → Pair
  p, i  ↦ swapped (Pair {a = p.b, b = p.a}) (i - 1)   when i > 0
  p, _  ↦ p

moved : Point × ℤ → Point
  p, i  ↦ moved (Point {x = p.y, y = p.x, name = i mod 3 = 0 ▷ (True ↦ p.name ⧺ "!"; False ↦ p.name)}) (i - 1)   when i > 0
  p, _  ↦ p

grown : Shape × ℤ → ℤ
  Square {side, turns}, i  ↦ grown (Square {side = turns, turns = side}) (i - 1)   when i > 0
  Square {side, turns}, _  ↦ side * 10 + turns
  Dot, i                   ↦ -i

one : Text → Text
  t ↦ join [decimal p.a, decimal p.b, text q.x ⧺ text q.y ⧺ q.name, text first.x, decimal (grown (Square {side = 3, turns = 4}) n), decimal (grown Dot n)] ":"
      where n = scalars t, p = swapped (Pair {a = n, b = 2^70}) n, first = Point {x = 'x', y = '🍃', name = t}, q = moved first n

main : Text → Text
  t ↦ join (map (lines t) one) "\n"
`;

test.each(["debug", "release"])("a loop that only moves the fields of a record around keeps every one of them in %s", (profile) => {
  const inputs = Array.from({ length: 20 }, (_, n) => "ü".repeat(n));
  const expected = inputs.map((t, n) => {
    const even = n % 2 === 0;
    const large = (1n << 70n).toString();
    return [even ? n : large, even ? large : n, (even ? "x🍃" : "🍃x") + t + "!".repeat(Math.floor(n / 3)), "x", even ? 34 : 43, n === 0 ? 0 : -n].join(":");
  });
  expect(answers_of(swapping, profile)(inputs)).toEqual(expected);
});
