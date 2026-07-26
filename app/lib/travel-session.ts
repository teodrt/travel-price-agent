export type TravelSessionStage =
  | 'draft'
  | 'interpreted'
  | 'researched'
  | 'selected'
  | 'verified'
  | 'ready'

export type TravelSessionEventType =
  | 'request_interpreted'
  | 'research_completed'
  | 'option_selected'
  | 'option_refined'
  | 'verification_completed'
  | 'session_restored'

export type TravelSessionEvent = {
  id: string
  type: TravelSessionEventType
  summary: string
  createdAt: string
}

export type TravelSession<TSpec = unknown, TResult = unknown, TReport = unknown> = {
  version: 1
  id: string
  request: string
  stage: TravelSessionStage
  tripSpec: TSpec | null
  report: TReport | null
  selected: TResult | null
  refinementHistory: string[]
  events: TravelSessionEvent[]
  createdAt: string
  updatedAt: string
}

type SessionUpdate<TSpec, TResult, TReport> = Partial<
  Pick<TravelSession<TSpec, TResult, TReport>, 'request' | 'tripSpec' | 'report' | 'selected'>
> & {
  stage: TravelSessionStage
  event: Omit<TravelSessionEvent, 'id' | 'createdAt'>
  refinement?: string
}

function makeId(prefix: string) {
  const random = Math.random().toString(36).slice(2, 10)
  return `${prefix}_${Date.now().toString(36)}_${random}`
}

export function createTravelSession<TSpec = unknown, TResult = unknown, TReport = unknown>(
  request = '',
  now = new Date().toISOString(),
): TravelSession<TSpec, TResult, TReport> {
  return {
    version: 1,
    id: makeId('trip'),
    request,
    stage: 'draft',
    tripSpec: null,
    report: null,
    selected: null,
    refinementHistory: [],
    events: [],
    createdAt: now,
    updatedAt: now,
  }
}

export function updateTravelSession<TSpec, TResult, TReport>(
  session: TravelSession<TSpec, TResult, TReport>,
  update: SessionUpdate<TSpec, TResult, TReport>,
  now = new Date().toISOString(),
): TravelSession<TSpec, TResult, TReport> {
  const event: TravelSessionEvent = {
    ...update.event,
    id: makeId('event'),
    createdAt: now,
  }

  return {
    ...session,
    request: update.request ?? session.request,
    tripSpec: update.tripSpec === undefined ? session.tripSpec : update.tripSpec,
    report: update.report === undefined ? session.report : update.report,
    selected: update.selected === undefined ? session.selected : update.selected,
    stage: update.stage,
    refinementHistory: update.refinement?.trim()
      ? [...session.refinementHistory, update.refinement.trim()].slice(-20)
      : session.refinementHistory,
    events: [...session.events, event].slice(-50),
    updatedAt: now,
  }
}

export function parseTravelSession<TSpec = unknown, TResult = unknown, TReport = unknown>(
  value: string | null,
): TravelSession<TSpec, TResult, TReport> | null {
  if (!value) return null
  try {
    const session = JSON.parse(value) as Partial<TravelSession<TSpec, TResult, TReport>>
    if (
      session.version !== 1 ||
      typeof session.id !== 'string' ||
      typeof session.request !== 'string' ||
      typeof session.stage !== 'string' ||
      !Array.isArray(session.events) ||
      !Array.isArray(session.refinementHistory)
    ) return null
    return session as TravelSession<TSpec, TResult, TReport>
  } catch {
    return null
  }
}

export function sessionDecisionJournal(session: TravelSession) {
  return session.events.map((event) => ({
    type: event.type,
    summary: event.summary,
    createdAt: event.createdAt,
  }))
}
