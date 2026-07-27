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
  | 'booking_handoff_opened'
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
  TProfile = unknown,
> = {
  version: 1
  id: string
  request: string
  decisionMode: string | null
  profile: TProfile | null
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

type SessionUpdate<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile> = Partial<
  Pick<
    TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile>,
    | 'request'
    | 'decisionMode'
    | 'profile'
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
  TProfile = unknown,
>(
  request = '',
  now = new Date().toISOString(),
): TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile> {
  return {
    version: 1,
    id: makeId('trip'),
    request,
    decisionMode: null,
    profile: null,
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

export function updateTravelSession<
  TSpec,
  TResult,
  TReport,
  TContinuation,
  TBenchmark,
  TProfile,
>(
  session: TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile>,
  update: SessionUpdate<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile>,
  now = new Date().toISOString(),
): TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile> {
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
    profile: update.profile === undefined ? session.profile : update.profile,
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
  TProfile = unknown,
>(
  value: string | null,
): TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile> | null {
  if (!value) return null
  try {
    const session = JSON.parse(value) as Partial<
      TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile>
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
      profile: session.profile ?? null,
      continuation: session.continuation ?? null,
      benchmark: session.benchmark ?? null,
    } as TravelSession<TSpec, TResult, TReport, TContinuation, TBenchmark, TProfile>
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
