import { TravelSessionStage } from '../../lib/travel-session'

const STAGE_LABELS: Record<TravelSessionStage, string> = {
  draft: 'bozza salvata',
  interpreted: 'viaggio interpretato',
  researched: 'ricerca salvata',
  selected: 'opzione selezionata',
  verified: 'verifica salvata',
  ready: 'viaggio pronto',
}

type SessionRestoredNoticeProps = {
  request: string
  stage: TravelSessionStage
  onDismiss: () => void
}

export function SessionRestoredNotice({
  request,
  stage,
  onDismiss,
}: SessionRestoredNoticeProps) {
  return (
    <aside className="sessionRestoredNotice" aria-live="polite">
      <div>
        <strong>Sessione ripristinata · {STAGE_LABELS[stage]}</strong>
        <span>{request}</span>
      </div>
      <button type="button" onClick={onDismiss}>OK</button>
    </aside>
  )
}

