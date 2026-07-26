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

const EXAMPLES = [
  'Tokyo · 8 notti · €2.800',
  'New York · 5 notti · €2.000',
  'Maldive · 7 notti · resort',
  'Weekend europeo · sotto €600'
]
const DEFAULT_REQUEST = 'Cerca un viaggio da Barcellona a Tokyo dal 10 al 18 ottobre 2026 per 2 adulti, 1 camera. Budget totale €2.800. Massimo uno scalo, bagaglio incluso e hotel 4 stelle centrale vicino alla metro.'
const steps = ['Richiesta confermata', 'Ricerca voli', 'Ricerca hotel', 'Creazione combinazioni', 'Audit dei vincoli', 'Classifica finale']
const levelLabel = { verified: 'Verificata', partial: 'Parziale', indicative: 'Indicativa' }
const basisLabel = { total: 'totale', per_person: 'per persona', per_room: 'per camera', per_night: 'per notte', unknown: 'base non chiara' }

function money(amount: number | null, currency: string | null) {
  if (amount === null) return null
  try { return currency ? new Intl.NumberFormat('it-IT', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount) : String(amount) }
  catch { return `${amount} ${currency || ''}`.trim() }
}

function shortDate(value: string) {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(date)
}

export default function Home() {
  const [request, setRequest] = useState(DEFAULT_REQUEST)
  const [spec, setSpec] = useState<TripSpec | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [phase, setPhase] = useState<'idle' | 'interpreting' | 'confirm' | 'researching'>('idle')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    if (phase !== 'researching') return
    const timer = window.setInterval(() => setProgress((value) => Math.min(value + 1, steps.length - 2)), 6500)
    return () => window.clearInterval(timer)
  }, [phase])

  const canConfirm = useMemo(() => spec && spec.blockingQuestions.length === 0, [spec])
  const visibleResults = useMemo(() => report ? (showAll ? report.results : report.results.slice(0, 3)) : [], [report, showAll])

  async function interpret(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setReport(null); setSpec(null); setShowAll(false); setPhase('interpreting')
    try {
      const response = await fetch('/api/research', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'interpret', request }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Interpretazione non riuscita')
      setSpec(data); setPhase('confirm')
      setTimeout(() => document.getElementById('confirm')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Errore'); setPhase('idle') }
  }

  async function research() {
    if (!spec) return
    setError(''); setReport(null); setProgress(0); setPhase('researching')
    try {
      const response = await fetch('/api/research', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'research', request, tripSpec: spec }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Ricerca non riuscita')
      setProgress(steps.length - 1); setReport(data); setPhase('confirm')
      setTimeout(() => document.getElementById('report')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Errore durante la ricerca'); setPhase('confirm') }
  }

  return <main>
    <nav className="topbar">
      <a className="brand" href="#top" aria-label="Travel Agent home"><span>✦</span> Atlas</a>
      <div className="trustPill"><i /> AI travel research</div>
    </nav>

    <section className="hero" id="top">
      <div className="heroGlow" />
      <span className="badge">TRAVEL INTELLIGENCE</span>
      <h1>Il viaggio giusto,<br/><em>verificato davvero.</em></h1>
      <p>Descrivi quello che vuoi. Atlas interpreta ogni vincolo, confronta più fonti e scarta automaticamente le opzioni incomplete.</p>
    </section>

    <form className="searchComposer" onSubmit={interpret}>
      <div className="composerTop"><span className="spark">✦</span><label htmlFor="trip-request">Dove vuoi andare?</label></div>
      <textarea id="trip-request" value={request} onChange={(event) => setRequest(event.target.value)} minLength={10} required placeholder="Es. Barcellona → Tokyo, 8 notti, 2 adulti, massimo €2.800…" />
      <div className="composerFooter">
        <span className="privacyNote">Date, budget e preferenze in linguaggio naturale</span>
        <button className="primaryAction" disabled={phase === 'interpreting' || phase === 'researching'}>
          {phase === 'interpreting' ? <><span className="spinner"/> Interpreto…</> : <>Continua <span>→</span></>}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </form>

    <div className="exampleChips">
      {EXAMPLES.map((example) => <button type="button" key={example} onClick={() => setRequest(example)}>{example}</button>)}
    </div>

    <section className="trustRow">
      <span><b>✓</b> Notti complete</span><span><b>✓</b> Prezzi confrontabili</span><span><b>✓</b> Vincoli verificati</span>
    </section>

    {spec && <section id="confirm" className="confirmSection anchorOffset">
      <div className="sectionLead"><span className="eyebrow">STEP 1 · CONFERMA</span><h2>Ho capito questo viaggio</h2><p>Controlla i dettagli prima di avviare la ricerca completa.</p></div>
      <article className="tripSummary card">
        <div className="routeHero">
          <div><small>PARTENZA</small><strong>{spec.origin}</strong><span>{shortDate(spec.departureDate)}</span></div>
          <div className="routeLine"><span>✈</span></div>
          <div><small>DESTINAZIONE</small><strong>{spec.destination}</strong><span>{shortDate(spec.returnDate)}</span></div>
        </div>
        <div className="summaryMetrics">
          <div><span>Durata</span><b>{spec.nights} notti</b></div>
          <div><span>Viaggiatori</span><b>{spec.adults + spec.children}</b></div>
          <div><span>Camere</span><b>{spec.rooms}</b></div>
          <div><span>Budget totale</span><b>{money(spec.budgetAmount, spec.budgetCurrency) || 'Non indicato'}</b></div>
        </div>
        <div className="requirementPills">
          {spec.maxStops !== null && <span>≤ {spec.maxStops} scalo/i</span>}
          {spec.baggageRequired && <span>Bagaglio incluso</span>}
          {spec.minimumHotelStars && <span>Hotel {spec.minimumHotelStars}★+</span>}
          {spec.locationRequirement && <span>{spec.locationRequirement}</span>}
        </div>
        {spec.ambiguityWarning && <p className="warning">⚠ {spec.ambiguityWarning}</p>}
        {spec.blockingQuestions.length > 0 && <div className="blocking"><b>Manca ancora qualcosa</b>{spec.blockingQuestions.map((item) => <span key={item}>• {item}</span>)}</div>}
        <div className="confirmActions">
          <button onClick={research} disabled={!canConfirm || phase === 'researching'}>{phase === 'researching' ? 'Ricerca in corso…' : 'Conferma e cerca'}</button>
          <button className="secondary" onClick={() => { setSpec(null); setReport(null); setPhase('idle'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Modifica</button>
        </div>
      </article>
      <details className="constraintsDisclosure card"><summary>Vedi tutti i vincoli e le preferenze</summary><div className="constraintsGrid"><div><h3>Obbligatori</h3><ul>{spec.hardConstraints.map((item) => <li key={item}>{item}</li>)}</ul></div><div><h3>Preferenze</h3>{spec.preferences.length ? <ul>{spec.preferences.map((item) => <li key={item}>{item}</li>)}</ul> : <p>Nessuna preferenza aggiuntiva.</p>}</div></div></details>
    </section>}

    {phase === 'researching' && <section className="researchExperience card">
      <div className="researchOrb"><span>✦</span></div>
      <div className="researchCopy"><span className="eyebrow">RICERCA AUTONOMA</span><h2>Sto costruendo il viaggio migliore</h2><p>Confronto fonti, prezzi e vincoli. Può richiedere circa un minuto.</p></div>
      <div className="progressRail">{steps.map((step, index) => <div className={index < progress ? 'done' : index === progress ? 'active' : ''} key={step}><span>{index < progress ? '✓' : index === progress ? '●' : index + 1}</span><b>{step}</b></div>)}</div>
    </section>}

    {report && <section className="report anchorOffset" id="report">
      <div className="reportHero">
        <div><span className="eyebrow">ANALISI COMPLETATA</span><h2>{report.headline}</h2><p>{report.overview}</p></div>
        <div className="reportStamp"><span>Fonti</span><b>{report.providerStatuses.length}</b><small>{new Date(report.searchedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</small></div>
      </div>

      <article className="recommendation spotlightCard">
        <div className="spotlightIcon">✦</div><div><span className="eyebrow">VERDETTO ATLAS</span><h2>La scelta consigliata</h2><p>{report.recommendation}</p></div>
      </article>

      <div className="resultsHeading"><div><span className="eyebrow">MIGLIORI OPZIONI</span><h2>La shortlist</h2></div><span>{report.results.length} risultati analizzati</span></div>

      <div className="resultList">{visibleResults.map((item, index) => {
        const total = money(item.price.verifiedTotalAmount, item.price.currency); const quoted = money(item.price.amount, item.price.currency)
        const passed = item.constraints.filter((check) => check.status === 'pass').length
        const medal = index === 0 ? 'Miglior scelta' : index === 1 ? 'Alternativa' : index === 2 ? 'Terza opzione' : `Opzione ${index + 1}`
        return <article className={`resultCard ${item.verificationLevel}`} key={`${item.sources[0]?.url}-${index}`}>
          <div className="resultTopline"><span className="rankBadge">{medal}</span><span className={`level ${item.verificationLevel}`}>{levelLabel[item.verificationLevel]}</span></div>
          <div className="resultHeader"><div><span className="resultMeta">{item.category}</span><h3>{item.title}</h3></div><div className="scoreRing" style={{ '--score': item.score } as React.CSSProperties}><div><strong>{item.score}</strong><span>score</span></div></div></div>
          <div className="heroPrice"><strong>{total || quoted || 'Prezzo da verificare'}</strong><span>{basisLabel[item.price.basis]}</span></div>
          <p className="resultSummary">{item.summary}</p>
          <div className="quickFacts"><span><b>{passed}/{item.constraints.length}</b> vincoli superati</span><span><b>{item.sources.length}</b> fonti</span>{item.stops !== null && <span><b>{item.stops}</b> scali</span>}</div>
          <div className="why"><b>Perché è in shortlist</b><span>{item.whyItMatters}</span></div>
          <details className="resultDetails"><summary>Apri analisi completa <span>⌄</span></summary>
            <div className="checklist">{item.constraints.map((check) => <div className={`checkRow ${check.status}`} key={check.label}><span>{check.status === 'pass' ? '✓' : check.status === 'fail' ? '✕' : '?'}</span><div><b>{check.label}</b><small>{check.detail}</small></div></div>)}</div>
            {item.timelineWarnings.length > 0 && <div className="timeline"><b>Rischi della timeline</b>{item.timelineWarnings.map((warning) => <span key={warning}>⚠ {warning}</span>)}</div>}
            {item.rejectionReason && <p className="rejection"><b>Esclusa:</b> {item.rejectionReason}</p>}
            <div className="priceDetails"><span>Tasse: {item.price.includesTaxes === 'yes' ? 'incluse' : item.price.includesTaxes === 'no' ? 'escluse' : 'non verificate'}</span><span>Bagaglio: {item.price.includesBaggage === 'yes' ? 'incluso' : item.price.includesBaggage === 'no' ? 'escluso' : 'non verificato'}</span>{item.price.unverifiedCosts.map((cost) => <span key={cost}>+ {cost}</span>)}</div>
            <div className="sources"><h4>Fonti</h4>{item.sources.map((source) => <div className="sourceItem" key={`${source.url}-${source.supports}`}><a href={source.url} target="_blank" rel="noreferrer">{source.name} ↗</a><span>{source.supports}</span><small>{new Date(source.checkedAt).toLocaleString('it-IT')}</small></div>)}</div>
          </details>
        </article>
      })}</div>

      {report.results.length > 3 && <button className="showMore" onClick={() => setShowAll((value) => !value)}>{showAll ? 'Mostra solo la shortlist' : `Mostra altre ${report.results.length - 3} opzioni`}</button>}

      <article className="providerPanel card"><div><span className="eyebrow">COPERTURA RICERCA</span><h3>Fonti consultate</h3></div><div className="providerGrid">{report.providerStatuses.map((item) => <div className={`providerStatus ${item.status}`} key={item.provider}><span className="statusDot"/><b>{item.provider}</b><small>{item.detail}</small></div>)}</div></article>

      {report.nextChecks.length > 0 && <article className="checks card"><span className="eyebrow">PRIMA DI PRENOTARE</span><h3>Ultimi controlli</h3><ul>{report.nextChecks.map((item) => <li key={item}>{item}</li>)}</ul></article>}
      <details className="execution card"><summary>Trasparenza e limiti della ricerca</summary><p>{report.execution.note}</p><small>Massimo {report.execution.maxTurns} turni agente · {report.execution.maxResults} risultati</small></details>
      <p className="notice">Analisi del {new Date(report.searchedAt).toLocaleString('it-IT')}. Prezzi e disponibilità vanno sempre riconfermati sul provider prima del pagamento.</p>
    </section>}
  </main>
}