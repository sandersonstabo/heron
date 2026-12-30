Time to put it together. We will build a small web service where people report which birds they saw. It has a page, a JSON interface, shared state and tests. The order in which we build it is the point of this chapter.

## Start with what there is

Not with the server. A server is a way in, and we do not have anything to go into yet. What does the program know about?

```file sightings.heron
gives Sighting ⊎, Request ⊎, Reply ⊎, log, most_kept

Sighting = Sighting {bird : Text, count : 1‥1000}
Request  = Report Sighting ⊎ All
Reply    = Kept ℤ ⊎ Full ⊎ Listed (List Sighting)
Log      = Log ℤ (List Sighting)

most_kept = 3

log : Request ⇝ Reply
  □ Log n kept ⊃ n ≤ 3
  Log 0 []
  Log n kept ? Report s  ! Kept (n + 1)          ⇒ Log (n + 1) (s ∷ kept)   when n < 3
  Log n kept ? Report _  ! Full                  ⇒ Log n kept
  Log n kept ? All       ! Listed (reverse kept) ⇒ Log n kept
  _          ? ⊣         ⇒ ⊣
```

The state is a machine, and it carries a claim: it never holds more than three. That is few, but this is a book. A service that keeps everything it is sent can be filled up by anyone with a loop and a bad mood. Here that cannot happen, and it is proved.

## Then what it looks like

Turning data into a page or into JSON is a pure function. It needs no server either.

```file pages.heron
gives page, front

use sightings (type Sighting)
use std/language/html

page : List Sighting → Html
  seen ↦ html⟦<html><head><title>Birds</title></head><body><h1>⟨front seen⟩</h1><ul>⟨map seen row⟩</ul></body></html>⟧

front : List Sighting → Text
  []    ↦ "Nothing yet"
  seen  ↦ decimal (fold seen 0 (n, s ↦ n + s.count)) ⧺ " birds"

row : Sighting → Html
  s ↦ html⟦<li>⟨s.bird⟩, ⟨decimal s.count⟩</li>⟧
```

A visitor may send a bird called `<script>`. We do not have to think about it. It is a `Text` in a hole.

## Then the way in

A request is a value, and so is the answer. What is between them is a script, because it asks the shared log:

```file service.heron
gives answered

use pages (page)
use sightings
use std/format/json (decode)
use std/protocol/http as http

answered : Service Request Reply × http.Request → Task http.Response
  seen, request ⇒ ⇒ (request.method, request.path) ▷ (
      "GET", "/"       ↦ listed seen (birds ↦ http.html_response 200 (page birds));
      "GET", "/birds"  ↦ listed seen (birds ↦ http.typed_json_response 200 birds shape);
      "POST", "/birds" ↦ decode (http.request_text request) shape ▷ (
          s   ↦ reported seen s;
          ✗ _ ↦ answer (http.text_response 400 "send {\"bird\": \"heron\", \"count\": 2}\n"));
      _                ↦ answer http.not_found)

listed : Service Request Reply × (List Sighting → http.Response) → Task http.Response
  seen, shown ⇒
    reply ← All @ seen
    ! reply ▷ (Listed birds ↦ shown birds; _ ↦ http.not_found)

reported : Service Request Reply × Sighting → Task http.Response
  seen, s ⇒
    reply ← Report s @ seen
    ! reply ▷ (
        Kept n ↦ http.text_response 201 (decimal n ⧺ " kept\n");
        _      ↦ http.text_response 507 "the log is full\n")
```

`decode … shape` gives a `Sighting` or fails. A count of zero or a million fails too, because the range in the type says so.

## Try it without a network

The type of `answered` has no `needs`. It touches nothing outside, so we can run the whole service by handing it requests:

```heron run rehearsal
use service
use sightings (log, type Request, type Reply)
use std/protocol/http as http
use std/text/text (trim)

main : List Text → Task 𝟙 needs print
  _ ⇒
    seen ← start log
    ← tried seen "POST" "/birds" "{\"bird\": \"<script>\", \"count\": 2}"
    ← tried seen "POST" "/birds" "{\"bird\": \"heron\", \"count\": 0}"
    ← tried seen "POST" "/birds" "{\"bird\": \"heron\", \"count\": 5}"
    ← tried seen "GET" "/birds" ""
    ← tried seen "GET" "/" ""
    ← tried seen "GET" "/fish" ""

tried : Service Request Reply × Text × Text × Text → Task 𝟙 needs print
  seen, method, path, body ⇒
    response ← answered seen (http.Request method path [] [] (bytes body))
    ← decimal response.status ⧺ " " ⧺ trim (http.body_text response) ⧺ "\n" @ print
```

Read the output line by line. The strange bird is harmless, and the count of zero never got in. There was no port to open, nothing to wait for, and no server to stop afterwards.

> [!WHY]
> This is what the types were for. A handler that says `needs read, print` would tell you that it can touch the disk. This one says nothing, so it cannot. Testing a service is hard when it reaches for the world on its own. When it asks through its type, you can always be the one who answers.

## Open the door

Now, at the end, the server. It is five lines:

```heron check main
use service
use sightings (log)
use std/protocol/http as http

main : List Text → Task 𝟙 ✗ Text needs listen, http.Server, print
  _ ⇒
    seen ← start log
    ← "http://127.0.0.1:8080\n" @ print
    ⇒ (http.serve "127.0.0.1" 8080 given http.respond = (request ↦ answered seen request)) ▷ (✗ why ✗ net_explained why)
```

```sh
heron dev main.heron
curl -d '{"bird": "heron", "count": 2}' http://127.0.0.1:8080/birds
```

With `heron dev` it keeps running while you change it. Edit `pages.heron`, save, and reload the page. The birds are still there.

And `heron build --profile=release` makes one file of it, which you can copy to a server and start. There is nothing to install next to it.

## What we did not write

Look for what is missing. There is no lock around the log. There is no code that escapes HTML. There is no check that `count` is sensible, no test that starts a server, and no list of fields for the JSON. None of it was forgotten. Each one turned out to be a thing that a type could do.

## What we did decide

| Question | Our answer | Where it stands |
|---|---|---|
| How much do we keep? | three | the claim of `log` |
| What if it is full? | say so, with status 507 | a rule |
| What if the JSON is wrong? | show how it should look | a rule for `✗` |
| What if two people report at once? | one after the other | the service |

That is a good way to read a Heron program, by the way. Not from the top to the bottom, but by asking *where was this decided?* It should stand in one place.

You can now write real programs. The rest of the book is for the curious. It goes under the surface, to how the promises are kept, and it gets more technical as it goes on. Nothing later depends on reading it in order.

> [!TRY]
> Let someone take back a report by mistake. Which file did you open first? Which ones did the compiler send you to?
