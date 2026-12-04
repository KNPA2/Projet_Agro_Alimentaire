'use client'

import { useEffect, useState } from 'react'
import { qs } from '@/lib/api'
import { useDonnees } from '@/lib/useDonnees'
import type { Page } from '@/lib/types'
import { Bandeau, Fenetre } from '@/components/sage/Fenetre'
import { Grille, type Colonne } from '@/components/sage/Grille'
import { useActualisation } from '@/components/sage/Coque'

/** Liste en lecture d'un référentiel copié de Sage (clients, fournisseurs, plan comptable) */
export function EcranReferentiel<T extends { id: number; actif: boolean }>({
  titre,
  icone,
  chemin,
  filtres = {},
  colonnes,
}: {
  titre: string
  icone: string
  chemin: string
  filtres?: Record<string, string>
  colonnes: Colonne<T>[]
}) {
  const [texte, setTexte] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [inactifs, setInactifs] = useState(false)
  const [selection, setSelection] = useState<T | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(texte)
      setPage(1)
    }, 250)
    return () => clearTimeout(t)
  }, [texte])

  const liste = useDonnees<Page<T>>(`${chemin}${qs({ ...filtres, q, page, actifs: inactifs ? undefined : 1 })}`)
  useActualisation(liste.recharger)
  const meta = liste.donnees?.meta

  return (
    <Fenetre
      titre={titre}
      icone={icone}
      complement={meta ? `${meta.total} élément(s)` : undefined}
      pied={
        <>
          <button type="button" className="btn" disabled={!meta || page <= 1} onClick={() => setPage((p) => p - 1)}>
            ◄ Précédent
          </button>
          <span>{meta ? `Page ${meta.currentPage} / ${Math.max(meta.lastPage, 1)}` : ''}</span>
          <button type="button" className="btn" disabled={!meta || page >= meta.lastPage} onClick={() => setPage((p) => p + 1)}>
            Suivant ►
          </button>
          <div className="droite">
            <span className="aide">Données copiées de Sage — modification dans Sage uniquement</span>
          </div>
        </>
      }
    >
      <div className="entete-saisie">
        <label className="ligne-champ">
          Rechercher
          <input value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Code ou intitulé" style={{ width: 260 }} />
        </label>
        <label className="ligne-champ">
          <input type="checkbox" checked={inactifs} onChange={(e) => setInactifs(e.target.checked)} />
          Afficher les éléments mis en sommeil
        </label>
      </div>
      {liste.erreur ? <Bandeau type="erreur">{liste.erreur}</Bandeau> : null}
      <Grille
        colonnes={colonnes}
        lignes={liste.donnees?.data ?? []}
        chargement={liste.chargement}
        selection={selection?.id ?? null}
        surSelection={setSelection}
        classeLigne={(l) => (l.actif ? undefined : 'annulee')}
      />
    </Fenetre>
  )
}
