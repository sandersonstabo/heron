import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { expect, test } from "vitest";
import { compiler, run, write_files } from "../../heron.ts";

const program = `use std/crypto/x509 (common_name)
use std/encoding/hex
use std/number/integer (whole)
use std/protocol/webauthn
use std/text/text (lines, split)

main : Text → Text
  t ↦ join (map (lines t) (l ↦ answer (split l " ") ▷ (t ↦ t; ✗ BadPasskey why ↦ "!" ⧺ why))) "\\n"

raw : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

num : Text → ℤ
  t ↦ whole t ▷ (n ↦ n; ✗ _ ↦ 0)

wanted : Text × Text → Expected
  c, v ↦ Expected {challenge = raw c, origins = ["https://example.org"], site = "example.org", needs_check = v = "1", inside_others = []}

bit : Bool → Text
  True   ↦ "1"
  False  ↦ "0"

seen_text : Seen → Text
  s ↦ bit s.checked ⧺ bit s.can_be_copied ⧺ bit s.is_copied

answer : List Text → Text ✗ BadPasskey
  ["reg", c, v, client, object]  ↦ registered (wanted c v) (raw client) (raw object) ▷ (r ↦ join [to_hex r.passkey.id, to_hex r.passkey.key, decimal r.passkey.count, seen_text r.seen, to_hex r.model, r.attestation ▷ (NoAttestation ↦ "none"; BySelf ↦ "self"; ByMaker f cs ↦ f ⧺ ":" ⧺ join (map cs (c ↦ common_name c ▷ (Some n ↦ n; None ↦ "?"))) ","; NotJudged f _ ↦ "other:" ⧺ f)] " ")
  ["log", c, v, id, key, count, lid, client, auth, sig]  ↦ logged_in (wanted c v) (Passkey {id = raw id, key = raw key, count = num count}) (Login {id = raw lid, client = raw client, authenticator = raw auth, signature = raw sig, user = None}) ▷ (p, s ↦ decimal p.count ⧺ " " ⧺ seen_text s)
  _  ↦ "?"
`;

const answers = (questions: ReadonlyArray<string>): ReadonlyArray<string> => {
  const root = write_files({ "a.heron": program });
  expect(run(compiler(), "", "build", `${root}/a.heron`, `${root}/a`)).toMatchObject({ status: 0, stderr: "" });
  return run(`${root}/a`, questions.join("\n")).stdout.split("\n");
};

const sha256 = (content: Buffer | string): Buffer => createHash("sha256").update(content).digest();
const head = (kind: number, n: number): Buffer => (n < 24 ? Buffer.from([kind * 32 + n]) : n < 256 ? Buffer.from([kind * 32 + 24, n]) : Buffer.from([kind * 32 + 25, n >> 8, n & 255]));
const number = (n: number): Buffer => (n < 0 ? head(1, -1 - n) : head(0, n));
const octets = (content: Buffer): Buffer => Buffer.concat([head(2, content.length), content]);
const text = (content: string): Buffer => Buffer.concat([head(3, content.length), Buffer.from(content)]);
const table = (...entries: ReadonlyArray<readonly [Buffer, Buffer]>): Buffer => Buffer.concat([head(5, entries.length), ...entries.flat()]);

const curve = generateKeyPairSync("ec", { namedCurve: "P-256" });
const edwards = generateKeyPairSync("ed25519");
const coordinate = (key: typeof curve, name: "x" | "y"): Buffer => Buffer.from(key.publicKey.export({ format: "jwk" })[name] ?? "", "base64url");
const kinds = [
  { algorithm: -7, sign: (content: Buffer) => sign("sha256", content, curve.privateKey), cose: table([number(1), number(2)], [number(3), number(-7)], [number(-1), number(1)], [number(-2), octets(coordinate(curve, "x"))], [number(-3), octets(coordinate(curve, "y"))]) },
  { algorithm: -8, sign: (content: Buffer) => sign(null, content, edwards.privateKey), cose: table([number(1), number(1)], [number(3), number(-8)], [number(-1), number(6)], [number(-2), octets(coordinate(edwards, "x"))]) },
];

const challenge = Buffer.alloc(32, 5);
const id = Buffer.alloc(16, 9);
const model = Buffer.alloc(16, 3);
const count = (n: number): Buffer => Buffer.from([0, 0, 0, n]);
const client = (type: string, more: Readonly<Record<string, unknown>> = {}): Buffer => Buffer.from(JSON.stringify({ type, challenge: challenge.toString("base64url"), origin: "https://example.org", ...more }));
const words = (...parts: ReadonlyArray<string | Buffer>): string => parts.map((part) => (typeof part === "string" ? part : part.toString("hex"))).join(" ");

test.each(kinds)("a key of algorithm $algorithm is registered and logs in once for each answer", ({ algorithm, sign, cose }) => {
  const made = (bits: number, site = "example.org") => Buffer.concat([sha256(site), Buffer.from([bits]), count(1), model, Buffer.from([0, 16]), id, cose]);
  const object = (data: Buffer, ...statement: ReadonlyArray<readonly [Buffer, Buffer]>) => table([text("fmt"), text(statement.length === 0 ? "none" : "packed")], [text("attStmt"), table(...statement)], [text("authData"), octets(data)]);
  const about = client("webauthn.create");
  const own = sign(Buffer.concat([made(0x45), sha256(about)]));
  const login = (n: number, type = "webauthn.get", more: Readonly<Record<string, unknown>> = {}) => {
    const data = Buffer.concat([sha256("example.org"), Buffer.from([5]), count(n)]);
    const said = client(type, more);
    return [said, data, sign(Buffer.concat([data, sha256(said)]))] as const;
  };
  const known = words(id, cose, "3", id);
  const [said, data, signature] = login(4);
  expect(
    answers([
      words("reg", challenge, "1", about, object(made(0x45))),
      words("reg", challenge, "0", about, object(made(0x45), [text("alg"), number(algorithm)], [text("sig"), octets(own)])),
      words("reg", challenge, "0", about, object(made(0x4d), [text("alg"), number(algorithm)], [text("sig"), octets(own)])),
      words("reg", challenge, "1", about, object(made(0x41))),
      words("reg", challenge, "0", about, object(made(0x40))),
      words("reg", challenge, "0", about, object(made(0x41, "example.com"))),
      words("reg", Buffer.alloc(32), "0", about, object(made(0x41))),
      words("reg", challenge, "0", client("webauthn.create", { origin: "https://example.com" }), object(made(0x41))),
      words("reg", challenge, "0", client("webauthn.create", { crossOrigin: true }), object(made(0x41))),
      words("log", challenge, "1", known, said, data, signature),
      words("log", challenge, "1", known, ...login(3)),
      words("log", challenge, "1", known, ...login(4, "webauthn.create")),
      words("log", challenge, "1", known, said, Buffer.concat([data.subarray(0, 36), Buffer.from([5])]), signature),
    ]),
  ).toEqual([
    words(id, cose, "1", "100", model, "none"),
    words(id, cose, "1", "100", model, "self"),
    "!the key's own signature is wrong",
    "!nobody proved who they are",
    "!nobody was there",
    "!the key belongs to another site",
    "!the answer is for another challenge",
    "!the answer comes from https://example.com",
    "!the page stands inside another one",
    "4 100",
    "!the key's counter went back, so it may be a copy",
    "!the answer is for something else",
    "!the signature is wrong",
  ]);
});

const makers = [
  { question: "reg 5ac47dcbaec5564d4710b9bbf4b1224c361d576fa01a1946af91393283b6f91b 0 7b2274797065223a22776562617574686e2e637265617465222c226368616c6c656e6765223a225773523979363746566b3148454c6d37394c45695444596456322d6747686c47723545354d6f4f322d5273222c226f726967696e223a2268747470733a2f2f6578616d706c652e6f7267222c2263726f73734f726967696e223a66616c73657d a363666d74667061636b65646761747453746d74a363616c67266373696758483046022100c9ff8440a5a7ec8b7efd52e6b3a55dd1082f4dccefa9509a2c7966ed225d3bd2022100f776726aa3c6689aab4053fc1a89483ee4b001f7187ec95b85db8c7b85694f4f637835638159019d308201993082013fa003020102020105300a06082a8648ce3d040302304d310b3009060355040613024e4f310a3008060355040a0c015831223020060355040b0c1941757468656e74696361746f72204174746573746174696f6e310e300c06035504030c056d616b6572301e170d3230303130313030303030305a170d3430303130313030303030305a304d310b3009060355040613024e4f310a3008060355040a0c015831223020060355040b0c1941757468656e74696361746f72204174746573746174696f6e310e300c06035504030c056d616b65723059301306072a8648ce3d020106082a8648ce3d030107034200041aee67d1239449ffc1f15ea99cab7bf20eb7f0a50019b4df302776793eabbfdd4c6902f89d0a59018364659da74d6081fd770485d29c49c1e1157b0560fa3608a310300e300c0603551d130101ff04023000300a06082a8648ce3d040302034800304502210097a7b963465c1c4ba4e00f5ba26e3decf1e10f7599502f03023294f8f38555ed022048baadd38b704b4f3fa3526a797f161d5b642fd5ac0d922c6d17e2c97f1e30eb68617574684461746158b2bfabc37432958b063360d3ad6461c9c4735ae7f8edd46592a5e0f01452b2e4b5dd00000005000102030405060708090a0b0c0d0e0f0020fb82d934cb9e9fe279546a63fa38c376edbdaf0830e33a039f3f26663837b5daa501020326200121582010d312599629019f9ecc529785e7a242d7cde1c0d30fa14057ffad6574449b77225820dff3a815004537d5a8b6823247a26ff1c506738a34738cc347fc64ff7fd263f4a16b6372656450726f7465637402", answer: "packed:maker" },
  { question: "reg a78171f58bde68530ea14d343fe5dcf8e2a52b6d0c3729e431551be9c1c7b6f4 1 7b2274797065223a22776562617574686e2e637265617465222c226368616c6c656e6765223a22703446783959766561464d4f6f553030502d58632d4f4b6c4b32304d4e796e6b4d56556236634848747651222c226f726967696e223a2268747470733a2f2f6578616d706c652e6f7267222c2263726f73734f726967696e223a66616c73657d a363666d74667061636b65646761747453746d74a363616c67266373696758483046022100dc06df77849579a779d8784bff534098df4cc0bbc74a163a5ae70f64f890821f0221009073771e1adc211b9d52a39784c33cea63d66cd9da0ce2b309c549b1b47644d363783563815901753082017130820117a003020102020105300a06082a8648ce3d0403023039310b3009060355040613024e4f310a3008060355040a0c0158310e300c060355040b0c054f74686572310e300c06035504030c056d616b6572301e170d3230303130313030303030305a170d3430303130313030303030305a3039310b3009060355040613024e4f310a3008060355040a0c0158310e300c060355040b0c054f74686572310e300c06035504030c056d616b65723059301306072a8648ce3d020106082a8648ce3d03010703420004a4c302f3ae35d07f857060c7b531e1a7554b0f37d7956e4f5ce1400452f1801a65525176fa2fe883ada3b9bcb25c0ea4fe377cb2b4237dd7ac45b6d84124cb78a310300e300c0603551d130101ff04023000300a06082a8648ce3d0403020348003045022100971396937ab22e9472aa585c6027c9d06b187160061e19e94718dab9ee3a16b30220161b1a829f3ed3092dc35153e1b02c9959c4de82d6604bdf99a869f053630f616861757468446174615894bfabc37432958b063360d3ad6461c9c4735ae7f8edd46592a5e0f01452b2e4b54d00000005000102030405060708090a0b0c0d0e0f0010092a250c8b2cad41f18f9f90b12959e5a50102032620012158202f783521dc0629221704ac582cb11153f499f8880d14a135d83f453fd73517db225820fdbf19c5a7d309e6c96979ee23948f5b707e6952275d2965aa8844ed307d5504", answer: "!" },
  { question: "reg 40a8091a2cce360d6053add5fb6677a9f5991e49b1f78ca2a3d182efdf401f26 0 7b2274797065223a22776562617574686e2e637265617465222c226368616c6c656e6765223a22514b674a47697a4f4e673167553633562d325a337166575a486b6d78393479696f39474337393941487959222c226f726967696e223a2268747470733a2f2f6578616d706c652e6f7267222c2263726f73734f726967696e223a66616c73657d a363666d74686669646f2d7532666761747453746d74a26373696758473045022100ba6ee6a64990f4a56bfdd59b28df2a4ae96f849b65002f2a292e3f8f3452018a02202295e6f65fbc1d4ab3ccabe159d375541e010ff29fa70d37256c0354e0155e22637835638159019d308201993082013fa003020102020105300a06082a8648ce3d040302304d310b3009060355040613024e4f310a3008060355040a0c015831223020060355040b0c1941757468656e74696361746f72204174746573746174696f6e310e300c06035504030c056d616b6572301e170d3230303130313030303030305a170d3430303130313030303030305a304d310b3009060355040613024e4f310a3008060355040a0c015831223020060355040b0c1941757468656e74696361746f72204174746573746174696f6e310e300c06035504030c056d616b65723059301306072a8648ce3d020106082a8648ce3d03010703420004665b0bc366d89d4d2a8402d332db883f9fd98e26509e231d8b8d354154a1c5f2c05b1d8b2329cceaee6eb9c48b3a3a1208480a1b84f6311b7f823f447d97c510a310300e300c0603551d130101ff04023000300a06082a8648ce3d040302034800304502207a0f9517e7c03dab693e36f6ecd61033a82f5954b76c551a90dc71550a38fe81022100bdd03e50140839598103e5b077878c1595b5e6cddfdd4c502e3a4d113afc92e668617574684461746158a4bfabc37432958b063360d3ad6461c9c4735ae7f8edd46592a5e0f01452b2e4b545000000000000000000000000000000000000000000203679ad6f6f78ce827a40cb5071f29930fb5cefc580d1935f381cffc82b3fc7f4a5010203262001215820c77e9cd3e515c690e3718694bbc9035edb736e4dc55545c5a15a943c35241e94225820aa95d6b55259b29c1f2f341a5e528302a0500a9b64e061b874b65c0a2dfbd477", answer: "fido-u2f:maker" },
  { question: "reg e4dc74890fef79a49bf91ce02a7fd7036afacfa37654a952ce5f42ec4a100f07 0 7b2274797065223a22776562617574686e2e637265617465222c226368616c6c656e6765223a22354e783069515f76656153622d527a674b6e5f58413272367a364e32564b6c537a6c394337456f51447763222c226f726967696e223a2268747470733a2f2f6578616d706c652e6f7267222c2263726f73734f726967696e223a66616c73657d a363666d74686669646f2d7532666761747453746d74a2637369675846304402201678f7735eed1322edaeb357df8286a59a2ddd542e9db2e44db2d0b2d102f67002203df73fb914b7dad31074a9f904b442fa754530172941895c58bee53ad0c0cfe4637835638159019d308201993082013fa003020102020105300a06082a8648ce3d040302304d310b3009060355040613024e4f310a3008060355040a0c015831223020060355040b0c1941757468656e74696361746f72204174746573746174696f6e310e300c06035504030c056d616b6572301e170d3230303130313030303030305a170d3430303130313030303030305a304d310b3009060355040613024e4f310a3008060355040a0c015831223020060355040b0c1941757468656e74696361746f72204174746573746174696f6e310e300c06035504030c056d616b65723059301306072a8648ce3d020106082a8648ce3d030107034200047f8c9bd67e3aa7d8e9669650ac4fc3901ea1e1c252fa2572f6c275b9199a364c73c20c47a855866fd360f5f59740579235d395c716c57f2fbced8da745fe7b51a310300e300c0603551d130101ff04023000300a06082a8648ce3d04030203480030450220333eea8d859b04b48d9a4cf64e9ea62418074614fc5b2eafcd0a1e886925e50f022100f1c311059ec15ab754e6851511834e325d28c7f8ea92fe4fa001ef5b7ffb244468617574684461746158b2bfabc37432958b063360d3ad6461c9c4735ae7f8edd46592a5e0f01452b2e4b5c50000000000000000000000000000000000000000002089e5a5537ec523de46b9d3bf3205ef06287b20a693bd7f7c1ce9c2676efb1a9ca50102032620012158206a57dd3ad5b36936fc66ca9962a550f8b4467e0b363ef733bd3a6d6b44569ad5225820cae95f01010d8da416e6aa7b752b244d6b3a5bdf882c002334e1c96e155444fca16b6372656450726f7465637402", answer: "!" },
];

test("the maker's signature and certificate are checked", () => {
  expect(answers(makers.map(({ question }) => question)).map((answer) => (answer.startsWith("!") ? "!" : (answer.split(" ").at(-1) ?? "")))).toEqual(makers.map(({ answer }) => answer));
});
