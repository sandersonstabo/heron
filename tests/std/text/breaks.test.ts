import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/text/collate
use std/text/line_breaks
use std/text/sentences
use std/text/words
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

answered : Text → Text
  line ↦ split line "|" ▷ ([name, t] ↦ asked name t; _ ↦ "?")

asked : Text × Text → Text
  "words", t      ↦ join (word_pieces t) "|"
  "spoken", t     ↦ join (spoken_words t) "|"
  "sentences", t  ↦ join (sentences t) "|"
  "lines", t      ↦ join (map (line_pieces t) (piece, _ ↦ piece)) "|"
  "wrapped", t    ↦ join (wrapped t 12) "|"
  "sorted", t     ↦ join (sorted (split t " ")) " "
  "levels", t     ↦ split t "=" ▷ ([a, b] ↦ join (map [1, 2, 3] (n ↦ same_at a b n ▷ (True ↦ "same"; False ↦ "different"))) " "; _ ↦ "?")
  "key", t        ↦ join (map (sort_key t Skipped 4) decimal) " "
  _, _            ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "words, with and without what stands between them": [
    ["words|Can't pay 3.50, now", "Can't| |pay| |3.50|,| |now"],
    ["spoken|Ja, 3.5 km i dag!", "Ja|3.5|km|i|dag"],
  ],
  "sentences": [
    ["sentences|It is 3.4 km. He said \"no.\" Then left! e.g. so", "It is 3.4 km. |He said \"no.\" |Then left! |e.g. so"],
    ["sentences|これは。それは？", "これは。|それは？"],
  ],
  "places where a line may break": [
    ["lines|a well-known (big) thing: $3.50 a/b", "a |well-|known |(big) |thing: |$3.50 |a/|b"],
    ["lines|日本語、です。", "日|本|語、|で|す。"],
    ["wrapped|the quick brown fox jumps over it", "the quick|brown fox|jumps over|it"],
  ],
  "order for people": [
    ["sorted|zebra Émile emile Zoë eclair résumé resume Resume", "eclair emile Émile resume Resume résumé zebra Zoë"],
    ["sorted|co-op coop CO-OP cop", "co-op coop CO-OP cop"],
    ["levels|resume=Résumé", "same different different"],
    ["levels|a=A", "same same different"],
    ["levels|a=b", "different different different"],
  ],
  "a key, with a mark on the fourth level and U+FFFE below everything": [
    ["key|a-b", "9349 9380 0 32 32 0 2 2 0 65535 525 65535"],
    ["key|￾a", "512 9349 0 32 32 0 2 2 0 1 65535"],
  ],
};

describe.each(["debug", "release"])("words, sentences, lines and order in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
