'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'

type TripSpec = {
  origin: string; destination: string; departureDate: string; returnDate: string; hotelCheckIn: string; hotelCheckOut: string
  nights: number; adults: number; children: number; rooms: number; budgetAmount: number | null; budgetCurrency: string | null
  maxStops: number | null; baggageRequired: boolean; minimumHotelStars: number | null; locationRequirement: string | null
  dateFlexibilityDays: number; assumedYear: boolean; ambiguityWarning: string | null; blockingQuestions: string[]
  hardConstraints: string[]; preferences: string[]
}

type Check = { label: string; status: 'pass' | 'fail' | 'unknown'; detail: string }
type Source = { name: string; url: string; supports: string; checkedAt: string }
type Result = {
  title: string; category: 'flight' | 'hotel' | 'package' | 'insight'; verificationLevel: 'verified' | 'partial' | 'indicative'
  summary: string; whyItMatters: string; pros: string[]; cons: string[]; startDate: string | null; endDate: string | null
  nightsCovered: number | null; travellersCovered: number | null; roomsCovered: number | null; stops: number | null
  durationMinutes: number | null; hotelStars: number | null; hotelRating: number | null; locationScore: number | null
  flexibilityScore: number | null; selfTransfer: boolean | null; airportChange: boolean | null; overnightLayover: boolean | null
  price: { amount: number | null; currency: string | null; basis: 'total' | 'per_person' | 'per_room' | 'per_night' | 'unknown'; includesTaxes: 'yes' | 'no' | 'unknown'; includesBaggage: 'yes' | 'no' | 'unknown'; verifiedTotalAmount: number | null; unverifiedCosts: string[] }
  constraints: Check[]; timelineWarnings: string[]; sources: Source[]; confidence: 'high' | 'medium' | 'low'
  matchesHardConstraints: boolean; rejectionReason: string | null; score: number
}

type Report = {
  headline: string; overview: string; tripSpec: TripSpec; results: Result[]; recommendation: string; nextChecks: string[]
  providerStatuses: { provider: string; status: 'completed' | 'partial' | 'failed'; detail: string }[]
  searchedAt: string; execution: { maxTurns: number; maxResults: number; note: string }
}

const EXAMPLE = 'Cerca un viaggio da Barcellona a Tokyo dal 10 al 18 ottobre 2026 per 2 adulti, 1 camera. Budget totale €2.800. Massimo uno scalo, bagaglio incluso e hotel 4 stelle centrale vicino alla metro.'
const steps = ['Richiesta confermata', 'Ricerca voli', 'Ricerca hotel', 'Creazione combinazioni', 'Audit dei vincoli', 'Classifica finale']
const levelLabel = { verified: 'Verificata', partial: 'Parziale', indicative: 'Indicativa' }
const basisLabel = { total: 'totale', per_person: 'per persona', per_room: 'per camera', per_night: 'per notte', unknown: 'base non chiara' }

function money(amount: number | null, currency: string | null) {
  if (amount === null) return null
  try { return currency ? new Intl.NumberFormat('it-IT', { style: 'currency', currency }).format(amount) : String(amount) }
  catch { return `${amount} ${currency || ''}`.trim() }
}

export default function Home() {
  const [request, setRequest] = useState(EXAMPLE)
  const [spec, setSpec] = useState<TripSpec | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [phase, setPhase] = useState<'idle' | 'interpreting' | 'confirm' | 'researching'>('idle')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (phase !== 'researching') return
    const timer = window.setInterval(() => setProgress((value) => Math.min(value + 1, steps.length - 2)), 7000)
    return () => window.clearInterval(timer)
  }, [phase])

  const canConfirm = useMemo(() => spec && spec.blockingQuestions.length === 0, [spec])

  async function interpret(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setReport(null); setSpec(null); setPhase('interpreting')
    try {
      const response = await fetch('/api/research', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'interpret', request }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Interpretazione non riuscita')
      setSpec(data); setPhase('confirm')
      setTimeout(() => document.getElementById('confirm')?.scrollIntoView({ behavior: 'smooth' }), 80)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Errore'); setPhase('idle') }
  }

  async function research() {
    if (!spec) return
    setError(''); setReport(null); setProgress(0); setPhase('researching')
    try {
      const response = await fetch('/api/research', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'research', request, tripSpec: spec }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Ricerca non riuscita')
      setProgress(steps.length - 1); setReport(data); setPhase('confirm')
      setTimeout(() => document.getElementById('report')?.scrollIntoView({ behavior: 'smooth' }), 80)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Errore durante la ricerca'); setPhase('confirm') }
  }

  return <main>
    <section className="hero"><span className="badge">AUTONOMOUS TRAVEL AGENT</span><h1>Prima capisce. Poi cerca. Infine verifica.</h1><p>Nessuna opzione incompleta può vincere: date, notti, persone, budget e bagaglio vengono controllati dal codice.</p></section>

    <form className="card agentForm" onSubmit={interpret}>
      <label>Descrivi il viaggio<textarea value={request} onChange={(event) => setRequest(event.target.value)} minLength={10} required /></label>
      <div className="promptTips">Indica anno, persone, camere e se il budget è totale o per persona.</div>
      <button disabled={phase === 'interpreting' || phase === 'researching'}>{phase === 'interpreting' ? 'Sto interpretando la richiesta…' : 'Interpreta prima di cercare'}</button>
      {error && <p className="error">{error}</p>}
    </form>

    {spec && <section id="confirm" className="confirmSection">
      <article className="card tripSpec">
        <div className="sectionTitle"><div><span className="eyebrow">CONFERMA RICHIESTA</span><h2>{spec.origin} → {spec.destination}</h2></div><strong>{spec.nights} notti</strong></div>
        <div className="specGrid">
          <div><span>Viaggio</span><b>{spec.departureDate} – {spec.returnDate}</b></div><div><span>Hotel</span><b>{spec.hotelCheckIn} – {spec.hotelCheckOut}</b></div>
          <div><span>Persone</span><b>{spec.adults} adulti{spec.children ? ` · ${spec.children} bambini` : ''}</b></div><div><span>Camere</span><b>{spec.rooms}</b></div>
          <div><span>Budget totale</span><b>{money(spec.budgetAmount, spec.budgetCurrency) || 'Non indicato'}</b></div><div><span>Scali massimi</span><b>{spec.maxStops ?? 'Non indicati'}</b></div>
          <div><span>Bagaglio</span><b>{spec.baggageRequired ? 'Obbligatorio' : 'Non obbligatorio'}</b></div><div><span>Hotel minimo</span><b>{spec.minimumHotelStars ? `${spec.minimumHotelStars} stelle` : 'Non indicato'}</b></div>
        </div>
        {spec.locationRequirement && <p className="specNote"><b>Zona:</b> {spec.locationRequirement}</p>}
        {spec.ambiguityWarning && <p className="warning">⚠ {spec.ambiguityWarning}</p>}
        {spec.blockingQuestions.length > 0 && <div className="blocking"><b>Prima di cercare, chiarisci:</b>{spec.blockingQuestions.map((item) => <span key={item}>• {item}</span>)}</div>}
        <div className="confirmActions"><button onClick={research} disabled={!canConfirm || phase === 'researching'}>{phase === 'researching' ? 'Ricerca in corso…' : 'Conferma e cerca'}</button><button className="secondary" onClick={() => { setSpec(null); setReport(null); setPhase('idle'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Modifica richiesta</button></div>
      </article>

      <div className="constraintsGrid"><article className="card compactCard"><h3>Vincoli obbligatori</h3><ul>{spec.hardConstraints.map((item) => <li key={item}>{item}</li>)}</ul></article><article className="card compactCard"><h3>Preferenze</h3>{spec.preferences.length ? <ul>{spec.preferences.map((item) => <li key={item}>{item}</li>)}</ul> : <p>Nessuna.</p>}</article></div>
    </section>}

    {phase === 'researching' && <section className="card progressPanel">{steps.map((step, index) => <div className={index < progress ? 'done' : index === progress ? 'active' : ''} key={step}><span>{index < progress ? '✓' : index === progress ? '●' : '○'}</span><b>{step}</b></div>)}</section>}

    {report && <section className="report" id="report">
      <div className="reportIntro"><span className="eyebrow">RICERCA COMPLETATA</span><h2>{report.headline}</h2><p>{report.overview}</p></div>
      <article className="card providerPanel"><h3>Fonti consultate</h3>{report.providerStatuses.map((item) => <div className={`providerStatus ${item.status}`} key={item.provider}><b>{item.provider}</b><span>{item.status}</span><small>{item.detail}</small></div>)}</article>
      <div className="resultList">{report.results.map((item, index) => {
        const total = money(item.price.verifiedTotalAmount, item.price.currency); const quoted = money(item.price.amount, item.price.currency)
        return <article className={`card resultCard ${item.verificationLevel}`} key={`${item.sources[0]?.url}-${index}`}>
          <div className="resultHeader"><div><span className={`level ${item.verificationLevel}`}>{levelLabel[item.verificationLevel]}</span><span className="resultMeta">#{index + 1} · {item.category}</span><h3>{item.title}</h3></div><div className="scoreBox"><strong>{item.score}/100</strong><span>Punteggio</span></div></div>
          <div className="priceBlock"><strong>{total || quoted || 'Prezzo non verificato'}</strong><span>{basisLabel[item.price.basis]}</span></div>
          <p>{item.summary}</p><div className="why"><b>Perché conta:</b> {item.whyItMatters}</div>
          <div className="checklist">{item.constraints.map((check) => <div className={`checkRow ${check.status}`} key={check.label}><span>{check.status === 'pass' ? '✓' : check.status === 'fail' ? '✕' : '?'}</span><div><b>{check.label}</b><small>{check.detail}</small></div></div>)}</div>
          {item.timelineWarnings.length > 0 && <div className="timeline"><b>Rischi della timeline</b>{item.timelineWarnings.map((warning) => <span key={warning}>⚠ {warning}</span>)}</div>}
          {item.rejectionReason && <p className="rejection"><b>Esclusa:</b> {item.rejectionReason}</p>}
          <div className="priceDetails"><span>Tasse: {item.price.includesTaxes === 'yes' ? 'incluse' : item.price.includesTaxes === 'no' ? 'escluse' : 'non verificate'}</span><span>Bagaglio: {item.price.includesBaggage === 'yes' ? 'incluso' : item.price.includesBaggage === 'no' ? 'escluso' : 'non verificato'}</span>{item.price.unverifiedCosts.map((cost) => <span key={cost}>Da aggiungere: {cost}</span>)}</div>
          <details className="sources"><summary>Fonti ({item.sources.length})</summary>{item.sources.map((source) => <div className="sourceItem" key={`${source.url}-${source.supports}`}><a href={source.url} target="_blank" rel="noreferrer">{source.name}</a><span>{source.supports}</span><small>{new Date(source.checkedAt).toLocaleString('it-IT')}</small></div>)}</details>
        </article>
      })}</div>
      <article className="card recommendation"><span className="eyebrow">VERDETTO DETERMINISTICO</span><h2>Scelta consigliata</h2><p>{report.recommendation}</p></article>
      <article className="card execution"><h3>Limiti della ricerca</h3><p>{report.execution.note}</p><small>Massimo {report.execution.maxTurns} turni agente · {report.execution.maxResults} risultati</small></article>
      {report.nextChecks.length > 0 && <article className="card checks"><h3>Da ricontrollare prima di prenotare</h3><ul>{report.nextChecks.map((item) => <li key={item}>{item}</li>)}</ul></article>}
      <p className="notice">Ricerca: {new Date(report.searchedAt).toLocaleString('it-IT')}. Anche le offerte verificate devono essere riconfermate sul provider prima del pagamento.</p>
    </section>}
  </main>
}