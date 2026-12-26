export type LogContext = Record<string, unknown>

export interface ContextRunner {
  run: <T>(store: LogContext, fn: () => T) => T
  getStore: () => LogContext | undefined
}

let activeRunner: ContextRunner | undefined

/** Replace the context runner. Rarely needed: AsyncLocalStorage is used when available. */
export function setContextRunner (runner: ContextRunner): void {
  activeRunner = runner
}

export function getContextRunner (): ContextRunner {
  activeRunner ??= createAsyncLocalRunner() ?? fallbackRunner
  return activeRunner
}

type AsyncStorage = {
  run: <T>(store: LogContext, fn: () => T) => T
  getStore: () => LogContext | undefined
}

export function runnerFor (storage: AsyncStorage): ContextRunner {
  return {
    run: (store, fn) => storage.run({ ...storage.getStore(), ...store }, fn),
    getStore: () => storage.getStore()
  }
}

/**
 * AsyncLocalStorage without importing `node:async_hooks`, so the core still
 * loads where it is missing. Vercel Edge has it as a global; current Node, Bun
 * and Workers with `nodejs_compat` hand it out through `process`.
 */
function createAsyncLocalRunner (): ContextRunner | undefined {
  type Constructor = new () => AsyncStorage
  const scope = globalThis as unknown as {
    AsyncLocalStorage?: Constructor
    process?: { getBuiltinModule?: (id: string) => { AsyncLocalStorage?: Constructor } | undefined }
  }
  try {
    const Storage = scope.AsyncLocalStorage ??
      scope.process?.getBuiltinModule?.('node:async_hooks')?.AsyncLocalStorage
    return Storage === undefined ? undefined : runnerFor(new Storage())
  } catch {
    return undefined
  }
}

function isThenable (value: unknown): value is PromiseLike<unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as PromiseLike<unknown>).then === 'function'
  )
}

/**
 * Without AsyncLocalStorage nothing can tell which request resumed after an
 * `await`. The context is therefore only used while its callback is running
 * synchronously, or while it is the only one still pending. With several
 * pending, no context is safer than another request's.
 */
export function createFallbackRunner (): ContextRunner {
  let current: LogContext | undefined
  const pending = new Set<LogContext>()

  return {
    run<T> (store: LogContext, fn: () => T): T {
      const previous = current
      const merged = { ...previous, ...store }
      current = merged
      try {
        const result = fn()
        if (isThenable(result)) {
          pending.add(merged)
          const settle = (): void => { pending.delete(merged) }
          result.then(settle, settle)
        }
        return result
      } finally {
        current = previous
      }
    },
    getStore () {
      if (current !== undefined || pending.size !== 1) {
        return current
      }
      return pending.values().next().value
    }
  }
}

const fallbackRunner = createFallbackRunner()

export function createCorrelationId (): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `cid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

export function runWithContext<T> (context: LogContext, fn: () => T): T {
  const store = context.correlationId !== undefined
    ? context
    : { ...context, correlationId: createCorrelationId() }
  return getContextRunner().run(store, fn)
}

export function getLogContext (): LogContext {
  return getContextRunner().getStore() ?? {}
}
