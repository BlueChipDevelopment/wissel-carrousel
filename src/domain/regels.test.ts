import { describe, expect, it } from 'vitest'
import { controleerRegels } from './regels'
import { blokken } from './schedule'
import type { Blok, Opstelling } from './types'

const JO8: Opstelling = {
  achter: ['Mees', 'Sara', 'Christopher', 'Floris'],
  voor: ['Ties', 'Julan', 'Guus', 'Adam'],
  wissel: '5min',
  formatie: '1-2-3',
}

/** Zet `naar` in blok h op de bank in plaats van `van` (die neemt zijn plek in). */
function naarBank(sch: Blok[], h: number, naar: string, van: string): Blok[] {
  const ruil = (l: string[]) => l.map((p) => (p === naar ? van : p))
  return sch.map((b, i) =>
    i !== h
      ? b
      : {
          ...b,
          keeper: b.keeper === naar ? van : b.keeper,
          verdedigers: ruil(b.verdedigers),
          aanval: ruil(b.aanval),
          bank: b.bank.map((p) => (p === van ? naar : p)),
        },
  )
}

const regel = (sch: Blok[], plan: Opstelling, id: string) => {
  const r = controleerRegels(sch, plan).find((x) => x.id === id)
  if (!r) throw new Error(`regel ${id} ontbreekt`)
  return r
}

describe('controleerRegels', () => {
  it('5 minuten, 8 spelers: alle vijf de regels gehaald', () => {
    const r = controleerRegels(blokken(JO8), JO8)
    expect(r.map((x) => x.id)).toEqual(['keeper', 'speeltijd', 'achter-elkaar', 'tussenruimte', 'warm'])
    for (const x of r) expect(x.overtredingen, x.id).toEqual([])
    expect(r.every((x) => x.ok)).toBe(true)
  })

  it('vrije stand, 8 spelers: alles gehaald', () => {
    const plan = { ...JO8, wissel: 'vrij' as const }
    expect(controleerRegels(blokken(plan), plan).every((x) => x.ok)).toBe(true)
  })

  it('per kwart: geen regels over blokjes van 5 minuten of de keepersbeurt', () => {
    const plan = { ...JO8, wissel: 'kwart' as const }
    const r = controleerRegels(blokken(plan), plan)
    expect(r.map((x) => x.id)).toEqual(['keeper', 'speeltijd', 'achter-elkaar'])
    expect(r.find((x) => x.id === 'achter-elkaar')?.tekst).toContain('kwarten')
    expect(r.every((x) => x.ok)).toBe(true)
  })

  it('bank, 5 minuten spelen, weer bank: tussenruimte niet gehaald', () => {
    // Plan: Adam zit in blok 1 (0') en blok 5 (20'); hier ook in blok 3 (10').
    const sch = naarBank(blokken(JO8), 2, 'Adam', 'Julan')
    const r = regel(sch, JO8, 'tussenruimte')
    expect(r.ok).toBe(false)
    expect(r.overtredingen).toEqual([{ spelers: ['Adam'], wat: "bank 0', 10' en 20'" }])
  })

  it('twee blokjes achter elkaar op de bank', () => {
    const sch = naarBank(blokken(JO8), 1, 'Sara', 'Floris')
    const r = regel(sch, JO8, 'achter-elkaar')
    expect(r.ok).toBe(false)
    expect(r.overtredingen).toEqual([{ spelers: ['Sara'], wat: "bank 0', 5' en 25'" }])
  })

  it('bank vlak na de keepersbeurt', () => {
    // Mees keept 0'-10'; hier zit hij 10'-15' op de bank.
    const sch = naarBank(blokken(JO8), 2, 'Mees', 'Christopher')
    const r = regel(sch, JO8, 'warm')
    expect(r.ok).toBe(false)
    expect(r.overtredingen).toEqual([{ spelers: ['Mees'], wat: "bank 10', keept tot 10'" }])
  })

  it('bank vlak voor de keepersbeurt', () => {
    // Sara keept 10'-20'; hier zit ze 5'-10' op de bank.
    const sch = naarBank(blokken(JO8), 1, 'Sara', 'Floris')
    expect(regel(sch, JO8, 'warm').overtredingen).toContainEqual({ spelers: ['Sara'], wat: "bank 5', keept vanaf 10'" })
  })

  it('twee kwarten dezelfde keeper', () => {
    const sch = blokken(JO8).map((b, i) => (i >= 4 && i < 6 ? { ...b, keeper: 'Mees' } : b))
    const r = regel(sch, JO8, 'keeper')
    expect(r.ok).toBe(false)
    expect(r.overtredingen).toEqual([{ spelers: ['Mees'], wat: 'kwart 1 en 3' }])
  })

  it('7 spelers: voorin speelt meer dan achterin, speeltijd niet gehaald', () => {
    const plan = { ...JO8, voor: JO8.voor.slice(0, 3) }
    const r = regel(blokken(plan), plan, 'speeltijd')
    expect(r.ok).toBe(false)
    expect(r.overtredingen).toEqual([
      { spelers: ['Ties', 'Julan', 'Guus'], wat: "40'" },
      { spelers: ['Mees', 'Sara', 'Christopher', 'Floris'], wat: "30'" },
    ])
  })

  it('speeltijd: wie niet de hele wedstrijd er is (uitvaller) telt niet mee', () => {
    const sch = blokken(JO8).map((b, i) => (i >= 4 ? { ...b, aanval: b.aanval.map((p) => (p === 'Guus' ? '' : p)), bank: b.bank.filter((p) => p !== 'Guus') } : b))
    expect(regel(sch, JO8, 'speeltijd').ok).toBe(true)
  })

  it('speeltijd: één blokje verschil mag', () => {
    const plan = { ...JO8, wissel: 'vrij' as const, voor: [...JO8.voor, 'Noor'] } // 9 spelers, bank rouleert over iedereen
    const r = regel(blokken(plan), plan, 'speeltijd')
    expect(r.tekst).toContain("5'")
    expect(r.ok).toBe(true)
  })
})
