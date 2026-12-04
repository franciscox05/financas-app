import { Easing } from 'remotion'

// Cores da marca (ícone e manifest da app).
export const NAVY = '#001260'
export const BLUE = '#2f6bff'
export const SOFT = '#b9c8ff' // texto secundário sobre o azul-marinho

export const easeOut = Easing.bezier(0.16, 1, 0.3, 1)
export const easeInOut = Easing.bezier(0.65, 0, 0.35, 1)
export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
