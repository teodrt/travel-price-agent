'use client'

import { FormEvent, useState } from 'react'
import { SearchComposer } from './components/travel/search-composer'
import { SelectedJourney } from './components/travel/selected-journey'
import { SessionRestoredNotice } from './components/travel/session-restored-notice'
import { TravelReportSection } from './components/travel/travel-report'
import { TripConfirmation } from './components/travel/trip-confirmation'
import { useTravelSession } from './lib/use-travel-session'
import {
  DecisionMode,
  TravelBenchmark,
  TravelContinuation,
  TravelProfile,
  TravelReport,
  TravelResult,
  TripSpec,
} from './lib/travel-types'
import { DEFAULT_PROFILE, DEFAULT_REQUEST } from './lib/travel-ui'
import { BookingIntent } from '../lib/booking-intent'

type PagePhase =
  | 'idle'
  | 'interpreting'
  | 'confirm'
  | 'researching'
  | 'continuing'
  | 'benchmarking'

const DECISION_MODE_VALUES: DecisionMode[] = [
  'best_value',
  'cheapest',
  'comfort',
  'best_hotel',
  'lowest_risk',
]

function isDecisionMode(value: string | null): value is DecisionMode {
  return value !== null && DECISION_MODE_VALUES.includes(value as DecisionMode)
}

function scrollToSection(id: string) {
  window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 50)
}

function refinementRequest(request: string, selected: TravelResult, refinement: string) {
  return `${request}\n\nMantieni come riferimento questa opzione: ${selected.title}. `
    + `Migliorala così: ${refinement}`
}

export default function Home() {
  const {
    session,
    hydrated,
    restoredFromStorage,
    startSession,
    patchSession,
    applySessionUpdate,
  } = useTravelSession<
    TripSpec,
    TravelResult,
    TravelReport,
    TravelContinuation,
    TravelBenchmark,
    TravelProfile
  >()
  const [phase, setPhase] = useState<PagePhase>('idle')
  const [error, setError] = useState('')
  const [refinement, setRefinement] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [restoredNoticeDismissed, setRestoredNoticeDismissed] = useState(false)

  const request = session?.request ?? DEFAULT_REQUEST
  const spec = session?.tripSpec ?? null
  const report = session?.report ?? null
  const selected = session?.selected ?? null
  const continuation = session?.continuation ?? null
  const benchmark = session?.benchmark ?? null
  const profile = session?.profile ?? DEFAULT_PROFILE
  const persistedDecisionMode = session?.decisionMode ?? null
  const mode = isDecisionMode(persistedDecisionMode)
    ? persistedDecisionMode
    : 'best_value'

  async function post<T>(body: unknown): Promise<T> {
    const response = await fetch('/api/research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Operazione non riuscita')
    return data as T
  }

  function updateRequest(nextRequest: string) {
    patchSession({ request: nextRequest })
  }

  function updateMode(nextMode: DecisionMode) {
    patchSession({ decisionMode: nextMode })
  }

  async function interpret(event: FormEvent) {
    event.preventDefault()
    setError('')
    setPhase('interpreting')
    startSession(request, { decisionMode: mode, profile })
    try {
      const parsed = await post<TripSpec>({ action: 'interpret', request })
      applySessionUpdate({
        stage: 'interpreted',
        eventType: 'request_interpreted',
        summary: 'Richiesta interpretata e trasformata in una specifica di viaggio.',
        request,
        tripSpec: parsed,
        report: null,
        selected: null,
        continuation: null,
        benchmark: null,
      })
      setPhase('confirm')
      scrollToSection('confirm')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore')
      setPhase('idle')
    }
  }

  async function research(nextRequest = request, refinementText?: string) {
    if (!spec) return
    setError('')
    setPhase('researching')
    patchSession({ continuation: null, benchmark: null })
    try {
      const nextReport = await post<TravelReport>({
        action: 'research',
        request: nextRequest,
        tripSpec: spec,
        decisionMode: mode,
        profile,
      })
      applySessionUpdate({
        stage: 'researched',
        eventType: refinementText ? 'option_refined' : 'research_completed',
        summary: refinementText
          ? `Ricerca aggiornata: ${refinementText}`
          : 'Ricerca completata e opzioni ordinate.',
        request: nextRequest,
        tripSpec: spec,
        report: nextReport,
        selected: null,
        continuation: null,
        benchmark: null,
        refinement: refinementText,
      })
      setShowAll(false)
      setPhase('confirm')
      scrollToSection('report')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore')
      setPhase('confirm')
    }
  }

  function selectResult(result: TravelResult) {
    applySessionUpdate({
      stage: 'selected',
      eventType: 'option_selected',
      summary: `Opzione selezionata: ${result.title}.`,
      selected: result,
      continuation: null,
      benchmark: null,
    })
  }

  function choose(result: TravelResult) {
    selectResult(result)
    scrollToSection('selected-trip')
  }

  async function continueTrip(candidate?: TravelResult) {
    const target = candidate || selected
    if (!spec || !target) return
    if (selected?.title !== target.title) {
      selectResult(target)
    } else {
      patchSession({ continuation: null, benchmark: null })
    }
    setError('')
    setPhase('continuing')
    try {
      const nextContinuation = await post<TravelContinuation>({
        action: 'continue',
        request,
        tripSpec: spec,
        selected: target,
        profile,
      })
      applySessionUpdate({
        stage: nextContinuation.state === 'bookable' ? 'ready' : 'verified',
        eventType: 'verification_completed',
        summary: nextContinuation.state === 'bookable'
          ? 'Opzione verificata e pronta per il prossimo passo di prenotazione.'
          : 'Verifica completata; restano elementi da confermare.',
        selected: target,
        continuation: nextContinuation,
        benchmark: null,
      })
      setPhase('confirm')
      scrollToSection('selected-trip')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore')
      setPhase('confirm')
    }
  }

  async function getBenchmark() {
    if (!spec || !selected) return
    setError('')
    setPhase('benchmarking')
    try {
      const nextBenchmark = await post<TravelBenchmark>({
        action: 'benchmark',
        request,
        tripSpec: spec,
        selected,
      })
      applySessionUpdate({
        stage: session?.stage === 'ready'
          ? 'ready'
          : session?.stage === 'verified'
            ? 'verified'
            : 'selected',
        eventType: 'benchmark_completed',
        summary: 'Benchmark di prezzo completato e salvato nella sessione.',
        benchmark: nextBenchmark,
      })
      setPhase('confirm')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore')
      setPhase('confirm')
    }
  }

  function recordBookingHandoff(intent: BookingIntent) {
    if (!session) return
    applySessionUpdate({
      stage: session.stage,
      eventType: 'booking_handoff_opened',
      summary: `Aperto handoff ${intent.provider}: ${intent.actionability}.`,
    })
  }

  async function refine(text = refinement) {
    const normalized = text.trim()
    if (!selected || !normalized) return
    const nextRequest = refinementRequest(request, selected, normalized)
    patchSession({ request: nextRequest })
    setRefinement('')
    await research(nextRequest, normalized)
  }

  function editRequest() {
    startSession(request, { decisionMode: mode, profile })
    setError('')
    setPhase('idle')
    window.setTimeout(() => {
      const requestField = document.getElementById('trip')
      requestField?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      requestField?.focus()
    }, 50)
  }

  return (
    <main>
      <nav className="topbar">
        <a className="brand" href="#top"><span>✦</span> Atlas</a>
        <div className="trustPill"><i /> AI travel adviser</div>
      </nav>
      <section className="hero" id="top">
        <div className="heroGlow" />
        <span className="badge">TRAVEL INTELLIGENCE</span>
        <h1>Trova il viaggio giusto.<br /><em>Poi portalo fino alla decisione.</em></h1>
        <p>Atlas interpreta, confronta e accompagna la scelta fino al prossimo passo utile.</p>
      </section>

      <SearchComposer
        request={request}
        error={error}
        interpreting={phase === 'interpreting'}
        onRequestChange={updateRequest}
        onSubmit={interpret}
      />

      {spec && (
        <TripConfirmation
          spec={spec}
          mode={mode}
          researching={phase === 'researching'}
          onModeChange={updateMode}
          onResearch={() => research()}
          onEditRequest={editRequest}
        />
      )}

      {phase === 'researching' && (
        <section className="researchExperience card">
          <div className="researchOrb">✦</div>
          <div className="researchCopy">
            <span className="eyebrow">RICERCA</span>
            <h2>Sto costruendo opzioni realmente diverse</h2>
            <p>Confronto qualità, prezzo, comfort e rischio.</p>
          </div>
        </section>
      )}

      {report && (
        <TravelReportSection
          report={report}
          selected={selected}
          showAll={showAll}
          onShowAllChange={setShowAll}
          onChoose={choose}
          onContinue={continueTrip}
        />
      )}

      {selected && (
        <SelectedJourney
          selected={selected}
          spec={spec}
          mode={mode}
          continuation={continuation}
          benchmark={benchmark}
          refinement={refinement}
          continuing={phase === 'continuing'}
          benchmarking={phase === 'benchmarking'}
          onContinue={() => continueTrip()}
          onRefinementChange={setRefinement}
          onRefine={refine}
          onBenchmark={getBenchmark}
          onOpenBookingIntent={recordBookingHandoff}
        />
      )}

      {restoredFromStorage
        && !restoredNoticeDismissed
        && session
        && session.stage !== 'draft' && (
          <SessionRestoredNotice
            request={session.request}
            stage={session.stage}
            onDismiss={() => setRestoredNoticeDismissed(true)}
          />
        )}
    </main>
  )
}
