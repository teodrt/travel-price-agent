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
  confidence: z.enum(['high', 'medium', 'low'])
})

const TravelReportSchema = z.object({
  headline: z.string(),
  overview: z.string(),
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

Rules:
- Use web search repeatedly and consult several independent travel sources when possible.
- Search flights, hotels, official airline or hotel pages, metasearch sites, and practical destination information as relevant.
- Never invent a price, availability, route, duration, rating, baggage allowance, or cancellation condition.
- A price may be included only when it is explicitly visible in a recent search result or public page. Otherwise set price to null.
- Explain when a source appears stale, incomplete, personalized, cached, or requires the user to recheck dates.
- Prefer direct source pages over generic blogs.
- Deduplicate repeated offers and compare total travel value, not only headline price.
- Rank options by the user's stated priorities. Mention trade-offs such as long layovers, separate tickets, airport transfers, baggage, location, and cancellation.
- Do not claim that you completed a booking or accessed private account-only inventory.
- Every result must contain a complete absolute HTTP or HTTPS source URL discovered during research.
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

    return NextResponse.json(result.finalOutput)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Errore sconosciuto'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
