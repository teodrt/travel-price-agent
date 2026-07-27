import {
  createTravelSession,
  parseTravelSession,
  TravelSession,
  updateTravelSession,
} from './travel-session'

export const ATLAS_SESSION_KEY = 'atlas-travel-session'
export const LEGACY_SELECTED_TRIP_KEY = 'atlas-selected-trip'

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

type LegacySelectedTrip<TSpec, TResult> = {
  request?: unknown
  spec?: unknown
  selected?: unknown
  savedAt?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function loadTravelSession<
  TSpec = unknown,
  TResult = unknown,
  TReport = unknown,
  TContinuation = unknown,
  TBenchmark = unknown,
>(
  storage: StorageLike,
): TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark> | null {
  return parseTravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>(
    storage.getItem(ATLAS_SESSION_KEY),
  )
}

export function persistTravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>(
  storage: StorageLike,
  session: TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>,
) {
  storage.setItem(ATLAS_SESSION_KEY, JSON.stringify(session))
  storage.removeItem(LEGACY_SELECTED_TRIP_KEY)
}

export function clearTravelSession(storage: StorageLike) {
  storage.removeItem(ATLAS_SESSION_KEY)
  storage.removeItem(LEGACY_SELECTED_TRIP_KEY)
}

export function migrateLegacySelectedTrip<TSpec = unknown, TResult = unknown>(
  storage: StorageLike,
  now = new Date().toISOString(),
): TravelSession<TSpec, TResult, null> | null {
  const current = loadTravelSession<TSpec, TResult, null>(storage)
  if (current) {
    storage.removeItem(LEGACY_SELECTED_TRIP_KEY)
    return current
  }

  const legacyRaw = storage.getItem(LEGACY_SELECTED_TRIP_KEY)
  if (!legacyRaw) return null

  try {
    const legacy = JSON.parse(legacyRaw) as LegacySelectedTrip<TSpec, TResult>
    if (!isRecord(legacy) || typeof legacy.request !== 'string' || !legacy.spec || !legacy.selected) {
      storage.removeItem(LEGACY_SELECTED_TRIP_KEY)
      return null
    }

    const draft = createTravelSession<TSpec, TResult, null>(legacy.request, now)
    const restored = updateTravelSession(draft, {
      stage: 'selected',
      tripSpec: legacy.spec as TSpec,
      selected: legacy.selected as TResult,
      event: {
        type: 'session_restored',
        summary: 'Viaggio salvato nella versione precedente importato nella nuova sessione.',
      },
    }, now)

    persistTravelSession(storage, restored)
    return restored
  } catch {
    storage.removeItem(LEGACY_SELECTED_TRIP_KEY)
    return null
  }
}

export function loadOrMigrateTravelSession<
  TSpec = unknown,
  TResult = unknown,
  TReport = unknown,
  TContinuation = unknown,
  TBenchmark = unknown,
>(
  storage: StorageLike,
): TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark> | null {
  const current = loadTravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>(storage)
  if (current) {
    storage.removeItem(LEGACY_SELECTED_TRIP_KEY)
    return current
  }
  return migrateLegacySelectedTrip<TSpec, TResult>(storage) as TravelSession<
    TSpec,
    TResult,
    TReport,
    TContinuation,
    TBenchmark
  > | null
}
