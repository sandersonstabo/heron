<script lang="ts">
  import heron from "#lib/heron.webp";
  import Term from "#lib/term.svelte";
</script>

<svelte:head>
  <title>Heron programming language</title>
</svelte:head>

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
  <a href="https://github.com/sandersonstabo/heron" aria-label="Heron on GitHub">
    <svg aria-hidden="true" fill="currentColor" width="24" height="24" viewBox="0 0 24 24"><path d="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943"></path></svg>
  </a>
</main>
<figure>
  <img src={heron} width="720" height="1440" alt="An ink painting of a grey heron standing in still water">
</figure>

<style>
  main { container-type: inline-size; width: min(40vw, 30em); padding: 3rem 0 3rem 7vw; }
  h1 { margin: 0 0 2rem; font-size: 28px; font-weight: 500; line-height: 1.2; }
  p { text-wrap: pretty; }
  code { white-space: nowrap; font: .85em/1.45 ui-monospace, monospace; }
  pre code { white-space: pre; display: block; font-size: inherit; }

  pre {
    background: #ffffff40;
    border-radius: 6px;
    padding: 1rem;
    font-size: clamp(.8rem, 4.8cqi, 1rem);
    overflow-x: auto;
  }

  main > a { display: grid; width: fit-content; padding-block: .5rem; }

  figure {
    position: sticky;
    align-self: flex-start;
    top: 7.5svh;
    margin: 0;
    width: 51vw;
    height: min(85svh, 66vw);
    background: url("#lib/water.webp") center bottom / 100% 25% no-repeat;
    mix-blend-mode: multiply;
    mask-image: linear-gradient(to right, transparent, black 25% 75%, transparent);
  }

  img { display: block; width: auto; height: 100%; margin: auto; translate: 12% 0; mix-blend-mode: multiply; }

  @media (max-width: 44rem) {
    main { width: 84vw; padding: 2rem 0; }
    figure { position: static; width: 100%; height: min(54svh, 120vw); }
    img { margin-right: 7%; translate: none; }
  }
</style>
