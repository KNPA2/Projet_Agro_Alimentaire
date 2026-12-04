import type { ReactNode } from 'react'
import { Icone } from './Icone'

/** Fenêtre fille, comme les fenêtres de liste et de saisie de Sage */
export function Fenetre({
  titre,
  icone = 'piece',
  complement,
  children,
  pied,
}: {
  titre: string
  icone?: string
  complement?: ReactNode
  children: ReactNode
  pied?: ReactNode
}) {
  return (
    <section className="fenetre" aria-label={titre}>
      <div className="titre">
        <Icone nom={icone} />
        <span>{titre}</span>
        {complement ? <span className="complement">{complement}</span> : null}
      </div>
      <div className="corps">{children}</div>
      {pied ? <div className="pied">{pied}</div> : null}
    </section>
  )
}

export function Bandeau({ type = 'info', children }: { type?: 'info' | 'erreur' | 'ok'; children: ReactNode }) {
  const icone = type === 'erreur' ? 'erreur' : type === 'ok' ? 'valider' : 'info'
  return (
    <div className={`bandeau ${type}`} role={type === 'erreur' ? 'alert' : 'status'}>
      <Icone nom={icone} />
      <div>{children}</div>
    </div>
  )
}

export function Statut({ code, libelle }: { code: string; libelle: string }) {
  return <span className={`statut ${code}`}>{libelle}</span>
}
