# Changelog

## 0.2.0

- **Breaking:** rule files are now flat lists, one rule per `- ` bullet, added
  to Pi's `<rules>` section instead of a separate `<model_rules>` section.
  Headings and prose are rejected with a warning; move conditions into the
  rules themselves. With a custom system prompt the rules still go in
  `<model_rules>`.

## 0.1.0

- Initial release: per-model rule files and the `/pi-model-rules` menu.
