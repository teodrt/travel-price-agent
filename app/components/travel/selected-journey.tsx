import {
  DecisionMode,
  TravelBenchmark,
  TravelContinuation,
  TravelResult,
  TripSpec,
} from '../../lib/travel-types'
import { DECISION_MODES, formatDate, formatMoney } from '../../lib/travel-ui'

type SelectedJourneyProps = {
  selected: TravelResult
  spec: TripSpec | null
  mode: DecisionMode
  continuation: TravelContinuation | null
  benchmark: TravelBenchmark | null
  refinement: string
  saved: boolean
  continuing: boolean
  benchmarking: boolean
  onContinue: () => void
  onSave: () => void
  onRefinementChange: (refinement: string) => void
  onRefine: (refinement?: string) => void
  onBenchmark: () => void
}

function statusLabel(continuation: TravelContinuation | null) {
  if (!continuation) return 'Selezionata'
  if (continuation.state === 'bookable') return 'Prenotabile'
  if (continuation.state === 'not_yet_released') return 'Scelta salvabile'
  if (continuation.state === 'unavailable') return 'Da cambiare'
  return 'Da completare'
}

export function SelectedJourney({
  selected,
  spec,
  mode,
  continuation,
  benchmark,
  refinement,
  saved,
  continuing,
  benchmarking,
  onContinue,
  onSave,
  onRefinementChange,
  onRefine,
  onBenchmark,
}: SelectedJourneyProps) {
  return (
    <section id="selected-trip" className="selectedJourney card anchorOffset">
      <div className="selectedHeader">
        <div>
          <span className="eyebrow">IL TUO VIAGGIO</span>
          <h2>{selected.title}</h2>
          <p>{selected.summary}</p>
        </div>
        <span className={`statusPill ${continuation?.state || ''}`}>
          {statusLabel(continuation)}
        </span>
      </div>
      <div className="selectionFacts">
        <div>
          <span>Prezzo</span>
          <b>
            {formatMoney(selected.price.verifiedTotalAmount, selected.price.currency)
              || formatMoney(selected.price.amount, selected.price.currency)
              || 'Da verificare'}
          </b>
        </div>
        <div>
          <span>Date</span>
          <b>{spec ? `${formatDate(spec.departureDate)}–${formatDate(spec.returnDate)}` : '—'}</b>
        </div>
        <div><span>Persone</span><b>{spec ? spec.adults + spec.children : '—'}</b></div>
        <div>
          <span>Priorità</span>
          <b>{DECISION_MODES.find((item) => item.id === mode)?.title}</b>
        </div>
      </div>
      <div className="journeyActions">
        <button className="primaryFlow" onClick={onContinue} disabled={continuing}>
          {continuing ? 'Controllo il prossimo passo…' : 'Continua con questa soluzione'}
        </button>
        <button onClick={onSave}>{saved ? 'Salvato' : 'Salva questo viaggio'}</button>
      </div>
      {saved && <p className="savedNote">✓ Salvato su questo dispositivo.</p>}
      <div className="refineBox">
        <input
          value={refinement}
          onChange={(event) => onRefinementChange(event.target.value)}
          placeholder="Es. stesso volo ma hotel migliore, oppure riduci di €150"
        />
        <button onClick={() => onRefine()} disabled={!refinement.trim()}>
          Migliora questa scelta
        </button>
      </div>
      {continuation && (
        <div className="continuationCard">
          <span className="eyebrow">PROSSIMO PASSO</span>
          <h3>{continuation.title}</h3>
          <p>{continuation.message}</p>
          <div className="whatNow">
            <b>Cosa fare adesso</b>
            <p>{continuation.practicalNextStep}</p>
          </div>
          <div className="evidenceCols">
            <div>
              <span>Quello che sappiamo</span>
              {continuation.confirmed.length
                ? continuation.confirmed.map((item) => <p key={item}>✓ {item}</p>)
                : <p>Nessun elemento ancora confermato.</p>}
            </div>
            <div>
              <span>Quello che manca</span>
              {continuation.unresolved.length
                ? continuation.unresolved.map((item) => <p key={item}>• {item}</p>)
                : <p>Niente: puoi procedere.</p>}
            </div>
          </div>
          {continuation.state === 'bookable' && continuation.bookingLinks.length > 0 && (
            <div className="bookingLinks">
              {continuation.bookingLinks.map((link) => (
                <a key={link.url} href={link.url} target="_blank" rel="noreferrer">
                  {link.label} ↗
                </a>
              ))}
            </div>
          )}
          <div className="quickNext">
            <button onClick={() => onRefine('Trova un hotel migliore mantenendo il resto il più possibile invariato')}>
              Hotel migliore
            </button>
            <button onClick={() => onRefine('Riduci il prezzo mantenendo date e destinazione')}>
              Risparmia
            </button>
            <button onClick={() => onRefine('Cerca date alternative vicine e più convenienti')}>
              Cambia date
            </button>
            {continuation.canBenchmark && (
              <button className="primaryFlow" onClick={onBenchmark}>
                {benchmarking ? 'Cerco un confronto reale…' : 'Stima con date comparabili'}
              </button>
            )}
          </div>
        </div>
      )}
      {benchmark && (
        <div className="benchmarkCard">
          <span className="eyebrow">BENCHMARK REALE</span>
          <h3>{benchmark.headline}</h3>
          <p>{benchmark.summary}</p>
          <div className="selectionFacts">
            <div><span>Date confrontate</span><b>{benchmark.comparableDates}</b></div>
            <div><span>Fascia osservata</span><b>{benchmark.estimatedRange}</b></div>
          </div>
          {benchmark.caveats.map((caveat) => <p key={caveat}>• {caveat}</p>)}
          <details>
            <summary>Fonti</summary>
            {benchmark.sources.map((source) => (
              <p key={source.url}>
                <a href={source.url} target="_blank" rel="noreferrer">{source.name} ↗</a>
              </p>
            ))}
          </details>
        </div>
      )}
    </section>
  )
}
