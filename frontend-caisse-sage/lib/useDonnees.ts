'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'

/**
 * Charge une ressource de l'API et la recharge quand le chemin change.
 * `chemin = null` : ne charge rien (en attente d'un filtre, par exemple).
 */
export function useDonnees<T>(chemin: string | null) {
  const [donnees, setDonnees] = useState<T | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [chargement, setChargement] = useState(false)
  const dernier = useRef(0)

  const recharger = useCallback(async () => {
    if (!chemin) return
    const n = ++dernier.current
    setChargement(true)
    try {
      const d = await api.get<T>(chemin)
      if (n === dernier.current) {
        setDonnees(d)
        setErreur(null)
      }
    } catch (e) {
      if (n === dernier.current) setErreur((e as Error).message)
    } finally {
      if (n === dernier.current) setChargement(false)
    }
  }, [chemin])

  useEffect(() => {
    recharger()
  }, [recharger])

  return { donnees, erreur, chargement, recharger }
}
