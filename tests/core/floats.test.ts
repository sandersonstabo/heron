import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = `use std/number/float
use std/number/integer (whole)

W64 = ℤ mod 2^64

main : Text → Text
  t ↦ join (map (t ▷ pieces) (w ↦ w ▷ (Some n ↦ row (float_of_bits (n mod W64)) others; None ↦ ""))) "\\n"

others : Array F64 = [0, -0.0, 1.5, 0.1, -3e200, 5e-324, 1e300]

pieces : Char ⇝ Maybe ℤ
  Piece ""
  Piece _ ? ⊣    ⇒ ⊣
  Piece w ? ' '  ! (whole w ▷ (n ↦ Some n; ✗ _ ↦ None))  ⇒ Piece ""
  Piece w ? c    ⇒ Piece (w ⧺ text c)

row : F64 × Array F64 → Text
  x, ys ↦ join ([shown (root x), shown (floor x), shown (ceiling x), shown (truncate x), shown (-x), shown (double (single x)), shown (logistic 17 x), show_float x, back x] ⧺ pairs x ys 0) " "

logistic : ℤ × F64 → F64
  n, x  ↦ logistic (n - 1) (3.875 * x * (1.0 - x))   when n > 0
  _, x  ↦ x

pairs : F64 × Array F64 × ℤ → List Text
  _, ys, i  ↦ []   when i ≥ #ys
  x, ys, i  ↦ joined x (item_at ys i) ∷ pairs x ys (i + 1)

joined : F64 × F64 → Text
  x, y ↦ join [shown (x + y), shown (x - y), shown (x * y), shown (x / y), bit (x < y) ⧺ bit (x ≤ y) ⧺ bit (x > y) ⧺ bit (x ≥ y)] " "

bit : Bool → Text
  True   ↦ "1"
  False  ↦ "0"

shown : F64 → Text
  x ↦ is_number x ▷ (True ↦ decimal (residue (float_bits x)); False ↦ "nan")

back : F64 → Text
  x ↦ read_float (show_float x) ▷ (y ↦ bit (same x y); ✗ _ ↦ "unread")
`;

const others = [0, -0, 1.5, 0.1, -3e200, 5e-324, 1e300];
const view = new DataView(new ArrayBuffer(8));
const bits_of = (x: number): bigint => (view.setFloat64(0, x), view.getBigUint64(0));
const float_of = (bits: bigint): number => (view.setBigUint64(0, bits), view.getFloat64(0));
const shown = (x: number): string => (Number.isNaN(x) ? "nan" : `${bits_of(x)}`);
const bit = (yes: boolean): string => (yes ? "1" : "0");

const mixed = Array.from({ length: 200 }, (_, n) => float_of(BigInt.asUintN(64, (BigInt(n) + 1n) * 0x9e3779b97f4a7c15n))).filter(Number.isFinite);
const inputs = [0, -0, 1, -1, 0.5, -2.5, 5e-324, 2 ** -1022, 2 ** -255, -(2 ** -255), 2 ** 256, Number.MAX_VALUE, Infinity, -Infinity, 1e16, 1e23, 2 ** 53 + 2, ...mixed];

const written = (x: number): string => {
  const [digits = "", power = "0"] = Math.abs(x).toExponential().split("e");
  const sign = Object.is(x, -0) || x < 0 ? "-" : "";
  if (!Number.isFinite(x)) return `${sign}infinity`;
  const places = Number(power);
  if (places < -4 || places > 15) return `${sign}${digits}e${places}`;
  const plain = `${Math.abs(x)}`;
  return `${sign}${plain.includes(".") ? plain : `${plain}.0`}`;
};

const logistic = (n: number, x: number): number => (n === 0 ? x : logistic(n - 1, 3.875 * x * (1 - x)));

const row = (x: number): string =>
  [
    ...[Math.sqrt(x), Math.floor(x), Math.ceil(x), Math.trunc(x), -x, Math.fround(x)].map(shown),
    shown(logistic(17, x)),
    written(x),
    "1",
    ...others.map((y) => [x + y, x - y, x * y, x / y].map(shown).concat([x < y, x <= y, x > y, x >= y].map(bit).join("")).join(" ")),
  ].join(" ");

test.each(["debug", "release"])("floats are the same to the last bit as elsewhere in a %s build", (profile) => {
  const root = write_files({ "floats.heron": source });
  const { status, stdout } = run(compiler(), inputs.map((x) => `${bits_of(x)} `).join(""), "run", `--profile=${profile}`, `${root}/floats.heron`);
  expect(status).toBe(0);
  expect(stdout.split("\n")).toEqual(inputs.map(row));
});

const kept = `use std/number/float

Shape = Circle F64 ⊎ Box {wide : F64, high : F32}

pi    = 3.141592653589793
less  = -0.5
ratio = pi / 2
small : F32^3 = [0.1, 2, -1.5]

area : Shape → F64
  Circle r          ↦ pi * r * r
  Box {wide, high}  ↦ wide * double high

scaled : F32 → F32
  x ↦ x * pi * less

spread_out : ∀ A. A × ℤ → Array A
  x, n ↦ freeze (array n x)

sum : Array F64 × ℤ × F64 → F64
  a, i, t  ↦ t   when i ≥ #a
  a, i, t  ↦ sum a (i + 1) (t + item_at a i)

main : Text → Text
  _ ↦ join [show_float (area (Circle 2)), show_float (area (Box 1.5 0.5)), show_single (scaled 2), show_float ratio, show_single (item_at small 0), show_float (sum ([1, 2.5] ⧺ spread_out 0.5 4) 0 0), show_float (float (2^1023 + 1)), show_float (float (-(2^60) - 129)), whole (-2.5), whole 1e20, whole infinity] " "

whole : F64 → Text
  x ↦ whole_part x ▷ (Some n ↦ decimal n; None ↦ "none")
`;

test.each(["debug", "release"])("floats keep their value in constants, data and arrays in a %s build", (profile) => {
  const root = write_files({ "kept.heron": kept });
  const wanted = `${4 * Math.PI} 0.75 -3.1415927 ${Math.PI / 2} 0.1 5.5 8.98846567431158e307 ${written(Number(-(2n ** 60n) - 129n))} -2 100000000000000000000 none`;
  expect(run(compiler(), "", "run", `--profile=${profile}`, `${root}/kept.heron`)).toMatchObject({ status: 0, stdout: wanted });
});

test.each(["F64", "F32"])("a guard can compare an %s that its rule names with `where`", (size) => {
  const root = write_files({
    "main.heron": `main : Text → Text
  _ ↦ asked 1.0 ⧺ asked (-1.0)

asked : ${size} → Text
  x  ↦ "above"   when more > 1.0   where more = x + 1.0
  _  ↦ "below"
`,
  });
  const built = run(compiler(), "", "build", "--profile=release", `${root}/main.heron`, `${root}/program`);
  expect(built.status, built.stderr).toBe(0);
  expect(run(`${root}/program`)).toMatchObject({ status: 0, stdout: "abovebelow" });
});
