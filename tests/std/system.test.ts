import { existsSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync, statfsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const network = `use std/protocol/ip
use std/system/tcp
use std/system/udp
use std/system/unix

main : List Text → Task 𝟙 ✗ Text needs listen_at, connect_to, listening_place, peer_place, own_place, accept, receive_within, receive_bytes, send_bytes, finish_sending, send_without_delay, close, open_udp, socket_place, send_to, receive_from, receive_from_within, close_socket, listen_unix, connect_unix, print
  [folder] ⇒
    ← in_order folder ▷ (✗ e ✗ net_explained e)
  _ ⇒ ! ()

in_order : Text → Task 𝟙 ✗ NetError needs listen_at, connect_to, listening_place, peer_place, own_place, accept, receive_within, receive_bytes, send_bytes, finish_sending, send_without_delay, close, open_udp, socket_place, send_to, receive_from, receive_from_within, close_socket, listen_unix, connect_unix, print
  folder ⇒
    ← over_tcp loopback_v4
    ← over_tcp loopback_v6
    door ← folder ⧺ "/door" @ listen_unix
    near ← (folder ⧺ "/door", 1000) @ connect_unix
    far  ← door @ accept
    ← (near, bytes "unix") @ send_bytes
    said ← far @ receive_bytes
    ← shown said @ print
    one  ← Place loopback_v4 0 @ open_udp
    two  ← Place loopback_v6 0 @ open_udp
    three ← Place loopback_v4 0 @ open_udp
    to   ← one @ socket_place
    ← (three, to ▷ (Some place ↦ place; None ↦ Place any_v4 0), bytes "parcel") @ send_to
    Parcel from content ← one @ receive_from
    back ← three @ socket_place
    ← (shown (Some content) ⧺ (Some from = back ▷ (True ↦ "from there\\n"; False ↦ "from elsewhere\\n"))) @ print
    late ← (two, 30) @ receive_from_within
    ← (late ▷ (Some _ ↦ "heard\\n"; None ↦ "nothing came\\n")) @ print
    ← one @ close_socket

over_tcp : Address → Task 𝟙 ✗ NetError needs listen_at, connect_to, listening_place, peer_place, own_place, accept, receive_within, receive_bytes, send_bytes, finish_sending, send_without_delay, close, print
  address ⇒
    door  ← Place address 0 @ listen_at
    place ← door @ listening_place
    near  ← (place ▷ (Some p ↦ p; None ↦ Place any_v4 0), 1000) @ connect_to
    far   ← door @ accept
    a     ← near @ own_place
    b     ← far @ peer_place
    ← (a = b ▷ (True ↦ "same place\\n"; False ↦ "other place\\n")) @ print
    ← near @ send_without_delay
    quiet ← (far, 30) @ receive_within
    ← heard_text quiet @ print
    ← (near, bytes "tcp") @ send_bytes
    ← near @ finish_sending
    said  ← (far, 1000) @ receive_within
    ← heard_text said @ print
    end   ← (far, 1000) @ receive_within
    ← heard_text end @ print
    ← near @ close

heard_text : Heard → Text
  Heard b  ↦ shown (Some b)
  Closed   ↦ "closed\\n"
  Quiet    ↦ "quiet\\n"

shown : Maybe (Array Byte) → Text
  Some b  ↦ (text_of_bytes b ▷ (Some t ↦ t; None ↦ "?")) ⧺ "\\n"
  None    ↦ "end\\n"
`;

const both_ways = `use std/text/text (repeat)
use std/system/tcp (Heard, receive_within)
use std/system/unix (Owner, connect_unix, listen_unix, peer_owner)

main : List Text → Task 𝟙 ✗ Text needs listen_unix, connect_unix, peer_owner, accept, receive_within, receive_bytes, send_bytes, sleep, print
  [folder] ⇒
    ← spoken folder ▷ (✗ e ✗ net_explained e)
  _ ⇒ ! ()

spoken : Text → Task 𝟙 ✗ NetError needs listen_unix, connect_unix, peer_owner, accept, receive_within, receive_bytes, send_bytes, sleep, print
  folder ⇒
    door  ← folder ⧺ "/both" @ listen_unix
    near  ← (folder ⧺ "/both", 1000) @ connect_unix
    far   ← door @ accept
    owner ← near @ peer_owner
    ← (owner = Some Ourselves ∨ owner = Some System ▷ (True ↦ "known\\n"; False ↦ "unknown\\n")) @ print
    _     ← start (filled near (bytes (repeat "x" 100000)) 20)
    _     ← start (emptied far)
    said  ← (near, 5000) @ receive_within
    ← (said ▷ (Heard b ↦ decimal (#b); Closed ↦ "closed"; Quiet ↦ "woken too early")) @ print

filled : Connection × Array Byte × ℤ → Task 𝟙 needs send_bytes, sleep
  _, _, 0              ⇒ ⇒ 5000 @ sleep
  line, content, left  ⇒
    ← (line, content) @ send_bytes ▷ (✗ _ ↦ ())
    ⇒ filled line content (left - 1)

emptied : Connection → Task 𝟙 needs receive_bytes, send_bytes, sleep
  line ⇒
    ← 100 @ sleep
    ← drained line 2000000
    ← 100 @ sleep
    ← (line, bytes "late") @ send_bytes ▷ (✗ _ ↦ ())
    ⇒ 5000 @ sleep

drained : Connection × ℤ → Task 𝟙 needs receive_bytes
  trust finishes
  _, left     when left ≤ 0 ⇒ ! ()
  line, left  ⇒
    got ← line @ receive_bytes ▷ (✗ _ ↦ None)
    ⇒ drained line (left - (got ▷ (Some b ↦ #b; None ↦ left)))
`;

const files = `use std/system/file

main : List Text → Task 𝟙 ✗ Text needs open_at, write_at, read_at, file_size, set_size, sync, lock_file, unlock_file, close_file, append_to, file_facts, link_facts, rename, make_folder, remove_folder, link, link_target, hard_link, set_mode, copy_file, folder_entries, print
  [folder] ⇒
    ← steps folder ▷ (✗ e ✗ explained e)
  _ ⇒ ! ()

steps : Text → Task 𝟙 ✗ FileError needs open_at, write_at, read_at, file_size, set_size, sync, lock_file, unlock_file, close_file, append_to, file_facts, link_facts, rename, make_folder, remove_folder, link, link_target, hard_link, set_mode, copy_file, folder_entries, print
  folder ⇒
    a = folder ⧺ "/a"
    file  ← (a, Only) @ open_at
    ← (file, 5, bytes "world") @ write_at
    ← (file, 0, bytes "hello") @ write_at
    other ← (a, Reading) @ open_at
    alone ← (file, ExclusiveLock) @ lock_file
    again ← (other, ExclusiveLock) @ lock_file
    ← file @ unlock_file
    part_ ← (other, 3, 100) @ read_at
    ← (file, 7) @ set_size
    ← file @ sync
    size  ← file @ file_size
    ← file @ close_file
    ← (a, bytes "!") @ append_to
    ← (a, folder ⧺ "/b") @ rename
    ← (folder ⧺ "/b", folder ⧺ "/c") @ copy_file
    ← ("b", folder ⧺ "/d") @ link
    ← (folder ⧺ "/b", folder ⧺ "/e") @ hard_link
    ← folder ⧺ "/f" @ make_folder
    ← (folder ⧺ "/c", 0x180) @ set_mode
    to    ← folder ⧺ "/d" @ link_target
    facts ← folder ⧺ "/d" @ file_facts
    same  ← folder ⧺ "/d" @ link_facts
    mode  ← folder ⧺ "/c" @ file_facts
    names ← folder @ folder_entries
    ← folder ⧺ "/f" @ remove_folder
    ← join [flag alone, flag again, text_in part_, decimal size, to, decimal facts.size, decimal facts.links, kind_text facts.kind, kind_text same.kind, decimal mode.mode, decimal (#names), "\\n"] " " @ print
    gone  ← (folder ⧺ "/none/x") @ file_facts ▷ (_ ↦ "there"; ✗ NoFile _ ↦ "missing"; ✗ _ ↦ "other")
    ← gone @ print

flag : Bool → Text
  True   ↦ "yes"
  False  ↦ "no"

text_in : Array Byte → Text
  b ↦ text_of_bytes b ▷ (Some t ↦ t; None ↦ "?")

kind_text : Kind → Text
  Plain   ↦ "plain"
  Link    ↦ "link"
  Folder  ↦ "folder"
  _       ↦ "other"
`;

const real_paths = `use std/system/file

main : List Text → Task 𝟙 needs link_target, working_folder, print
  []            ⇒ ! ()
  path ∷ paths  ⇒
    found ← real_path path ▷ (✗ NoFile _ ↦ "ENOENT"; ✗ NoFolder _ ↦ "ENOTDIR"; ✗ FileTrouble _ 40 ↦ "ELOOP"; ✗ _ ↦ "other")
    ← found ⧺ "\\n" @ print
    ⇒ main paths
`;

const real_path_in_node = (path: string) => {
  try {
    return realpathSync.native(path);
  } catch (error) {
    return error instanceof Error && "code" in error ? String(error.code) : "other";
  }
};

const processes = `use std/system/process
use std/system/pipe
use std/system/signal
use std/system/environment
use std/system/entropy
use std/system/clock

main : List Text → Task 𝟙 ✗ Text needs start_process, process_ended, signal_process, read_pipe, write_pipe, close_pipe, signals, next_signal, send_signal, own_number, environment, entropy, steady_time, sleep, print
  _ ⇒
    ← steps () ▷ (✗ Fault t ✗ t; ✗ _ ✗ "a file failed")

steps : 𝟙 → Task 𝟙 ✗ FileError ⊎ Fault needs start_process, process_ended, signal_process, read_pipe, write_pipe, close_pipe, signals, next_signal, send_signal, own_number, environment, entropy, steady_time, sleep, print
  () ⇒
    all   ← () @ environment
    caught ← [User1, Terminate] @ signals
    made  ← output_of ((command ["sh", "-c", "tr a-z A-Z; echo $WORD >&2; pwd; exit 3"]) {folder = Some "/", environment = Some [("WORD", "given"), ("PATH", "/usr/bin:/bin")]}) (freeze (array 200000 97))
    ← (decimal (#made.output) ⧺ " " ⧺ text_in (part made.output 199998 4) ⧺ text_in made.errors ⧺ ended_text made.ended) @ print
    gone  ← start_it ["no-such-program"] ▷ (_ ↦ "started"; ✗ NoFile w ↦ "no " ⧺ w ⧺ "\\n"; ✗ _ ↦ "other")
    ← gone @ print
    long  ← command ["sleep", "20"] @ start_process
    ← (long, 15) @ signal_process
    end   ← long @ process_ended
    ← ended_text end @ print
    me    ← () @ own_number
    ← (me, User1) @ send_signal
    what  ← caught @ next_signal
    ← (what = User1 ▷ (True ↦ "user signal\\n"; False ↦ "other signal\\n")) @ print
    a     ← 40 @ entropy
    b     ← 40 @ entropy
    before ← () @ steady_time
    slow  ← start (pause 5000)
    quick ← start (pause 1)
    late  ← ended_within slow 30
    soon  ← ended_within quick 3000
    after ← () @ steady_time
    ← stop slow
    ← join [flag (a ≠ b ∧ #a = 40), flag late, flag soon, flag (after - before ∈ 20000000‥2000000000), variable all "MARK" ▷ (Some w ↦ w; None ↦ "none"), "\\n"] " " @ print

start_it : List Text → Task 𝟙 ✗ FileError needs start_process
  words ⇒
    _ ← command words @ start_process
    ! ()

pause : ℤ → Task 𝟙 needs sleep
  time ⇒ ⇒ time @ sleep

flag : Bool → Text
  True   ↦ "yes"
  False  ↦ "no"

text_in : Array Byte → Text
  b ↦ text_of_bytes b ▷ (Some t ↦ t; None ↦ "?")

ended_text : Ended → Text
  Exited n  ↦ "exited " ⧺ decimal n ⧺ "\\n"
  Killed n  ↦ "killed " ⧺ decimal n ⧺ "\\n"
`;

const room = `use std/system/file

main : List Text → Task 𝟙 needs free_space, print
  []           ⇒ ! ()
  path ∷ rest  ⇒
    told ← path @ free_space ▷ (size ↦ decimal size; ✗ NoFile _ ↦ "missing"; ✗ _ ↦ "other")
    ← (told ⧺ "\\n") @ print
    ⇒ main rest
`;

const clones = `use std/system/file (Access, clone_file, file_facts, open_at, write_at)

main : List Text → Task 𝟙 ✗ Text needs clone_file, file_facts, open_at, write_at, read, print
  [from, to] ⇒
    source ← (from, Reading) @ open_at ▷ (✗ _ ✗ "missing")
    shared ← (source, to) @ clone_file ▷ (✗ _ ✗ "refused")
    there  ← to @ file_facts ▷ (_ ↦ True; ✗ _ ↦ False)
    ⇒ shared ▷ (True ↦ changed from to; False ↦ told (there ▷ (True ↦ "left behind"; False ↦ "whole")))
  _ ⇒ ! ()

told : Text → Task 𝟙 ✗ Text needs print
  words ⇒ ⇒ words @ print

changed : Text × Text → Task 𝟙 ✗ Text needs open_at, write_at, read, print
  from, to ⇒
    file ← (to, Writing) @ open_at ▷ (✗ _ ✗ "not opened")
    ← (file, 0, bytes "b") @ write_at ▷ (✗ _ ✗ "not written")
    a ← from @ read ▷ (✗ _ ✗ "not read")
    b ← to @ read ▷ (✗ _ ✗ "not read")
    ⇒ (a = "a cloned file" ∧ b = "b cloned file" ▷ (True ↦ "whole"; False ↦ "mixed up")) @ print
`;

const program_from = (profile: string, source: string): string => {
  const root = write_files({ "main.heron": source });
  const built = run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`);
  expect(built.stderr).toBe("");
  return `${root}/program`;
};

const output = (profile: string, source: string): string => {
  const { stdout, stderr } = run("env", "", "MARK=kept", program_from(profile, source), mkdtempSync(join(tmpdir(), "heron-system-")));
  return stdout + stderr;
};

describe.each(["debug", "release"])("the system in a %s build", (profile) => {
  test("connections and parcels over IPv4, IPv6 and Unix sockets, with and without a time to wait", () => {
    expect(output(profile, network)).toBe(`${"same place\nquiet\ntcp\nclosed\n".repeat(2)}unix\nparcel\nfrom there\nnothing came\n`);
  });

  test("a script that waits to read is not woken when another may write", () => {
    expect(output(profile, both_ways)).toBe("known\n4");
  });

  test("open files are read, written, locked and described at any place", () => {
    expect(output(profile, files)).toBe("yes no loworld 7 b 8 2 plain link 384 5 \nmissing");
  });

  test("the real path of a file follows every link as the system does", () => {
    const folder = mkdtempSync(join(tmpdir(), "heron-real-"));
    mkdirSync(join(folder, "a/b"), { recursive: true });
    writeFileSync(join(folder, "a/b/file"), "");
    const links = { near: "a/b", far: join(folder, "near/../b"), up: "../a", round: "round", chain: "far/file", gone: "nothing", slashed: "a//b/" };
    for (const [name, target] of Object.entries(links)) symlinkSync(target, join(folder, name));
    symlinkSync("../../a", join(folder, "a/b/top"));
    const names = ["", "/", "near", "near/..", "near/file", "far", "far/", "far/top/b/file", "chain", "chain/", "chain/.", "chain/..", "chain/x", "round", "round/x", "gone", "gone/..", "slashed/file", "none", "a/./b//file", "../../..", "a/b/top/b/top/b"];
    const paths = [...names.map((name) => `${folder}/${name}`), "/", "/..", "//", ".", "tests/..", "/proc/self/root", ""];
    const { stdout } = run(program_from(profile, real_paths), "", ...paths);
    expect(stdout.trimEnd().split("\n")).toEqual(paths.map(real_path_in_node));
  });

  test("the free space of a disk is what the system says it is", () => {
    const folder = mkdtempSync(join(tmpdir(), "heron-room-"));
    const { stdout } = run(program_from(profile, room), "", folder, `${folder}/none`);
    const [found, missing] = stdout.trimEnd().split("\n");
    const disk = statfsSync(folder);
    expect(Math.abs(Number(found) / (disk.bavail * disk.bsize) - 1)).toBeLessThan(0.1);
    expect(missing).toBe("missing");
  });

  test("a clone holds the same bytes as its file and changes on its own, or nothing is made", () => {
    const folder = mkdtempSync(join(tmpdir(), "heron-clone-"));
    writeFileSync(join(folder, "from"), "a cloned file");
    const program = program_from(profile, clones);
    expect(run(program, "", `${folder}/from`, `${folder}/to`).stdout).toBe("whole");
    writeFileSync(join(folder, "taken"), "");
    const taken = run(program, "", `${folder}/from`, `${folder}/taken`);
    const missing = run(program, "", `${folder}/none`, `${folder}/other`);
    expect([taken.stdout, missing.stdout, existsSync(join(folder, "taken")), existsSync(join(folder, "other"))]).toEqual(["", "", true, false]);
  });

  test("programs get their input, folder and environment, and signals and waits arrive in time", () => {
    expect(output(profile, processes)).toBe("200002 AA/\ngiven\nexited 3\nno no-such-program\nkilled 15\nuser signal\nyes no yes yes kept \n");
  });
});
