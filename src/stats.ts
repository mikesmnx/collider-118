const defaults = { bestElement: 0, bestTimeMs: 0, perfectCount: 0, sound: true, high: true, formulas: false }
const preferences = ['sound', 'high', 'formulas'] as const
export type Stats = typeof defaults
const key = 'collider118'

export function readStats(): Stats {
  const values = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}')
    for (const field of ['bestElement', 'bestTimeMs', 'perfectCount'] as const) {
      if (Number.isSafeInteger(saved?.[field]) && saved[field] >= 0) values[field] = saved[field]
    }
    if (values.bestElement > 10) values.bestElement = 0
    // Older builds stored both preferences alongside records.
    for (const field of ['sound', 'high'] as const) {
      if (typeof saved?.[field] === 'boolean') values[field] = saved[field]
    }
  } catch {
    /* A damaged save or blocked storage should not prevent play. */
  }
  try {
    for (const field of preferences) {
      const value = localStorage.getItem(key + '.' + field)
      if (value === 'true' || value === 'false') values[field] = value === 'true'
    }
  } catch {}
  return values
}

// A settings change must never write an old tab's records or other preference.
export function savePreference(stats: Stats, field: typeof preferences[number]) {
  try {
    localStorage.setItem(key + '.' + field, String(stats[field]))
  } catch {}
}

export function saveRecords(stats: Stats, resonance = false) {
  const latest = readStats()
  stats.bestElement = Math.max(stats.bestElement, latest.bestElement)
  if (latest.bestTimeMs && (!stats.bestTimeMs || latest.bestTimeMs < stats.bestTimeMs))
    stats.bestTimeMs = latest.bestTimeMs
  stats.perfectCount = Math.max(stats.perfectCount, latest.perfectCount) + (resonance ? 1 : 0)
  try {
    const { bestElement, bestTimeMs, perfectCount } = stats
    const { sound, high } = latest
    localStorage.setItem(key, JSON.stringify({ bestElement, bestTimeMs, perfectCount, sound, high }))
  } catch {}
}
