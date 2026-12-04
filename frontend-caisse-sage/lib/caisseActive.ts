'use client'

import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { useAuth } from './auth'
import type { Caisse, EtatCaisse } from './types'

const CLE = 'caisse.active'

/**
 * Caisse sur laquelle on travaille.
 * Un caissier a toujours sa caisse ; un responsable ou un administrateur choisit.
 */
export function useCaisseActive() {
  const { user } = useAuth()
  const [caisses, setCaisses] = useState<Caisse[]>([])
  const [caisseId, setCaisseIdBrut] = useState<number | null>(null)
  const [etat, setEtat] = useState<EtatCaisse | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<Caisse[]>('/caisses')
      .then((liste) => {
        const actives = liste.filter((c) => c.actif)
        setCaisses(actives)
        let choisie: number | null = user?.caisseId ?? null
        if (!choisie) {
          const memo = Number(typeof window !== 'undefined' ? window.localStorage.getItem(CLE) : null)
          choisie = actives.some((c) => c.id === memo) ? memo : (actives[0]?.id ?? null)
        }
        setCaisseIdBrut(choisie)
      })
      .catch((e) => setErreur((e as Error).message))
  }, [user?.caisseId])

  const recharger = useCallback(async () => {
    if (!caisseId) return
    try {
      setEtat(await api.get<EtatCaisse>(`/caisses/${caisseId}/journee`))
      setErreur(null)
    } catch (e) {
      setErreur((e as Error).message)
    }
  }, [caisseId])

  useEffect(() => {
    setEtat(null)
    recharger()
  }, [recharger])

  const setCaisseId = (id: number) => {
    setCaisseIdBrut(id)
    try {
      window.localStorage.setItem(CLE, String(id))
    } catch {
      /* rien */
    }
  }

  return {
    caisses,
    caisseId,
    setCaisseId,
    etat,
    erreur,
    recharger,
    choixPossible: user?.role !== 'caissier' && caisses.length > 1,
  }
}
