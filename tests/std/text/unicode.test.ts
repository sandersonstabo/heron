import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/text/graphemes
use std/text/normalize
use std/text/unicode
use std/number/rational (show_rational)
use std/text/text (characters, split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

answered : Text → Text
  line ↦ split line "|" ▷ ([name, t] ↦ asked name t; _ ↦ "?")

codes : Text → Text
  t ↦ join (map (characters t) (c ↦ decimal (code c))) " "

shown : Bool → Text
  True   ↦ "yes"
  False  ↦ "no"

asked : Text × Text → Text
  "forms", t   ↦ join (map [nfc t, nfd t, nfkc t, nfkd t] codes) " | "
  "cases", t   ↦ join [upper t, lower t, title t, folded t] " | "
  "turkic", t  ↦ join [upper_in t Turkic, lower_in t Turkic] " | "
  "kinds", t   ↦ join (map (characters t) (c ↦ script c ⧺ " " ⧺ shown (is_alphabetic c) ⧺ " " ⧺ (numeric_value c ▷ (Some n ↦ show_rational n; None ↦ "-")))) " | "
  "scripts", t ↦ join (map (characters t) script_code) " "
  "parts", t   ↦ join (graphemes t) " | "
  "width", t   ↦ decimal (columns t)
  "turned", t  ↦ turned_around t
  "same", t    ↦ split t "=" ▷ ([a, b] ↦ shown (same_text a b) ⧺ " " ⧺ shown (same_letters a b); _ ↦ "?")
  _, _         ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "the four normal forms, with marks put in order and Hangul": [
    ["forms|é", "233 | 101 769 | 233 | 101 769"],
    ["forms|ﬁ²", "64257 178 | 64257 178 | 102 105 50 | 102 105 50"],
    ["forms|한", "54620 | 4370 4449 4523 | 54620 | 4370 4449 4523"],
    ["forms|q̣̇", "113 803 775 | 113 803 775 | 113 803 775 | 113 803 775"],
    ["forms|Å", "197 | 65 778 | 197 | 65 778"],
  ],
  "cases that change the length or depend on the neighbours": [
    ["cases|straße", "STRASSE | straße | Straße | strasse"],
    ["cases|ΟΔΥΣΣΕΥΣ ΟΣΑ", "ΟΔΥΣΣΕΥΣ ΟΣΑ | οδυσσευς οσα | Οδυσσευς Οσα | οδυσσευσ οσα"],
    ["cases|ǆ ﬁn", "Ǆ FIN | ǆ ﬁn | ǅ Fin | ǆ fin"],
    ["turkic|Iı iİ", "II İİ | ıı ii"],
  ],
  "scripts, letters and numbers": [
    ["kinds|aЖ漢٣½Ⅷ!", "Latin yes - | Cyrillic yes - | Han yes - | Arabic no 3 | Common no 1/2 | Latin yes 8 | Common no -"],
    ["scripts|aЖ漢٣…\u0301한あ", "Latn Cyrl Hani Arab Zyyy Zinh Hang Hira"],
  ],
  "what a reader sees as one character": [
    ["parts|é👨‍👩‍👧🇳🇴🇸🇪", "é | 👨‍👩‍👧 | 🇳🇴 | 🇸🇪"],
    ["parts|क्षि한국", "क्षि | 한 | 국"],
    ["width|日本 é❤️", "8"],
    ["turned|aé👍🏽", "👍🏽éa"],
  ],
  "the same text written in two ways": [
    ["same|é=é", "yes yes"],
    ["same|Straße=STRASSE", "no yes"],
    ["same|a=b", "no no"],
  ],
};

describe.each(["debug", "release"])("Unicode text in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
