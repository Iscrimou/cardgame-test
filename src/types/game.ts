import type { Card, CardEffect } from '@/types/card'
import type { EffectPhase } from '@/consts/phases'
import type { CardLocation } from '@/consts/zones'
import type { PendingEffectTargetSelection } from '@/consts/effect-targets'
import type { StatModifierDuration } from '@/consts/effect-durations'

export type CardStatModifier = {
  power: number
  resistance: number
  cost: number
  duration: StatModifierDuration
  expiresAtTurn?: number
  expiresForPlayer?: number
}

export type CardKeywordModifier = {
  keywords: string[]
  duration: StatModifierDuration
  expiresAtTurn?: number
  expiresForPlayer?: number
}

export type EffectiveKeyword = {
  keyword: string
  granted: boolean
}

export type CardCounterType = '+1/+1' | '-1/-1'
export type CardCounters = Partial<Record<CardCounterType, number>>
export type CardCounterDisplay = { type: CardCounterType; count: number }

export type CardInstance = {
  id: number
  card: Card
  summonedOnTurn?: number
  damage?: number
  modifiers?: CardStatModifier[]
  keywordModifiers?: CardKeywordModifier[]
  counters?: CardCounters
}

export type FieldEvent =
  | { type: 'field'; transition: 'enters' | 'leaves'; instance: CardInstance; ownerIndex: number }
  | { type: 'attacks'; attackerIds: number[]; ownerIndex: number }
  | {
      type: 'damage-player'
      source: CardInstance
      sourceOwnerIndex: number
      targetOwnerIndex: number
      amount: number
    }
  | { type: 'phase'; phase: PhaseId; ownerIndex: number }

export type EffectResolution = {
  effect: CardEffect
  source: CardInstance
  sourceOwnerIndex: number
  event: FieldEvent
  actionIndex: number
  battleFirstTarget?: CardInstance
}

export type OwnedCard = {
  instance: CardInstance
  ownerIndex: number
  zone: CardLocation
}

export type PendingTarget = {
  sourceName: string
  prompt?: string
  candidates: OwnedCard[]
  playerCandidates: number[]
  selection: PendingEffectTargetSelection
  maxTargets: number
  selectedInstanceIds: number[]
}

export type EffectiveStats = {
  cost: number
  power: number
  resistance: number
}

export type PlayerState = {
  name: string
  deck: CardInstance[]
  hand: CardInstance[]
  field: CardInstance[]
  graveyard: CardInstance[]
  maxMana: number
  mana: number
  life: number
  hasTakenTurn: boolean
}

export type PhaseId = EffectPhase
