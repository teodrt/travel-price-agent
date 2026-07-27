function significantTokens(value: string) {
  const ignored = new Set([
    'hotel',
    'the',
    'and',
    'with',
    'room',
    'at',
    'in',
    'di',
    'con',
  ])
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4 && !ignored.has(token))
}

export function propertyNamesMatch(candidateName: string, selectedName: string) {
  const candidateTokens = significantTokens(candidateName)
  const selectedTokens = significantTokens(selectedName)
  if (!candidateTokens.length || !selectedTokens.length) return false
  const matches = candidateTokens.filter((token) => selectedTokens.includes(token))
  return matches.length >= Math.min(2, candidateTokens.length, selectedTokens.length)
}

export function propertyIdentityIsEvidenced(
  url: URL,
  propertyName: string,
  productId: string | null,
) {
  const text = decodeURIComponent(url.toString())
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
  if (productId && text.includes(productId.toLowerCase())) return true
  const tokens = significantTokens(propertyName)
  const matches = tokens.filter((token) => text.includes(token))
  return matches.length >= Math.min(2, tokens.length)
}
