export type SourceLike = { name: string; url: string; supports: string; checkedAt: string }
export type BookingLinkLike = { label: string; url: string; component: string }

export function todayISO(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function sanitizeSources<T extends SourceLike>(sources: T[]): T[] {
  const seen = new Set<string>()
  return sources.filter((source) => {
    if (!isHttpUrl(source.url) || seen.has(source.url)) return false
    seen.add(source.url)
    return true
  })
}

export function sanitizeBookingLinks<T extends BookingLinkLike>(links: T[]): T[] {
  const seen = new Set<string>()
  return links.filter((link) => {
    if (!isHttpUrl(link.url) || seen.has(link.url)) return false
    seen.add(link.url)
    return true
  })
}

export function friendlyAgentError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/response_format|invalid schema|json schema|not a valid format/i.test(message)) {
    return 'La struttura della risposta dell’agente non è valida. Riprova: il problema è tecnico e non dipende dalla tua richiesta.'
  }
  if (/rate limit|429|too many requests/i.test(message)) {
    return 'Atlas sta ricevendo troppe richieste in questo momento. Attendi qualche secondo e riprova.'
  }
  if (/timeout|timed out|deadline/i.test(message)) {
    return 'La ricerca ha impiegato troppo tempo. Riprova oppure restringi leggermente la richiesta.'
  }
  if (/api key|authentication|401|403/i.test(message)) {
    return 'Atlas non riesce ad autenticarsi con il servizio AI. Controlla la configurazione del progetto.'
  }
  return message || 'Si è verificato un errore durante la ricerca.'
}
