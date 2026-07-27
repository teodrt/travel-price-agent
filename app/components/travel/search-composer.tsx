import { FormEvent } from 'react'
import { REQUEST_EXAMPLES } from '../../lib/travel-ui'

type SearchComposerProps = {
  request: string
  error: string
  interpreting: boolean
  onRequestChange: (request: string) => void
  onSubmit: (event: FormEvent) => void
}

export function SearchComposer({
  request,
  error,
  interpreting,
  onRequestChange,
  onSubmit,
}: SearchComposerProps) {
  return (
    <>
      <form className="searchComposer" onSubmit={onSubmit}>
        <div className="composerTop">
          <span className="spark">✦</span>
          <label htmlFor="trip">Descrivi il viaggio</label>
        </div>
        <textarea
          id="trip"
          value={request}
          onChange={(event) => onRequestChange(event.target.value)}
          minLength={10}
        />
        <div className="composerFooter">
          <span className="privacyNote">Date, budget e preferenze in linguaggio naturale</span>
          <button className="primaryAction">{interpreting ? 'Interpreto…' : 'Continua →'}</button>
        </div>
        {error && <p className="error">{error}</p>}
      </form>
      <div className="exampleChips">
        {REQUEST_EXAMPLES.map((example) => (
          <button type="button" key={example} onClick={() => onRequestChange(example)}>
            {example}
          </button>
        ))}
      </div>
    </>
  )
}

