'use client'

import { FormEvent, useMemo, useState } from 'react'

type Result = {
  label: string
  title: string
  price: number
  detail: string
  link: string
}

export default function Home() {
  const [origin, setOrigin] = useState('Barcelona')
  const [destination, setDestination] = useState('')
  const [departure, setDeparture] = useState('')
  const [returnDate, setReturnDate] = useState('')
  const [budget, setBudget] = useState('1000')
  const [searched, setSearched] = useState(false)

  const results = useMemo<Result[]>(() => {
    if (!searched || !destination) return []
    const base = Math.max(150, Math.min(Number(budget) || 1000, 3000))
    const flightQuery = encodeURIComponent(
      `Flights from ${origin} to ${destination} on ${departure} return ${returnDate}`
    )
    const place = encodeURIComponent(destination)

    return [
      {
        label: 'Miglior valore',
        title: `${origin} → ${destination}`,
        price: Math.round(base * 0.72),
        detail: 'Il miglior equilibrio stimato tra prezzo, orari e posizione dell’hotel.',
        link: `https://www.google.com/travel/flights?q=${flightQuery}`
      },
      {
        label: 'Più economico',
        title: `Soggiorno a ${destination}`,
        price: Math.round(base * 0.59),
        detail: 'Priorità al risparmio, accettando più flessibilità su orari e struttura.',
        link: `https://www.booking.com/searchresults.html?ss=${place}`
      },
      {
        label: 'Più comodo',
        title: `Comfort a ${destination}`,
        price: Math.round(base * 0.9),
        detail: 'Orari migliori e hotel di categoria superiore.',
        link: `https://www.google.com/travel/hotels/${place}`
      }
    ]
  }, [searched, origin, destination, departure, returnDate, budget])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSearched(true)
  }

  return (
    <main>
      <section className="hero">
        <span className="badge">TRAVEL AI</span>
        <h1>Trova il viaggio migliore, non soltanto quello più economico.</h1>
        <p>Prepara e confronta ricerche di voli e hotel direttamente dal tuo iPhone.</p>
      </section>

      <form className="card form" onSubmit={submit}>
        <label>
          Partenza
          <input value={origin} onChange={(e) => setOrigin(e.target.value)} required />
        </label>
        <label>
          Destinazione
          <input
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Es. Miami"
            required
          />
        </label>
        <div className="grid">
          <label>
            Andata
            <input type="date" value={departure} onChange={(e) => setDeparture(e.target.value)} required />
          </label>
          <label>
            Ritorno
            <input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} required />
          </label>
        </div>
        <label>
          Budget totale (€)
          <input type="number" min="100" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </label>
        <button type="submit">Cerca viaggio</button>
      </form>

      {results.length > 0 && (
        <section className="results">
          <h2>Opzioni consigliate</h2>
          {results.map((result, index) => (
            <article className="card result" key={result.label}>
              <div className="resultTop">
                <div>
                  <span className="rank">#{index + 1} · {result.label}</span>
                  <h3>{result.title}</h3>
                </div>
                <strong>€{result.price}</strong>
              </div>
              <p>{result.detail}</p>
              <a href={result.link} target="_blank" rel="noreferrer">
                Apri ricerca reale
              </a>
            </article>
          ))}
          <p className="notice">
            I valori mostrati nell’app sono stime dimostrative. Il pulsante apre la ricerca reale su Google Flights,
            Google Hotels o Booking.
          </p>
        </section>
      )}
    </main>
  )
}
