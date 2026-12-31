# Releasing Heron

## Choose the version

Before 1.0, reserve patch releases for compatible fixes. If a program that
worked on the previous release needs an edit, a library call changes its
contract or a command changes incompatibly, increase the minor number and
reset the patch to zero. Use a minor release for new features too.

This release is 0.3.0. Library names and arguments change, so programs
written for 0.2.0 may need `heron fix` and a few edits by hand. Calling it
0.2.1 would promise compatibility to users who take patch updates.

## Prepare 0.3.0

1. Compare the proposed release with `git log v0.2.0..HEAD` and review
   the diff for changes users need to know about.
2. Rename `## Unreleased` to `## 0.3.0` in [Changes](changes.md). Lead
   with breaking changes and how to migrate, then new features and fixes.
   Try every example. Link to guides relative to this directory. The release
   page adds the install command and beta notice.
3. Change `current` in `src/tool/release.heron` to `"0.3.0"`. Update the
   pinned installation and upgrade examples in [Install](install.md).
   Leave the old release notes and bootstrap compiler alone.
4. With Node 24.11 or newer in the 24 series and pnpm 11, preview the notes
   and check the build from the repository root.

```sh
pnpm install --frozen-lockfile
node src/release/notes.ts v0.3.0
pnpm build
build/heron version
pnpm test
```

Check that the preview contains only the new section, that documentation
links use `blob/v0.3.0/`, and that the compiler prints `heron 0.3.0`.
Merge the release preparation and wait for Check to pass on main.

## Publish and verify

From a clone whose origin is the public Heron repository, fetch main and
review the exact commit before tagging it.

```sh
git fetch origin main --tags
git log -1 origin/main
git show origin/main:src/tool/release.heron
```

Once the commit and version are correct, publish by pushing just the tag.

```sh
git tag -a v0.3.0 origin/main -m 'Heron 0.3.0'
git push origin refs/tags/v0.3.0
```

Watch Release in GitHub Actions. It checks the tagged tree, compares the
last two compiler builds, checks the version and notes, verifies the
checksums, attests the binaries and publishes each with its checksum and
attestation bundle. Inspect the public notes and the three assets of each
system.

The final job calls Verify public installation directly because releases
created with the workflow token do not trigger another release event.
Releases published by hand also start verification. To repeat the checks
against the latest public release, run Verify public installation from
Actions or use `gh workflow run verify.yml --ref main`.

If verification fails, the release may already be public. Inspect the
release page and the failed container log before retrying. Do not move
a published tag. Ship a new patch if the executable needs a fix.
