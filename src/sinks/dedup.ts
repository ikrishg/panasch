import type { LogSink } from '../sink.js'
import { formatLogLine, type LogFormat } from './format.js'

export type DedupOptions = {
  /** Stop writing after this many identical consecutive lines (default: 5). */
  summarizeAfter?: number
}

/**
 * Drop repeats of the previous line, then say how many were dropped once a
 * different line arrives. `key` decides what counts as identical; the logger
 * passes the record without its timestamp.
 */
export function createDedupSink (
  inner: LogSink,
  options: DedupOptions = {},
  format: LogFormat = 'json'
): (line: string, key?: string) => void {
  const summarizeAfter = options.summarizeAfter ?? 5
  let lastKey: string | undefined
  let sample = ''
  let count = 0

  const note = (msg: string): void => {
    inner(formatLogLine({
      level: 30,
      time: Date.now(),
      msg,
      dedup: { repeats: count, sample: sample.slice(0, 200) }
    }, format))
  }

  return (line, key = line) => {
    if (key === lastKey) {
      count += 1
      if (count < summarizeAfter) {
        inner(line)
      } else if (count === summarizeAfter) {
        note('Suppressing further duplicate log lines')
      }
      return
    }

    if (count >= summarizeAfter && lastKey !== undefined) {
      const dropped = count - Math.max(summarizeAfter, 2) + 1
      note(`Suppressed ${dropped} duplicate log lines`)
    }
    lastKey = key
    sample = line
    count = 1
    inner(line)
  }
}
