import { Data } from "effect";

export type Run = Data.TaggedEnum<{
  Exact: { readonly words: ReadonlyArray<string>; readonly input: string };
  Varies: { readonly words: ReadonlyArray<string> };
  Session: {};
}>;

export const Run = Data.taggedEnum<Run>();

export interface Recipe {
  readonly slug: string;
  readonly run: Run;
}

export interface Chapter {
  readonly slug: string;
  readonly title: string;
  readonly intro: string;
  readonly recipes: ReadonlyArray<Recipe>;
}

const exact = (slug: string, ...words: ReadonlyArray<string>): Recipe => ({ slug, run: Run.Exact({ words, input: "" }) });
const piped = (slug: string, input: string, ...words: ReadonlyArray<string>): Recipe => ({ slug, run: Run.Exact({ words, input }) });
const varies = (slug: string): Recipe => ({ slug, run: Run.Varies({ words: [] }) });
const session = (slug: string): Recipe => ({ slug, run: Run.Session() });

export const chapters: ReadonlyArray<Chapter> = [
  {
    slug: "basics",
    title: "Basics",
    intro: "Start a program, read its input, and handle what can go wrong.",
    recipes: [
      exact("hello", "Ada", "Bo"),
      piped("filter", "a heron\nstands still\n"),
      exact("options", "--loud", "--output=card.txt", "ada"),
      exact("failures"),
      exact("machine"),
    ],
  },
  {
    slug: "text",
    title: "Text",
    intro: "Search, change, measure and compare text.",
    recipes: [
      piped("count-words", "the heron saw the fish and the fish saw the heron\n"),
      exact("find-with-regex"),
      exact("replace-with-regex"),
      exact("template"),
      exact("wrap"),
      exact("graphemes"),
      exact("did-you-mean"),
      exact("diff"),
    ],
  },
  {
    slug: "collections",
    title: "Collections",
    intro: "Lists, maps, sets and queues. All of them are values, so changing one gives a new one.",
    recipes: [
      exact("sort-records"),
      exact("group-and-total"),
      exact("nearest-key"),
      exact("compare-sets"),
      exact("priority-queue"),
      exact("use-every-core"),
    ],
  },
  {
    slug: "algorithms",
    title: "Algorithms",
    intro: "Known methods from the standard library, applied to small problems.",
    recipes: [exact("shortest-path"), exact("dependency-order"), exact("search-an-answer")],
  },
  {
    slug: "numbers",
    title: "Numbers",
    intro: "Exact arithmetic, chance and a little mathematics.",
    recipes: [
      exact("money"),
      exact("fractions"),
      exact("big-integers"),
      exact("random"),
      exact("statistics"),
      exact("linear-equations"),
    ],
  },
  {
    slug: "time",
    title: "Dates and time",
    intro: "Calendars, clocks, zones and schedules.",
    recipes: [exact("dates"), exact("time-zones"), exact("durations"), exact("schedules"), varies("measure")],
  },
  {
    slug: "files",
    title: "Files",
    intro: "Read, write and look for files. Each signature shows which of these a program can do.",
    recipes: [
      exact("read-and-write", "quiet.txt", "loud.txt"),
      piped("line-by-line", "a heron\nan egret\nthe heron again\n", "heron"),
      exact("find-files", "pond", "**/*.txt"),
      exact("replace-safely", "settings.toml", "workers = 8"),
      session("append-to-a-log"),
      exact("checksum", "reeds.txt"),
    ],
  },
  {
    slug: "formats",
    title: "Data formats",
    intro: "Turn text and bytes into your own types and back. The compiler works out how from the type.",
    recipes: [
      exact("json-to-records"),
      exact("json-without-a-type"),
      exact("csv"),
      exact("toml-settings"),
      exact("yaml"),
      exact("xml"),
      exact("markdown-to-html"),
      exact("binary-layout"),
    ],
  },
  {
    slug: "archives",
    title: "Compression and archives",
    intro: "Make content smaller, and pack many files into one.",
    recipes: [exact("gzip"), exact("zip"), exact("tar-gz", "notes.tar.gz", "one.txt", "two.txt")],
  },
  {
    slug: "encoding",
    title: "Encoding and ids",
    intro: "Write bytes as text, and make names that nobody else has.",
    recipes: [exact("base64-and-hex"), varies("unique-ids")],
  },
  {
    slug: "cryptography",
    title: "Cryptography",
    intro: "Keep secrets and prove who wrote something. Keys have a type of their own that cannot be printed or compared by accident.",
    recipes: [
      exact("store-a-password"),
      exact("encrypt-a-message"),
      exact("sign-with-a-shared-key"),
      varies("sign-with-a-key-pair"),
      exact("json-web-token"),
    ],
  },
  {
    slug: "web",
    title: "Web",
    intro: "Clients, servers and pages.",
    recipes: [
      exact("take-a-url-apart"),
      session("fetch-json"),
      session("serve-http"),
      session("keep-state-in-a-server"),
      exact("build-html"),
    ],
  },
  {
    slug: "concurrency",
    title: "Concurrency and processes",
    intro: "Do several things at once, share state, and work with other programs.",
    recipes: [
      exact("run-side-by-side"),
      exact("give-up-after-a-while"),
      exact("share-state"),
      exact("run-a-program"),
      session("stop-on-a-signal"),
    ],
  },
  {
    slug: "databases",
    title: "Databases",
    intro: "Queries that are read and checked while the program is compiled.",
    recipes: [exact("build-sql"), exact("check-queries"), session("postgres-transaction")],
  },
  {
    slug: "testing",
    title: "Testing",
    intro: "Say what must hold, replace the outside world, and measure.",
    recipes: [session("state-a-law"), exact("fake-the-outside"), varies("benchmark")],
  },
];
