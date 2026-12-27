import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/encoding/hex
use std/text/text (split)
use std/time/cron
use std/time/instant
use std/time/iso8601
use std/time/zone

oslo = "545a69663200000000000000000000000000000000000000000000000000000000000000000000010000000100000000000000545a6966320000000000000000000000000000000000000000000000000000000000003a000000030000000dffffffff72ee246cffffffff9b27e300ffffffff9bd47b60ffffffffc8b74d60ffffffffcce74b10ffffffffcda91790ffffffffcea24310ffffffffcf923410ffffffffd0822510ffffffffd1721610ffffffffd2620710ffffffffebaf2090ffffffffeca84c10ffffffffed983d10ffffffffee882e10ffffffffef781f10fffffffff0681010fffffffff1580110fffffffff247f210fffffffff337e310fffffffff427d410fffffffff517c510fffffffff610f090fffffffff72f0610fffffffff7f0d29000000000134d4410000000001433fa90000000001523eb90000000001613dc90000000001703cd900000000017f3be900000000018e3af900000000019d3a090000000001ac39190000000001bbcbd10000000001cacae10000000001d9c9f10000000001e8c9010000000001f7c811000000000206c721000000000215c631000000000224c541000000000233c451000000000242c361000000000251c271000000000260c181000000000270543900000000027f534900000000028e525900000000029d51690000000002ac50790000000002bb4f890000000002ca4e990000000002d94da90000000002e84cb90000000002f74bc90000000003064ad9000000000315dd9100201020102010201020102010201020102010201020102010201020102010201020102010201020102010201020102010201020102010201020100000a14000000001c20010400000e1000094c4d54004345535400434554000a4345542d31434553542c4d332e352e302c4d31302e352e302f330a"

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

answered : Text → Text
  line ↦ split line "|" ▷ ([place, name, t] ↦ place_named place ▷ (zone ↦ asked zone (split name " ") t; ✗ NotZone why ↦ why); _ ↦ "?")

place_named : Text → Zone ✗ NotZone
  "Oslo"   ↦ from_hex oslo ▷ (src ↦ zone_from_bytes src; ✗ _ ✗ NotZone "no bytes")
  "short"  ↦ from_hex oslo ▷ (src ↦ zone_from_bytes (array_from src 200); ✗ _ ✗ NotZone "no bytes")
  rule     ↦ zone_from_rule rule

array_from : Array Byte × ℤ → Array Byte
  src, n ↦ part src 0 n

moment : Text → Instant
  t ↦ read_stamp t ▷ (found ↦ instant_of found ▷ (Some at ↦ at; None ↦ Instant 0); ✗ _ ↦ Instant 0)

shown : Maybe Instant × Zone → Text
  Some at, zone  ↦ show_in_zone zone at
  None, _        ↦ "never"

asked : Zone × List Text × Text → Text
  zone, ["at"], t     ↦ offset_at zone (moment t) ▷ (offset ↦ show_in_zone zone (moment t) ⧺ " " ⧺ offset.name)
  zone, ["next"], t   ↦ shown (next_change zone (moment t)) zone
  zone, ["local"], t  ↦ read_stamp t ▷ (
      Stamp civil _ ↦ local_times zone civil ▷ (
          Once at ↦ show_in_zone zone at;
          Twice a b ↦ show_in_zone zone a ⧺ " and " ⧺ show_in_zone zone b;
          Skipped at ↦ "skipped at " ⧺ show_in_zone zone at ⧺ ", so " ⧺ show_in_zone zone (instant_in zone civil));
      ✗ _ ↦ "?")
  zone, fields, t     ↦ cron (join fields " ") ▷ (schedule ↦ shown (next_time schedule zone (moment t)) zone; ✗ NotCron why ↦ why)
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "a zone from its file, before, between and after the changes it lists": [
    ["Oslo|at|1890-01-01T00:00Z", "1890-01-01T00:43:00+00:43 LMT"],
    ["Oslo|at|1943-07-01T00:00Z", "1943-07-01T02:00:00+02:00 CEST"],
    ["Oslo|at|2024-07-01T12:00Z", "2024-07-01T14:00:00+02:00 CEST"],
    ["Oslo|at|2500-01-01T00:00Z", "2500-01-01T01:00:00+01:00 CET"],
    ["Oslo|next|2024-01-01T00:00Z", "2024-03-31T03:00:00+02:00"],
    ["Oslo|next|2060-07-01T00:00Z", "2060-10-31T02:00:00+01:00"],
  ],
  "local times that come twice or never": [
    ["Oslo|local|2024-10-27T02:30", "2024-10-27T02:30:00+02:00 and 2024-10-27T02:30:00+01:00"],
    ["Oslo|local|2024-03-31T02:30", "skipped at 2024-03-31T03:00:00+02:00, so 2024-03-31T03:30:00+02:00"],
    ["Oslo|local|2024-06-01T10:00", "2024-06-01T10:00:00+02:00"],
  ],
  "zones from rules, also south of the equator and with negative times": [
    ["AEST-10AEDT,M10.1.0,M4.1.0/3|at|2024-01-01T00:00Z", "2024-01-01T11:00:00+11:00 AEDT"],
    ["<-02>2<-01>,M3.5.0/-1,M10.5.0/0|next|2024-01-01T00:00Z", "2024-03-31T00:00:00-01:00"],
    ["XXX3EDT4,0/0,J365/23|next|2024-01-01T00:00Z", "never"],
    ["EST5EDT|at|2024-01-01T00:00Z", "`EST5EDT` is not a rule for a time zone"],
    ["short|at|2024-01-01T00:00Z", "the file ends too early"],
  ],
  "schedules, where day and weekday are either or": [
    ["UTC0|0 0 13 * fri|2024-01-02T00:00Z", "2024-01-05T00:00:00Z"],
    ["UTC0|0 0 */13 * fri|2024-01-02T00:00Z", "2024-03-01T00:00:00Z"],
    ["UTC0|@monthly|2024-01-31T10:00Z", "2024-02-01T00:00:00Z"],
    ["UTC0|0 0 30 2 *|2024-01-01T00:00Z", "never"],
  ],
  "schedules when the clock changes: late instead of never, and once instead of twice": [
    ["Oslo|30 2 * * *|2024-03-30T12:00Z", "2024-03-31T03:00:00+02:00"],
    ["Oslo|30 2 * * *|2024-10-26T12:00Z", "2024-10-27T02:30:00+02:00"],
    ["Oslo|30 2 * * *|2024-10-27T00:30Z", "2024-10-28T02:30:00+01:00"],
    ["Oslo|*/30 * * * *|2024-10-27T00:30Z", "2024-10-27T02:00:00+01:00"],
  ],
  "schedules that are wrong": [
    ["UTC0|60 * * * *|x", "`60` is not a minute from 0 to 59"],
    ["UTC0|* * * *|x", "a schedule has five fields: minute, hour, day, month and weekday"],
  ],
};

describe.each(["debug", "release"])("time zones and schedules in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
