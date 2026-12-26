function escapeLogfmtValue (value: string): string {
  // JSON quoting also escapes newlines, so a value cannot forge a second line.
  if (/[\s="\\\u0000-\u001f]/.test(value)) {
    return JSON.stringify(value)
  }
  return value
}

function stringifyField (value: unknown): string {
  if (value === null || value === undefined) {
    return ''
  }
  if (typeof value === 'object') {
    return escapeLogfmtValue(JSON.stringify(value))
  }
  return escapeLogfmtValue(String(value))
}

export function formatLogfmt (record: Record<string, unknown>): string {
  return Object.entries(record)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key.replace(/[\s="\u0000-\u001f]/g, '_')}=${stringifyField(value)}`)
    .join(' ')
}
