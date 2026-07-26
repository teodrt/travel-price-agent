'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'

type Search = {
  id: string
  origin: string
  destination: string
  departure: string
  returnDate: string
  adults: number
  rooms: number
  directOnly: boolean
  hotelStars: string
}

type Provider = {
  name: string
  type: 'Voli' | 'Hotel'
  description: string
  url: string
}

const STORAGE_KEY = 'travel-ai-saved-searches'

export default function Home() {
  const [origin, setOrigin] = useState('Barcelona')
  const [destination, setDestination] = useState('')
  const [departure, setDeparture] = useState('')
  const [returnDate, setReturnDate] = useState('')
  const [adults, setAdults] = useState(2)
  const [rooms, setRooms] = useState(1)
  const [directOnly, setDirectOnly] = useState(false)
  const [hotelStars, setHotelStars] = useState('4')
  const [searched, setSearched] = useState(false)
  const [saved, setSaved] = useState<Search[]>([])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) setSaved(JSON.parse(raw))
    } catch {
      setSaved([])
    }
  }, [])

  const current: Search = {
    id: `${origin}-${destination}-${departure}-${returnDate}`,
    origin,
    destination,
    departure,
    returnDate,
    adults,
    rooms,
    directOnly,
    hotelStars
  }

  const providers = useMemo<Provider[]>(() => {
    if (!searched || !destination || !departure || !returnDate) return []

    const flightText = encodeURIComponent(
      `Flights from ${origin} to ${destination} on ${departure} return ${returnDate}${directOnly ? ' nonstop' : ''}`
    )
    const place = encodeURIComponent(destination)
    const originSlug = encodeURIComponent(origin)
    const destinationSlug = encodeURIComponent(destination)

    return [
      {
        name: 'Google Flights',
        type: 'Voli',
        description: 'Vista calendario, confronto rapido e filtri completi.',
        url: `https://www.google.com/travel/flights?q=${flightText}`
      },
      {
        name: 'KAYAK',
        type: 'Voli',
        description: 'Secondo confronto per verificare compagnie e combinazioni diverse.',
        url: `https://www.kayak.com/flights/${originSlug}-${destinationSlug}/${departure}/${returnDate}/${adults}adults${directOnly ? '?fs=stops=0' : ''}`
      },
      {
        name: 'Booking.com',
        type: 'Hotel',
        description: `${hotelStars}+ stelle, ${rooms} camera${rooms > 1 ? 'e' : ''}, ${adults} ospiti.`,
        url: `https://www.booking.com/searchresults.html?ss=${place}&checkin=${departure}&checkout=${returnDate}&group_adults=${adults}&no_rooms=${rooms}&nflt=class%3D${hotelStars}`
      },
      {
        name: 'Google Hotels',
        type: 'Hotel',
        description: 'Controllo posizione, quartiere e confronto prezzi hotel.',
        url: `https://www.google.com/travel/hotels/${place}?q=${place}%20hotels&checkin=${departure}&checkout=${returnDate}`
      }
    ]
  }, [searched, origin, destination, departure, returnDate, adults, rooms, directOnly, hotelStars])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSearched(true)
    setTimeout(() => document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' }), 50)
  }

  function saveSearch() {
    const next = [current, ...saved.filter((item) => item.id !== current.id)].slice(0, 8)
    setSaved(next)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  }

  function loadSearch(item: Search) {
    setOrigin(item.origin)
    setDestination(item.destination)
    setDeparture(item.departure)
    setReturnDate(item.returnDate)
    setAdults(item.adults)
    setRooms(item.rooms)
    setDirectOnly(item.directOnly)
    setHotelStars(item.hotelStars)
    setSearched(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function removeSearch(id: string) {
    const next = saved.filter((item) => item.id !== id)
    setSaved(next)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  }

  return (
    <main>
      <section className="hero">
        <span className="badge">TRAVEL SEARCH</span>
        <h1>Una ricerca. Tutti i controlli importanti.</h1>
        <p>Compila una volta e confronta voli e hotel sui principali motori, senza prezzi inventati.</p>
      </section>

      <form className="card form" onSubmit={submit}>
        <div className="grid">
          <label>Partenza<input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Barcelona" required /></label>
          <label>Destinazione<input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Miami" required /></label>
        </div>
        <div className="grid">
          <label>Andata<input type="date" value={departure} onChange={(e) => setDeparture(e.target.value)} required /></label>
          <label>Ritorno<input type="date" min={departure} value={returnDate} onChange={(e) => setReturnDate(e.target.value)} required /></label>
        </div>
        <div className="grid three">
          <label>Adulti<input type="number" min="1" max="9" value={adults} onChange={(e) => setAdults(Number(e.target.value))} /></label>
          <label>Camere<input type="number" min="1" max="8" value={rooms} onChange={(e) => setRooms(Number(e.target.value))} /></label>
          <label>Hotel minimo<select value={hotelStars} onChange={(e) => setHotelStars(e.target.value)}><option value="3">3 stelle</option><option value="4">4 stelle</option><option value="5">5 stelle</option></select></label>
        </div>
        <label className="check"><input type="checkbox" checked={directOnly} onChange={(e) => setDirectOnly(e.target.checked)} /><span>Mostra solo voli diretti quando il provider lo supporta</span></label>
        <div className="actions">
          <button type="submit">Prepara confronti</button>
          <button type="button" className="secondary" onClick={saveSearch} disabled={!destination || !departure || !returnDate}>Salva ricerca</button>
        </div>
      </form>

      {providers.length > 0 && (
        <section className="results" id="results">
          <div className="sectionHeading"><div><span className="eyebrow">{origin} → {destination}</span><h2>Apri e confronta</h2></div><span className="tripDates">{departure} · {returnDate}</span></div>
          {providers.map((provider) => (
            <article className="card provider" key={provider.name}>
              <div><span className="providerType">{provider.type}</span><h3>{provider.name}</h3><p>{provider.description}</p></div>
              <a href={provider.url} target="_blank" rel="noreferrer">Apri</a>
            </article>
          ))}
          <p className="notice">I prezzi e la disponibilità vengono mostrati direttamente dai provider. Controlla sempre condizioni bagaglio, cancellazione e prezzo finale prima di prenotare.</p>
        </section>
      )}

      {saved.length > 0 && (
        <section className="saved">
          <h2>Ricerche salvate</h2>
          {saved.map((item) => (
            <article className="card savedItem" key={item.id}>
              <button className="savedMain" onClick={() => loadSearch(item)}><strong>{item.origin} → {item.destination}</strong><span>{item.departure} · {item.returnDate} · {item.adults} adulti</span></button>
              <button className="delete" onClick={() => removeSearch(item.id)} aria-label="Elimina ricerca">×</button>
            </article>
          ))}
        </section>
      )}
    </main>
  )
}
