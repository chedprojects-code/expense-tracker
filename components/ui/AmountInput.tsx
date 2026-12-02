'use client'

import type { InputHTMLAttributes } from 'react'
import { formatAmountForInput, stripAmountFormatting } from '@/lib/amount-format'

type AmountInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'inputMode'> & {
  value: string
  onValueChange: (value: string) => void
  min?: number
  step?: number
}

export function AmountInput({ value, onValueChange, min, step, ...inputProps }: AmountInputProps) {
  const rawValue = stripAmountFormatting(value)

  const validate = (input: HTMLInputElement, raw: string) => {
    if (!raw) {
      input.setCustomValidity('')
      return
    }

    const amount = Number(raw)
    if (!Number.isFinite(amount)) {
      input.setCustomValidity('Enter a valid amount.')
    } else if (min !== undefined && amount < min) {
      input.setCustomValidity(`Enter an amount of at least ${min}.`)
    } else if (step !== undefined && Math.abs(amount / step - Math.round(amount / step)) > 1e-8) {
      input.setCustomValidity(`Enter an amount in increments of ${step}.`)
    } else {
      input.setCustomValidity('')
    }
  }

  return (
    <input
      {...inputProps}
      type="text"
      inputMode="decimal"
      value={formatAmountForInput(rawValue)}
      onFocus={(event) => {
        validate(event.currentTarget, rawValue)
      }}
      onChange={(event) => {
        const input = event.currentTarget
        const cursor = input.selectionStart ?? input.value.length
        const rawCursor = stripAmountFormatting(input.value.slice(0, cursor)).length
        const nextValue = stripAmountFormatting(input.value)
        if (!/^-?\d*\.?\d*$/.test(nextValue)) return
        validate(input, nextValue)
        onValueChange(nextValue)
        const nextDisplay = formatAmountForInput(nextValue)
        let nextCursor = 0
        let rawIndex = 0
        while (nextCursor < nextDisplay.length && rawIndex < rawCursor) {
          if (nextDisplay[nextCursor] !== ',') rawIndex += 1
          nextCursor += 1
        }
        requestAnimationFrame(() => input.setSelectionRange(nextCursor, nextCursor))
      }}
      onBlur={(event) => {
        validate(event.currentTarget, rawValue)
      }}
    />
  )
}
