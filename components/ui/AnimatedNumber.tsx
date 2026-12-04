'use client'

import { useEffect, useRef } from 'react'
import { useMotionValue, useSpring, motion } from 'framer-motion'

export function AnimatedNumber({ value, prefix = '', className }: { value: number; prefix?: string; className?: string }) {
  const motionVal = useMotionValue(0)
  const spring = useSpring(motionVal, { stiffness: 80, damping: 18 })
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => { motionVal.set(value) }, [value, motionVal])

  useEffect(() => {
    return spring.on('change', (v) => {
      if (ref.current) {
        ref.current.textContent = prefix + Math.round(v).toLocaleString('en-NG')
      }
    })
  }, [spring, prefix])

  return <span ref={ref} className={className}>{prefix}{Math.round(value).toLocaleString('en-NG')}</span>
}
