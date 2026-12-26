import { Effect, Option } from "effect";
import { expect, test } from "vitest";
import { build_text, run } from "../heron.ts";

const pieces = ["{", "}", "[", "]", ",", ":", '"a"', '"\\u00e9\\n"', '"\\ud83d\\ude00"', '"\\ud83d"', "0", "-1", "1.50", "2e3", "01", "-", "true", "null", "tru", " ", "\n", '"', "\\"];
const next = (seed: number) => (seed * 1103515245 + 12345) % 2147483648;

const random_text = (seed: number) => {
  const state = { seed };
  const pick = (count: number) => (state.seed = next(state.seed)) % count;
  const value = (depth: number): string => {
    const kind = pick(depth > 3 ? 6 : 10);
    const many = () => Array.from({ length: pick(4) });
    if (kind < 6) return ["0", "-12", "3.25e-1", '"x\\"\\u0001é"', "false", "null"][kind] ?? "";
    if (kind < 8) return `[${many().map(() => value(depth + 1)).join(", ")}]`;
    return `{${many().map((_, index) => `"${index}": ${value(depth + 1)}`).join(",")}}`;
  };
  const text = value(0);
  const at = pick(text.length + 1);
  return seed % 3 === 0 ? text : `${text.slice(0, at)}${pieces[pick(pieces.length)]}${text.slice(at + pick(3))}`;
};

const parsed = (text: string): string | undefined =>
  Effect.try(() => JSON.stringify(JSON.parse(text, (_, value: unknown) => (typeof value === "number" ? 0 : value)))).pipe(Effect.option, Effect.map(Option.getOrUndefined), Effect.runSync);

test("accepts the same texts as JSON.parse and means the same by them", () => {
  const program = build_text(`use std/format/json
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\u{1}") shown) "\\u{1}"

shown : Text → Text
  t ↦ parse_json t ▷ (json ↦ json_text json; ✗ _ ↦ "no")
`, "build");
  const lone_half = /\\ud83d(?!\\ude00)/u;
  const texts = Array.from({ length: 3000 }, (_, seed) => random_text(seed + 1)).filter((text) => !lone_half.test(text));
  const { stdout } = run(program, texts.join("\u0001"));
  const answers = stdout.split("\u0001");
  expect(answers).toHaveLength(texts.length);
  const differing = texts.flatMap((text, index) => {
    const answer = answers[index] ?? "";
    const wanted = parsed(text);
    return (answer === "no" ? undefined : parsed(answer)) === wanted ? [] : [{ text, answer, wanted }];
  });
  expect(differing).toEqual([]);
  expect(texts.filter((text) => parsed(text) === undefined).length).toBeGreaterThan(500);
});
