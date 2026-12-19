# Changelog

## 0.4.0

- Offer matching rules and global replacements for optional previews in
  pi-extension-manager, without changing the prompt or footer.

## 0.3.0

- Replace the loaded global `AGENTS.md` with a model-specific Markdown file
  from a separate, configurable folder. Keep project context and additive rules.
- Inspect active replacements, rule counts and errors from the footer. Click
  the indicator in fullscreen Pi to open `/pi-model-rules`.

## 0.2.0

- **Breaking:** rule files are now flat lists, one rule per `- ` bullet, added
  to Pi's `<rules>` section instead of a separate `<model_rules>` section.
  Headings and prose are rejected with a warning; move conditions into the
  rules themselves. With a custom system prompt the rules still go in
  `<model_rules>`.

## 0.1.0

- Initial release: per-model rule files and the `/pi-model-rules` menu.
