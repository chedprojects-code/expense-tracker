export function stripAmountFormatting(value: string): string {
  return value.replace(/,/g, '')
}

export function formatAmountForInput(value: string): string {
  const normalized = stripAmountFormatting(value)
  const match = normalized.match(/^(-?)(\d*)(?:\.(\d*))?$/)
  if (!match) return value

  const integer = match[2].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${match[1]}${integer}${match[3] === undefined ? '' : `.${match[3]}`}`
}
