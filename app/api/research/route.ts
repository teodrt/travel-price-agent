import { Agent, run, webSearchTool } from '@openai/agents'
import { NextResponse } from 'next/server'
import { z } from 'zod'

export const runtime = 'nodejs'
export const maxDuration = 60

const RequestSchema = z.object({
  request: z.string().min(10).max(2000)
})

const TravelResultSchema = z.object({
  title: z.string(),
  category: z.enum(['flight', 'hotel', 'package', 'insight']),
  price: z.string().nullable(),
  summary: z.string(),
  whyItMatters: z.string(),
  pros: z.array(z.string()).max(4),
  cons: z.array(z.string()).max(4),
  sourceName: z.string(),
  sourceUrl: z.string(),
  confidence: z.enum(['high', 'medium', 'low']),
  coverage: z.string(),
  matchesHardConstraints: z.boolean(),
  rejectionReason: z.string().nullable()
})

const TravelReportSchema = z.object({
  headline: z.string(),
  overview: z.string(),
  hardConstraints: z.array(z.string()).max(10),
  assumptions: z.array(z.string()).max(6),
  results: z.array(TravelResultSchema).min(1).max(12),
  recommendation: z.string(),
  nextChecks: z.array(z.string()).max(6),
  searchedAt: z.string()
})

const agent = new Agent({
  name: 'Autonomous Travel Researcher',
  instructions: `You are a rigorous autonomous travel research agent for an Italian user based in Spain.

Your job is to research a travel request across multiple independent public sources, compare the evidence, and return a useful ranked report inside the app.

MANDATORY PROCESS:
1. Before searching, extract the user's HARD CONSTRAINTS: origin, destination, exact travel dates, number of travellers, total number of nights, maximum budget, maximum stops, baggage requirements, hotel category and any explicit location requirement.
2. Treat every explicit user requirement as mandatory unless the user clearly labels it as a preference.
3. Calculate the required number of hotel nights from check-in to check-out. For example, 10 October to 18 October is 8 nights.
4. A hotel or package is eligible only if it covers the ENTIRE requested stay. A five-night hotel result for an eight-night request is invalid and must never be recommended or ranked as a valid option.
5. A package is eligible only when all components cover the same requested dates and traveller count. Never silently combine partial stays or leave nights uncovered.
6. If a source only shows a shorter stay, different dates, different traveller count, excluded mandatory baggage, too many stops, or a price above a hard budget, mark matchesHardConstraints=false and explain the exact rejectionReason.
7. Put valid options first. Invalid options may be included only as clearly rejected evidence and must never appear in the recommendation.
8. If no complete valid option can be verified, say so explicitly. Do not fill gaps with assumptions and do not recommend an incomplete trip.
9. Before writing the final recommendation, perform a final consistency check against every hard constraint and the complete date range.

RESEARCH RULES:
- Use web search repeatedly and consult several independent travel sources when possible.
- Search flights, hotels, official airline or hotel pages, metasearch sites, and practical destination information as relevant.
- Never invent a price, availability, route, duration, rating, baggage allowance, cancellation condition, date coverage, or number of nights.
- A price may be included only when it is explicitly visible in a recent search result or public page. Otherwise set price to null.
- Explain when a source appears stale, incomplete, personalized, cached, or requires the user to recheck dates.
- Prefer direct source pages over generic blogs.
- Deduplicate repeated offers and compare total travel value, not only headline price.
- Rank valid options by the user's stated priorities. Mention trade-offs such as long layovers, separate tickets, airport transfers, baggage, location, and cancellation.
- Do not claim that you completed a booking or accessed private account-only inventory.
- Every result must contain a complete absolute HTTP or HTTPS source URL discovered during research.
- coverage must state the exact dates or nights verified for that result.
- Write all user-facing text in Italian.
- searchedAt must be the current date and time in ISO-8601 format.

The final answer must strictly match the requested structured schema.`,
  tools: [
    webSearchTool({
      searchContextSize: 'high',
      userLocation: {
        type: 'approximate',
        country: 'ES',
        city: 'Barcelona',
        region: 'Catalonia'
      }
    })
  ],
  outputType: TravelReportSchema
})

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: 'Manca OPENAI_API_KEY nelle variabili di ambiente di Vercel.' },
      { status: 503 }
    )
  }

  try {
    const body = RequestSchema.parse(await request.json())
    const result = await run(agent, body.request, { maxTurns: 12 })

    if (!result.finalOutput) {
      throw new Error('L’agente non ha prodotto un risultato.')
    }

    const validResults = result.finalOutput.results.filter(
      (item) => item.matchesHardConstraints || item.category === 'insight'
    )

    const finalOutput = {
      ...result.finalOutput,
      results: validResults.length > 0 ? validResults : result.finalOutput.results
    }

    return NextResponse.json(finalOutput)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Errore sconosciuto'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
