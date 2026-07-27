import { DecisionMode, TripSpec } from '../../lib/travel-types'
import { DECISION_MODES, formatDate, formatMoney } from '../../lib/travel-ui'

type TripConfirmationProps = {
  spec: TripSpec
  mode: DecisionMode
  researching: boolean
  onModeChange: (mode: DecisionMode) => void
  onResearch: () => void
  onEditRequest: () => void
}

export function TripConfirmation({
  spec,
  mode,
  researching,
  onModeChange,
  onResearch,
  onEditRequest,
}: TripConfirmationProps) {
  const blockingQuestions = spec.blockingQuestions.filter((question) => question.trim())
  const canSearch = blockingQuestions.length === 0

  return (
    <section id="confirm" className="confirmSection anchorOffset">
      <div className="sectionLead">
        <span className="eyebrow">CONFERMA</span>
        <h2>Ho capito questo viaggio</h2>
        <p>Scegli come vuoi che Atlas prenda la decisione.</p>
      </div>
      <article className="tripSummary card">
        <div className="routeHero">
          <div>
            <small>PARTENZA</small>
            <strong>{spec.origin}</strong>
            <span>{formatDate(spec.departureDate)}</span>
          </div>
          <div className="routeLine"><span>✈</span></div>
          <div>
            <small>DESTINAZIONE</small>
            <strong>{spec.destination}</strong>
            <span>{formatDate(spec.returnDate)}</span>
          </div>
        </div>
        <div className="summaryMetrics">
          <div><span>Durata</span><b>{spec.nights} notti</b></div>
          <div><span>Viaggiatori</span><b>{spec.adults + spec.children}</b></div>
          <div><span>Camere</span><b>{spec.rooms}</b></div>
          <div>
            <span>Budget</span>
            <b>{formatMoney(spec.budgetAmount, spec.budgetCurrency) || 'Non indicato'}</b>
          </div>
        </div>
        {spec.clarifications
          .filter((clarification) => clarification.type !== 'blocking')
          .map((clarification) => (
            <div
              className={`clarification ${clarification.type}`}
              key={clarification.question}
            >
              <b>
                {clarification.type === 'assumption'
                  ? 'Ipotesi da confermare'
                  : 'Confronterò più scenari'}
              </b>
              <span>{clarification.question}</span>
              <small>{clarification.reason}</small>
            </div>
          ))}
      </article>
      {!canSearch && (
        <aside className="blockingQuestions" role="alert">
          <div>
            <span className="eyebrow">PRIMA DELLA RICERCA</span>
            <h3>Mi serve ancora un dettaglio</h3>
            <p>
              Completa la richiesta con queste informazioni, così Atlas può cercare
              opzioni affidabili:
            </p>
            <ul>
              {blockingQuestions.map((question, index) => (
                <li key={`${index}-${question}`}>{question}</li>
              ))}
            </ul>
          </div>
          <button type="button" className="primaryAction" onClick={onEditRequest}>
            Completa la richiesta
          </button>
        </aside>
      )}
      <section className="decisionSection">
        <div className="sectionMini">
          <span className="eyebrow">PRIORITÀ</span>
          <h3>Come devo decidere?</h3>
        </div>
        <div className="modeGrid">
          {DECISION_MODES.map((item) => (
            <button
              type="button"
              key={item.id}
              className={mode === item.id ? 'selected' : ''}
              onClick={() => onModeChange(item.id)}
            >
              <b>{item.title}</b>
              <span>{item.subtitle}</span>
            </button>
          ))}
        </div>
      </section>
      {canSearch && (
        <div className="confirmActions">
          <button onClick={onResearch} disabled={researching}>
            {researching
              ? 'Ricerca in corso…'
              : `Cerca: ${DECISION_MODES.find((item) => item.id === mode)?.title}`}
          </button>
          <button className="secondary" onClick={onEditRequest}>Modifica richiesta</button>
        </div>
      )}
    </section>
  )
}
