'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, ecrireJeton, lireJeton, quandSessionExpiree } from './api'
import type { Role, Utilisateur } from './types'

interface ContexteAuth {
  user: Utilisateur | null
  chargement: boolean
  connecter: (login: string, password: string) => Promise<void>
  deconnecter: () => Promise<void>
  /** Vrai si l'utilisateur a l'un des rôles donnés */
  a: (...roles: Role[]) => boolean
}

const Ctx = createContext<ContexteAuth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Utilisateur | null>(null)
  const [chargement, setChargement] = useState(true)

  useEffect(() => {
    quandSessionExpiree(() => setUser(null))
    if (!lireJeton()) {
      setChargement(false)
      return
    }
    api
      .get<Utilisateur>('/auth/me')
      .then(setUser)
      .catch(() => ecrireJeton(null))
      .finally(() => setChargement(false))
  }, [])

  const connecter = useCallback(async (login: string, password: string) => {
    const r = await api.post<{ token: string; user: Utilisateur }>('/auth/login', { login, password })
    ecrireJeton(r.token)
    setUser(r.user)
  }, [])

  const deconnecter = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      /* déjà déconnecté côté serveur */
    }
    ecrireJeton(null)
    setUser(null)
  }, [])

  const a = useCallback((...roles: Role[]) => Boolean(user && roles.includes(user.role)), [user])

  return <Ctx.Provider value={{ user, chargement, connecter, deconnecter, a }}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth doit être utilisé dans <AuthProvider>')
  return c
}
