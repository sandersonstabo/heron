import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/id/snowflake
use std/id/ulid
use std/id/uuid
use std/number/integer (whole)
use std/number/random
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

answered : Text → Text
  line ↦ split line " " ▷ (
      ["uuid", t] ↦ read_uuid t ▷ (id ↦ join [show_uuid id, decimal (version id), milliseconds_in id ▷ (Some n ↦ decimal n; None ↦ "-")] " "; ✗ _ ↦ "wrong");
      ["named", t] ↦ show_uuid (uuid_v3 dns_names t) ⧺ " " ⧺ show_uuid (uuid_v5 dns_names t);
      ["random", seed] ↦ uuid_v4 (xoshiro (number seed)) ▷ (id, _ ↦ join [decimal (version id), decimal (scalars (show_uuid id))] " ");
      "sevens" ∷ times ↦ sevens nil (map times number) (xoshiro 1) ▷ (ids ↦ risen ids; ✗ UuidTime at ↦ "no time " ⧺ decimal at);
      "ulids" ∷ times ↦ ulids (Ulid 0) (map times number) (xoshiro 1) ▷ (ids ↦ join ids " "; ✗ UlidTime at ↦ "no time " ⧺ decimal at);
      ["ulid", t] ↦ read_ulid t ▷ (id ↦ show_ulid id ⧺ " " ⧺ decimal (ulid_milliseconds id); ✗ _ ↦ "wrong");
      "flakes" ∷ machine ∷ times ↦ maker (Layout 0 1 2 1) (number machine) None ▷ (from ↦ join (flakes from (map times number)) " "; ✗ NoMachine n ↦ "no machine " ⧺ decimal n; ✗ WrongMachine n ↦ "wrong machine " ⧺ decimal n);
      ["parts", id] ↦ id_parts discord (number id) ▷ (Parts a b c ↦ join (map [a, b, c] decimal) " ");
      _ ↦ "?")

sevens : Uuid × List ℤ × Random → List Uuid ✗ UuidTime
  _, [], _                   ↦ []
  last, time ∷ rest, random  ↦ uuid_v7_after last time random ▷ (id, random ↦ id ∷ sevens id rest random)

risen : List Uuid → Text
  a ∷ b ∷ rest  ↦ a < b ▷ (True ↦ risen (b ∷ rest); False ↦ "falls")
  _             ↦ "rises"

ulids : Ulid × List ℤ × Random → List Text ✗ UlidTime
  _, [], _                   ↦ []
  last, time ∷ rest, random  ↦ ulid_after last time random ▷ (id, random ↦ show_ulid id ∷ ulids id rest random)

flakes : Maker × List ℤ → List Text
  _, []              ↦ []
  from, time ∷ rest  ↦ next_id from time ▷ (Made id from ↦ decimal id ∷ flakes from rest; TooEarly at ↦ ("wait:" ⧺ decimal at) ∷ flakes from rest; TooLate ↦ ["too late"])
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "UUIDs in every way they are written, and the time inside": [
    ["uuid 017F22E2-79B0-7CC3-98C4-DC0C0C07398F", "017f22e2-79b0-7cc3-98c4-dc0c0c07398f 7 1645557742000"],
    ["uuid {1ec9414c-232a-6b00-b3c8-9f6bdeced846}", "1ec9414c-232a-6b00-b3c8-9f6bdeced846 6 1645557742000"],
    ["uuid urn:uuid:c232ab00-9414-11ec-b3c8-9f6bdeced846", "c232ab00-9414-11ec-b3c8-9f6bdeced846 1 1645557742000"],
    ["uuid 919108f752d133205bacf847db4148a8", "919108f7-52d1-3320-5bac-f847db4148a8 3 -"],
    ["uuid 919108f7-52d1-3320-5bacf847db4148a8", "wrong"],
    ["uuid {919108f7-52d1-4320-9bac-f847db4148a8", "wrong"],
  ],
  "UUIDs from names, the examples of RFC 9562": [
    ["named www.example.com", "5df41881-3aed-3515-88a7-2f4a814cf09e 2ed6657d-e927-568b-95e1-2665a8aea6a2"],
  ],
  "UUIDs from chance and in order of time, also when the clock stands or goes back": [
    ["random 7", "4 36"],
    ["sevens 1700000000000 1700000000000 1699999999999 1700000000001", "rises"],
    ["sevens 281474976710656", "no time 281474976710656"],
  ],
  "ULIDs count up inside a millisecond": [
    ["ulids 1469918176385 1469918176385 1469918176386", "01ARYZ6S41QX1CZHEGFXQG7GMV 01ARYZ6S41QX1CZHEGFXQG7GMW 01ARYZ6S42QW41K8VXAXBTNX90"],
    ["ulids -1", "no time -1"],
    ["ulids 281474976710656", "no time 281474976710656"],
    ["ulid 01arz3ndektsv4rrffq69g5fav", "01ARZ3NDEKTSV4RRFFQ69G5FAV 1469922850259"],
    ["ulid O1ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAV 1469922850259"],
    ["ulid 8ZZZZZZZZZZZZZZZZZZZZZZZZZ", "wrong"],
    ["ulid 01ARZ3NDEKTSV4RRFFQ69G5FAU", "wrong"],
  ],
  "snowflakes wait when a tick is used up or the clock goes back": [
    ["flakes 3 5 5 5 6 5 7", "46 47 wait:6 54 wait:7 62"],
    ["flakes 4 5", "no machine 4"],
    ["flakes 3 -5 2305843009213693951 2305843009213693952", "wait:0 18446744073709551614 too late"],
    ["parts 175928847299117063", "1462015105796 32 7"],
  ],
};

describe.each(["debug", "release"])("ids in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
