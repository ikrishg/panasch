/** Matched ignoring case, `_` and `-`, so `api_key` also covers `apiKey`. */
export const DEFAULT_REDACT_PATHS = [
  'password',
  'passwd',
  'secret',
  'token',
  'authorization',
  'auth',
  'api_key',
  'x-api-key',
  'access_token',
  'refresh_token',
  'cookie',
  'set-cookie',
  'credentials',
  'credentials.*',
  'private_key',
  'client_secret'
]

type Matcher = (path: string) => boolean

function normalize (value: string): string {
  return value.toLowerCase().replace(/[_-]/g, '')
}

function compile (patterns: string[]): Matcher {
  const names = new Set<string>()
  const prefixes: string[] = []
  const paths: string[][] = []
  for (const pattern of patterns.map(normalize)) {
    if (pattern.endsWith('.*')) {
      prefixes.push(pattern.slice(0, -2))
    } else if (pattern.includes('.')) {
      paths.push(pattern.split('.'))
    } else {
      names.add(pattern)
    }
  }

  return (path) => {
    const normalized = normalize(path)
    if (names.has(normalized.slice(normalized.lastIndexOf('.') + 1))) {
      return true
    }
    if (prefixes.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}.`))) {
      return true
    }
    if (paths.length === 0) {
      return false
    }
    const parts = normalized.split('.')
    return paths.some((path) =>
      path.length === parts.length && path.every((part, i) => part === '*' || part === parts[i]))
  }
}

const compiled = new WeakMap<string[], Matcher>()

function matcherFor (patterns: string[]): Matcher {
  let matcher = compiled.get(patterns)
  if (matcher === undefined) {
    matcher = compile(patterns)
    compiled.set(patterns, matcher)
  }
  return matcher
}

export function pathMatches (path: string, pattern: string): boolean {
  return compile([pattern])(path)
}

/** Error fields worth logging; most are not enumerable, so list them. */
function errorFields (error: Error): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    ...error,
    type: error.name,
    message: error.message,
    stack: error.stack
  }
  if (error.cause !== undefined) {
    fields.cause = error.cause
  }
  if (error instanceof AggregateError) {
    fields.errors = error.errors
  }
  return fields
}

/** Copy a value for logging. `ancestors` holds the objects currently being copied. */
function copy (value: unknown, path: string, matches: Matcher, ancestors: Set<object>): unknown {
  if (typeof value !== 'object' || value === null) {
    return value
  }
  if (ancestors.has(value)) {
    return { '[Circular]': true }
  }
  ancestors.add(value)
  try {
    if (Array.isArray(value)) {
      return value.map((item, index) => copy(item, `${path}[${index}]`, matches, ancestors))
    }
    // Dates, URLs and class instances that define their own JSON form.
    const { toJSON } = value as { toJSON?: unknown }
    if (typeof toJSON === 'function') {
      const json: unknown = toJSON.call(value, '')
      return json === value ? copyFields(value, path, matches, ancestors) : copy(json, path, matches, ancestors)
    }
    return copyFields(value instanceof Error ? errorFields(value) : value, path, matches, ancestors)
  } finally {
    ancestors.delete(value)
  }
}

function copyFields (value: object, path: string, matches: Matcher, ancestors: Set<object>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(value)) {
    const fieldPath = path === '' ? key : `${path}.${key}`
    out[key] = matches(fieldPath) ? '[Redacted]' : copy(field, fieldPath, matches, ancestors)
  }
  return out
}

export function redactRecord (
  record: Record<string, unknown>,
  paths: string[] = DEFAULT_REDACT_PATHS
): Record<string, unknown> {
  return copyFields(record, '', matcherFor(paths), new Set())
}
