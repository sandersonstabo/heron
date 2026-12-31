# Install Heron

Heron runs on **Linux x86-64**, **Windows x86-64** and **Macs with an Apple
chip**. The release is one executable with the standard library inside, and
every release can [build for all three](core.md#building-for-another-system).

On Linux, check with `uname -sm` and look for `Linux x86_64`. The installer needs a
POSIX shell, curl or wget, a working CA certificate store, sha256sum and the
usual Linux file utilities. On a Mac, look for `Darwin arm64`. It needs macOS
11 or newer and nothing else. The commands are the same on both.

## Install for your account

```sh
curl -fsSL https://raw.githubusercontent.com/sandersonstabo/heron/main/install.sh | sh
```

With wget instead of curl, use the following command.

```sh
wget -qO- https://raw.githubusercontent.com/sandersonstabo/heron/main/install.sh | sh
```

The [installer](../install.sh) downloads the latest stable release and checks
its SHA-256 before putting it in `$HOME/.local/bin/heron`. It needs no root
access. You can run it again after an interruption.

If your shell cannot find Heron, add the following line to your shell profile
and run it in the current shell too.

```sh
export PATH="$HOME/.local/bin:$PATH"
```

Check which copy you are running and read the built-in help.

```sh
command -v heron
heron version
heron help
```

To choose a version and a directory, pass the version to the shell and set
`HERON_INSTALL` to a directory on your PATH.

```sh
curl -fsSL https://raw.githubusercontent.com/sandersonstabo/heron/main/install.sh | HERON_INSTALL="$HOME/bin" sh -s -- 0.3.0
```

## Windows

Run this in PowerShell on 64-bit Windows 10 or newer.

```powershell
irm https://raw.githubusercontent.com/sandersonstabo/heron/main/install.ps1 | iex
```

The [installer](../install.ps1) downloads the latest stable release, checks
its SHA-256, puts it in `%LOCALAPPDATA%\Programs\heron` and adds that folder
to your user's `Path`. It needs no administrator. Set `HERON_INSTALL` for
another folder. For another version, save the script and run
`.\install.ps1 0.3.0`.

## Upgrade and remove

`heron upgrade` looks for a newer stable release. To request a particular
newer version, use `heron upgrade 0.3.0` with the number you want. A leading
`v` is optional. Heron checks the download and replaces the running executable
in its own directory. You need write access there and, on Linux, a mounted
`/proc`.
If a download or write fails, the previous copy remains usable. To go back
to an older version, run the installer with that version.

Only `upgrade` checks for compiler releases. `heron update` updates project
[libraries](packages.md). Use `heron --version --json` to read the installed
version in a script.

To uninstall, remove the executable and any PATH entry you added only for
Heron. Use your chosen directory if you changed the default.

```sh
rm "$HOME/.local/bin/heron"
```

```powershell
Remove-Item -Recurse "$env:LOCALAPPDATA\Programs\heron"
```

## Verify a release

The checksum detects incomplete or changed downloads. Both files come
from the same release. To check build provenance separately, download
`heron-linux-x86_64` and `heron-linux-x86_64.sha256` from the
[release page](https://github.com/sandersonstabo/heron/releases) and use the
GitHub CLI in that directory. The Windows files are named
`heron-windows-x86_64.exe`, the Mac files `heron-mac-arm64`. A Mac has
`shasum -a 256` for the first command.

```sh
sha256sum -c heron-linux-x86_64.sha256
gh attestation verify heron-linux-x86_64 --repo sandersonstabo/heron
```

Keep `HERON_RELEASES` unset to use GitHub. Setting it delegates trust for
both the executable and its checksum to that HTTPS mirror. A mirror answers
`latest` with a redirect to `tag/v1.2.3`, naming its newest version, and
serves the files under `latest/download` and `download/v1.2.3`. The updater uses
system roots or the CA bundle named by `SSL_CERT_FILE`.

## Build from source

Start with Git, Node.js 24.11 or newer in the 24 series, pnpm 11 and
`cmp` (on minimal Fedora, install `diffutils`).
The repository includes a bootstrap compiler. To build the same three
stages as the release workflow, run the following in a Linux x86-64 shell.

```sh
git clone https://github.com/sandersonstabo/heron.git
cd heron
pnpm install --frozen-lockfile
pnpm --silent library
mkdir -p build
bootstrap/heron build --features=x86-64 --profile=release src/main.heron build/A
build/A build --features=x86-64 --profile=release src/main.heron build/heron
build/heron build --features=x86-64 --profile=release src/main.heron build/R2
cmp build/heron build/R2 && echo SAME
build/heron version
```

`SAME` means the last two compilers are byte for byte identical. The release
uses the baseline CPU target so it can run on other x86-64 machines.
`build/heron help license` prints the licence and bundled data notices.

## Before 1.0

Versions have three numbers, major, minor and patch. Before 1.0, anything
may change between minor versions, including syntax, libraries and command
output. Patch releases are intended for compatible fixes. Read the
[release notes](changes.md) for what changed before upgrading.
