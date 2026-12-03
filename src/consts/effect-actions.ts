export const EFFECT_ACTIONS = {
  modify: 'modify',
  grantKeyword: 'grant-keyword',
  modifyManaReserve: 'modify-mana-reserve',
  createToken: 'create-token',
  drawCard: 'draw-card',
  discardCard: 'discard-card',
  battle: 'battle',
  destroy: 'destroy',
  damage: 'damage',
  addCounters: 'add-counters',
} as const

export type EffectActionId = (typeof EFFECT_ACTIONS)[keyof typeof EFFECT_ACTIONS]
