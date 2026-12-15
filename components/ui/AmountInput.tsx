'use client'

import { useState, type InputHTMLAttributes } from 'react'
import { formatAmountForInput, stripAmountFormatting } from '@/lib/amount-format'

type AmountInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'inputMode'> & {
  value: string
  onValueChange: (value: string) => void
  min?: number
  step?: number
}

export function AmountInput({ value, onValueChange, min, step, onFocus: onFocusProp, onBlur: onBlurProp, ...inputProps }: AmountInputProps) {
  const rawValue = stripAmountFormatting(value)
  const [isFocused, setIsFocused] = useState(false)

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
      value={isFocused ? rawValue : formatAmountForInput(rawValue)}
      onFocus={(event) => {
        setIsFocused(true)
        validate(event.currentTarget, rawValue)
        onFocusProp?.(event)
      }}
      onChange={(event) => {
        const input = event.currentTarget
        const nextValue = stripAmountFormatting(input.value)
        if (!/^-?\d*\.?\d*$/.test(nextValue)) return
        validate(input, nextValue)
        onValueChange(nextValue)
      }}
      onBlur={(event) => {
        validate(event.currentTarget, rawValue)
        setIsFocused(false)
        onBlurProp?.(event)
      }}
    />
  )
}
