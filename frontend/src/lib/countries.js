/**
 * Country names for nationality dropdown (avoid free-text typos).
 */
const SKIP = new Set(['Unknown Region', 'European Union', 'United Nations', 'Outlying Oceania', 'World'])

let cached = null

export function countryOptions() {
  if (cached) return cached
  const names = []
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'region' })
    for (let a = 65; a <= 90; a += 1) {
      for (let b = 65; b <= 90; b += 1) {
        const code = String.fromCharCode(a, b)
        const label = dn.of(code)
        if (label && label !== code && !SKIP.has(label)) names.push(label)
      }
    }
  } catch {
    names.push('Jordan', 'Egypt', 'Saudi Arabia', 'United Arab Emirates', 'India', 'Pakistan', 'China', 'United States')
  }
  names.sort((a, b) => a.localeCompare(b))
  cached = [...new Set(names)].map((name) => ({ value: name, label: name }))
  return cached
}
