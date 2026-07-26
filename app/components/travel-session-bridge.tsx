'use client'

import { useEffect, useState } from 'react'
import { createTravelSession, TravelSession, updateTravelSession } from '../lib/travel-session'
import {
  LEGACY_SELECTED_TRIP_KEY,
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

type RestoredSession = Pick<TravelSession, 'request' | 'stage' | 'updatedAt'>
type TitledResult = { title?: unknown }
type ReportWithResults = { results?: unknown }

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

function exposeSelectedSession(session: TravelSession | null) {
  if (!session?.request || !session.tripSpec || !session.selected) return
  window.localStorage.setItem(LEGACY_SELECTED_TRIP_KEY, JSON.stringify({
    request: session.request,
    spec: session.tripSpec,
    selected: session.selected,
    savedAt: session.updatedAt,
  }))
}

function reportResults(report: unknown): unknown[] {
  if (!report || typeof report !== 'object') return []
  const results = (report as ReportWithResults).results
  return Array.isArray(results) ? results : []
}

function resultTitle(result: unknown) {
  if (!result || typeof result !== 'object') return ''
  const title = (result as TitledResult).title
  return typeof title === 'string' ? title.trim() : ''
}

function selectionFromClick(target: EventTarget | null, session: TravelSession | null) {
  if (!(target instanceof Element) || !session) return null
  const button = target.closest('button')
  if (!button) return null
  const label = button.textContent?.trim().toLowerCase() ?? ''
  if (!/(scegli|seleziona|continua con|procedi con)/.test(label)) return null

  const results = reportResults(session.report)
  if (!results.length) return null

  let container: Element | null = button.parentElement
  for (let depth = 0; container && depth < 7; depth += 1, container = container.parentElement) {
    const text = container.textContent ?? ''
    const matches = results.filter((item) => {
      const title = resultTitle(item)
      return title.length > 0 && text.includes(title)
    })
    if (matches.length === 1) return matches[0]
  }
  return null
}

function persistSelectedOption(selected: unknown) {
  const storage = window.localStorage
  const current = loadOrMigrateTravelSession(storage)
  if (!current || !current.tripSpec) return
  if (current.selected === selected && current.stage === 'selected') return

  const title = resultTitle(selected)
  const next = updateTravelSession(current, {
    stage: 'selected',
    selected,
    continuation: null,
    benchmark: null,
    event: {
      type: 'option_selected',
      summary: title ? `Opzione selezionata: ${title}.` : 'Opzione di viaggio selezionata.',
    },
  })
  persistTravelSession(storage, next)
  exposeSelectedSession(next)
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
      continuation: null,
      benchmark: null,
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
      selected: null,
      continuation: null,
      benchmark: null,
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
    const next = updateTravelSession(base, {
      stage: state === 'bookable' ? 'ready' : 'verified',
      request,
      tripSpec: body.tripSpec,
      selected: body.selected,
      continuation: output,
      event: {
        type: 'verification_completed',
        summary: state === 'bookable'
          ? 'Opzione verificata e pronta per il prossimo passo di prenotazione.'
          : 'Verifica completata; restano elementi da confermare.',
      },
    })
    persistTravelSession(storage, next)
    exposeSelectedSession(next)
    return
  }

  if (body.action === 'benchmark') {
    const next = updateTravelSession(base, {
      stage: base.stage === 'ready' ? 'ready' : base.stage === 'verified' ? 'verified' : 'selected',
      request,
      tripSpec: body.tripSpec,
      selected: body.selected ?? base.selected,
      benchmark: output,
      event: {
        type: 'benchmark_completed',
        summary: 'Benchmark di prezzo completato e salvato nella sessione.',
      },
    })
    persistTravelSession(storage, next)
    exposeSelectedSession(next)
  }
}

const STAGE_LABEL: Record<TravelSession['stage'], string> = {
  draft: 'bozza salvata',
  interpreted: 'viaggio interpretato',
  researched: 'ricerca salvata',
  selected: 'opzione selezionata',
  verified: 'verifica salvata',
  ready: 'viaggio pronto',
}

export default function TravelSessionBridge() {
  const [restored, setRestored] = useState<RestoredSession | null>(null)

  useEffect(() => {
    const session = loadOrMigrateTravelSession(window.localStorage)
    exposeSelectedSession(session)
    if (session && session.stage !== 'draft') {
      setRestored({ request: session.request, stage: session.stage, updatedAt: session.updatedAt })
    }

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

    const captureSelection = (event: MouseEvent) => {
      try {
        const current = loadOrMigrateTravelSession(window.localStorage)
        const selected = selectionFromClick(event.target, current)
        if (selected) persistSelectedOption(selected)
      } catch {
        // Selection tracking is progressive enhancement only.
      }
    }
    document.addEventListener('click', captureSelection, true)

    return () => {
      window.fetch = originalFetch
      document.removeEventListener('click', captureSelection, true)
    }
  }, [])

  if (!restored) return null

  return (
    <aside aria-live="polite" style={{
      position: 'fixed',
      zIndex: 1000,
      left: 16,
      right: 16,
      bottom: 16,
      maxWidth: 620,
      margin: '0 auto',
      padding: '14px 16px',
      borderRadius: 16,
      border: '1px solid rgba(166,196,255,.24)',
      background: 'rgba(12,17,27,.96)',
      boxShadow: '0 18px 60px rgba(0,0,0,.35)',
      color: '#eef2ff',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 14,
    }}>
      <div style={{ minWidth: 0 }}>
        <strong style={{ display: 'block', fontSize: 13 }}>Sessione ripristinata · {STAGE_LABEL[restored.stage]}</strong>
        <span style={{ display: 'block', marginTop: 3, fontSize: 12, color: '#9ca8bb', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {restored.request}
        </span>
      </div>
      <button type="button" onClick={() => setRestored(null)} style={{
        flex: '0 0 auto',
        minHeight: 38,
        padding: '0 13px',
        borderRadius: 11,
        border: 0,
        background: '#eef2ff',
        color: '#07101d',
        fontWeight: 800,
        cursor: 'pointer',
      }}>OK</button>
    </aside>
  )
}
