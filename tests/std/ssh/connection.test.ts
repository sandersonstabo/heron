import { expect, test } from "vitest";
import { compiler, run, write_files } from "../../heron.ts";

const keys = [
  {
    schemes: "ssh-ed25519",
    print: "SHA256:3+TxYxzduTmgKTkUm6prWZozN6oI+oTGZpNDMBgbQRE",
    line: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAILkvJjYJHSo3EaZPz1ZshixoSRa50mTJxNc5VV4aFenU",
    file: `-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW
QyNTUxOQAAACC5LyY2CR0qNxGmT89WbIYsaEkWudJkycTXOVVeGhXp1AAAAJBqX75xal++
cQAAAAtzc2gtZWQyNTUxOQAAACC5LyY2CR0qNxGmT89WbIYsaEkWudJkycTXOVVeGhXp1A
AAAEDDL2YSMdGwg3DIliNOByvnd2SrbwVUU+aLEpgMYEGPArkvJjYJHSo3EaZPz1Zshixo
SRa50mTJxNc5VV4aFenUAAAAC2tleSBlZDI1NTE5AQI=
-----END OPENSSH PRIVATE KEY-----
`,
  },
  {
    schemes: "ecdsa-sha2-nistp256",
    print: "SHA256:X/UHoRrKTIq/7OKA9pre3QSBoXT1h0B9FknQoe9kPT0",
    line: "ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBJhGX0JOr34rRrZStha4wn4eHXpUhu4910/C0rCvpQXJOYd6zfWdiFGQg+E74JbEQGtNQqU3RTY/sOJVLqrWe5s=",
    file: `-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAaAAAABNlY2RzYS
1zaGEyLW5pc3RwMjU2AAAACG5pc3RwMjU2AAAAQQSYRl9CTq9+K0a2UrYWuMJ+Hh16VIbu
PddPwtKwr6UFyTmHes31nYhRkIPhO+CWxEBrTUKlN0U2P7DiVS6q1nubAAAAqGTBOHhkwT
h4AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBJhGX0JOr34rRrZS
tha4wn4eHXpUhu4910/C0rCvpQXJOYd6zfWdiFGQg+E74JbEQGtNQqU3RTY/sOJVLqrWe5
sAAAAgJ4z/5EidFxbHTkOAB80O/crp/Gf0AYV5kZRPFnQBmnwAAAANa2V5IGVjZHNhYjI1
NgECAw==
-----END OPENSSH PRIVATE KEY-----
`,
  },
  {
    schemes: "ecdsa-sha2-nistp384",
    print: "SHA256:Snwn8ht1aH2tMOxNiKtTZ+hvrpeZbD/VXmB5pg5HUWw",
    line: "ecdsa-sha2-nistp384 AAAAE2VjZHNhLXNoYTItbmlzdHAzODQAAAAIbmlzdHAzODQAAABhBO2i8pcAcEAkT8ihZDcNH6YMMCQB9VMY3G04a037be0PSBu6CXL2f5MpFWjsnppfScBdQDOAlrWl9PskuHdKrFGn0P4oM6xqrdof2pSTzsTXqvgvXYGOqrav05Qd2rziJw==",
    file: `-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAiAAAABNlY2RzYS
1zaGEyLW5pc3RwMzg0AAAACG5pc3RwMzg0AAAAYQTtovKXAHBAJE/IoWQ3DR+mDDAkAfVT
GNxtOGtN+23tD0gbugly9n+TKRVo7J6aX0nAXUAzgJa1pfT7JLh3SqxRp9D+KDOsaq3aH9
qUk87E16r4L12Bjqq2r9OUHdq84icAAADYynVE3sp1RN4AAAATZWNkc2Etc2hhMi1uaXN0
cDM4NAAAAAhuaXN0cDM4NAAAAGEE7aLylwBwQCRPyKFkNw0fpgwwJAH1UxjcbThrTftt7Q
9IG7oJcvZ/kykVaOyeml9JwF1AM4CWtaX0+yS4d0qsUafQ/igzrGqt2h/alJPOxNeq+C9d
gY6qtq/TlB3avOInAAAAMQCnctqiYS4TIOKdL/H18ezah75gLwRR89DUfkHNH3B+1jBAQj
pZSe5+Iylq6yRWekQAAAANa2V5IGVjZHNhYjM4NAEC
-----END OPENSSH PRIVATE KEY-----
`,
  },
  {
    schemes: "rsa-sha2-512,rsa-sha2-256",
    print: "SHA256:p1BTZY+K9q3IhiCplUe12QUJcErBf+Y47f4cRLw7EB8",
    line: "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQCxJVYMtZQngPhMY0evoVgSaAZGz+VK+ZOFLmvokKPbaOBncEMX4gH+9XlC6StVyhi+4EJXD9S1aaLzwNxOYgj+WxpOXz+mGS5qLrDrIT3qdhNsJlzXWJA4UZQyLhXCTqXeNE5XowdGRnFptKtbxYjWVhBeLedU58NaMMW096wqA6JGzsKI0kpUxysGcL9Y/a+ZvkJhBBKAxywrHpcE+zTkUKPo8udWk4a/qA8DaMlisZ3XvCvDnbqsdc1OijdvFqYQNbFcEBP4rIojwL/cLQKeyCk15yDs0nu9kiQPCBU1OIh4kEhqnuwxgka5eSfuoPqo4uIt3eY3Omx4DcDlqW0l",
    file: `-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAABFwAAAAdzc2gtcn
NhAAAAAwEAAQAAAQEAsSVWDLWUJ4D4TGNHr6FYEmgGRs/lSvmThS5r6JCj22jgZ3BDF+IB
/vV5QukrVcoYvuBCVw/UtWmi88DcTmII/lsaTl8/phkuai6w6yE96nYTbCZc11iQOFGUMi
4Vwk6l3jROV6MHRkZxabSrW8WI1lYQXi3nVOfDWjDFtPesKgOiRs7CiNJKVMcrBnC/WP2v
mb5CYQQSgMcsKx6XBPs05FCj6PLnVpOGv6gPA2jJYrGd17wrw526rHXNToo3bxamEDWxXB
AT+KyKI8C/3C0CnsgpNecg7NJ7vZIkDwgVNTiIeJBIap7sMYJGuXkn7qD6qOLiLd3mNzps
eA3A5altJQAAA8ikoc0UpKHNFAAAAAdzc2gtcnNhAAABAQCxJVYMtZQngPhMY0evoVgSaA
ZGz+VK+ZOFLmvokKPbaOBncEMX4gH+9XlC6StVyhi+4EJXD9S1aaLzwNxOYgj+WxpOXz+m
GS5qLrDrIT3qdhNsJlzXWJA4UZQyLhXCTqXeNE5XowdGRnFptKtbxYjWVhBeLedU58NaMM
W096wqA6JGzsKI0kpUxysGcL9Y/a+ZvkJhBBKAxywrHpcE+zTkUKPo8udWk4a/qA8DaMli
sZ3XvCvDnbqsdc1OijdvFqYQNbFcEBP4rIojwL/cLQKeyCk15yDs0nu9kiQPCBU1OIh4kE
hqnuwxgka5eSfuoPqo4uIt3eY3Omx4DcDlqW0lAAAAAwEAAQAAAQAVCx+j/l0FbVVxs5iE
NVkyRI+8UT2GkMvUth1FAQuqCJUhzIz31RYSHMSFLZBDjnCumhLfZ0bILy6XoLk7CXvShW
2EUl3MBDFGlVnYcLg7dj/b6Nm+DiwBuLUvWdilXrTnBtUopXn7f+pAmaECk55sAcjLe04A
ANEs0V7nHsXhrp51KZOq+zaCQD8En5+lsIRh9xdMe1YEs/6TNnjmdD4epCf0akwxbEOXf1
6YuyIXCN2EO6TzYqkfjcU6KDL0NeqVBGEW5PqbhT6W7MGzOWcz5eGwqX0DZGoH50aBYloZ
JQ0BTo70dMJvZSNdEPREUPeAk7H7g2KjHyogSgP85ZnZAAAAgQDRjOdbHNtKJo4lOFnRTm
geIH2AjfRw6NkWwvRXeCzSiIsT6m2N7EEW7DHXC9OGt/NDJ95QlAjY6IpNbjuNDxcWkyJJ
6p/cOacTzSRk7mYOqDUzM8d7RXkkOdjJlJ0ImYa8ad+X4i/uaXXq38hVbzt8Bw9au7ki4m
CKHZSNRgwj6AAAAIEA7GNSL9cxH7NRhLglFVbY2hAEEbRbAXqOsyW9Y5hHZyVjjGIL1BLm
jKElaH1pN3/c7Pa5CqUuXK5DFyokFCc9SqI9QHvnA+5Q1rb/oftiAk8GT/mTwT47JGVESr
UNl6xM0df+muywfKfXkaM3HQjECfFyTEgfaxj7dYUUWis+iokAAACBAL/Xw0bB8XubA6+R
DQ4E3iRmRbxRD61MSw8Kn3gA/6UsIPP2RJ1fZa/WOBHGdyuMsjH/crX0BVpioBYnYJXQZh
Gq63kxtQ1tImx/31tBGELyV8pv3yTkRC7yQk9pWxeS7bsSMXAZdaDVAcOW94Lep3AaSXHo
oCqWlBb8kkFvEna9AAAADGtleSByc2FiMjA0OAECAwQFBg==
-----END OPENSSH PRIVATE KEY-----
`,
  },
];

const locked = `-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAACmFlczI1Ni1jdHIAAAAGYmNyeXB0AAAAGAAAABCc/+I5fM
FYjYO1BpRQ+705AAAAAwAAAAEAAAAzAAAAC3NzaC1lZDI1NTE5AAAAILkvJjYJHSo3EaZP
z1ZshixoSRa50mTJxNc5VV4aFenUAAAAkH1eIrg0LDniXn6OgSTB0KI7F4g+Tz88QHBjXd
5/74PA1v/IDvmDvMEfBoqM/+1CxVqdz6NnDMVIMcMPfixjif3PH8NR+nYHFcU9AfcFN+g3
e1QMKEqYDZyxtwV41vDvICq1mJlOrwFudFljXcvHHmyEfQA/ffmPwejwW/YLPOzHgT9WBK
4USBTZtRMsvRzV6A==
-----END OPENSSH PRIVATE KEY-----
`;

const program = `use std/crypto/signing
use std/data/arriving
use std/data/bytes (joined)
use std/hash/blocks (Hidden)
use std/encoding/hex
use std/number/integer (whole)
use std/ssh/algorithms
use std/ssh/connection as ssh
use std/ssh/keys
use std/ssh/sftp as sftp
use std/data/list (try_map)

Try = Nothing ⊎ Password Text ⊎ Signed PrivateKey
Net = Net {client : ssh.Ssh, server : ssh.Ssh, there : Array Byte, back : Array Byte, tries : List Try, got : Array Byte, text : List Text, flip : ℤ, sent : ℤ, renews : Bool}

main : List Text → Task 𝟙 needs print
  "keys" ∷ files ⇒
    ← join (map files key_shown) "\\n" @ print
    ! ()
  ["all", file] ⇒
    ← join (all_ways (key_in file)) "\\n" @ print
    ! ()
  ["logins", file] ⇒
    ← join (logins (key_in file)) "\\n" @ print
    ! ()
  ["flips", file] ⇒
    ← join (flips (key_in file) 0 []) "\\n" @ print
    ! ()
  ["locked", file, password] ⇒
    ← locked_shown file (secret_bytes (raw password)) @ print
    ! ()
  ["files"] ⇒
    ← (files_shown () ▷ (t ↦ t; ✗ _ ↦ "bad")) @ print
    ! ()
  _ ⇒ ! ()

locked_shown : Text × Array Hidden → Text
  t, password ↦ text_of_bytes (raw t) ▷ (None ↦ "?"; Some t ↦ locked_keys_in t password ▷ (
      found ∷ _ ↦ join [found.name, public_of found.key ▷ (p ↦ fingerprint p; ✗ _ ↦ "?"), locked_text found.key "again" [1, 2, 3, 4] password (bytes "sixteen of salt!") 2 ▷ (
          again ↦ locked_keys_in again password ▷ (k ∷ _ ↦ k.name; [] ↦ "none"; ✗ BadKeyFile why ↦ why);
          ✗ _ ↦ "refused")] " ";
      [] ↦ "none";
      ✗ BadKeyFile why ↦ why))

raw : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

key_in : Text → PrivateKey
  t ↦ text_of_bytes (raw t) ▷ (None ↦ Ed25519Secret (secret_bytes []); Some t ↦ private_keys_in t ▷ (found ∷ _ ↦ found.key; [] ↦ Ed25519Secret (secret_bytes []); ✗ _ ↦ Ed25519Secret (secret_bytes [])))

key_shown : Text → Text
  t ↦ key_in t ▷ (key ↦ public_of key ▷ (public ↦ join [fingerprint public, public_line public "me", signed_well key public, line_key (public_line public "me") ▷ (again, name ↦ public_blob again = public_blob public ∧ name = "me" ▷ (True ↦ "same"; False ↦ "other"); ✗ _ ↦ "bad")] " "; ✗ _ ↦ "no key"))

signed_well : PrivateKey × PublicKey → Text
  key, public ↦ join (map (schemes_for public) (scheme ↦ signature_blob key scheme (bytes "content") (secret_bytes (freeze (array 32 1))) ▷ (
      b ↦ is_signed public [scheme] (bytes "content") b ∧ ¬ is_signed public [scheme] (bytes "contents") b ∧ ¬ is_signed public ["other"] (bytes "content") b ▷ (True ↦ scheme; False ↦ "wrong");
      ✗ _ ↦ "refused"))) ","

settings : PrivateKey × ℤ → ssh.Settings
  key, seed ↦ ssh.usual_settings (secret_bytes (freeze (array 32 (seed mod 256)))) ▷ (s ↦ s {keys = [key], methods = ["publickey", "password"], window = 60000, knows = (k ↦ public_of key ▷ (p ↦ fingerprint p = fingerprint k; ✗ _ ↦ False))})

content : Array Byte = joined (map [1, 2, 3, 4, 5, 6, 7] (n ↦ freeze (array 23456 n)))

started : ssh.Settings × ssh.Settings × List Try × Bool × ℤ → Net
  ours, theirs, tries, renews, flip ↦ (ssh.connect ours, ssh.serve theirs) ▷ ((client, there), (server, back) ↦ Net {client, server, there, back, tries, got = [], text = [], flip, sent = 0, renews})

turned : Net × ℤ → Net
  n, 0     ↦ n
  n, left  ↦ #n.there = 0 ∧ #n.back = 0 ▷ (True ↦ n; False ↦ turned (to_client (to_server n)) (left - 1))   when left > 0
  n, _     ↦ n

to_server : Net → Net
  n ↦ (altered n.there (n.flip - n.sent), #n.there) ▷ (b, size ↦ ssh.read_more n.server b ▷ (server, events, out ↦ fold events (n {server, there = [], sent = n.sent + size, back = n.back ⧺ out}) served))

to_client : Net → Net
  n ↦ ssh.read_more n.client n.back ▷ (client, events, out ↦ fold events (n {client, back = [], there = n.there ⧺ out}) asked)

altered : Array Byte × ℤ → Array Byte
  b, at ↦ at > 0 ∧ at < #b ▷ (True ↦ joined [part b 0 at, [(item_at b at + 1) mod 256], part b (at + 1) (#b - at - 1)]; False ↦ b)

note : Net × Text → Net
  n, t ↦ n {text = t ∷ n.text}

by_server : Net × (ssh.Ssh → ssh.Ssh × Array Byte ✗ ssh.NotNow) → Net
  n, f ↦ f n.server ▷ (server, out ↦ n {server, back = n.back ⧺ out}; ✗ ssh.NotNow why ↦ note n why)

by_client : Net × (ssh.Ssh → ssh.Ssh × Array Byte ✗ ssh.NotNow) → Net
  n, f ↦ f n.client ▷ (client, out ↦ n {client, there = n.there ⧺ out}; ✗ ssh.NotNow why ↦ note n why)

without_events : ssh.Ssh × List ssh.Event × Array Byte → ssh.Ssh × Array Byte
  c, _, b ↦ (c, b)

served : Net × ssh.Event → Net
  n, ssh.TriesNothing _                    ↦ by_server n (c ↦ without_events (ssh.turn_away c ["publickey", "password"] ssh.Rejected))
  n, ssh.TriesPassword "me" word           ↦ revealed_bytes word = bytes "right" ▷ (True ↦ by_server n ssh.let_in; False ↦ by_server n (c ↦ without_events (ssh.turn_away c ["password"] ssh.Rejected)))
  n, ssh.TriesKey "me" _ True              ↦ by_server n ssh.let_in
  n, ssh.WantsChannel id "session" _       ↦ by_server n (c ↦ ssh.accept_channel c id)
  n, ssh.WantsChannel id kind _            ↦ by_server n (c ↦ ssh.refuse_channel c id 3 ("no " ⧺ kind))
  n, ssh.Requested id "exec" what True     ↦ note (by_server n (c ↦ ssh.answer_request c id ssh.AcceptRequest)) ("asked " ⧺ lossy (part what 4 (#what - 4)))
  n, ssh.Content id b                      ↦ by_server (by_server (n.renews ▷ (True ↦ by_server_quietly n; False ↦ n)) (c ↦ ssh.send c id b)) (c ↦ ssh.consumed c id (#b))
  n, ssh.Ended id                          ↦ by_server (by_server n (c ↦ ssh.request c id "exit-status" [0, 0, 0, 7] ssh.NoReplyWanted)) (c ↦ ssh.close_channel c id)
  n, ssh.Broken code why                   ↦ note n ("server " ⧺ decimal code ⧺ " " ⧺ why)
  n, ssh.LoggedIn                          ↦ n
  n, _                                     ↦ n

by_server_quietly : Net → Net
  n ↦ ssh.renew_keys n.server ▷ (server, out ↦ n {server, back = n.back ⧺ out}; ✗ _ ↦ n)

lossy : Array Byte → Text
  b ↦ text_of_bytes b ▷ (Some t ↦ t; None ↦ "?")

log_in : Net → Net
  n ↦ n.tries ▷ (
      Nothing ∷ rest ↦ by_client (n {tries = rest}) (c ↦ ssh.log_in_with_nothing c "me");
      Password word ∷ rest ↦ by_client (n {tries = rest}) (c ↦ ssh.log_in_with_password c "me" (secret_bytes (bytes word)));
      Signed key ∷ rest ↦ by_client (n {tries = rest}) (c ↦ ssh.log_in_with_key c "me" key);
      [] ↦ note n "gave up")

asked : Net × ssh.Event → Net
  n, ssh.MayLogIn                  ↦ log_in n
  n, ssh.LogInRefused methods _    ↦ log_in (note n ("refused, " ⧺ join methods " or "))
  n, ssh.LoggedIn                  ↦ opened (opened (note n "in") "session") "odd"
  n, ssh.Opened id _               ↦ by_client (by_client (by_client n (c ↦ ssh.request c id "exec" ([0, 0, 0, 3] ⧺ bytes "cat") ssh.WantReply)) (c ↦ ssh.send c id content)) (c ↦ ssh.end_content c id)
  n, ssh.OpenRefused _ code why    ↦ note n (why ⧺ " " ⧺ decimal code)
  n, ssh.Content id b              ↦ by_client (n {got = n.got ⧺ b}) (c ↦ ssh.consumed c id (#b))
  n, ssh.Answered _ True           ↦ note n "yes"
  n, ssh.Requested _ name what _   ↦ note n (name ⧺ " " ⧺ decimal (item_at what 3))
  n, ssh.Closed _                  ↦ note n (n.got = content ▷ (True ↦ "same"; False ↦ "other"))
  n, ssh.Broken code why           ↦ note n ("client " ⧺ decimal code ⧺ " " ⧺ why)
  n, _                             ↦ n

opened : Net × Text → Net
  n, kind ↦ ssh.open_channel n.client kind [] ▷ (client, _, out ↦ n {client, there = n.there ⧺ out}; ✗ ssh.NotNow why ↦ note n why)

report : Net → Text
  n ↦ join (reverse n.text) "; "

all_ways : PrivateKey → List Text
  key ↦ flat (map [ssh.Hybrid, ssh.Curve, ssh.Nist256, ssh.Nist384] (e ↦ [one_way key e ChaCha Sha256, one_way key e Gcm256 Sha256])) ⧺ [one_way key ssh.Curve Gcm128 Sha256] ⧺ flat (map [Sha256Etm, Sha512Etm, Sha256, Sha512] (m ↦ [one_way key ssh.Curve Ctr128 m, one_way key ssh.Curve Ctr256 m]))

flat : List (List Text) → List Text
  []         ↦ []
  a ∷ rest  ↦ a ⧺ flat rest

one_way : PrivateKey × ssh.Exchange × Cipher × Mac → Text
  key, exchange, cipher, mac ↦ (settings key 1, settings key 2) ▷ (ours, theirs ↦ report (turned (started ours (theirs {exchanges = [exchange], ciphers = [cipher], macs = [mac]}) [Signed key] True 0) 4000))

logins : PrivateKey → List Text
  key ↦ (settings key 1, settings key 2, Ed25519Secret (secret_bytes (freeze (array 32 9)))) ▷ (ours, theirs, other ↦ [
      report (turned (started ours theirs [Nothing, Password "wrong", Password "right"] False 0) 4000),
      report (turned (started ours theirs [Password "wrong"] False 0) 4000),
      report (turned (started (ours {knows = (_ ↦ False)}) theirs [Password "right"] False 0) 4000),
      report (turned (started (ours {ciphers = [ChaCha]}) (theirs {ciphers = [Ctr128]}) [Password "right"] False 0) 4000),
      report (turned (started ours (theirs {keys = [other]}) [Password "right"] False 0) 4000)])

flips : PrivateKey × ℤ × List Text → List Text
  trust finishes
  key, at, found ↦ at > 6000 ▷ (True ↦ reverse found; False ↦ (settings key 1, settings key 2) ▷ (ours, theirs ↦ turned (started ours theirs [Password "right"] False at) 300 ▷ (n ↦
      flips key (at + 97) ((n.got = content ▷ (True ↦ "through"; False ↦ "stopped")) ∷ found))))

files_shown : 𝟙 → Text ✗ sftp.BadSftp
  _ ↦ (sftp.no_facts {size = Some 5000000000, mode = Some 420, extra = [(bytes "x", bytes "yz")]}, sftp.OpenHow {reads = False, writes = True, appends = False, makes = True, empties = True, only_new = False}) ▷ (facts, how ↦
      [(1, sftp.Open (bytes "a") how facts), (2, sftp.Rename (bytes "a") (bytes "b")), (3, sftp.ReadLink (bytes "c")), (4, sftp.Read [7] 4294967296 100)] ▷ (asks ↦ joined (try_map asks (n, a ↦ sftp.ask_bytes n a)) ▷ (b ↦
          sftp.asks_in nothing_yet (part b 0 30) ▷ (a, first ↦ sftp.asks_in a (part b 30 (#b - 30)) ▷ (_, rest ↦ to_hex b ⧺ (first ⧺ rest = asks ▷ (True ↦ " same"; False ↦ " other")))))))
`;

const files = keys.map(({ file }) => Buffer.from(file).toString("hex"));
const built = { path: "" };
const answers = (...words: ReadonlyArray<string>): ReadonlyArray<string> => {
  if (built.path === "") {
    const folder = write_files({ "a.heron": program });
    expect(run(compiler(), "", "build", "--profile=release", `${folder}/a.heron`, `${folder}/a`).status).toBe(0);
    built.path = `${folder}/a`;
  }
  return run(built.path, "", ...words).stdout.split("\n");
};

test("keys that ssh-keygen made are read, named and sign", () => {
  expect(answers("keys", ...files)).toEqual(keys.map(({ schemes, print, line }) => `${print} ${line} me ${schemes} same`));
});

test("a key locked with a password opens with it alone, and can be locked again", () => {
  const file = Buffer.from(locked).toString("hex");
  expect(answers("locked", file, Buffer.from("hemmelig").toString("hex"))).toEqual([`key ed25519 ${keys[0]?.print} again`]);
  expect(answers("locked", file, Buffer.from("hemmeleg").toString("hex"))).toEqual(["the password is wrong"]);
});

test("both sides talk with every exchange of keys, cipher and seal, and change keys on the way", () => {
  const ways = answers("all", files[0] ?? "");
  expect(ways).toHaveLength(17);
  expect(new Set(ways)).toEqual(new Set(["in; no odd 3; asked cat; yes; exit-status 7; same"]));
});

test("a wrong password, an unknown host key and unknown ciphers let nobody in", () => {
  expect(answers("logins", files[0] ?? "")).toEqual([
    "refused, publickey or password; refused, password; in; no odd 3; asked cat; yes; exit-status 7; same",
    "refused, password; gave up",
    "client 9 the server's key is not known",
    "server 3 no cipher is known to both sides; client 3 no cipher is known to both sides",
    "client 9 the server's key is not known",
  ]);
});

test("a changed byte anywhere stops the connection", () => {
  const [untouched, ...changed] = answers("flips", files[0] ?? "");
  expect(untouched).toBe("through");
  expect(new Set(changed)).toEqual(new Set(["stopped"]));
});

test("sftp messages are written as OpenSSH reads them, and come back the same when cut", () => {
  expect(answers("files")).toEqual([
    "0000002d030000000100000001610000001a80000005000000012a05f200000001a400000001000000017800000002797a0000000f1200000002000000016100000001620000000a130000000300000001630000001605000000040000000107000000010000000000000064 same",
  ]);
});
