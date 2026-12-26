import { AsyncLocalStorage } from 'node:async_hooks'
import { runnerFor, setContextRunner } from '../context.js'

const storage = new AsyncLocalStorage<Record<string, unknown>>()

/** Use AsyncLocalStorage explicitly. Needed on Node older than 20.16 or 22.3. */
export function installNodeContext (): void {
  setContextRunner(runnerFor(storage))
}

export { storage as nodeAsyncLocalStorage }
