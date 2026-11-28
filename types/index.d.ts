export type PendingCompaction = { instructions?: string }

declare module 'claude-code' {
  interface PluginState {
    'self-compact': {
      pending: Shaped<PendingCompaction | null>
      remindedPercent: Shaped<number>
    }
  }
}
