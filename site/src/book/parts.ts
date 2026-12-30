export interface Chapter {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
}

export interface Part {
  readonly title: string;
  readonly intro: string;
  readonly chapters: ReadonlyArray<Chapter>;
}

export const parts: ReadonlyArray<Part> = [
  {
    title: "First steps",
    intro: "Everything you need to write small programs, and to read larger ones.",
    chapters: [
      { slug: "why-heron", title: "Why Heron", summary: "What the language promises, and how this book is built." },
      { slug: "first-program", title: "A first program", summary: "Say hello, and read every symbol in it." },
      { slug: "asking-the-compiler", title: "Asking the compiler", summary: "Read a message, fix a problem, find a function." },
      { slug: "values", title: "Values", summary: "Numbers without an end, text with three lengths, and nothing that changes." },
      { slug: "functions", title: "Functions and rules", summary: "Patterns, guards, and why no case can be left out." },
      { slug: "your-own-data", title: "Your own data", summary: "Tags and fields, and types in which nonsense cannot be written." },
      { slug: "lists", title: "Working with lists", summary: "Change, keep and boil down. What replaces a loop." },
      { slug: "languages-inside", title: "Languages inside Heron", summary: "HTML, SQL and JSON as part of the program, checked with it." },
      { slug: "failures", title: "When things fail", summary: "Failures stand in the type, so nobody forgets them." },
    ],
  },
  {
    title: "Being certain",
    intro: "How a program can be known to be right, and not only believed to be.",
    chapters: [
      { slug: "recursion", title: "Functions that finish", summary: "Recursion, and the promise that it ends." },
      { slug: "ranges", title: "Numbers with limits", summary: "Ranges in types, and a compiler that does the sums." },
      { slug: "laws", title: "Laws", summary: "Say what is true for every input, and see it proved or broken." },
      { slug: "finding-faults", title: "Finding what you missed", summary: "Let Heron look for the inputs that nobody thought of." },
    ],
  },
  {
    title: "Machines",
    intro: "Things that remember. States, inputs and what comes next.",
    chapters: [
      { slug: "machines", title: "States and transitions", summary: "Mealy's idea, and the case that nobody wrote down." },
      { slug: "endings", title: "The end of the input", summary: "One last answer, and what was still unfinished." },
      { slug: "composing", title: "Machines in a row", summary: "Large jobs as a chain of small ones." },
      { slug: "claims", title: "What never happens", summary: "Claims about every state that can be reached." },
    ],
  },
  {
    title: "The outside world",
    intro: "Files, clocks and other people, without giving up on certainty.",
    chapters: [
      { slug: "scripts", title: "Scripts and tasks", summary: "Why doing something is a value." },
      { slug: "ports", title: "Ports", summary: "Every way out of the program stands in its type." },
      { slug: "answering-ports", title: "Answering ports yourself", summary: "Test without a disk, a network or a clock." },
      { slug: "side-by-side", title: "Side by side", summary: "Start, wait, give up, and clean up." },
      { slug: "services", title: "Sharing state", summary: "Machines that several tasks can ask." },
    ],
  },
  {
    title: "Larger programs",
    intro: "Walls inside a program, other people's code, and a project from start to finish.",
    chapters: [
      { slug: "modules", title: "Files and modules", summary: "What a file gives, and what it keeps to itself." },
      { slug: "packages", title: "Other people's code", summary: "A library is a git repository, and its types say what it can do." },
      { slug: "any-type", title: "Any type at all", summary: "Write it once, and learn why knowing less promises more." },
      { slug: "shapes", title: "Data in and out", summary: "The compiler describes your types, so JSON writes itself." },
      { slug: "databases", title: "Databases", summary: "Queries that are checked before there is a database." },
      { slug: "your-own-language", title: "A language of your own", summary: "How html and sql work, and how to make the next one." },
      { slug: "web-service", title: "Project: a web service", summary: "Pages, JSON, shared state and tests, put together." },
    ],
  },
  {
    title: "Under the surface",
    intro: "How the promises are kept. More technical with every chapter, and nothing you need on the first day.",
    chapters: [
      { slug: "termination", title: "How it knows that you finish", summary: "Measures, circles of calls, and what Turing said." },
      { slug: "proving-laws", title: "How a law is proved", summary: "Induction, made-up inputs, and small counterexamples." },
      { slug: "memory", title: "Memory without a collector", summary: "Counting, lending, and writing the new list into the old one." },
      { slug: "used-once", title: "Used exactly once", summary: "Types for things that must be finished, and arrays that change." },
      { slug: "modular-numbers", title: "Numbers that go round", summary: "Clocks, hashes and the arithmetic of keys." },
      { slug: "secrets", title: "Secrets", summary: "Numbers you can calculate with and never tell." },
      { slug: "arrays-and-cores", title: "Arrays and every core", summary: "Fast, without giving up on being right." },
      { slug: "source-to-machine", title: "From text to machine code", summary: "Every station on the way, with no other tool involved." },
      { slug: "calling-c", title: "Calling C, and being called", summary: "A narrow door, in both directions." },
      { slug: "kernel", title: "The kernel", summary: "What a program means, written down as mathematics." },
      { slug: "live-replacement", title: "Changing a running program", summary: "Why heron dev can do it safely." },
      { slug: "limits", title: "Where the promises end", summary: "What is not proved, not checked, or not there yet." },
    ],
  },
  {
    title: "The tools",
    intro: "Why the compiler, the linter and the formatter do what they do.",
    chapters: [
      { slug: "the-compiler", title: "Questions for the compiler", summary: "Why so strict, why no warnings, why no comments." },
      { slug: "the-linter", title: "The linter", summary: "Suggestions that come with a proof or a measurement." },
      { slug: "the-formatter", title: "The formatter", summary: "No settings, and the reasons for every line break." },
    ],
  },
];
