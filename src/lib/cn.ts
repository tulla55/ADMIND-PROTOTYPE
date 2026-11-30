import clsx, { type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Teach tailwind-merge the custom font-size token so text-[13px] etc. don't clash with colour classes.
const twMerge = extendTailwindMerge({})

export const cn = (...v: ClassValue[]) => twMerge(clsx(v))
