import { expect, test } from "vitest";
import { build_text, run } from "../heron.ts";

const atoms = ["a", "b", ".", "[ab]", "[^a]", "\\w", "\\b", "^", "$", "(a|b)", "(?:ab)", "(a*)b", "c"];
const marks = ["", "", "*", "+", "?", "*?", "+?", "{2}", "{1,2}", "{0,1}?"];
const next = (seed: number) => (seed * 1103515245 + 12345) % 2147483648;

const cases = Array.from({ length: 1500 }, (_, index) => {
  const state = { seed: index * 7919 + 1 };
  const pick = <A>(options: ReadonlyArray<A>, fallback: A): A => options[Math.floor((state.seed = next(state.seed)) / 65536) % options.length] ?? fallback;
  const part = () => {
    const atom = pick(atoms, "a");
    return ["\\b", "^", "$"].includes(atom) ? atom : atom + pick(marks, "");
  };
  const pattern = Array.from({ length: 1 + pick([0, 1, 2, 3], 0) }, part).join("") + (pick([0, 0, 1], 0) ? `|${part()}` : "");
  const text = Array.from({ length: pick([0, 1, 3, 6, 9], 3) }, () => pick(["a", "b", "c", " "], "a")).join("");
  return { pattern, text };
});

test("finds the same matches as the regular expressions of JavaScript", () => {
  const program = build_text(`use std/data/list (item)
use std/text/regex
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") found_in) "\\n"

found_in : Text → Text
  row ↦ split row "\\t" ▷ (
      [pattern_text, t] ↦ join (map (all_matches (regex_from pattern_text ▷ (r ↦ r; ✗ _ ↦ regex⟦never⟧)) t) (m ↦ decimal m.start ⧺ "," ⧺ decimal m.end)) ";";
      _ ↦ "")
`, "build");
  const answers = run(program, cases.map(({ pattern, text }) => `${pattern}\t${text}`).join("\n")).stdout.split("\n");
  const differing = cases.flatMap(({ pattern, text }, index) => {
    const wanted = [...text.matchAll(new RegExp(pattern, "gu"))].map((match) => `${match.index},${match.index + match[0].length}`).join(";");
    return answers[index] === wanted ? [] : [{ pattern, text, answer: answers[index], wanted }];
  });
  expect(differing).toEqual([]);
});
