# Notes for agents

- `$.session.compact()` rejects in a headless session (`-p`, SDK) on this engine. The mod runs `/compact` through `$.command.run`, which waits until the session is idle and works in interactive and headless sessions.
- `claude -p` exits when the first turn ends, before a queued `/compact` runs. To test the full flow, keep stdin open: `--input-format stream-json --output-format stream-json`, and look for a `compact_boundary` event followed by the resume prompt.
- Checks: `claude plugin validate .` and `claude plugin test .`.
