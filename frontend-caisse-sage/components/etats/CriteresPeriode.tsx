'use client'

import { useState, type ReactNode } from 'react'
import { useAuth } from '@/lib/auth'
import { useDonnees } from '@/lib/useDonnees'
import { aujourdhuiIso } from '@/lib/format'
import type { Caisse } from '@/lib/types'

export interface Periode {
  caisseId: number | ''
  du: string
  au: string
}

/** Critères communs des états : caisse, période (comme la fenêtre « Sélection » des états Sage) */
export function usePeriode(): [Periode, (p: Partial<Periode>) => void] {
  const { user } = useAuth()
  const j = aujourdhuiIso()
  const [p, setP] = useState<Periode>({ caisseId: user?.role === 'caissier' ? (user.caisseId ?? '') : '', du: j, au: j })
  return [p, (x) => setP((v) => ({ ...v, ...x }))]
}

export function CriteresPeriode({
  p,
  modifier,
  enfants,
  boutons,
}: {
  p: Periode
  modifier: (p: Partial<Periode>) => void
  enfants?: ReactNode
  boutons?: ReactNode
}) {
  const { user } = useAuth()
  const { donnees: caisses } = useDonnees<Caisse[]>('/caisses')
  const caissier = user?.role === 'caissier'

  return (
    <div className="entete-saisie">
      <label className="ligne-champ">
        Caisse
        <select value={p.caisseId} disabled={caissier} onChange={(e) => modifier({ caisseId: e.target.value ? Number(e.target.value) : '' })}>
          {!caissier ? <option value="">Toutes</option> : null}
          {(caisses ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.sageCaNo} — {c.intitule}
            </option>
          ))}
        </select>
      </label>
      <label className="ligne-champ">
        Du
        <input type="date" value={p.du} onChange={(e) => modifier({ du: e.target.value, au: e.target.value > p.au ? e.target.value : p.au })} />
      </label>
      <label className="ligne-champ">
        Au
        <input type="date" value={p.au} min={p.du} onChange={(e) => modifier({ au: e.target.value })} />
      </label>
      {enfants}
      {boutons ? <div className="boutons-etat">{boutons}</div> : null}
    </div>
  )
}
