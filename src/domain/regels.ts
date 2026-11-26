/**
 * De regels waar het wisselschema aan hoort te voldoen, als controle op een schema (plan of
 * werkelijkheid). Zo kan de app laten zien wat hij belooft én waar het (nog) niet lukt: bij 7
 * of 9 spelers, een uitvaller of na eigen sleepwerk. Puur: geen React, geen services.
 */
import { AANTAL_KWARTEN, minuten, vijfMinuten } from './schedule'
import type { Blok, Opstelling } from './types'

export interface Overtreding {
  /** Speler-ids, in de volgorde van de opstelling. */
  spelers: string[]
  /** Wat er mis is, zonder namen (die zet de UI ervoor), bijv. "bank 25' en 35'". */
  wat: string
}

export interface RegelCheck {
  id: 'keeper' | 'speeltijd' | 'achter-elkaar' | 'tussenruimte' | 'warm'
  tekst: string
  ok: boolean
  overtredingen: Overtreding[]
}

/** "a", "a en b", "a, b en c" */
function opsomming(l: string[]): string {
  return l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} en ${l[l.length - 1]}`
}

function inBlok(b: Blok, p: string): boolean {
  return b.keeper === p || b.verdedigers.includes(p) || b.aanval.includes(p) || b.bank.includes(p)
}

export function controleerRegels(sch: Blok[], plan: Opstelling): RegelCheck[] {
  const spelers = [...plan.achter, ...plan.voor]
  const vijf = vijfMinuten(plan.wissel)
  const dur = sch[0]?.min ?? (vijf ? 5 : 10)
  const bankBlokken = (p: string) => sch.flatMap((b, i) => (b.bank.includes(p) ? [i] : []))
  const bankTekst = (bl: number[]) => `bank ${opsomming(bl.map((i) => `${sch[i].van}'`))}`
  const check = (id: RegelCheck['id'], tekst: string, overtredingen: Overtreding[]): RegelCheck => ({
    id,
    tekst,
    ok: overtredingen.length === 0,
    overtredingen,
  })

  // Elk kwart een andere keeper (wie aan het begin van het kwart op doel staat).
  const kwarten = new Map<string, number[]>()
  for (let q = 0; q < AANTAL_KWARTEN; q++) {
    const k = sch.find((b) => b.kwart === q)?.keeper
    if (k) kwarten.set(k, [...(kwarten.get(k) ?? []), q + 1])
  }
  const keeper = check(
    'keeper',
    'Elk kwart keept een ander',
    spelers
      .filter((p) => (kwarten.get(p)?.length ?? 0) > 1)
      .map((p) => ({ spelers: [p], wat: `kwart ${opsomming((kwarten.get(p) ?? []).map(String))}` })),
  )

  // Speeltijd: wie de hele wedstrijd er is, scheelt hoogstens één blok.
  const heel = spelers.filter((p) => sch.length > 0 && sch.every((b) => inBlok(b, p)))
  const m = minuten(sch, heel)
  const waarden = heel.map((p) => m[p] ?? 0)
  const max = Math.max(...waarden)
  const min = Math.min(...waarden)
  const speeltijd = check(
    'speeltijd',
    `Speeltijd scheelt hoogstens ${dur}' (wie de hele wedstrijd er is)`,
    heel.length && max - min > dur
      ? [
          { spelers: heel.filter((p) => m[p] === max), wat: `${max}'` },
          { spelers: heel.filter((p) => m[p] === min), wat: `${min}'` },
        ]
      : [],
  )

  const achterElkaar = check(
    'achter-elkaar',
    vijf ? 'Niemand zit twee blokjes achter elkaar op de bank' : 'Niemand zit twee kwarten achter elkaar op de bank',
    spelers.flatMap((p) => {
      const bl = bankBlokken(p)
      return bl.some((h, i) => i > 0 && h - bl[i - 1] === 1) ? [{ spelers: [p], wat: bankTekst(bl) }] : []
    }),
  )
  if (!vijf) return [keeper, speeltijd, achterElkaar]

  const tussenruimte = check(
    'tussenruimte',
    "Tussen twee bankbeurten speelt iedereen minstens 10'",
    spelers.flatMap((p) => {
      const bl = bankBlokken(p)
      return bl.some((h, i) => i > 0 && h - bl[i - 1] === 2) ? [{ spelers: [p], wat: bankTekst(bl) }] : []
    }),
  )

  // Niet op de bank vlak vóór of ná je keepersbeurt: dan sta je te lang stil.
  const warm = check(
    'warm',
    'Niemand zit op de bank vlak vóór of ná zijn keepersbeurt',
    spelers.flatMap((p) =>
      bankBlokken(p).flatMap((h) => {
        if (sch[h - 1]?.keeper === p) return [{ spelers: [p], wat: `bank ${sch[h].van}', keept tot ${sch[h].van}'` }]
        if (sch[h + 1]?.keeper === p) return [{ spelers: [p], wat: `bank ${sch[h].van}', keept vanaf ${sch[h].tot}'` }]
        return []
      }),
    ),
  )

  return [keeper, speeltijd, achterElkaar, tussenruimte, warm]
}
