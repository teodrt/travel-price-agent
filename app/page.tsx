'use client'

import { FormEvent, useState } from 'react'

type ConstraintCheck = {
  label: string
  status: 'pass' | 'fail' | 'unknown'
  detail: string
}

type Source = {
  name: string
  url: string
  supports: string
  checkedAt: string
}

type TravelResult = {
  title: string
  category: 'flight' | 'hotel' | 'package' | 'insight'
  verificationLevel: 'verified' | 'partial' | 'indicative'
  summary: string
  whyItMatters: string
  pros: string[]
  cons: string[]
  startDate: string | null
  endDate: string | null
  nightsCovered: number | null
  travellersCovered: number | null
  roomsCovered: number | null
  stops: number | null
  hotelStars: number | null
  price: {
    amount: number | null
    currency: string | null
    basis: 'total' | 'per_person' | 'per_room' | 'per_night' | 'unknown'
    includesTaxes: 'yes' | 'no' | 'unknown'
    includesBaggage: 'yes' | 'no' | 'unknown'
    verifiedTotalAmount: number | null
    unverifiedCosts: string[]
  }
  constraints: ConstraintCheck[]
  sources: Source[]
  confidence: 'high' | 'medium' | 'low'
  matchesHardConstraints: boolean
  rejectionReason: string | null
}

type TravelReport = {
  headline: string
  overview: string
  tripSpec: {
    origin: string
    destination: string
    departureDate: string
    returnDate: string
    hotelCheckIn: string
    hotelCheckOut: string
    nights: number
    adults: number
    children: number
    rooms: number
    budgetAmount: number | null
    budgetCurrency: string | null
    maxStops: number | null
    baggageRequired: boolean
    minimumHotelStars: number | null
    locationRequirement: string | null
    assumedYear: boolean
    ambiguityWarning: string | null
  }
  hardConstraints: string[]
  preferences: string[]
  assumptions: string[]
  results: TravelResult[]
  recommendation: string
  nextChecks: string[]
  searchedAt: string
}

const EXAMPLE = 'Cerca un viaggio da Barcellona a Tokyo dal 10 al 18 ottobre per 2 adulti. Budget totale €2.800. Preferisco massimo uno scalo breve, bagaglio incluso e hotel 4 stelle centrale vicino alla metro. Confronta più siti e dimmi quale combinazione offre il miglior valore.'

const levelLabel = {
  verified: 'Verificata',
  partial: 'Parziale',
  indicative: 'Indicativa'
}

const basisLabel = {
  total: 'totale',
  per_person: 'per persona',
  per_room: 'per camera',
  per_night: 'per notte',
  unknown: 'base non chiara'
}

function formatMoney(amount: number | null, currency: string | null) {
  if (amount === null) return null
  if (!currency) return String(amount)
  try {
    return new Intl.NumberFormat('it-IT', { style: 'currency', currency }).format(amount)
  } catch {
    return `${amount} ${currency}`
  }
}

export default function Home() {
  const [request, setRequest] = useState(EXAMPLE)
  const [report, setReport] = useState<TravelReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError('')
    setReport(null)

    try {
      const response = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Ricerca non riuscita')
      setReport(data)
      setTimeout(() => document.getElementById('report')?.scrollIntoView({ behavior: 'smooth' }), 80)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Errore durante la ricerca')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main>
      <section className="hero">
        <span className="badge">AUTONOMOUS TRAVEL AGENT</span>
        <h1>Descrivi il viaggio. L’agente verifica i vincoli.</h1>
        <p>Interpreta la richiesta, consulta più fonti e separa offerte verificate, parziali e puramente indicative.</p>
      </section>

      <form className="card agentForm" onSubmit={submit}>
        <label>
          Che viaggio stai cercando?
          <textarea value={request} onChange={(event) => setRequest(event.target.value)} minLength={10} required />
        </label>
        <div className="promptTips">
          Indica date, anno, persone, camere, budget totale, bagagli, scali massimi e requisiti obbligatori dell’hotel.
        </div>
        <button type="submit" disabled={loading || request.trim().length < 10}>
          {loading ? 'Interpretazione, ricerca e verifica…' : 'Avvia agente autonomo'}
        </button>
        {loading && (
          <div className="progress" role="status">
            <span />
            L’agente sta interpretando i vincoli, consultando fonti e controllando ogni risultato.
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </form>

      {report && (
        <section className="report" id="report">
          <div className="reportIntro">
            <span className="eyebrow">RICERCA COMPLETATA</span>
            <h2>{report.headline}</h2>
            <p>{report.overview}</p>
          </div>

          <article className="card tripSpec">
            <div className="sectionTitle">
              <div>
                <span className="eyebrow">RICHIESTA INTERPRETATA</span>
                <h2>{report.tripSpec.origin} → {report.tripSpec.destination}</h2>
              </div>
              <strong>{report.tripSpec.nights} notti</strong>
            </div>
            <div className="specGrid">
              <div><span>Viaggio</span><b>{report.tripSpec.departureDate} – {report.tripSpec.returnDate}</b></div>
              <div><span>Hotel</span><b>{report.tripSpec.hotelCheckIn} – {report.tripSpec.hotelCheckOut}</b></div>
              <div><span>Persone</span><b>{report.tripSpec.adults} adulti{report.tripSpec.children ? ` · ${report.tripSpec.children} bambini` : ''}</b></div>
              <div><span>Camere</span><b>{report.tripSpec.rooms}</b></div>
              <div><span>Budget</span><b>{formatMoney(report.tripSpec.budgetAmount, report.tripSpec.budgetCurrency) || 'Non indicato'}</b></div>
              <div><span>Scali massimi</span><b>{report.tripSpec.maxStops ?? 'Non indicati'}</b></div>
              <div><span>Bagaglio</span><b>{report.tripSpec.baggageRequired ? 'Obbligatorio' : 'Non obbligatorio'}</b></div>
              <div><span>Hotel minimo</span><b>{report.tripSpec.minimumHotelStars ? `${report.tripSpec.minimumHotelStars} stelle` : 'Non indicato'}</b></div>
            </div>
            {report.tripSpec.locationRequirement && <p className="specNote"><b>Zona:</b> {report.tripSpec.locationRequirement}</p>}
            {report.tripSpec.ambiguityWarning && <p className="warning">⚠ {report.tripSpec.ambiguityWarning}</p>}
          </article>

          <div className="constraintsGrid">
            <article className="card compactCard">
              <h3>Vincoli obbligatori</h3>
              <ul>{report.hardConstraints.map((item) => <li key={item}>{item}</li>)}</ul>
            </article>
            <article className="card compactCard">
              <h3>Preferenze</h3>
              {report.preferences.length > 0 ? <ul>{report.preferences.map((item) => <li key={item}>{item}</li>)}</ul> : <p>Nessuna preferenza separata dai vincoli.</p>}
            </article>
          </div>

          {report.assumptions.length > 0 && (
            <details className="card assumptions">
              <summary>Ipotesi usate dall’agente</summary>
              <ul>{report.assumptions.map((item) => <li key={item}>{item}</li>)}</ul>
            </details>
          )}

          <div className="resultList">
            {report.results.map((item, index) => {
              const total = formatMoney(item.price.verifiedTotalAmount, item.price.currency)
              const quoted = formatMoney(item.price.amount, item.price.currency)
              return (
                <article className={`card resultCard ${item.verificationLevel}`} key={`${item.sources[0]?.url}-${index}`}>
                  <div className="resultHeader">
                    <div>
                      <span className={`level ${item.verificationLevel}`}>{levelLabel[item.verificationLevel]}</span>
                      <span className="resultMeta">#{index + 1} · {item.category} · confidenza {item.confidence}</span>
                      <h3>{item.title}</h3>
                    </div>
                    <div className="priceBlock">
                      {total ? <strong>{total}</strong> : quoted ? <strong>{quoted}</strong> : <strong>Prezzo non verificato</strong>}
                      <span>{basisLabel[item.price.basis]}</span>
                    </div>
                  </div>

                  <p>{item.summary}</p>
                  <div className="why"><b>Perché conta:</b> {item.whyItMatters}</div>

                  <div className="checklist">
                    {item.constraints.map((check) => (
                      <div className={`checkRow ${check.status}`} key={check.label}>
                        <span>{check.status === 'pass' ? '✓' : check.status === 'fail' ? '✕' : '?'}</span>
                        <div><b>{check.label}</b><small>{check.detail}</small></div>
                      </div>
                    ))}
                  </div>

                  {item.rejectionReason && <p className="rejection"><b>Non valida:</b> {item.rejectionReason}</p>}

                  <div className="priceDetails">
                    <span>Tasse: {item.price.includesTaxes === 'yes' ? 'incluse' : item.price.includesTaxes === 'no' ? 'escluse' : 'non verificate'}</span>
                    <span>Bagaglio: {item.price.includesBaggage === 'yes' ? 'incluso' : item.price.includesBaggage === 'no' ? 'escluso' : 'non verificato'}</span>
                    {item.price.unverifiedCosts.map((cost) => <span key={cost}>Da aggiungere: {cost}</span>)}
                  </div>

                  {(item.pros.length > 0 || item.cons.length > 0) && (
                    <div className="prosCons">
                      <div><b>Vantaggi</b>{item.pros.map((value) => <span key={value}>+ {value}</span>)}</div>
                      <div><b>Limiti</b>{item.cons.map((value) => <span key={value}>− {value}</span>)}</div>
                    </div>
                  )}

                  <details className="sources">
                    <summary>Fonti e freschezza ({item.sources.length})</summary>
                    {item.sources.map((source) => (
                      <div className="sourceItem" key={`${source.url}-${source.supports}`}>
                        <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a>
                        <span>{source.supports}</span>
                        <small>Controllata: {new Date(source.checkedAt).toLocaleString('it-IT')}</small>
                      </div>
                    ))}
                  </details>
                </article>
              )
            })}
          </div>

          <article className="card recommendation">
            <span className="eyebrow">VERDETTO DOPO L’AUDIT</span>
            <h2>La scelta consigliata</h2>
            <p>{report.recommendation}</p>
          </article>

          {report.nextChecks.length > 0 && (
            <article className="card checks">
              <h3>Da ricontrollare prima di prenotare</h3>
              <ul>{report.nextChecks.map((item) => <li key={item}>{item}</li>)}</ul>
            </article>
          )}

          <p className="notice">Ricerca eseguita: {new Date(report.searchedAt).toLocaleString('it-IT')}. Solo le opzioni marcate “Verificata” hanno superato tutti i controlli deterministici disponibili; prezzo e disponibilità vanno comunque riconfermati sul provider.</p>
        </section>
      )}
    </main>
  )
}
