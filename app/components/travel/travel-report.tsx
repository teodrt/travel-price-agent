import { TravelReport, TravelResult } from '../../lib/travel-types'
import {
  formatMoney,
  resultConfidence,
  resultQuality,
  SCENARIO_LABELS,
} from '../../lib/travel-ui'

type TravelReportProps = {
  report: TravelReport
  selected: TravelResult | null
  showAll: boolean
  onShowAllChange: (showAll: boolean) => void
  onChoose: (result: TravelResult) => void
  onContinue: (result: TravelResult) => void
}

export function TravelReportSection({
  report,
  selected,
  showAll,
  onShowAllChange,
  onChoose,
  onContinue,
}: TravelReportProps) {
  const results = showAll ? report.results : report.results.slice(0, 3)

  return (
    <section className="report anchorOffset" id="report">
      <div className="reportHero">
        <div>
          <span className="eyebrow">ANALISI COMPLETATA</span>
          <h2>{report.headline}</h2>
          <p>{report.overview}</p>
        </div>
      </div>
      <article className="recommendation spotlightCard">
        <div className="spotlightIcon">✦</div>
        <div>
          <span className="eyebrow">VERDETTO ATLAS</span>
          <h2>Da quale partirei</h2>
          <p>{report.recommendation}</p>
          <div className="decisionWhy">
            <b>Perché</b>
            <span>{report.decisionExplanation}</span>
          </div>
        </div>
      </article>
      <div className="resultsHeading">
        <div>
          <span className="eyebrow">SCENARI</span>
          <h2>Scegli quale approfondire</h2>
        </div>
        <span>{report.results.length} analizzati</span>
      </div>
      <div className="resultList">
        {results.map((result, index) => (
          <article
            className={`resultCard ${result.verificationLevel} ${
              selected?.title === result.title ? 'selectedMark' : ''
            }`}
            key={`${result.title}-${index}`}
          >
            <div className="resultTopline">
              <span className="rankBadge">{SCENARIO_LABELS[result.scenario]}</span>
              <span className={`level ${result.verificationLevel}`}>
                {result.verificationLevel === 'verified'
                  ? 'Verificata'
                  : result.verificationLevel === 'partial'
                    ? 'Parziale'
                    : 'Da verificare'}
              </span>
            </div>
            <div className="resultHeader">
              <div>
                <span className="resultMeta">{result.category}</span>
                <h3>{result.title}</h3>
              </div>
            </div>
            <div className="heroPrice">
              <strong>
                {formatMoney(result.price.verifiedTotalAmount, result.price.currency)
                  || formatMoney(result.price.amount, result.price.currency)
                  || 'Prezzo da verificare'}
              </strong>
            </div>
            <p className="resultSummary">{result.summary}</p>
            <div className="scorePair">
              <span><b>Qualità {resultQuality(result)}/100</b></span>
              <span><b>Confidenza {resultConfidence(result)}%</b></span>
            </div>
            <div className="why"><b>Perché ha senso</b><span>{result.whyItMatters}</span></div>
            <div className="tradeoff"><b>Compromesso</b><span>{result.opportunityCost}</span></div>
            <div className="optionActions">
              <button className="choose" onClick={() => onChoose(result)}>
                Scegli questa opzione
              </button>
              <button onClick={() => onContinue(result)}>Continua con questa</button>
            </div>
            <details className="resultDetails">
              <summary>Dettagli e fonti</summary>
              <div className="checklist">
                {result.constraints.map((check) => (
                  <div className={`checkRow ${check.status}`} key={check.label}>
                    <span>{check.status === 'pass' ? '✓' : check.status === 'fail' ? '!' : '?'}</span>
                    <div><b>{check.label}</b><small>{check.detail}</small></div>
                  </div>
                ))}
              </div>
              <div className="sources">
                {result.sources.map((source) => (
                  <div className="sourceItem" key={source.url}>
                    <a href={source.url} target="_blank" rel="noreferrer">{source.name} ↗</a>
                    <span>{source.supports}</span>
                  </div>
                ))}
              </div>
            </details>
          </article>
        ))}
      </div>
      {report.results.length > 3 && (
        <button className="showMore" onClick={() => onShowAllChange(!showAll)}>
          {showAll ? 'Mostra meno' : `Mostra altre ${report.results.length - 3} opzioni`}
        </button>
      )}
    </section>
  )
}
