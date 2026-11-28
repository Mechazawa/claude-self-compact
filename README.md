# self-compact

A Claude Code mod that lets the agent compact its own conversation, so you do not have to type `/compact`.

## How it works

1. The main agent gets a tool, `self_compact`, with an optional `instructions` argument (what the summary must keep, as you would type after `/compact`).
2. The agent calls the tool at a natural break and ends its turn.
3. When the turn ends, the mod runs `/compact` with those instructions.
4. After the compaction, the mod sends `Self compaction has completed. Continue the task from where you left off.` and the agent continues.

From 60% context use, the mod adds a short reminder after a tool call, once per 10% step (60%, 70%, 80%, ...). The reminder tells the agent the fill level and asks it to call `self_compact` at the next natural break. The steps start again after any compaction.

If you interrupt the turn, the mod drops the queued compaction.

Only the main conversation gets the tool. Subagents do not see it, because a call from a subagent would compact the main conversation.

## Install

At the prompt of a terminal session:

```
/plugin install self-compact --marketplace Mechazawa/claude-self-compact
```

From a shell:

```
claude plugin install self-compact --marketplace Mechazawa/claude-self-compact
```

Answer `y` to add the marketplace, then pick a scope.

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `Mechazawa/claude-self-compact`, then Add plugin.

## Development

```
claude plugin validate .
claude plugin test .
claude --plugin-dir .
```

## License

[The Unlicense](LICENSE)
