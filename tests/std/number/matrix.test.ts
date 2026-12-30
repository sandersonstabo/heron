import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/number/matrix as m
use std/number/matrix (Halves, Matrix, NoAnswer, Singular, Turned)
use std/number/float (read_float, show_float)
use std/data/array (list_of, array_of)
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → F64
  t ↦ read_float t ▷ (n ↦ n; ✗ _ ↦ 0.0)

row_text : List F64 → Text
  xs ↦ join (map xs show_float) " "

shown : Matrix → Text
  a ↦ join (map (m.to_rows a) row_text) "/"

read : Text → Matrix ✗ NoAnswer
  t ↦ m.from_rows (map (split t "/") (line ↦ map (split line " ") number))

answered : Text → Text
  line ↦ split line "|" ▷ ([name, a, b] ↦ asked name (read a) (read b) ▷ (t ↦ t; ✗ _ ↦ "none"); _ ↦ "")

asked : Text × Matrix × Matrix → Text ✗ NoAnswer
  "times", a, b    ↦ shown (m.times a b)
  "solve", a, b    ↦ shown (m.solve a b)
  "inverse", a, _  ↦ shown (m.inverse a)
  "det", a, _      ↦ row_text [m.determinant a, m.trace a, m.size_of a]
  "power", a, _    ↦ shown (m.power a 5)
  "chol", a, _     ↦ shown (m.cholesky a)
  "qr", a, _       ↦ m.orthogonal a ▷ (Halves q r ↦ shown q ⧺ "|" ⧺ shown r)
  "least", a, b    ↦ shown (m.least_squares a b)
  "sym", a, _      ↦ m.symmetric a ▷ (Turned w v ↦ row_text (list_of w) ⧺ "|" ⧺ shown v)
  "svd", a, _      ↦ m.singular a ▷ (Singular u s v ↦ shown u ⧺ "|" ⧺ row_text (list_of s) ⧺ "|" ⧺ shown v)
  "rank", a, _     ↦ decimal (m.rank a)
  "pinv", a, _     ↦ shown (m.pseudo_inverse a)
  "eig", a, _      ↦ join (map (m.eigenvalues a) (x, y ↦ row_text [x, y])) "/"
  "other", a, b    ↦ join [shown (m.plus a b), shown (m.minus a b), shown (m.scaled a 2.0), shown (m.transposed a), row_text (list_of (m.times_vector a (array_of [1.0, 2.0, 3.0])))] "|"
  _, _, _          ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "products, powers and determinants": [
    ["times|1.0 2.0/3.0 4.0|5.0 6.0/7.0 8.0", "19.0 22.0/43.0 50.0"],
    ["power|1.0 1.0/1.0 0.0|0.0", "8.0 5.0/5.0 3.0"],
    ["det|2.0 0.0 1.0/0.0 3.0 0.0/1.0 0.0 1.0|0.0", "3.0 6.0 4.0"],
  ],
  "equations with one answer, and with none": [
    ["solve|0.0 2.0/1.0 0.0|4.0/3.0", "3.0/2.0"],
    ["solve|1.0 2.0/2.0 4.0|1.0/2.0", "none"],
    ["inverse|4.0 0.0/0.0 0.5|0.0", "0.25 0.0/0.0 2.0"],
    ["least|1.0 0.0/0.0 2.0/0.0 0.0|3.0/4.0/9.0", "3.0/2.0"],
  ],
  "rows and shapes that do not fit": [
    ["det|1.0 2.0/3.0|0.0", "none"],
    ["times|1.0 2.0|3.0 4.0", "none"],
    ["power|1.0 2.0|0.0", "none"],
  ],
  "factors": [
    ["chol|4.0 2.0/2.0 10.0|0.0", "2.0 0.0/1.0 3.0"],
    ["chol|1.0 2.0/2.0 1.0|0.0", "none"],
    ["qr|0.0 3.0/2.0 0.0|0.0", "0.0 1.0/1.0 0.0|2.0 0.0/0.0 3.0"],
  ],
  "values and directions that a matrix only stretches": [
    ["sym|2.0 0.0/0.0 5.0|0.0", "5.0 2.0|0.0 1.0/1.0 0.0"],
    ["eig|0.0 1.0/-1.0 0.0|0.0", "0.0 0.9999999999999996/0.0 -1.0"],
    ["svd|0.0 3.0/2.0 0.0/0.0 0.0|0.0", "1.0 0.0/0.0 1.0/0.0 0.0|3.0 2.0|0.0 1.0/1.0 0.0"],
    ["rank|1.0 2.0 3.0/2.0 4.0 6.0/1.0 0.0 1.0|0.0", "2"],
    ["pinv|2.0 0.0/0.0 0.0/0.0 4.0|0.0", "0.5 0.0 0.0/0.0 0.0 0.25"],
  ],
};

describe.each(["debug", "release"])("float matrices in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
