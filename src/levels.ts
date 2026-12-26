export type LevelName = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal'

export const LEVEL_VALUES: Record<LevelName, number> = {
  trace: 10,
  debug: 20,
  info: 30,
  warn: 40,
  error: 50,
  fatal: 60
}

export const LEVEL_LABELS: Record<number, LevelName> = {
  10: 'trace',
  20: 'debug',
  30: 'info',
  40: 'warn',
  50: 'error',
  60: 'fatal'
}

export function parseLevel (level: LevelName | 'silent' | number): number {
  if (typeof level === 'number') {
    return level
  }
  if (level === 'silent') {
    return Infinity
  }
  if (!Object.hasOwn(LEVEL_VALUES, level)) {
    throw new TypeError(`Unknown log level "${String(level)}". Use ${Object.keys(LEVEL_VALUES).join(', ')} or silent.`)
  }
  return LEVEL_VALUES[level]
}
