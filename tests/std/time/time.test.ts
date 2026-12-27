import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/number/integer (whole)
use std/text/text (split)
use std/time/calendar
use std/time/duration
use std/time/instant
use std/time/iso8601

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

answered : Text → Text
  line ↦ split line " " ▷ (name ∷ rest ↦ asked name rest; [] ↦ "?")

number : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

day : Text → Day
  t ↦ read_day t ▷ (found ↦ found; ✗ _ ↦ Day 0 1 1)

shown : Maybe Day → Text
  Some found  ↦ show_day found
  None        ↦ "none"

again : Span → Text
  FromTo a b      ↦ "from " ⧺ show_stamp a ⧺ " to " ⧺ show_stamp b
  FromFor a time  ↦ "from " ⧺ show_stamp a ⧺ " for " ⧺ show_period time
  ForTo time a    ↦ "for " ⧺ show_period time ⧺ " to " ⧺ show_stamp a
  Again n inside  ↦ (n ▷ (Some n ↦ decimal n; None ↦ "any")) ⧺ " times " ⧺ again inside

asked : Text × List Text → Text
  "day", [t]            ↦ read_day t ▷ (found ↦ join [show_day found, show_week_day found, show_year_day found] " "; ✗ _ ↦ "wrong")
  "stamp", [t]          ↦ read_stamp t ▷ (found ↦ show_stamp found ⧺ " " ⧺ (instant_of found ▷ (Some at ↦ show_in_utc at; None ↦ "nowhere")); ✗ _ ↦ "wrong")
  "period", [t, on]     ↦ read_period t ▷ (time ↦ show_period time ⧺ " " ⧺ show_civil (civil_later (midnight (day on)) time); ✗ _ ↦ "wrong")
  "span", [t]           ↦ read_span t ▷ (found ↦ again found; ✗ _ ↦ "wrong")
  "months", [t, n]      ↦ show_day (months_later (day t) (number n))
  "nth", [y, m, on, n]  ↦ shown (nth_weekday (number y) (number m) (number on) (number n))
  "easter", [y]         ↦ show_day (easter (number y))
  "for", [t]            ↦ read_duration t ▷ (Duration n ↦ decimal n ⧺ " " ⧺ show_duration (Duration n); ✗ _ ↦ "wrong")
  "leap", [t]           ↦ read_stamp t ▷ (Stamp civil _ ↦ leap_seconds (instant_from_utc civil) ▷ (Some n ↦ decimal n; None ↦ "none"); ✗ _ ↦ "wrong")
  _, _                  ↦ "?"
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "days by month, by week and by number": [
    ["day 2020-12-31", "2020-12-31 2020-W53-4 2020-366"],
    ["day 20210103", "2021-01-03 2020-W53-7 2021-003"],
    ["day 2020-W53-5", "2021-01-01 2020-W53-5 2021-001"],
    ["day 2020366", "2020-12-31 2020-W53-4 2020-366"],
    ["day -000044-03-15", "-000044-03-15 -000044-W11-4 -000044-075"],
    ["day 2021-W53-1", "wrong"],
    ["day 2021-02-29", "wrong"],
  ],
  "moments with parts of any unit and offsets": [
    ["stamp 2024-02-29T12:30:15.25+05:30", "2024-02-29T12:30:15.250+05:30 2024-02-29T07:00:15.250Z"],
    ["stamp 20240229T1230,5Z", "2024-02-29T12:30:30Z 2024-02-29T12:30:30Z"],
    ["stamp 2024-02-28T24:00Z", "2024-02-29T00:00:00Z 2024-02-29T00:00:00Z"],
    ["stamp 2016-12-31T23:59:60Z", "2017-01-01T00:00:00Z 2017-01-01T00:00:00Z"],
    ["stamp 2024-01-01T12:30:60Z", "wrong"],
    ["stamp 2024-01-01", "2024-01-01T00:00:00 nowhere"],
  ],
  "periods, where months come first and end with their month": [
    ["period P1M 2024-01-31", "P1M 2024-02-29T00:00:00"],
    ["period P1Y2M3DT4H5M6.7S 2023-12-30", "P1Y2M3DT4H5M6.700S 2025-03-03T04:05:06.700"],
    ["period P2W 2024-02-20", "P14D 2024-03-05T00:00:00"],
    ["period -PT0.5S 2024-01-01", "-PT0.500S 2023-12-31T23:59:59.500"],
    ["period P 2024-01-01", "wrong"],
    ["period PT1H2D 2024-01-01", "wrong"],
  ],
  "spans, also repeated": [
    ["span 2007-03-01T13:00Z/P1Y", "from 2007-03-01T13:00:00Z for P1Y"],
    ["span R5/P1D/2008-03-01", "5 times for P1D to 2008-03-01T00:00:00"],
    ["span R/2008-03-01/2008-03-02", "any times from 2008-03-01T00:00:00 to 2008-03-02T00:00:00"],
    ["span P1D/P1D", "wrong"],
  ],
  "days found by counting": [
    ["months 2024-02-29 -12", "2023-02-28"],
    ["months 2023-11-30 3", "2024-02-29"],
    ["nth 2024 3 7 -1", "2024-03-31"],
    ["nth 2024 2 4 5", "2024-02-29"],
    ["nth 2024 2 5 5", "none"],
    ["easter 2024", "2024-03-31"],
    ["easter 2038", "2038-04-25"],
  ],
  "lengths of time in short": [
    ["for 1h30m0.5s", "5400500000000 1h30m0.5s"],
    ["for -90s", "-90000000000 -1m30s"],
    ["for 1.5us", "1500 0.0000015s"],
    ["for 0.5ns", "wrong"],
    ["for 5", "wrong"],
  ],
  "seconds added to the clocks of the world": [
    ["leap 1971-12-31", "none"],
    ["leap 2016-12-31T23:59:59", "36"],
    ["leap 2017-01-01", "37"],
  ],
};

describe.each(["debug", "release"])("days, lengths of time and ISO 8601 in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
