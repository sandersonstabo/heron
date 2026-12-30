# Releasing Heron

## Prepare 0.1.1

1. Start from the latest main after the fixes have merged. Compare it with
   `v0.1.0`. Keep this patch compatible with 0.1.0. Save breaking changes
   for a minor release.
2. Add `## 0.1.1` above `## 0.1.0` in [Changes](changes.md). Describe the
   fixes and any action users need to take. Link to guides relative to
   this directory. The release page adds the install command and beta
   notice, so leave those out of the section.
3. Change `current` in `src/tool/release.heron` to `"0.1.1"`. Update the
   pinned installation and upgrade examples in [Install](install.md).
   Leave the old release notes and bootstrap compiler alone.
4. With Node 24.11 or newer in the 24 series and pnpm 11, preview the notes
   and check the build from the repository root.

```sh
pnpm install --frozen-lockfile
node src/release/notes.ts v0.1.1
pnpm build
build/heron version
pnpm test
```

Check that the preview contains only the new section, that documentation
links use `blob/v0.1.1/`, and that the compiler prints `heron 0.1.1`.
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
git tag -a v0.1.1 origin/main -m 'Heron 0.1.1'
git push origin refs/tags/v0.1.1
```

Watch Release in GitHub Actions. It checks the tagged tree, compares the
last two compiler builds, checks the version and notes, verifies the
checksum, attests the binary and publishes it with its checksum and
attestation bundle. Inspect the public notes and all three assets.

The final job calls Verify public installation directly because releases
created with the workflow token do not trigger another release event.
Releases published by hand also start verification. To repeat the checks
against the latest public release, run Verify public installation from
Actions or use `gh workflow run verify.yml --ref main`.

If verification fails, the release may already be public. Inspect the
release page and the failed container log before retrying. Do not move
a published tag. Ship a new patch if the executable needs a fix.
