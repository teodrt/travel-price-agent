'use client'

import { FormEvent, useState } from 'react'

type TravelResult = {
  title: string
  category: 'flight' | 'hotel' | 'package' | 'insight'
  price: string | null
  summary: string
  whyItMatters: string
  pros: string[]
  cons: string[]
  sourceName: string
  sourceUrl: string
  confidence: 'high' | 'medium' | 'low'
}

type TravelReport = {
  headline: string
  overview: string
  assumptions: string[]
  results: TravelResult[]
  recommendation: string
  nextChecks: string[]
  searchedAt: string
}

const EXAMPLE = 'Cerca un viaggio da Barcellona a Tokyo dal 10 al 18 ottobre per 2 adulti. Budget totale €2.800. Preferisco massimo uno scalo breve, bagaglio incluso e hotel 4 stelle centrale vicino alla metro. Confronta più siti e dimmi quale combinazione offre il miglior valore.'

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
        <h1>Descrivi il viaggio. L’agente fa la ricerca.</h1>
        <p>Consulta più fonti pubbliche, confronta le alternative e ti restituisce una classifica motivata direttamente qui.</p>
      </section>

      <form className="card agentForm" onSubmit={submit}>
        <label>
          Che viaggio stai cercando?
          <textarea value={request} onChange={(event) => setRequest(event.target.value)} minLength={10} required />
        </label>
        <div className="promptTips">
          Includi partenza, destinazione, date, persone, budget, bagagli, numero massimo di scali e preferenze hotel.
        </div>
        <button type="submit" disabled={loading || request.trim().length < 10}>
          {loading ? 'Ricerca e confronto in corso…' : 'Avvia agente autonomo'}
        </button>
        {loading && (
          <div className="progress" role="status">
            <span />
            L’agente sta consultando e confrontando più fonti. Può richiedere circa un minuto.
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

          {report.assumptions.length > 0 && (
            <details className="card assumptions">
              <summary>Ipotesi usate dall’agente</summary>
              <ul>{report.assumptions.map((item) => <li key={item}>{item}</li>)}</ul>
            </details>
          )}

          <div className="resultList">
            {report.results.map((item, index) => (
              <article className="card resultCard" key={`${item.sourceUrl}-${index}`}>
                <div className="resultHeader">
                  <div>
                    <span className="resultMeta">#{index + 1} · {item.category} · confidenza {item.confidence}</span>
                    <h3>{item.title}</h3>
                  </div>
                  {item.price && <strong>{item.price}</strong>}
                </div>
                <p>{item.summary}</p>
                <div className="why"><b>Perché conta:</b> {item.whyItMatters}</div>
                {(item.pros.length > 0 || item.cons.length > 0) && (
                  <div className="prosCons">
                    <div><b>Vantaggi</b>{item.pros.map((value) => <span key={value}>+ {value}</span>)}</div>
                    <div><b>Limiti</b>{item.cons.map((value) => <span key={value}>− {value}</span>)}</div>
                  </div>
                )}
                <a href={item.sourceUrl} target="_blank" rel="noreferrer">Verifica su {item.sourceName}</a>
              </article>
            ))}
          </div>

          <article className="card recommendation">
            <span className="eyebrow">VERDETTO DELL’AGENTE</span>
            <h2>La scelta consigliata</h2>
            <p>{report.recommendation}</p>
          </article>

          {report.nextChecks.length > 0 && (
            <article className="card checks">
              <h3>Da ricontrollare prima di prenotare</h3>
              <ul>{report.nextChecks.map((item) => <li key={item}>{item}</li>)}</ul>
            </article>
          )}

          <p className="notice">Ricerca eseguita: {new Date(report.searchedAt).toLocaleString('it-IT')}. Prezzi e disponibilità possono cambiare; verifica sempre il totale finale sul provider.</p>
        </section>
      )}
    </main>
  )
}
