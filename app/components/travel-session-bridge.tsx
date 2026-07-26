'use client'

import { useEffect } from 'react'
import { createTravelSession, updateTravelSession } from '../lib/travel-session'
import {
  loadOrMigrateTravelSession,
  persistTravelSession,
} from '../lib/travel-session-storage'

type ResearchAction = 'interpret' | 'research' | 'continue' | 'verify' | 'benchmark'

type ResearchRequest = {
  action?: ResearchAction
  request?: string
  tripSpec?: unknown
  selected?: unknown
}

function readRequestBody(input: RequestInfo | URL, init?: RequestInit): ResearchRequest | null {
  if (!init?.body || typeof init.body !== 'string') return null
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
  if (!url.includes('/api/research')) return null
  try {
    return JSON.parse(init.body) as ResearchRequest
  } catch {
    return null
  }
}

function refinementFrom(request: string | undefined) {
  if (!request) return undefined
  const marker = 'Migliorala così:'
  const index = request.lastIndexOf(marker)
  return index >= 0 ? request.slice(index + marker.length).trim() || undefined : undefined
}

function syncSuccessfulAction(body: ResearchRequest, output: unknown) {
  const storage = window.localStorage
  const current = loadOrMigrateTravelSession(storage)
  const request = typeof body.request === 'string' ? body.request : current?.request ?? ''
  const base = current ?? createTravelSession(request)

  if (body.action === 'interpret') {
    const fresh = current && current.request === request ? current : createTravelSession(request)
    persistTravelSession(storage, updateTravelSession(fresh, {
      stage: 'interpreted',
      request,
      tripSpec: output,
      report: null,
      selected: null,
      event: {
        type: 'request_interpreted',
        summary: 'Richiesta interpretata e trasformata in una specifica di viaggio.',
      },
    }))
    return
  }

  if (body.action === 'research') {
    persistTravelSession(storage, updateTravelSession(base, {
      stage: 'researched',
      request,
      tripSpec: body.tripSpec,
      report: output,
      refinement: refinementFrom(request),
      event: {
        type: refinementFrom(request) ? 'option_refined' : 'research_completed',
        summary: refinementFrom(request)
          ? `Ricerca aggiornata: ${refinementFrom(request)}`
          : 'Ricerca completata e opzioni ordinate.',
      },
    }))
    return
  }

  if (body.action === 'continue' || body.action === 'verify') {
    const state = typeof output === 'object' && output !== null && 'state' in output
      ? String((output as { state?: unknown }).state)
      : ''
    persistTravelSession(storage, updateTravelSession(base, {
      stage: state === 'bookable' ? 'ready' : 'verified',
      request,
      tripSpec: body.tripSpec,
      selected: body.selected,
      event: {
        type: 'verification_completed',
        summary: state === 'bookable'
          ? 'Opzione verificata e pronta per il prossimo passo di prenotazione.'
          : 'Verifica completata; restano elementi da confermare.',
      },
    }))
  }
}

export default function TravelSessionBridge() {
  useEffect(() => {
    loadOrMigrateTravelSession(window.localStorage)
    const originalFetch = window.fetch.bind(window)

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const body = readRequestBody(input, init)
      const response = await originalFetch(input, init)
      if (!body?.action || !response.ok) return response

      try {
        const output = await response.clone().json()
        syncSuccessfulAction(body, output)
      } catch {
        // Session persistence must never interrupt the user-facing request.
      }
      return response
    }

    return () => {
      window.fetch = originalFetch
    }
  }, [])

  return null
}
