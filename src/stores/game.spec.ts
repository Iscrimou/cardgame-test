import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { EFFECT_ACTIONS } from '@/consts/effect-actions'
import { EFFECT_TRIGGERS } from '@/consts/effect-triggers'
import { EFFECT_TARGET_CONTROLLERS, EFFECT_TARGET_SELECTIONS } from '@/consts/effect-targets'
import { EFFECT_DURATIONS } from '@/consts/effect-durations'
import { PHASES } from '@/consts/phases'
import { ZONES } from '@/consts/zones'
import cards from '@/data/cards'
import tokens from '@/data/tokens'
import type { Card, CardEffect } from '@/types/card'
import type { CardInstance } from '@/types/game'
import { useGameStore } from '@/stores/game'

const cardTemplate: Card = {
  name: 'Carta de teste',
  type: 'Criatura',
  subtype: 'Lobo',
  cost: 1,
  attack: 2,
  defense: 2,
  keywords: [],
  effect: '',
  inscription: '',
  image: 'Gemini_Generated_Image_ke8vrpke8vrpke8v.jpg',
  rarity: 0,
}

function makeCard(overrides: Partial<Card> = {}): Card {
  return { ...cardTemplate, ...overrides }
}

function makeInstance(id: number, card: Card): CardInstance {
  return { id, card, damage: 0 }
}

function createGame() {
  const game = useGameStore()
  game.startGame()
  game.players[0].field = []
  game.players[0].hand = []
  game.players[1].field = []
  game.players[1].hand = []
  game.players[0].mana = 20
  game.currentPlayerIndex = 0
  game.currentPhase = PHASES.mainOne
  return game
}

describe('efeitos de cartas', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('mantém fichas fora das cartas normais e dos baralhos iniciais', () => {
    const game = useGameStore()
    game.startGame()

    expect(tokens.some(({ name }) => name === 'LOBO')).toBe(true)
    expect(cards.every(({ type }) => !type.startsWith('Criatura Token'))).toBe(true)
    expect(
      game.players
        .flatMap((player) => [...player.deck, ...player.hand])
        .every(({ card }) => !card.type.startsWith('Criatura Token')),
    ).toBe(true)
  })

  it('adiciona reserva de mana enquanto SÁBIO ANCESTRAL LYCANTROPO estiver em campo', () => {
    const game = createGame()
    const sage = cards.find(({ name }) => name === 'SÁBIO ANCESTRAL LYCANTROPO')
    if (!sage) {
      throw new Error('Carta de teste SÁBIO ANCESTRAL LYCANTROPO ausente.')
    }

    const source = makeInstance(155, sage)
    game.players[0].maxMana = 2
    game.players[0].field.push(source)

    expect(game.getMaxMana(game.players[0])).toBe(3)

    game.players[0].field.splice(0, 1)
    expect(game.getMaxMana(game.players[0])).toBe(2)
  })

  it('reabastece a mana incluindo o bônus contínuo do Sábio Lycan', () => {
    const game = createGame()
    const sage = cards.find(({ name }) => name === 'SÁBIO ANCESTRAL LYCANTROPO')
    if (!sage) {
      throw new Error('Carta de teste SÁBIO ANCESTRAL LYCANTROPO ausente.')
    }

    game.players[0].maxMana = 2
    game.players[0].hasTakenTurn = true
    game.players[0].mana = 0
    game.players[0].field.push(makeInstance(156, sage))

    game.endTurn()
    game.endTurn()

    expect(game.players[0].mana).toBe(4)
    expect(game.getMaxMana(game.players[0])).toBe(4)
  })

  it('compra no máximo uma carta por turno quando Lobos aliados entram', () => {
    const game = createGame()
    const sage = cards.find(({ name }) => name === 'SÁBIO ANCESTRAL LYCANTROPO')
    if (!sage) {
      throw new Error('Carta de teste SÁBIO ANCESTRAL LYCANTROPO ausente.')
    }

    const firstDraw = makeInstance(157, makeCard({ name: 'Compra 1' }))
    const secondDraw = makeInstance(158, makeCard({ name: 'Compra 2' }))
    const thirdDraw = makeInstance(165, makeCard({ name: 'Compra 3' }))
    const firstWolf = makeInstance(159, makeCard({ name: 'Lobo 1' }))
    const secondWolf = makeInstance(160, makeCard({ name: 'Lobo 2' }))
    game.players[0].field.push(makeInstance(161, sage))
    game.players[0].hand.push(firstWolf, secondWolf)
    game.players[0].deck = [firstDraw, secondDraw, thirdDraw]

    expect(game.playCard(firstWolf)).toBe(true)
    expect(game.playCard(secondWolf)).toBe(true)

    expect(game.players[0].hand.map(({ id }) => id)).toEqual([firstDraw.id])
    expect(game.players[0].deck.map(({ id }) => id)).toEqual([secondDraw.id, thirdDraw.id])

    game.endTurn()
    game.endTurn()
    const nextTurnWolf = makeInstance(166, makeCard({ name: 'Lobo no próximo turno' }))
    game.players[0].hand.push(nextTurnWolf)
    expect(game.playCard(nextTurnWolf)).toBe(true)

    expect(game.players[0].hand.map(({ id }) => id)).toEqual([
      firstDraw.id,
      secondDraw.id,
      thirdDraw.id,
    ])
    expect(game.players[0].deck).toHaveLength(0)
  })

  it('compra uma carta quando uma ficha Lobo aliada entra em campo', () => {
    const game = createGame()
    const sage = cards.find(({ name }) => name === 'SÁBIO ANCESTRAL LYCANTROPO')
    if (!sage) {
      throw new Error('Carta de teste SÁBIO ANCESTRAL LYCANTROPO ausente.')
    }

    const wolfToken = makeCard({
      name: 'Ficha de Lobo',
      type: 'Criatura Token',
      subtype: 'Lobo',
    })
    const creatorEffect: CardEffect = {
      trigger: { type: EFFECT_TRIGGERS.entersField },
      actions: [{ type: EFFECT_ACTIONS.createToken, card: wolfToken }],
    }
    const creator = makeInstance(
      162,
      makeCard({ name: 'Criador', subtype: 'Artífice', effects: [creatorEffect] }),
    )
    const drawnCard = makeInstance(163, makeCard({ name: 'Carta comprada' }))
    game.players[0].field.push(makeInstance(164, sage))
    game.players[0].hand.push(creator)
    game.players[0].deck = [drawnCard]

    expect(game.playCard(creator)).toBe(true)

    expect(game.players[0].field.some(({ card }) => card.name === wolfToken.name)).toBe(true)
    expect(game.players[0].hand.map(({ id }) => id)).toContain(drawnCard.id)
  })

  it('causa dano ao jogador escolhido quando o Lobo Sangrento entra em campo', () => {
    const game = createGame()
    const bloodyWolf = cards.find(({ name }) => name === 'LOBO SANGRENTO CAMINHANTE')
    if (!bloodyWolf) {
      throw new Error('Carta de teste Lobo Sangrento Caminhante ausente.')
    }

    const source = makeInstance(120, bloodyWolf)
    game.players[0].hand.push(source)

    expect(game.playCard(source)).toBe(true)
    expect(game.pendingEffectTarget?.playerCandidates).toEqual([0, 1])
    expect(game.players[1].life).toBe(30)
    expect(game.chooseEffectPlayerTarget(1)).toBe(true)
    expect(game.players[1].life).toBe(28)
    expect(game.players[0].life).toBe(32)
    expect(game.pendingEffectTarget).toBeNull()
  })

  it('aplica o dano do Lobo Sangrento à criatura alvo', () => {
    const game = createGame()
    const bloodyWolf = cards.find(({ name }) => name === 'LOBO SANGRENTO CAMINHANTE')
    if (!bloodyWolf) {
      throw new Error('Carta de teste Lobo Sangrento Caminhante ausente.')
    }

    const source = makeInstance(121, bloodyWolf)
    const target = makeInstance(122, makeCard({ name: 'Alvo', defense: 4 }))
    game.players[0].hand.push(source)
    game.players[1].field.push(target)

    expect(game.playCard(source)).toBe(true)
    expect(game.chooseEffectTarget(target.id)).toBe(true)
    expect(target.damage).toBe(2)
    expect(game.players[0].life).toBe(32)
    expect(game.players[1].field.some(({ id }) => id === target.id)).toBe(true)
  })

  it.each(['Mágica', 'Mágica Rápida'])(
    'resolve %s e a envia ao cemitério',
    (type) => {
      const game = createGame()
      const spellEffect: CardEffect = {
        trigger: { type: EFFECT_TRIGGERS.entersField },
        actions: [
          {
            type: EFFECT_ACTIONS.damage,
            target: {
              selection: EFFECT_TARGET_SELECTIONS.all,
              filter: { type: 'Criatura' },
            },
            amount: 2,
          },
        ],
      }
      const spell = makeInstance(
        170,
        makeCard({ name: `Feitiço ${type}`, type, effects: [spellEffect] }),
      )
      const target = makeInstance(171, makeCard({ name: 'Alvo', defense: 5 }))
      game.players[0].hand.push(spell)
      game.players[1].field.push(target)

      expect(game.playCard(spell)).toBe(true)

      expect(target.damage).toBe(2)
      expect(game.players[0].field.map(({ id }) => id)).not.toContain(spell.id)
      expect(game.players[0].graveyard.map(({ id }) => id)).toContain(spell.id)
    },
  )

  it('destrói todas as permanentes de ambos os jogadores com Extinção', () => {
    const game = createGame()
    const extinction = cards.find(({ name }) => name === 'EXTINÇÃO')
    const continuousMagic = cards.find(({ name }) => name === 'BRILHO DA LUA DE SANGUE')
    const wolfToken = tokens.find(({ name }) => name === 'LOBO')
    if (!extinction || !continuousMagic || !wolfToken) {
      throw new Error('Cartas de teste para Extinção ausentes.')
    }

    const spell = makeInstance(183, extinction)
    const ownCreature = makeInstance(184, makeCard({ name: 'Criatura aliada' }))
    const ownContinuousMagic = makeInstance(185, continuousMagic)
    const opposingCreature = makeInstance(186, makeCard({ name: 'Criatura oponente' }))
    const opposingToken = makeInstance(187, wolfToken)
    game.players[0].hand.push(spell)
    game.players[0].field.push(ownCreature, ownContinuousMagic)
    game.players[1].field.push(opposingCreature, opposingToken)

    expect(game.playCard(spell)).toBe(true)

    expect(game.players[0].field).toHaveLength(0)
    expect(game.players[1].field).toHaveLength(0)
    expect(game.players[0].graveyard.map(({ id }) => id)).toEqual(
      expect.arrayContaining([spell.id, ownCreature.id, ownContinuousMagic.id]),
    )
    expect(game.players[1].graveyard.map(({ id }) => id)).toEqual(
      expect.arrayContaining([opposingCreature.id, opposingToken.id]),
    )
    expect(game.players[0].graveyard.filter(({ id }) => id === spell.id)).toHaveLength(1)
  })

  it('descarta uma carta escolhida e compra duas com Pilhagem Tentadora', () => {
    const game = createGame()
    const temptingLoot = cards.find(({ name }) => name === 'PILHAGEM TENTADORA')
    if (!temptingLoot) {
      throw new Error('Carta de teste Pilhagem Tentadora ausente.')
    }

    const spell = makeInstance(175, temptingLoot)
    const firstDiscardOption = makeInstance(176, makeCard({ name: 'Carta para manter' }))
    const discardedCard = makeInstance(177, makeCard({ name: 'Carta descartada' }))
    const firstDraw = makeInstance(178, makeCard({ name: 'Compra 1' }))
    const secondDraw = makeInstance(179, makeCard({ name: 'Compra 2' }))
    game.players[0].hand.push(spell, firstDiscardOption, discardedCard)
    game.players[0].deck = [firstDraw, secondDraw]

    expect(game.playCard(spell)).toBe(true)
    expect(game.pendingEffectTarget?.candidates.map(({ instance }) => instance.id)).toEqual([
      firstDiscardOption.id,
      discardedCard.id,
    ])

    expect(game.chooseEffectTarget(discardedCard.id)).toBe(true)

    expect(game.players[0].graveyard.map(({ id }) => id)).toEqual([
      discardedCard.id,
      spell.id,
    ])
    expect(game.players[0].hand.map(({ id }) => id)).toEqual([
      firstDiscardOption.id,
      firstDraw.id,
      secondDraw.id,
    ])
    expect(game.players[0].deck).toHaveLength(0)
    expect(game.pendingEffectTarget).toBeNull()
  })

  it('compra duas cartas com Pilhagem Tentadora se não houver carta para descartar', () => {
    const game = createGame()
    const temptingLoot = cards.find(({ name }) => name === 'PILHAGEM TENTADORA')
    if (!temptingLoot) {
      throw new Error('Carta de teste Pilhagem Tentadora ausente.')
    }

    const spell = makeInstance(180, temptingLoot)
    const firstDraw = makeInstance(181, makeCard({ name: 'Compra 1' }))
    const secondDraw = makeInstance(182, makeCard({ name: 'Compra 2' }))
    game.players[0].hand.push(spell)
    game.players[0].deck = [firstDraw, secondDraw]

    expect(game.playCard(spell)).toBe(true)

    expect(game.players[0].graveyard.map(({ id }) => id)).toContain(spell.id)
    expect(game.players[0].hand.map(({ id }) => id)).toEqual([firstDraw.id, secondDraw.id])
    expect(game.pendingEffectTarget).toBeNull()
  })

  it('só permite ativar Batalha Territorial quando ambos os jogadores têm criaturas', () => {
    const scenarios = [
      { name: 'sem criatura aliada', ownCreature: false, opposingCreature: true },
      { name: 'sem criatura oponente', ownCreature: true, opposingCreature: false },
      { name: 'sem criaturas', ownCreature: false, opposingCreature: false },
    ]

    for (const [index, scenario] of scenarios.entries()) {
      const game = createGame()
      const battleSpell = cards.find(({ name }) => name === 'BATALHA TERRITORIAL')
      if (!battleSpell) {
        throw new Error('Carta de teste Batalha Territorial ausente.')
      }

      const spell = makeInstance(190 + index, battleSpell)
      game.players[0].hand.push(spell)
      if (scenario.ownCreature) {
        game.players[0].field.push(makeInstance(193 + index, makeCard({ name: 'Aliada' })))
      }
      if (scenario.opposingCreature) {
        game.players[1].field.push(makeInstance(196 + index, makeCard({ name: 'Oponente' })))
      }

      expect(game.canPlay(spell), scenario.name).toBe(false)
      expect(game.playCard(spell), scenario.name).toBe(false)
      expect(game.players[0].hand.map(({ id }) => id), scenario.name).toContain(spell.id)
      expect(game.players[0].mana, scenario.name).toBe(20)
    }
  })

  it('faz Batalha Territorial selecionar uma criatura de cada lado e aplica dano simultaneamente', () => {
    const game = createGame()
    const battleSpell = cards.find(({ name }) => name === 'BATALHA TERRITORIAL')
    if (!battleSpell) {
      throw new Error('Carta de teste Batalha Territorial ausente.')
    }

    const spell = makeInstance(200, battleSpell)
    const ownCreature = makeInstance(
      201,
      makeCard({
        name: 'Criatura aliada',
        attack: 3,
        defense: 2,
        keywords: ['Pacto de Sangue'],
      }),
    )
    const opposingCreature = makeInstance(
      202,
      makeCard({
        name: 'Criatura oponente',
        attack: 2,
        defense: 3,
        keywords: ['Pacto de Sangue'],
      }),
    )
    game.players[0].hand.push(spell)
    game.players[0].field.push(ownCreature)
    game.players[1].field.push(opposingCreature)

    expect(game.canPlay(spell)).toBe(true)
    expect(game.playCard(spell)).toBe(true)
    expect(game.pendingEffectTarget?.prompt).toBe('Escolha uma criatura que você controla')
    expect(game.pendingEffectTarget?.candidates.map(({ instance }) => instance.id)).toEqual([
      ownCreature.id,
    ])

    expect(game.chooseEffectTarget(ownCreature.id)).toBe(true)
    expect(game.pendingEffectTarget?.prompt).toBe('Escolha uma criatura do oponente')
    expect(game.pendingEffectTarget?.candidates.map(({ instance }) => instance.id)).toEqual([
      opposingCreature.id,
    ])
    expect(game.chooseEffectTarget(opposingCreature.id)).toBe(true)

    expect(game.players[0].graveyard.map(({ id }) => id)).toContain(spell.id)
    expect(game.players[0].graveyard.map(({ id }) => id)).toContain(ownCreature.id)
    expect(game.players[1].graveyard.map(({ id }) => id)).toContain(opposingCreature.id)
    expect(game.players[0].life).toBe(32)
    expect(game.players[1].life).toBe(33)
    expect(game.pendingEffectTarget).toBeNull()
  })

  it('recupera vida do controlador de uma criatura com Pacto de Sangue no combate', () => {
    const game = createGame()
    const bloodyWolf = cards.find(({ name }) => name === 'LOBO SANGRENTO CAMINHANTE')
    if (!bloodyWolf) {
      throw new Error('Carta de teste Lobo Sangrento Caminhante ausente.')
    }

    const attacker = makeInstance(203, bloodyWolf)
    attacker.summonedOnTurn = 0
    const blocker = makeInstance(
      204,
      makeCard({
        name: 'Bloqueador com Pacto',
        attack: 2,
        defense: 5,
        keywords: ['Pacto de Sangue'],
      }),
    )
    game.players[0].field.push(attacker)
    game.players[1].field.push(blocker)

    game.goToPhase(PHASES.combat)
    expect(game.toggleAttacker(attacker)).toBe(true)
    expect(game.declareAttack()).toBe(true)
    expect(game.assignBlocker(blocker.id, attacker.id)).toBe(true)
    expect(game.declareDefenders()).toBe(true)

    expect(game.players[0].life).toBe(34)
    expect(game.players[1].life).toBe(32)
  })

  it('mantém a Mágica Rápida em campo até a escolha do alvo ser resolvida', () => {
    const game = createGame()
    const spellEffect: CardEffect = {
      trigger: { type: EFFECT_TRIGGERS.entersField },
      actions: [
        {
          type: EFFECT_ACTIONS.destroy,
          target: {
            selection: EFFECT_TARGET_SELECTIONS.one,
            filter: { type: 'Criatura' },
          },
        },
      ],
    }
    const spell = makeInstance(
      172,
      makeCard({ name: 'Destruição Rápida', type: 'Mágica Rápida', effects: [spellEffect] }),
    )
    const firstTarget = makeInstance(173, makeCard({ name: 'Alvo 1' }))
    const secondTarget = makeInstance(174, makeCard({ name: 'Alvo 2' }))
    game.players[0].hand.push(spell)
    game.players[1].field.push(firstTarget, secondTarget)

    expect(game.playCard(spell)).toBe(true)
    expect(game.players[0].field.map(({ id }) => id)).toContain(spell.id)
    expect(game.players[0].graveyard.map(({ id }) => id)).not.toContain(spell.id)

    expect(game.chooseEffectTarget(firstTarget.id)).toBe(true)

    expect(game.players[0].field.map(({ id }) => id)).not.toContain(spell.id)
    expect(game.players[0].graveyard.map(({ id }) => id)).toContain(spell.id)
    expect(game.players[1].graveyard.map(({ id }) => id)).toContain(firstTarget.id)
  })

  it('Expurgo da Bruxaria permite destruir uma criatura aliada ou inimiga', () => {
    const game = createGame()
    const expurgation = cards.find(({ name }) => name === 'EXPURGO DA BRUXARIA')
    if (!expurgation) {
      throw new Error('Carta de teste Expurgo da Bruxaria ausente.')
    }

    const spell = makeInstance(185, expurgation)
    const ownTarget = makeInstance(186, makeCard({ name: 'Criatura aliada' }))
    const opposingTarget = makeInstance(187, makeCard({ name: 'Criatura inimiga' }))
    game.players[0].hand.push(spell)
    game.players[0].field.push(ownTarget)
    game.players[1].field.push(opposingTarget)

    expect(game.playCard(spell)).toBe(true)
    expect(game.pendingEffectTarget?.candidates.map(({ instance }) => instance.id)).toEqual([
      ownTarget.id,
      opposingTarget.id,
    ])

    expect(game.chooseEffectTarget(opposingTarget.id)).toBe(true)
    expect(game.players[1].graveyard.map(({ id }) => id)).toContain(opposingTarget.id)
    expect(game.players[1].field.map(({ id }) => id)).not.toContain(opposingTarget.id)
    expect(game.players[0].graveyard.map(({ id }) => id)).toContain(spell.id)
  })

  it('permite à Sombra da Lua escolher até duas criaturas para contadores -1/-1', () => {
    const game = createGame()
    const moonShadow = cards.find(({ name }) => name === 'SOMBRA DA LUA')
    if (!moonShadow) {
      throw new Error('Carta de teste Sombra da Lua ausente.')
    }

    const source = makeInstance(125, moonShadow)
    const firstTarget = makeInstance(126, makeCard({ name: 'Alvo 1', attack: 3, defense: 4 }))
    const secondTarget = makeInstance(127, makeCard({ name: 'Alvo 2', attack: 2, defense: 3 }))
    const thirdTarget = makeInstance(128, makeCard({ name: 'Alvo 3', attack: 4, defense: 4 }))
    game.players[0].hand.push(source)
    game.players[1].field.push(firstTarget, secondTarget, thirdTarget)

    expect(game.playCard(source)).toBe(true)
    expect(game.pendingEffectTarget?.selection).toBe(EFFECT_TARGET_SELECTIONS.upTo)
    expect(game.pendingEffectTarget?.maxTargets).toBe(2)
    expect(game.pendingEffectTarget?.candidates.map(({ instance }) => instance.id)).toEqual([
      source.id,
      firstTarget.id,
      secondTarget.id,
      thirdTarget.id,
    ])
    expect(game.toggleEffectTarget(firstTarget.id)).toBe(true)
    expect(game.toggleEffectTarget(secondTarget.id)).toBe(true)
    expect(game.toggleEffectTarget(thirdTarget.id)).toBe(false)
    expect(firstTarget.counters).toBeUndefined()

    expect(game.confirmEffectTargets()).toBe(true)
    expect(firstTarget.counters?.['-1/-1']).toBe(1)
    expect(secondTarget.counters?.['-1/-1']).toBe(1)
    expect(thirdTarget.counters).toBeUndefined()
    expect(game.getEffectiveStats(firstTarget)).toMatchObject({ power: 2, resistance: 3 })
    expect(game.getEffectiveStats(secondTarget)).toMatchObject({ power: 1, resistance: 2 })
    expect(game.pendingEffectTarget).toBeNull()
  })

  it('permite recusar a escolha opcional da Sombra da Lua', () => {
    const game = createGame()
    const moonShadow = cards.find(({ name }) => name === 'SOMBRA DA LUA')
    if (!moonShadow) {
      throw new Error('Carta de teste Sombra da Lua ausente.')
    }

    const source = makeInstance(129, moonShadow)
    const target = makeInstance(130, makeCard({ name: 'Alvo', attack: 3, defense: 3 }))
    game.players[0].hand.push(source)
    game.players[1].field.push(target)

    expect(game.playCard(source)).toBe(true)
    expect(game.confirmEffectTargets(true)).toBe(true)
    expect(target.counters).toBeUndefined()
    expect(game.pendingEffectTarget).toBeNull()
  })

  it('destrói criaturas cuja resistência chega a zero após receber o contador', () => {
    const game = createGame()
    const moonShadow = cards.find(({ name }) => name === 'SOMBRA DA LUA')
    if (!moonShadow) {
      throw new Error('Carta de teste Sombra da Lua ausente.')
    }

    const source = makeInstance(131, moonShadow)
    const fragileTarget = makeInstance(
      132,
      makeCard({ name: 'Alvo frágil', attack: 1, defense: 1 }),
    )
    game.players[0].hand.push(source)
    game.players[1].field.push(fragileTarget)

    expect(game.playCard(source)).toBe(true)
    expect(game.toggleEffectTarget(fragileTarget.id)).toBe(true)
    expect(game.confirmEffectTargets()).toBe(true)
    expect(game.players[1].field.some(({ id }) => id === fragileTarget.id)).toBe(false)
    expect(game.players[1].graveyard.some(({ id }) => id === fragileTarget.id)).toBe(true)
  })

  it('aplica e expira o bônus condicional da Presa de Prata', () => {
    const game = createGame()
    const silverFang = cards.find(({ name }) => name === 'PRESA DE PRATA')
    if (!silverFang) {
      throw new Error('Carta de teste Presa de Prata ausente.')
    }

    const source = makeInstance(100, silverFang)
    const cheapWolf = makeInstance(111, makeCard({ name: 'Lobo barato', cost: 3 }))
    const enteringWolf = makeInstance(101, makeCard({ name: 'Lobo de custo alto', cost: 4 }))
    game.players[0].field.push(source)
    game.players[0].hand.push(cheapWolf, enteringWolf)

    expect(game.playCard(cheapWolf)).toBe(true)
    expect(game.getEffectiveStats(source).power).toBe(2)

    expect(game.playCard(enteringWolf)).toBe(true)
    expect(game.getEffectiveStats(source).power).toBe(4)

    game.endTurn()
    expect(game.getEffectiveStats(source).power).toBe(2)
  })

  it('recalcula efeitos contínuos e respeita o controlador do alvo', () => {
    const game = createGame()
    const continuousEffect: CardEffect = {
      trigger: { type: EFFECT_TRIGGERS.continuous },
      actions: [
        {
          type: EFFECT_ACTIONS.modify,
          target: {
            selection: EFFECT_TARGET_SELECTIONS.all,
            filter: {
              controller: EFFECT_TARGET_CONTROLLERS.you,
              type: 'Criatura',
              subtype: 'Lobo',
              cost: 1,
              power: 2,
              resistance: 2,
            },
          },
          power: 1,
          resistance: 1,
        },
      ],
    }
    const aura = makeInstance(
      102,
      makeCard({ name: 'Aura', type: 'Mágica Contínua', effects: [continuousEffect] }),
    )
    const friendlyWolf = makeInstance(103, makeCard())
    const enemyWolf = makeInstance(104, makeCard())
    game.players[0].field.push(aura, friendlyWolf)
    game.players[1].field.push(enemyWolf)

    expect(game.getEffectiveStats(friendlyWolf)).toMatchObject({ power: 3, resistance: 3 })
    expect(game.getEffectiveStats(enemyWolf)).toMatchObject({ power: 2, resistance: 2 })
  })

  it('Farbyn ganha +1/+2 ao declarar ataque quando outro Lobo ataca', () => {
    const game = createGame()
    const farbyn = cards.find(({ name }) => name === 'FARBYN E SNOW, INSEPARÁVEIS')
    if (!farbyn) {
      throw new Error('Carta de teste Farbyn e Snow, Inseparáveis ausente.')
    }

    const source = makeInstance(144, farbyn)
    source.summonedOnTurn = 0
    const otherWolf = makeInstance(145, makeCard({ name: 'Outro Lobo', subtype: 'Lobo' }))
    otherWolf.summonedOnTurn = 0
    game.players[0].field.push(source, otherWolf)

    game.goToPhase(PHASES.combat)
    expect(game.toggleAttacker(source)).toBe(true)
    expect(game.getEffectiveStats(source)).toMatchObject({ power: 4, resistance: 3 })
    expect(game.toggleAttacker(otherWolf)).toBe(true)
    expect(game.declareAttack()).toBe(true)
    expect(game.getEffectiveStats(source)).toMatchObject({ power: 5, resistance: 5 })

    game.endTurn()
    expect(game.getEffectiveStats(source)).toMatchObject({ power: 4, resistance: 3 })
  })

  it('permite atacar no turno de entrada para criatura com Ardor', () => {
    const game = createGame()
    const asura = cards.find(({ name }) => name === 'ASURA, O DESTRONADOR')
    if (!asura) {
      throw new Error('Carta de teste Asura, o Destronador ausente.')
    }

    const attacker = makeInstance(153, asura)
    game.players[0].hand.push(attacker)

    expect(game.playCard(attacker)).toBe(true)
    expect(attacker.summonedOnTurn).toBe(game.turnNumber)

    game.goToPhase(PHASES.combat)
    expect(game.toggleAttacker(attacker)).toBe(true)
  })

  it('impede atacar no turno de entrada para criatura sem Ardor', () => {
    const game = createGame()
    const blocker = makeInstance(
      154,
      makeCard({ name: 'Criatura sem Ardor', subtype: 'Lobo' }),
    )
    game.players[0].hand.push(blocker)

    expect(game.playCard(blocker)).toBe(true)
    game.goToPhase(PHASES.combat)
    expect(game.toggleAttacker(blocker)).toBe(false)
  })

  it('aplica a diferença do Perfurar aos pontos de vida com um bloqueador', () => {
    const game = createGame()
    const krohzus = cards.find(({ name }) => name === 'KROHZUS, GENERAL DA MATILHA')
    if (!krohzus) {
      throw new Error('Carta de teste Krohzus ausente.')
    }

    const attacker = makeInstance(148, krohzus)
    attacker.summonedOnTurn = 0
    const blocker = makeInstance(149, makeCard({ name: 'Bloqueador', defense: 3 }))
    game.players[0].field.push(attacker)
    game.players[1].field.push(blocker)

    game.goToPhase(PHASES.combat)
    expect(game.toggleAttacker(attacker)).toBe(true)
    expect(game.declareAttack()).toBe(true)
    expect(game.assignBlocker(blocker.id, attacker.id)).toBe(true)
    expect(game.declareDefenders()).toBe(true)

    expect(game.players[1].life).toBe(29)
  })

  it('soma resistências de vários bloqueadores para calcular Perfurar', () => {
    const game = createGame()
    const krohzus = cards.find(({ name }) => name === 'KROHZUS, GENERAL DA MATILHA')
    if (!krohzus) {
      throw new Error('Carta de teste Krohzus ausente.')
    }

    const attacker = makeInstance(150, krohzus)
    attacker.summonedOnTurn = 0
    const firstBlocker = makeInstance(151, makeCard({ name: 'Bloqueador 1', defense: 2 }))
    const secondBlocker = makeInstance(152, makeCard({ name: 'Bloqueador 2', defense: 1 }))
    game.players[0].field.push(attacker)
    game.players[1].field.push(firstBlocker, secondBlocker)

    game.goToPhase(PHASES.combat)
    expect(game.toggleAttacker(attacker)).toBe(true)
    expect(game.declareAttack()).toBe(true)
    expect(game.assignBlocker(firstBlocker.id, attacker.id)).toBe(true)
    expect(game.assignBlocker(secondBlocker.id, attacker.id)).toBe(true)
    expect(game.declareDefenders()).toBe(true)
    expect(game.setCombatDamage(attacker.id, firstBlocker.id, 2)).toBe(true)
    expect(game.setCombatDamage(attacker.id, secondBlocker.id, 2)).toBe(true)
    expect(game.resolveCombat()).toBe(true)

    expect(game.players[1].life).toBe(29)
  })

  it('faz Brilho da Lua de Sangue fortalecer lobos aliados', () => {
    const game = createGame()
    const bloodMoon = cards.find(({ name }) => name === 'BRILHO DA LUA DE SANGUE')
    if (!bloodMoon) {
      throw new Error('Carta de teste Brilho da Lua de Sangue ausente.')
    }

    const aura = makeInstance(141, bloodMoon)
    const friendlyWolf = makeInstance(142, makeCard({ name: 'Lobo aliado' }))
    const enemyWolf = makeInstance(143, makeCard({ name: 'Lobo inimigo' }))
    game.players[0].field.push(aura, friendlyWolf)
    game.players[1].field.push(enemyWolf)

    expect(game.getEffectiveStats(friendlyWolf)).toMatchObject({ power: 3, resistance: 3 })
    expect(game.getEffectiveStats(enemyWolf)).toMatchObject({ power: 2, resistance: 2 })
    expect(game.getEffectiveKeywords(friendlyWolf)).toContain('Antecipar')
    expect(game.getEffectiveKeywords(enemyWolf)).not.toContain('Antecipar')

    const laterWolf = makeInstance(195, makeCard({ name: 'Lobo que entrou depois' }))
    game.players[0].field.push(laterWolf)
    expect(game.getEffectiveKeywords(laterWolf)).toContain('Antecipar')
  })

  it('concede Perfurar às criaturas aliadas atuais, preserva duplicatas e expira no fim do turno', () => {
    const game = createGame()
    const stampede = cards.find(({ name }) => name === 'ESTOURO DA BOIADA')
    const krohzusCard = cards.find(({ name }) => name === 'KROHZUS, GENERAL DA MATILHA')
    if (!stampede || !krohzusCard) {
      throw new Error('Cartas de teste Estouro da Boiada ou Krohzus ausentes.')
    }

    const spell = makeInstance(183, stampede)
    const newlyGranted = makeInstance(184, makeCard({ name: 'Criatura aliada' }))
    const attacker = makeInstance(185, krohzusCard)
    const enemy = makeInstance(186, makeCard({ name: 'Criatura inimiga' }))
    const lateEntry = makeInstance(187, makeCard({ name: 'Criatura que entrou depois' }))
    const blocker = makeInstance(188, makeCard({ name: 'Bloqueador', defense: 2 }))
    attacker.summonedOnTurn = 0
    game.players[0].hand.push(spell)
    game.players[0].field.push(newlyGranted, attacker)
    game.players[1].field.push(enemy, blocker)

    expect(game.playCard(spell)).toBe(true)
    expect(game.getEffectiveKeywords(newlyGranted)).toEqual(['Perfurar'])
    expect(game.getEffectiveKeywordEntries(newlyGranted)).toEqual([
      { keyword: 'Perfurar', granted: true },
    ])
    expect(game.getEffectiveKeywordCount(attacker, 'Perfurar')).toBe(2)
    expect(game.getEffectiveKeywordEntries(attacker)).toEqual([
      { keyword: 'Perfurar', granted: false },
      { keyword: 'Perfurar', granted: true },
    ])
    expect(game.getEffectiveKeywords(enemy)).toEqual([])

    game.players[0].field.push(lateEntry)
    expect(game.getEffectiveKeywords(lateEntry)).toEqual([])

    game.goToPhase(PHASES.combat)
    expect(game.toggleAttacker(attacker)).toBe(true)
    expect(game.declareAttack()).toBe(true)
    expect(game.assignBlocker(blocker.id, attacker.id)).toBe(true)
    expect(game.declareDefenders()).toBe(true)
    expect(game.players[1].life).toBe(28)

    game.endTurn()
    expect(game.getEffectiveKeywords(newlyGranted)).toEqual([])
    expect(game.getEffectiveKeywordEntries(newlyGranted)).toEqual([])
    expect(game.getEffectiveKeywordCount(attacker, 'Perfurar')).toBe(1)
    expect(game.getEffectiveKeywordEntries(attacker)).toEqual([
      { keyword: 'Perfurar', granted: false },
    ])
  })

  it('concede keywords continuamente a criaturas atuais e futuras enquanto a fonte estiver em campo', () => {
    const game = createGame()
    const continuousEffect: CardEffect = {
      trigger: { type: EFFECT_TRIGGERS.continuous },
      actions: [
        {
          type: EFFECT_ACTIONS.grantKeyword,
          target: {
            selection: EFFECT_TARGET_SELECTIONS.all,
            filter: {
              controller: EFFECT_TARGET_CONTROLLERS.you,
              type: 'Criatura',
            },
          },
          keywords: ['Perfurar'],
        },
      ],
    }
    const source = makeInstance(
      189,
      makeCard({ name: 'Mágica Contínua', type: 'Mágica Contínua', effects: [continuousEffect] }),
    )
    const existingCreature = makeInstance(190, makeCard({ name: 'Criatura existente' }))
    const futureCreature = makeInstance(191, makeCard({ name: 'Criatura futura' }))
    const enemyCreature = makeInstance(192, makeCard({ name: 'Criatura inimiga' }))
    game.players[0].field.push(source, existingCreature)
    game.players[1].field.push(enemyCreature)

    expect(game.getEffectiveKeywords(existingCreature)).toEqual(['Perfurar'])
    expect(game.getEffectiveKeywords(enemyCreature)).toEqual([])

    game.players[0].field.push(futureCreature)
    expect(game.getEffectiveKeywords(futureCreature)).toEqual(['Perfurar'])

    game.players[0].field.splice(
      game.players[0].field.findIndex(({ id }) => id === source.id),
      1,
    )
    expect(game.getEffectiveKeywords(existingCreature)).toEqual([])
    expect(game.getEffectiveKeywords(futureCreature)).toEqual([])
  })

  it('mantém keywords concedidas permanentemente após o fim do turno', () => {
    const game = createGame()
    const permanentGrant: CardEffect = {
      trigger: { type: EFFECT_TRIGGERS.entersField },
      actions: [
        {
          type: EFFECT_ACTIONS.grantKeyword,
          target: {
            selection: EFFECT_TARGET_SELECTIONS.all,
            filter: {
              controller: EFFECT_TARGET_CONTROLLERS.you,
              type: 'Criatura',
            },
          },
          keywords: ['Ameaçar'],
          duration: EFFECT_DURATIONS.permanent,
        },
      ],
    }
    const spell = makeInstance(
      193,
      makeCard({ name: 'Concessão Permanente', type: 'Mágica', effects: [permanentGrant] }),
    )
    const creature = makeInstance(194, makeCard({ name: 'Criatura aliada' }))
    game.players[0].hand.push(spell)
    game.players[0].field.push(creature)

    expect(game.playCard(spell)).toBe(true)
    expect(game.getEffectiveKeywords(creature)).toEqual(['Ameaçar'])

    game.endTurn()
    expect(game.getEffectiveKeywords(creature)).toEqual(['Ameaçar'])
  })

  it('inclui contadores +1/+1 e -1/-1 nos atributos efetivos', () => {
    const game = createGame()
    const creature = makeInstance(123, makeCard({ attack: 3, defense: 4 }))
    creature.counters = { '+1/+1': 2, '-1/-1': 1 }
    game.players[0].field.push(creature)

    expect(game.getEffectiveStats(creature)).toMatchObject({ power: 4, resistance: 5 })
  })

  it('remove o dano das criaturas no fim do turno sem remover contadores', () => {
    const game = createGame()
    const friendly = makeInstance(146, makeCard({ name: 'Criatura aliada', defense: 4 }))
    const enemy = makeInstance(147, makeCard({ name: 'Criatura inimiga', defense: 3 }))
    friendly.damage = 2
    enemy.damage = 1
    friendly.counters = { '+1/+1': 1 }

    game.players[0].field.push(friendly)
    game.players[1].field.push(enemy)

    game.endTurn()

    expect(friendly.damage).toBe(0)
    expect(enemy.damage).toBe(0)
    expect(friendly.counters).toEqual({ '+1/+1': 1 })
    expect(game.getEffectiveStats(friendly)).toMatchObject({ power: 3, resistance: 5 })
  })

  it('trata ficha sem custo como custo efetivo zero', () => {
    const game = createGame()
    const tokenCard = tokens.find(({ type }) => type === 'Criatura Token')
    if (!tokenCard) {
      throw new Error('Carta de teste de criatura token ausente.')
    }

    const token = makeInstance(124, tokenCard)
    game.players[0].field.push(token)

    expect(game.getEffectiveStats(token)).toMatchObject({ cost: 0, power: 2, resistance: 2 })
  })

  it('aplica reduções de custo a cartas na mão e usa o custo efetivo ao jogar', () => {
    const game = createGame()
    const costEffect: CardEffect = {
      trigger: { type: EFFECT_TRIGGERS.phase, phase: PHASES.mainTwo },
      actions: [
        {
          type: EFFECT_ACTIONS.modify,
          target: {
            selection: EFFECT_TARGET_SELECTIONS.all,
            filter: {
              controller: EFFECT_TARGET_CONTROLLERS.you,
              zone: ZONES.hand,
              type: 'Mágica Contínua',
              cost: 3,
            },
          },
          cost: -2,
        },
      ],
    }
    const source = makeInstance(
      115,
      makeCard({ name: 'Redutor', type: 'Mágica Contínua', effects: [costEffect] }),
    )
    const spell = makeInstance(
      116,
      makeCard({ name: 'Mágica Contínua caro', type: 'Mágica Contínua', cost: 3 }),
    )
    game.players[0].field.push(source)
    game.players[0].hand.push(spell)
    game.players[0].mana = 1

    game.goToPhase(PHASES.mainTwo)

    expect(game.getEffectiveStats(spell).cost).toBe(1)
    expect(game.canPlay(spell)).toBe(true)
  })

  it('aguarda a escolha quando um efeito de destruição tem múltiplos alvos', () => {
    const game = createGame()
    const destroyOnEntry: CardEffect = {
      trigger: {
        type: EFFECT_TRIGGERS.otherEntersField,
        filter: { controller: EFFECT_TARGET_CONTROLLERS.you, type: 'Criatura' },
      },
      actions: [
        {
          type: EFFECT_ACTIONS.destroy,
          target: {
            selection: EFFECT_TARGET_SELECTIONS.one,
            filter: { controller: EFFECT_TARGET_CONTROLLERS.opponent, type: 'Criatura' },
          },
        },
      ],
    }
    const watcher = makeInstance(105, makeCard({ name: 'Observador', effects: [destroyOnEntry] }))
    const firstTarget = makeInstance(106, makeCard({ name: 'Alvo 1' }))
    const secondTarget = makeInstance(107, makeCard({ name: 'Alvo 2' }))
    const entrant = makeInstance(108, makeCard({ name: 'Nova criatura' }))
    game.players[0].field.push(watcher)
    game.players[0].hand.push(entrant)
    game.players[1].field.push(firstTarget, secondTarget)

    expect(game.playCard(entrant)).toBe(true)
    expect(game.pendingEffectTarget?.candidates).toHaveLength(2)
    expect(game.chooseEffectTarget(firstTarget.id)).toBe(true)
    expect(game.players[1].field.map(({ id }) => id)).toEqual([secondTarget.id])
    expect(game.players[1].graveyard.map(({ id }) => id)).toContain(firstTarget.id)
  })

  it('cria a quantidade de fichas configurada ao entrar em campo', () => {
    const game = createGame()
    const token = makeCard({ name: 'Ficha de Lobo', cost: 0 })
    const createTokenOnEntry: CardEffect = {
      trigger: { type: EFFECT_TRIGGERS.entersField },
      actions: [{ type: EFFECT_ACTIONS.createToken, card: token, count: 2 }],
    }
    const source = makeInstance(
      109,
      makeCard({ name: 'Criador de fichas', effects: [createTokenOnEntry] }),
    )
    game.players[0].hand.push(source)

    expect(game.playCard(source)).toBe(true)
    expect(game.players[0].field.filter(({ card }) => card.name === token.name)).toHaveLength(2)
  })

  it('Krohzus cria uma ficha de Lobo com Ameaçar ao causar dano ao oponente', () => {
    const game = createGame()
    const krohzus = cards.find(({ name }) => name === 'KROHZUS, GENERAL DA MATILHA')
    const wolfToken = tokens.find(({ name }) => name === 'LOBO')
    if (!krohzus || !wolfToken) {
      throw new Error('Carta Krohzus ou ficha Lobo ausente.')
    }

    const attacker = makeInstance(133, krohzus)
    attacker.summonedOnTurn = 0
    game.players[0].field.push(attacker)
    game.goToPhase(PHASES.combat)

    expect(game.toggleAttacker(attacker)).toBe(true)
    expect(game.declareAttack()).toBe(true)
    expect(game.declareDefenders()).toBe(true)
    expect(game.players[1].life).toBe(26)
    expect(game.players[0].field).toHaveLength(2)

    const createdToken = game.players[0].field.find(({ card }) => card.name === wolfToken.name)
    if (!createdToken) {
      throw new Error('Krohzus não criou a ficha de Lobo.')
    }

    expect(createdToken.card).toMatchObject({ name: wolfToken.name, keywords: ['Ameaçar'] })
    expect(game.getEffectiveStats(createdToken)).toMatchObject({ power: 2, resistance: 2 })
  })

  it('Asura permite destruir uma criatura não lendária no fim do turno após causar dano a um jogador', () => {
    const game = createGame()
    const asura = cards.find(({ name }) => name === 'ASURA, O DESTRONADOR')
    if (!asura) {
      throw new Error('Carta de teste Asura, o Destronador ausente.')
    }

    const attacker = makeInstance(134, asura)
    attacker.summonedOnTurn = 0
    const target = makeInstance(135, makeCard({ name: 'Alvo comum' }))
    const legendaryTarget = makeInstance(
      136,
      makeCard({ name: 'Alvo lendário', type: 'Criatura Lendária' }),
    )
    game.players[0].field.push(attacker)
    game.players[1].field.push(target, legendaryTarget)
    game.goToPhase(PHASES.combat)

    expect(game.toggleAttacker(attacker)).toBe(true)
    expect(game.declareAttack()).toBe(true)
    expect(game.declareDefenders()).toBe(true)
    expect(game.players[1].life).toBe(25)

    game.goToPhase(PHASES.end)

    expect(game.pendingEffectTarget?.selection).toBe(EFFECT_TARGET_SELECTIONS.upTo)
    expect(game.pendingEffectTarget?.maxTargets).toBe(1)
    expect(game.pendingEffectTarget?.candidates.map(({ instance }) => instance.id)).toEqual([
      target.id,
    ])
    expect(game.toggleEffectTarget(target.id)).toBe(true)
    expect(game.confirmEffectTargets()).toBe(true)
    expect(game.players[1].graveyard.map(({ id }) => id)).toContain(target.id)
    expect(game.players[1].field.map(({ id }) => id)).toContain(legendaryTarget.id)
  })

  it('não dispara o efeito de Asura se ele não causou dano a jogador no turno', () => {
    const game = createGame()
    const asura = cards.find(({ name }) => name === 'ASURA, O DESTRONADOR')
    if (!asura) {
      throw new Error('Carta de teste Asura, o Destronador ausente.')
    }

    const source = makeInstance(137, asura)
    const target = makeInstance(138, makeCard({ name: 'Alvo comum' }))
    game.players[0].field.push(source)
    game.players[1].field.push(target)

    game.goToPhase(PHASES.end)

    expect(game.pendingEffectTarget).toBeNull()
    expect(game.players[1].field.map(({ id }) => id)).toContain(target.id)
  })

  it('permite não destruir uma criatura com o efeito de Asura', () => {
    const game = createGame()
    const asura = cards.find(({ name }) => name === 'ASURA, O DESTRONADOR')
    if (!asura) {
      throw new Error('Carta de teste Asura, o Destronador ausente.')
    }

    const attacker = makeInstance(139, asura)
    attacker.summonedOnTurn = 0
    const target = makeInstance(140, makeCard({ name: 'Alvo comum' }))
    game.players[0].field.push(attacker)
    game.players[1].field.push(target)
    game.goToPhase(PHASES.combat)

    expect(game.toggleAttacker(attacker)).toBe(true)
    expect(game.declareAttack()).toBe(true)
    expect(game.declareDefenders()).toBe(true)
    game.goToPhase(PHASES.end)

    expect(game.pendingEffectTarget?.selection).toBe(EFFECT_TARGET_SELECTIONS.upTo)
    expect(game.confirmEffectTargets(true)).toBe(true)
    expect(game.players[1].field.map(({ id }) => id)).toContain(target.id)
  })

  it('dispara efeitos de saída quando uma ação destrói outra carta', () => {
    const game = createGame()
    const token = makeCard({ name: 'Ficha de vingança', cost: 0 })
    const watcherEffect: CardEffect = {
      trigger: {
        type: EFFECT_TRIGGERS.otherLeavesField,
        filter: { controller: EFFECT_TARGET_CONTROLLERS.opponent, subtype: 'Lobo' },
      },
      actions: [{ type: EFFECT_ACTIONS.createToken, card: token }],
    }
    const destructionEffect: CardEffect = {
      trigger: { type: EFFECT_TRIGGERS.entersField },
      actions: [
        {
          type: EFFECT_ACTIONS.destroy,
          target: {
            selection: EFFECT_TARGET_SELECTIONS.one,
            filter: { controller: EFFECT_TARGET_CONTROLLERS.opponent, subtype: 'Lobo' },
          },
        },
      ],
    }
    const watcher = makeInstance(112, makeCard({ name: 'Vingador', effects: [watcherEffect] }))
    const target = makeInstance(113, makeCard({ name: 'Lobo inimigo' }))
    const destroyer = makeInstance(
      114,
      makeCard({ name: 'Destruidor', effects: [destructionEffect] }),
    )
    game.players[0].field.push(watcher)
    game.players[0].hand.push(destroyer)
    game.players[1].field.push(target)

    expect(game.playCard(destroyer)).toBe(true)
    expect(game.players[1].graveyard.map(({ id }) => id)).toContain(target.id)
    expect(game.players[0].field.filter(({ card }) => card.name === token.name)).toHaveLength(1)
  })

  it('executa efeitos ao entrar em uma fase pelo controlador da carta', () => {
    const game = createGame()
    const endPhaseEffect: CardEffect = {
      trigger: { type: EFFECT_TRIGGERS.phase, phase: PHASES.end },
      actions: [
        {
          type: EFFECT_ACTIONS.modify,
          target: { selection: EFFECT_TARGET_SELECTIONS.source, filter: {} },
          power: 1,
          duration: EFFECT_DURATIONS.endOfTurn,
        },
      ],
    }
    const source = makeInstance(
      110,
      makeCard({ name: 'Vigia do turno', effects: [endPhaseEffect] }),
    )
    game.players[0].field.push(source)

    game.goToPhase(PHASES.end)
    expect(game.getEffectiveStats(source).power).toBe(3)
  })
})
