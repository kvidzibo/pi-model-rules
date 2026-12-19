# Pi Model Rules

Per-model rules for [Pi](https://pi.dev): like `AGENTS.md`, but each file applies
only while a matching model is active. Add rules or replace the global
`AGENTS.md` for selected models. Inspect both with `/pi-model-rules`.

[npm](https://www.npmjs.com/package/@kvidzibo/pi-model-rules) ·
[GitHub](https://github.com/kvidzibo/pi-model-rules) ·
[Pi package gallery](https://pi.dev/packages)

## Install

Requires Pi 1.6.1 or newer and Node 22.19 or newer.

```sh
pi install npm:@kvidzibo/pi-model-rules
```

Restart Pi, or run `/reload` in an existing session.

## Write rules

Put Markdown files in the rules folder, `~/.pi/agent/model-rules/` by default.
The file name, without `.md`, is a pattern for the models the file applies to:

| File | Applies to |
| --- | --- |
| `claude-fable-5-2.md` | model ID `claude-fable-5-2` on any provider |
| `claude-*.md` | every model ID starting with `claude-` |
| `anthropic__claude-*.md` | the same models, on provider `anthropic` only |
| `openrouter__anthropic__*.md` | OpenRouter models with IDs starting `anthropic/` |
| `*.md` | every model |

- `*` matches any run of characters; matching is case-sensitive.
- `__` stands for `/`. A pattern containing it is matched against
  `provider/model-id`; any other pattern is matched against the model ID alone.
- All matching files apply. They are joined least specific first — fewer literal
  characters, then more wildcards — so the most specific file comes last. For
  this ordering a pattern without a provider counts as `*/pattern`.
- Only regular `.md` files count, including symlinks to them. Files without
  rules are ignored.

Each file is a flat list with one rule per `- ` or `* ` bullet:

```md
- Keep answers under five lines unless asked for detail.
- When the `delegate` tool is available, spawn `recon` before exploring
  unfamiliar code.
```

- Indented lines continue the rule above, so long rules can wrap. Nested
  bullets are folded into their parent rule.
- Blank lines are ignored. Headings and other unindented text are not allowed:
  the rules land in a flat list with no grouping, so write any condition into
  the rule itself and name the tool a rule is about.

The rules are added to the `<rules>` section of Pi's system prompt, after the
tool rules. Pi drops a rule identical to one already listed. A custom system
prompt has no `<rules>` section, so there they go in a `<model_rules>` section
instead.

Files are read at the start of every run, so edits and model switches take
effect on the next prompt without `/reload`. Switching to a model with no
matching file removes the rules.

Rules also apply in print, JSON and RPC modes, and in any child Pi process that
loads this package.

### Example

[`examples/delegation.md`](https://github.com/kvidzibo/pi-model-rules/blob/main/examples/delegation.md)
is a real rule file, saved as `claude-fable-*.md`. It counters one model family's habit of doing work
itself instead of delegating it. It refers to a `delegate` tool with `recon`
and `implement` roles from a separate extension, so adapt the names to your own
tools rather than copying it unchanged.

## Replace global AGENTS.md

Put full Markdown files in `~/.pi/agent/model-agents/` or choose **Agents folder**
in `/pi-model-rules`. This folder is separate from the additive rules folder.
Use the same filename patterns as above. For example, `gpt-*.md` can contain
headings, paragraphs and lists. Only the most specific match applies (last
filename in string order for ties). Matching rules still apply separately.

This replaces **all** instructions in the loaded `<agent-dir>/AGENTS.md` for
that run. Include any safeguards you still need. Neither the file on disk nor
project instructions change. No match means the original instructions apply.
No global `AGENTS.md` in the prompt (e.g. `--no-context-files`, another global
filename or `AGENTS.override.md`) means no replacement. An empty or unreadable
winning file keeps the original rather than trying a broader pattern.

For a minimal GPT-6.3 Astra replacement, copy
[`examples/gpt-6.3-astra.md`](https://github.com/kvidzibo/pi-model-rules/blob/main/examples/gpt-6.3-astra.md)
into the **Agents folder**. Keep the filename for model ID `gpt-6.3-astra`.
For `openai/gpt-6.3-astra` on OpenRouter, use `openrouter__openai__gpt-6.3-astra.md`.

The example follows
[OpenAI’s Astra guidance](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6.3-astra)
on checking assumptions and trying another approach within scope.
In shared repositories, it tells Astra to push the feature branch and create
or update its PR without asking once independent review passes.
Adapt the Git and environment policies before copying the example.

## Inspect and configure

The footer shows **AGENTS ↻** for a replacement, **rules +N** for the number
of matching rule bullets before Pi deduplicates them, and **⚠ rules** on error.
It stays hidden when nothing applies. The status refreshes on startup, model
changes, opening the menu and each prompt.

Click the indicator in Pi's native fullscreen footer with the editor focused,
or run **`/pi-model-rules`** in either terminal mode. Esc returns to the editor.
The click target uses Pi's native footer component; custom footers and
incompatible Pi layouts may only support the command.

The menu shows:

- the current model, global replacement (if any) and active rule files;
- every rule file, how many available models it matches, and whether it is
  active — files that match no available model are easy to spot;
- a file's pattern, matched models and a preview, by selecting it.

Select **Rules folder** or **Agents folder** to change one path. Enter an
absolute or `~/` path; submit a blank value to reset just that folder.
Both settings are optional in `~/.pi/agent/pi-model-rules.json`:

```json
{
  "rulesDir": "~/dotfiles/pi/model-rules",
  "agentsDir": "~/dotfiles/pi/model-agents"
}
```

## Extension manager preview

When [pi-extension-manager](https://github.com/kvidzibo/pi-extension-manager)
1.5.0 or newer is also loaded, its startup table and pre-request inspector can
preview the matching replacement and rules. The `pi-model-rules:preview:v1`
event supplies an on-demand resolver, not the prompt text. Previewing does
not apply instructions or suppress warnings on the next run.

## Limitations

- Rules are global; there is no per-project rules folder.
- Both folders supply trusted instructions. Use only locations you control.
- A broken config disables both features. Folder and file errors only disable
  the affected feature. Pi warns on the next prompt; `/pi-model-rules` shows
  the cause and still lets you change the folders.
- Windows file names cannot contain `*`, so only exact-ID rule files work on a
  native Windows filesystem.

## Development

```sh
npm install
npm test
```

## License

MIT
