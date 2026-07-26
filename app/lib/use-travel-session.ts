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

type ApplySessionUpdate<TSpec, TResult, TReport> = {
  stage: TravelSessionStage
  summary: string
  eventType: TravelSessionEventType
  request?: string
  tripSpec?: TSpec | null
  report?: TReport | null
  selected?: TResult | null
  refinement?: string
}

export function useTravelSession<TSpec = unknown, TResult = unknown, TReport = unknown>() {
  const [session, setSession] = useState<TravelSession<TSpec, TResult, TReport> | null>(null)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    const restored = loadOrMigrateTravelSession<TSpec, TResult, TReport>(window.localStorage)
    setSession(restored)
    setHydrated(true)
  }, [])

  const startSession = useCallback((request: string) => {
    const next = createTravelSession<TSpec, TResult, TReport>(request)
    persistTravelSession(window.localStorage, next)
    setSession(next)
    return next
  }, [])

  const applySessionUpdate = useCallback((update: ApplySessionUpdate<TSpec, TResult, TReport>) => {
    setSession((current) => {
      const base = current ?? createTravelSession<TSpec, TResult, TReport>(update.request ?? '')
      const next = updateTravelSession(base, {
        stage: update.stage,
        request: update.request,
        tripSpec: update.tripSpec,
        report: update.report,
        selected: update.selected,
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
  }, [])

  return {
    session,
    hydrated,
    startSession,
    applySessionUpdate,
    resetSession,
  }
}
