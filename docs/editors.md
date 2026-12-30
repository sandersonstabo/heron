# Editing Heron

Put the compiler on the editor's PATH. Run `heron help` to check that it lists
`lsp`. A client starts `heron lsp` over standard input and output. Open a local
`.heron` file. The server checks unsaved buffers together, then checks the
wider project and runs lint after 450 ms of quiet. Install project packages
as you would for `heron check`. Editors that support file watching should
forward changes to `.heron` files and `heron.packages`.

Use completion after an ASCII spelling to replace it. Invoke completion
manually if the editor does not open the menu. Each column below pairs an
input with its result.

```text
|->  ->  forall  /\  \/  !  <=  >=  /=  !=  union  **  times  |>  ++  [[
 ↦    →     ∀     ∧   ∨  ¬   ≤   ≥   ≠   ≠     ⊎    ×    ×     ▷   ⧺  ⟦⟧
=>  |<  ::  ~>  -/>  ..  <~  >>  <+>
 ⇒   ←   ∷   ⇝    ⇀   ‥   ↩   ⨟    ⊕
```

The code action `source.fixAll.heron` applies the compiler's certain edits
for a file. Individual quick fixes also appear at the relevant diagnostic.
Hover over a name for its signature or an error code for its explanation.

Go to definition on a standard name such as `sorted` opens a read-only
copy of the embedded module under `sources/<version>-<hash>/` in Heron's
cache. Hover, document symbols and further jumps work there. The server
excludes these files from project scans and declines renames and formatting.

When a definition has a syntax error, the editor keeps the syntax diagnostic
and checks independent definitions in the file and its callers. A complete
function signature still describes the call even if the body is unfinished.
If the broken text leaves a binding or its type uncertain, diagnostics that
depend on it wait until the editor can resolve it again.

## VS Code

From `editors/vscode`, run `pnpm install --ignore-workspace` and
`pnpm run vsix`. From the repository root, run
`code --install-extension build/heron.vsix`. If the editor cannot find the
compiler, set `heron.path` to the absolute executable path in user settings
and reload the window. Tested extension activation and server startup with
an absolute path in the extension development host. The VSIX was packaged
locally.

## Neovim 0.11

Add this to `init.lua`. Tested with Neovim 0.11.5. Inline text shows the
first line of each problem. Use `vim.diagnostic.open_float()` for the rest.

```lua
vim.filetype.add({ extension = { heron = "heron" } })
vim.lsp.config("heron", {
  cmd = { "heron", "lsp" },
  filetypes = { "heron" },
  root_markers = { "main.heron", "heron.packages", ".git" },
})
vim.lsp.enable("heron")
vim.diagnostic.config({ virtual_text = {
  format = function(d) return vim.split(d.message, "\n")[1] end,
} })
```

## Helix

Add this to `languages.toml`. Helix 25.07.1 recognized the configuration,
negotiated UTF-8 and shut down the server. Document diagnostics were
unverified in the terminal run.

```toml
[language-server.heron]
command = "heron"
args = ["lsp"]

[[language]]
name = "heron"
scope = "source.heron"
file-types = ["heron"]
roots = ["main.heron", "heron.packages"]
language-servers = ["heron"]
indent = { tab-width = 2, unit = "  " }
```

## Zed

Zed needs a registered language adapter. In a dedicated Heron workspace
only, put the following in `.zed/settings.json`. This borrows the Rust
adapter and **also overrides Rust tooling** in that workspace. It gives
Rust highlighting and sends some unsupported Rust-specific requests.
See [Zed language settings](https://zed.dev/docs/configuring-languages).
Tested server startup with these settings in an isolated profile after
trusting the test folder. Native Heron support in Zed is untested.

```json
{
  "file_types": {"Rust": ["heron"]},
  "languages": {"Rust": {"language_servers": ["rust-analyzer"], "tab_size": 2, "format_on_save": "off"}},
  "lsp": {"rust-analyzer": {"binary": {"path": "heron", "arguments": ["lsp"]}}}
}
```

## Emacs

Add this to your init file. Tested with Emacs 29.3 and built-in Eglot.
Flymake showed a compiler diagnostic.

```elisp
(define-derived-mode heron-mode prog-mode "Heron")
(add-to-list 'auto-mode-alist '("\\.heron\\'" . heron-mode))
(require 'eglot)
(add-to-list 'eglot-server-programs '(heron-mode . ("heron" "lsp")))
(add-hook 'heron-mode-hook #'eglot-ensure)
```
