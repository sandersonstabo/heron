<script lang="ts">
  import heron from "#lib/heron.webp";
  import Term from "#lib/term.svelte";
</script>

<svelte:head>
  <title>Heron programming language</title>
</svelte:head>

<div class="landing">
<main>
  <h1>Heron programming language</h1>
  <p>Heron is a functional language built around pure functions and state machines. In <Term id="mealy" term="George Mealy" title="George Mealy" href="https://en.wikipedia.org/wiki/George_H._Mealy">In 1955, American mathematician George Mealy described a machine whose output depends on both its current state and the input it receives.</Term>’s model, a machine’s state and input determine its output and next state. Heron rejects rules that leave a case uncovered.</p>
  <p>A law states what a function must do. Here, <code>clamp</code> must return a value within the given bounds.</p>
  <pre><code>clamp : ℤ × ℤ × ℤ → ℤ
  n, lo, _  ↦ lo   when n &lt; lo
  n, _, hi  ↦ hi   when n &gt; hi
  n, _, _   ↦ n

law clamp
  ∀ n, lo, hi. (
      lo ≤ clamp n lo hi ∧
      clamp n lo hi ≤ hi
      )   when lo ≤ hi
</code></pre>
  <p>Heron proves the law for all integers. Remove <code>when lo ≤ hi</code> and it finds a counterexample. For <code>n = 0</code>, <code>lo = 255</code> and <code>hi = 0</code>, no result can satisfy both bounds.</p>
  <p>Written in Heron, the compiler infers <Term id="ownership" term="ownership" title="Ownership in Rust" href="https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html">Ownership determines who is responsible for a value. Rust makes borrowing explicit in types. Heron infers when a function only needs to borrow an argument.</Term>, applies <Term id="counting" term="reference counting" title="Reference counting" href="https://en.wikipedia.org/wiki/Reference_counting">A count tracks how many references to a value remain. When the last one goes away, its storage can be reclaimed.</Term> techniques from <Term id="perceus" term="Perceus" title="Perceus" href="https://www.microsoft.com/en-us/research/publication/perceus-garbage-free-reference-counting-with-reuse/">A 2021 paper by Reinking, Xie, de Moura and Leijen describes how a compiler can use precise reference counts to reuse storage in functional programs.</Term> and emits native x86‑64 code.</p>
</main>
<figure>
  <img src={heron} width="720" height="1440" alt="An ink painting of a grey heron standing in still water">
</figure>
</div>

<style>
  .landing { flex: 1; display: flex; align-items: center; justify-content: space-between; }
  main { container-type: inline-size; width: min(40vw, 30em); padding: 1rem 0 2rem 7vw; }
  h1 { margin: 0 0 2rem; font-size: 28px; font-weight: 500; line-height: 1.2; }
  p { text-wrap: pretty; }
  code { white-space: nowrap; font: .85em/1.45 ui-monospace, monospace; }
  pre code { white-space: pre; display: block; font-size: inherit; }

  pre {
    background: var(--card);
    border-radius: 6px;
    padding: 1rem;
    font-size: clamp(.8rem, 4.8cqi, 1rem);
    overflow-x: auto;
  }

  figure {
    position: sticky;
    align-self: flex-start;
    top: 7.5svh;
    margin: 0;
    width: 51vw;
    height: min(85svh, 66vw);
    background: url("#lib/water.webp") center bottom / 100% 25% no-repeat;
    mix-blend-mode: var(--blend);
    filter: invert(var(--negative)) hue-rotate(calc(var(--negative) * 180deg));
    mask-image: linear-gradient(to right, transparent, black 25% 75%, transparent);
  }

  img { display: block; width: auto; height: 100%; margin: auto; translate: 12% 0; mix-blend-mode: multiply; }

  @media (max-width: 44rem) {
    .landing { flex-direction: column; justify-content: space-evenly; }
    main { width: 84vw; padding: 1rem 0 2rem; }
    figure { position: static; width: 100%; height: min(54svh, 120vw); }
    img { margin-right: 7%; translate: none; }
  }
</style>
