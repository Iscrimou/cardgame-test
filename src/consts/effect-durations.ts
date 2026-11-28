export const EFFECT_DURATIONS = {
  permanent: 'permanent',
  endOfTurn: 'end-of-turn',
  whileSourceOnField: 'while-source-on-field',
} as const

export type EffectDuration = (typeof EFFECT_DURATIONS)[keyof typeof EFFECT_DURATIONS]
export type StatModifierDuration = Exclude<
  EffectDuration,
  typeof EFFECT_DURATIONS.whileSourceOnField
>
