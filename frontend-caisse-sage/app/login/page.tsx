'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '@/lib/auth'
import { Icone } from '@/components/sage/Icone'

const SOCIETE = process.env.NEXT_PUBLIC_SOCIETE ?? 'SOCIÉTÉ'

/** Fenêtre de connexion, sur le modèle de l'ouverture d'une société dans Sage */
export default function Connexion() {
  const { user, connecter } = useAuth()
  const router = useRouter()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    if (user) router.replace('/bureau')
  }, [user, router])

  async function valider(e: FormEvent) {
    e.preventDefault()
    setErreur(null)
    setEnvoi(true)
    try {
      await connecter(login.trim(), password)
      router.replace('/bureau')
    } catch (err) {
      setErreur((err as Error).message)
      setPassword('')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="connexion">
      <form className="dialogue" onSubmit={valider} aria-label="Connexion">
        <div className="titre">
          <span>Connexion — {SOCIETE}</span>
        </div>
        <div className="bandeau-gauche">
          <div className="illustration">
            <Icone nom="caisse" />
            <span className="nom-produit">Caisse connectée</span>
          </div>
          <div className="corps">
            <p style={{ marginTop: 0 }}>Saisissez votre identifiant et votre mot de passe.</p>
            <div className="formulaire" style={{ gridTemplateColumns: '110px 1fr' }}>
              <label htmlFor="login">Utilisateur</label>
              <input id="login" autoFocus autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} />
              <label htmlFor="password">Mot de passe</label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {erreur ? (
              <p className="negatif" role="alert" style={{ marginBottom: 0 }}>
                {erreur}
              </p>
            ) : null}
          </div>
        </div>
        <div className="pied">
          <button type="submit" className="btn defaut" disabled={envoi || !login || !password}>
            {envoi ? 'Connexion…' : 'OK'}
          </button>
          <button type="button" className="btn" onClick={() => { setLogin(''); setPassword(''); setErreur(null) }}>
            Annuler
          </button>
        </div>
      </form>
    </div>
  )
}
