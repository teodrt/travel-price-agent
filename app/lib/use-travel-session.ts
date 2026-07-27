'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  createTravelSession,
  TravelSession,
  TravelSessionEventType,
  TravelSessionStage,
  updateTravelSession,
} from './travel-session'
import {
  clearTravelSession,
  loadOrMigrateTravelSession,
  persistTravelSession,
} from './travel-session-storage'

type ApplySessionUpdate<TSpec, TResult, TReport, TContinuation, TBenchmark> = {
  stage: TravelSessionStage
  summary: string
  eventType: TravelSessionEventType
  request?: string
  tripSpec?: TSpec | null
  report?: TReport | null
  selected?: TResult | null
  continuation?: TContinuation | null
  benchmark?: TBenchmark | null
  refinement?: string
}

type SessionPatch<TSpec, TResult, TReport, TContinuation, TBenchmark> = Partial<
  Pick<
    TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>,
    | 'request'
    | 'decisionMode'
    | 'stage'
    | 'tripSpec'
    | 'report'
    | 'selected'
    | 'continuation'
    | 'benchmark'
  >
>

export function useTravelSession<
  TSpec = unknown,
  TResult = unknown,
  TReport = unknown,
  TContinuation = unknown,
  TBenchmark = unknown,
>() {
  const [session, setSession] = useState<
    TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark> | null
  >(null)
  const [hydrated, setHydrated] = useState(false)
  const [restoredFromStorage, setRestoredFromStorage] = useState(false)

  useEffect(() => {
    const restored = loadOrMigrateTravelSession<
      TSpec,
      TResult,
      TReport,
      TContinuation,
      TBenchmark
    >(window.localStorage)
    setSession(restored)
    setRestoredFromStorage(Boolean(restored))
    setHydrated(true)
  }, [])

  const startSession = useCallback((request: string) => {
    const next = createTravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>(request)
    persistTravelSession(window.localStorage, next)
    setSession(next)
    setRestoredFromStorage(false)
    return next
  }, [])

  const patchSession = useCallback((
    patch: SessionPatch<TSpec, TResult, TReport, TContinuation, TBenchmark>,
  ) => {
    setSession((current) => {
      const base = current
        ?? createTravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>(
          typeof patch.request === 'string' ? patch.request : '',
        )
      const next = {
        ...base,
        ...patch,
        updatedAt: new Date().toISOString(),
      }
      persistTravelSession(window.localStorage, next)
      return next
    })
  }, [])

  const applySessionUpdate = useCallback((
    update: ApplySessionUpdate<TSpec, TResult, TReport, TContinuation, TBenchmark>,
  ) => {
    setSession((current) => {
      const base = current
        ?? createTravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>(
          update.request ?? '',
        )
      const next = updateTravelSession(base, {
        stage: update.stage,
        request: update.request,
        tripSpec: update.tripSpec,
        report: update.report,
        selected: update.selected,
        continuation: update.continuation,
        benchmark: update.benchmark,
        refinement: update.refinement,
        event: { type: update.eventType, summary: update.summary },
      })
      persistTravelSession(window.localStorage, next)
      return next
    })
  }, [])

  const resetSession = useCallback(() => {
    clearTravelSession(window.localStorage)
    setSession(null)
    setRestoredFromStorage(false)
  }, [])

  return {
    session,
    hydrated,
    restoredFromStorage,
    startSession,
    patchSession,
    applySessionUpdate,
    resetSession,
  }
}
