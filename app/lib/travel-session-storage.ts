import { parseTravelSession, TravelSession } from './travel-session'

export const ATLAS_SESSION_KEY = 'atlas-travel-session'

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function loadTravelSession<
  TSpec = unknown,
  TResult = unknown,
  TReport = unknown,
  TContinuation = unknown,
  TBenchmark = unknown,
  TProfile = unknown,
>(
  storage: StorageLike,
): TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile> | null {
  return parseTravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile>(
    storage.getItem(ATLAS_SESSION_KEY),
  )
}

export function persistTravelSession<
  TSpec,
  TResult,
  TReport,
  TContinuation,
  TBenchmark,
  TProfile,
>(
  storage: StorageLike,
  session: TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile>,
) {
  storage.setItem(ATLAS_SESSION_KEY, JSON.stringify(session))
}

export function clearTravelSession(storage: StorageLike) {
  storage.removeItem(ATLAS_SESSION_KEY)
}
