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
  | 'benchmark_completed'
  | 'session_restored'

export type TravelSessionEvent = {
  id: string
  type: TravelSessionEventType
  summary: string
  createdAt: string
}

export type TravelSession<
  TSpec = unknown,
  TResult = unknown,
  TReport = unknown,
  TContinuation = unknown,
  TBenchmark = unknown,
> = {
  version: 1
  id: string
  request: string
  decisionMode: string | null
  stage: TravelSessionStage
  tripSpec: TSpec | null
  report: TReport | null
  selected: TResult | null
  continuation: TContinuation | null
  benchmark: TBenchmark | null
  refinementHistory: string[]
  events: TravelSessionEvent[]
  createdAt: string
  updatedAt: string
}

type SessionUpdate<TSpec, TResult, TReport, TContinuation, TBenchmark> = Partial<
  Pick<
    TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>,
    | 'request'
    | 'decisionMode'
    | 'tripSpec'
    | 'report'
    | 'selected'
    | 'continuation'
    | 'benchmark'
  >
> & {
  stage: TravelSessionStage
  event: Omit<TravelSessionEvent, 'id' | 'createdAt'>
  refinement?: string
}

function makeId(prefix: string) {
  const random = Math.random().toString(36).slice(2, 10)
  return `${prefix}_${Date.now().toString(36)}_${random}`
}

export function createTravelSession<
  TSpec = unknown,
  TResult = unknown,
  TReport = unknown,
  TContinuation = unknown,
  TBenchmark = unknown,
>(
  request = '',
  now = new Date().toISOString(),
): TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark> {
  return {
    version: 1,
    id: makeId('trip'),
    request,
    decisionMode: null,
    stage: 'draft',
    tripSpec: null,
    report: null,
    selected: null,
    continuation: null,
    benchmark: null,
    refinementHistory: [],
    events: [],
    createdAt: now,
    updatedAt: now,
  }
}

export function updateTravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>(
  session: TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>,
  update: SessionUpdate<TSpec, TResult, TReport, TContinuation, TBenchmark>,
  now = new Date().toISOString(),
): TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark> {
  const event: TravelSessionEvent = {
    ...update.event,
    id: makeId('event'),
    createdAt: now,
  }

  return {
    ...session,
    request: update.request ?? session.request,
    decisionMode: update.decisionMode === undefined
      ? session.decisionMode
      : update.decisionMode,
    tripSpec: update.tripSpec === undefined ? session.tripSpec : update.tripSpec,
    report: update.report === undefined ? session.report : update.report,
    selected: update.selected === undefined ? session.selected : update.selected,
    continuation: update.continuation === undefined ? session.continuation : update.continuation,
    benchmark: update.benchmark === undefined ? session.benchmark : update.benchmark,
    stage: update.stage,
    refinementHistory: update.refinement?.trim()
      ? [...session.refinementHistory, update.refinement.trim()].slice(-20)
      : session.refinementHistory,
    events: [...session.events, event].slice(-50),
    updatedAt: now,
  }
}

export function parseTravelSession<
  TSpec = unknown,
  TResult = unknown,
  TReport = unknown,
  TContinuation = unknown,
  TBenchmark = unknown,
>(
  value: string | null,
): TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark> | null {
  if (!value) return null
  try {
    const session = JSON.parse(value) as Partial<
      TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>
    >
    if (
      session.version !== 1 ||
      typeof session.id !== 'string' ||
      typeof session.request !== 'string' ||
      typeof session.stage !== 'string' ||
      !Array.isArray(session.events) ||
      !Array.isArray(session.refinementHistory)
    ) return null

    return {
      ...session,
      decisionMode: typeof session.decisionMode === 'string' ? session.decisionMode : null,
      continuation: session.continuation ?? null,
      benchmark: session.benchmark ?? null,
    } as TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark>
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
