'use client'

import { FormEvent, useEffect, useState } from 'react'
import { SearchComposer } from './components/travel/search-composer'
import { SelectedJourney } from './components/travel/selected-journey'
import { TravelReportSection } from './components/travel/travel-report'
import { TripConfirmation } from './components/travel/trip-confirmation'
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

type PagePhase =
  | 'idle'
  | 'interpreting'
  | 'confirm'
  | 'researching'
  | 'continuing'
  | 'benchmarking'

function scrollToSection(id: string) {
  window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 50)
}
export default function Home() {
  const [request, setRequest] = useState(DEFAULT_REQUEST)
  const [spec, setSpec] = useState<TripSpec | null>(null)
  const [report, setReport] = useState<TravelReport | null>(null)
  const [selected, setSelected] = useState<TravelResult | null>(null)
  const [continuation, setContinuation] = useState<TravelContinuation | null>(null)
  const [benchmark, setBenchmark] = useState<TravelBenchmark | null>(null)
  const [phase, setPhase] = useState<PagePhase>('idle')
  const [error, setError] = useState('')
  const [mode, setMode] = useState<DecisionMode>('best_value')
  const [profile, setProfile] = useState<TravelProfile>(DEFAULT_PROFILE)
  const [refinement, setRefinement] = useState('')
  const [saved, setSaved] = useState(false)
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    try {
      const persistedProfile = localStorage.getItem('atlas-travel-profile')
      if (persistedProfile) {
        setProfile({ ...DEFAULT_PROFILE, ...JSON.parse(persistedProfile) })
      }
      const persistedTrip = localStorage.getItem('atlas-selected-trip')
      if (persistedTrip) {
        const restored = JSON.parse(persistedTrip)
        setSelected(restored.selected)
        setSpec(restored.spec)
        setRequest(restored.request)
        setSaved(true)
      }
    } catch {
      // Invalid local preferences should not prevent the app from loading.
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem('atlas-travel-profile', JSON.stringify(profile))
    } catch {
      // Profile persistence is best effort.
    }
  }, [profile])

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

  async function interpret(event: FormEvent) {
    event.preventDefault()
    setError('')
    setPhase('interpreting')
    setReport(null)
    setSelected(null)
    try {
      setSpec(await post<TripSpec>({ action: 'interpret', request }))
      setPhase('confirm')
      scrollToSection('confirm')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore')
      setPhase('idle')
    }
  }

  async function research(nextRequest = request) {
    if (!spec) return
    setError('')
    setPhase('researching')
    setContinuation(null)
    setBenchmark(null)
    try {
      setReport(await post<TravelReport>({
        action: 'research',
        request: nextRequest,
        tripSpec: spec,
        decisionMode: mode,
        profile,
      }))
      setSelected(null)
      setPhase('confirm')
      scrollToSection('report')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore')
      setPhase('confirm')
    }
  }

  function choose(result: TravelResult) {
    setSelected(result)
    setContinuation(null)
    setBenchmark(null)
    setSaved(false)
    scrollToSection('selected-trip')
  }

  async function continueTrip(candidate?: TravelResult) {
    const target = candidate || selected
    if (!spec || !target) return
    setSelected(target)
    setError('')
    setContinuation(null)
    setBenchmark(null)
    setPhase('continuing')
    try {
      setContinuation(await post<TravelContinuation>({
        action: 'continue',
        request,
        tripSpec: spec,
        selected: target,
        profile,
      }))
      setPhase('confirm')
      scrollToSection('selected-trip')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore')
      setPhase('confirm')
    }
  }

  async function getBenchmark() {
    if (!spec || !selected) return
    setPhase('benchmarking')
    try {
      setBenchmark(await post<TravelBenchmark>({
        action: 'benchmark',
        request,
        tripSpec: spec,
        selected,
      }))
      setPhase('confirm')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Errore')
      setPhase('confirm')
    }
  }

  async function refine(text = refinement) {
    if (!selected || !text.trim()) return
    const nextRequest =
      `${request}\n\nMantieni come riferimento questa opzione: ${selected.title}. `
      + `Migliorala così: ${text.trim()}`
    setRequest(nextRequest)
    setRefinement('')
    await research(nextRequest)
  }

  function save() {
    if (!selected || !spec) return
    localStorage.setItem('atlas-selected-trip', JSON.stringify({
      selected,
      spec,
      request,
      savedAt: new Date().toISOString(),
    }))
    setSaved(true)
  }

  function editRequest() {
    setSpec(null)
    setReport(null)
    setSelected(null)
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
        onRequestChange={setRequest}
        onSubmit={interpret}
      />

      {spec && (
        <TripConfirmation
          spec={spec}
          mode={mode}
          researching={phase === 'researching'}
          onModeChange={setMode}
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
          saved={saved}
          continuing={phase === 'continuing'}
          benchmarking={phase === 'benchmarking'}
          onContinue={() => continueTrip()}
          onSave={save}
          onRefinementChange={setRefinement}
          onRefine={refine}
          onBenchmark={getBenchmark}
        />
      )}
    </main>
  )
}
