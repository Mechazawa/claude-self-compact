import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const TOOL = 'mcp__self-compact__self_compact'
const TURN = { answer: 'next: write the tests', durationMs: 10, turnId: 't1', reason: 'answer' } as const

const engine = (on: On) => {
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', () => ({ value: undefined }))

  return mock.clock(on)
}

test('a queued compaction runs /compact after the turn and hands control back', async ($, on) => {
  const clock = engine(on)
  const commands: string[] = []
  const prompts: string[] = []

  on('command.run', (_, e) => {
    commands.push(`/${e.command} ${e.args}`)

    return { text: 'compacted' }
  })
  on('prompt.submit', (_, e) => {
    prompts.push(e.text)

    return { text: e.text }
  })

  await $.tool.call({ tool: TOOL, instructions: 'keep the plan' })
  expect(commands).toEqual([])

  await $.turn.complete({ ...TURN, isAborted: false })
  await clock.settle()

  expect(commands).toEqual(['/compact keep the plan'])
  expect(prompts).toEqual(['Self compaction has completed. Continue the task from where you left off.'])
})

test('an interrupted turn drops the queued compaction', async ($, on) => {
  const clock = engine(on)
  let commands = 0

  on('command.run', () => {
    commands++

    return { text: 'compacted' }
  })

  await $.tool.call({ tool: TOOL })
  await $.turn.complete({ ...TURN, reason: 'aborted', isAborted: true })
  await clock.advance(5000)

  expect(commands).toBe(0)
})

test('a subagent is not offered the tool', async $ => {
  expect(await $.tool.offer({ tool: TOOL, provider: { plugin: 'self-compact', tier: 'user' }, for: 'list', agentId: 'a1' }))
    .toEqual({ isOffered: false })
})

test('a tool call past 60% context reminds the agent once per 10%', async ($, on) => {
  engine(on)
  let percent = 55

  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, percent }, rateLimits: [] } }))
  on('tool.call', () => ({ result: {} }))

  const contextOf = async () => (await $.tool.call({ tool: 'Bash', command: 'ls' })).context ?? []

  expect(await contextOf()).toEqual([])
  percent = 63
  expect(await contextOf()).toEqual([
    'The context window is 63% full. At the next natural break, call self_compact and end your turn.',
  ])
  percent = 67
  expect(await contextOf()).toEqual([])
  percent = 71
  expect((await contextOf()).length).toBe(1)
})
