import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { PendingCompaction } from '../types'

const TOOL = 'self_compact'
const TOOL_ID = 'mcp__self-compact__self_compact'
const RESUME_TEXT = 'Self compaction has completed. Continue the task from where you left off.'
const REMIND_FROM_PERCENT = 60
const REMIND_STEP_PERCENT = 10

const pending = atom({ plugin: 'self-compact', key: 'pending' } as const, null as PendingCompaction | null, {
  shape: 'pending-1',
})
const remindedPercent = atom({ plugin: 'self-compact', key: 'remindedPercent' } as const, 0, {
  shape: 'reminded-1',
})

const DESCRIPTION = [
  'Compacts this conversation: older messages are replaced by a summary, which frees context space.',
  'The compaction runs after your current turn ends. After it, you get the message',
  `"${RESUME_TEXT}" and you continue the work.`,
  'Call it at a natural break (a step is done, its result is written down) when the context is filling up,',
  'then end your turn at once with a short note of the next step.',
  'Use `instructions` to name what the summary must keep: the plan, open tasks, file paths, decisions.',
].join(' ')

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: TOOL,
      description: DESCRIPTION,
      isDeferred: false,
      inputSchema: {
        type: 'object',
        properties: {
          instructions: {
            type: 'string',
            description: 'What the summary must keep or stress, as typed after /compact.',
          },
        },
      },
    })

    return next(e)
  })

  // A subagent's call would compact the main conversation, so only the main loop sees the tool.
  on('tool.offer', { tool: TOOL_ID }, ($, e, next) =>
    e.agentId === undefined ? next(e) : { isOffered: false },
  ).catch(($, e, next) => (next.called ? next(e) : { isOffered: e.agentId === undefined }))

  on('tool.run', { tool: TOOL_ID }, async ($, e) => {
    const instructions = typeof e.instructions === 'string' && e.instructions.trim() !== ''
      ? e.instructions.trim()
      : undefined
    await update($, pending, () => ({ instructions }))
    $.ui.status('self-compact: compaction queued for the end of this turn')

    return {
      result: 'Compaction queued. End your turn now with a short note of the next step. '
        + `The compaction runs after the turn ends, then "${RESUME_TEXT}" starts a new turn.`,
    }
  }).catch(() => ({ deny: 'self-compact could not queue the compaction. Ask the user to run /compact.' }))

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)

    if (e.agentId !== undefined || e.tool === TOOL_ID || ran.deny !== undefined) {
      return ran
    }

    // A failed reminder must never cost the tool call its result.
    try {
      const percent = (await $.session.usage()).context.percent ?? 0
      const band = Math.floor(percent / REMIND_STEP_PERCENT) * REMIND_STEP_PERCENT

      if (band < REMIND_FROM_PERCENT || band <= await read($, remindedPercent)) {
        return ran
      }

      await update($, remindedPercent, () => band)

      return {
        ...ran,
        context: [
          ...(ran.context ?? []),
          `The context window is ${percent}% full. At the next natural break, call ${TOOL} and end your turn.`,
        ],
      }
    } catch {
      return ran
    }
  })

  on('session.compact', async ($, e, next) => {
    const compacted = await next(e)

    if (compacted.skip === undefined) {
      await update($, remindedPercent, () => 0)
    }

    return compacted
  })

  on('turn.complete', async ($, e, next) => {
    const answered = await next(e)

    if (e.agentId !== undefined) {
      return answered
    }

    const queued = await read($, pending)

    if (queued === null) {
      return answered
    }

    await update($, pending, () => null)

    if (e.isAborted) {
      $.ui.status(undefined)
      $.ui.toast('self-compact: the turn was interrupted, so the compaction was dropped')

      return answered
    }

    // Detached from this dispatch: /compact waits until the session is idle, which is after this hook returns.
    $.clock.after(0, () => {
      $.command.run({ command: 'compact', args: queued.instructions ?? '' })
        .then(() => $.prompt.submit({ text: RESUME_TEXT }))
        .catch((error: unknown) => $.ui.toast(`self-compact: /compact failed (${String(error)}), run it by hand`))
        .finally(() => $.ui.status(undefined))
    })

    return answered
  })
}
