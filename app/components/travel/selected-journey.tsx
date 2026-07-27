import {
  DecisionMode,
  TravelBenchmark,
  TravelContinuation,
  TravelResult,
  TripSpec,
} from '../../lib/travel-types'
import { DECISION_MODES, formatDate, formatMoney } from '../../lib/travel-ui'
import { BookingIntent } from '../../../lib/booking-intent'

type SelectedJourneyProps = {
  selected: TravelResult
  spec: TripSpec | null
  mode: DecisionMode
  continuation: TravelContinuation | null
  benchmark: TravelBenchmark | null
  refinement: string
  continuing: boolean
  benchmarking: boolean
  onContinue: () => void
  onRefinementChange: (refinement: string) => void
  onRefine: (refinement?: string) => void
  onBenchmark: () => void
  onOpenBookingIntent: (intent: BookingIntent) => void
}

function statusLabel(continuation: TravelContinuation | null) {
  if (!continuation) return 'Selezionata'
  if (continuation.state === 'bookable') return 'Prenotabile'
  if (continuation.state === 'not_yet_released') return 'Scelta salvabile'
  if (continuation.state === 'unavailable') return 'Da cambiare'
  if (continuation.bookingIntents?.length) return 'Passaggio pronto'
  return 'Da completare'
}

function actionabilityLabel(intent: BookingIntent) {
  if (intent.actionability === 'checkout') return 'Checkout pronto'
  if (intent.actionability === 'exact_property') return 'Struttura esatta'
  if (intent.actionability === 'exact_itinerary') return 'Itinerario esatto'
  return 'Ricerca precompilata'
}

function componentLabel(component: BookingIntent['component']) {
  if (component === 'hotel') return 'Hotel'
  if (component === 'flight') return 'Volo'
  if (component === 'package') return 'Volo + hotel'
  return 'Altro'
}

function BookingIntentCard({
  intent,
  onOpen,
}: {
  intent: BookingIntent
  onOpen: (intent: BookingIntent) => void
}) {
  return (
    <article className="bookingIntent">
      <div className="bookingIntentTop">
        <span>{actionabilityLabel(intent)}</span>
        <small>{intent.provider}</small>
      </div>
      <h4>{intent.label}</h4>
      <div className="preservedFields">
        {intent.preservedFields.map((field) => (
          <span key={field}>✓ {field}</span>
        ))}
      </div>
      {intent.remainingSteps.length > 0 && (
        <p className="remainingSteps">
          <b>Resta:</b> {intent.remainingSteps.join(' · ')}
        </p>
      )}
      <a
        href={intent.url}
        target="_blank"
        rel="noreferrer"
        onClick={() => onOpen(intent)}
      >
        Apri senza rifare la ricerca ↗
      </a>
    </article>
  )
}

export function SelectedJourney({
  selected,
  spec,
  mode,
  continuation,
  benchmark,
  refinement,
  continuing,
  benchmarking,
  onContinue,
  onRefinementChange,
  onRefine,
  onBenchmark,
  onOpenBookingIntent,
}: SelectedJourneyProps) {
  const bookingIntents = continuation?.bookingIntents ?? []
  const groupedBookingIntents = bookingIntents.reduce<
    Partial<Record<BookingIntent['component'], BookingIntent[]>>
  >((groups, intent) => {
    groups[intent.component] = [...(groups[intent.component] ?? []), intent]
    return groups
  }, {})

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
        <button disabled>Salvato automaticamente</button>
      </div>
      <p className="savedNote">✓ Salvato su questo dispositivo.</p>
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
            <b>Prossimo passo concreto</b>
            <p>{continuation.practicalNextStep}</p>
          </div>
          <div className="evidenceCols">
            <div>
              <span>Confermato da Atlas</span>
              {continuation.confirmed.length
                ? continuation.confirmed.map((item) => <p key={item}>✓ {item}</p>)
                : <p>Nessun elemento ancora confermato.</p>}
            </div>
            <div>
              <span>Limiti della verifica</span>
              {continuation.unresolved.length
                ? continuation.unresolved.map((item) => <p key={item}>• {item}</p>)
                : <p>Nessun limite rilevante.</p>}
            </div>
          </div>
          {bookingIntents.length > 0 ? (
            <section className="bookingIntents">
              <div className="bookingIntentLead">
                <span className="eyebrow">PASSAGGI PREPARATI</span>
                <h4>Non devi rifare la ricerca</h4>
                <p>Atlas trasferisce al provider i dati indicati sotto.</p>
              </div>
              {Object.entries(groupedBookingIntents).map(([component, intents]) => (
                <section className="bookingIntentGroup" key={component}>
                  <h5>{componentLabel(component as BookingIntent['component'])}</h5>
                  <div className="bookingIntentGrid">
                    {intents?.map((intent) => (
                      <BookingIntentCard
                        intent={intent}
                        key={intent.id}
                        onOpen={onOpenBookingIntent}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </section>
          ) : (
            <div className="noBookingIntent">
              <b>Nessun passaggio precompilato disponibile</b>
              <p>
                Atlas non mostra homepage generiche. Puoi ripetere la verifica per
                cercare un handoff realmente utilizzabile.
              </p>
              <button type="button" onClick={onContinue} disabled={continuing}>
                {continuing ? 'Preparo il passaggio…' : 'Riprova la preparazione'}
              </button>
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
