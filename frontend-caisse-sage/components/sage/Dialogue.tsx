'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Icone } from './Icone'

/** Boîte de dialogue modale (Échap ferme, Entrée valide si `surValider` est donné) */
export function Dialogue({
  titre,
  children,
  pied,
  surFermer,
  surValider,
  largeur = 520,
}: {
  titre: string
  children: ReactNode
  pied?: ReactNode
  surFermer: () => void
  surValider?: () => void
  largeur?: number
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const premier = ref.current?.querySelector<HTMLElement>(
      'input:not([readonly]):not([disabled]):not([type=hidden]), select:not([disabled]), textarea, button.defaut'
    )
    premier?.focus()
  }, [])

  function clavier(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      surFermer()
    } else if (e.key === 'Enter' && surValider && !(e.target instanceof HTMLTextAreaElement)) {
      const t = e.target as HTMLElement
      if (t.tagName === 'BUTTON') return
      e.preventDefault()
      surValider()
    }
  }

  return (
    <div className="voile">
      <div className="dialogue" role="dialog" aria-modal="true" aria-label={titre} ref={ref} onKeyDown={clavier} style={{ width: largeur }}>
        <div className="titre">
          <span>{titre}</span>
          <button type="button" className="x" onClick={surFermer} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="corps">{children}</div>
        {pied ? <div className="pied">{pied}</div> : null}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Messages (équivalents des boîtes de message Sage)                   */
/* ------------------------------------------------------------------ */

type TypeMessage = 'info' | 'attention' | 'erreur' | 'question'

interface DemandeMessage {
  type: TypeMessage
  titre: string
  texte: ReactNode
  boutons: { libelle: string; valeur: boolean; defaut?: boolean }[]
  resoudre: (v: boolean) => void
}

interface ContexteMessages {
  informer: (texte: ReactNode, titre?: string) => Promise<void>
  erreur: (texte: ReactNode, titre?: string) => Promise<void>
  confirmer: (texte: ReactNode, titre?: string) => Promise<boolean>
}

const Ctx = createContext<ContexteMessages | null>(null)

export function MessagesProvider({ children }: { children: ReactNode }) {
  const [demande, setDemande] = useState<DemandeMessage | null>(null)

  const ouvrir = useCallback(
    (type: TypeMessage, titre: string, texte: ReactNode, boutons: DemandeMessage['boutons']) =>
      new Promise<boolean>((resoudre) => setDemande({ type, titre, texte, boutons, resoudre })),
    []
  )

  const valeur: ContexteMessages = {
    informer: async (texte, titre = 'Information') => {
      await ouvrir('info', titre, texte, [{ libelle: 'OK', valeur: true, defaut: true }])
    },
    erreur: async (texte, titre = 'Erreur') => {
      await ouvrir('erreur', titre, texte, [{ libelle: 'OK', valeur: true, defaut: true }])
    },
    confirmer: (texte, titre = 'Confirmation') =>
      ouvrir('question', titre, texte, [
        { libelle: 'Oui', valeur: true, defaut: true },
        { libelle: 'Non', valeur: false },
      ]),
  }

  function fermer(v: boolean) {
    demande?.resoudre(v)
    setDemande(null)
  }

  return (
    <Ctx.Provider value={valeur}>
      {children}
      {demande ? (
        <Dialogue
          titre={demande.titre}
          largeur={430}
          surFermer={() => fermer(false)}
          pied={demande.boutons.map((b) => (
            <button key={b.libelle} type="button" className={`btn${b.defaut ? ' defaut' : ''}`} onClick={() => fermer(b.valeur)}>
              {b.libelle}
            </button>
          ))}
        >
          <div className="message">
            <Icone nom={demande.type} />
            <div>{demande.texte}</div>
          </div>
        </Dialogue>
      ) : null}
    </Ctx.Provider>
  )
}

export function useMessages() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useMessages doit être utilisé dans <MessagesProvider>')
  return c
}
