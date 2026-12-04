'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export interface Colonne<T> {
  cle: string
  titre: string
  largeur?: number
  align?: 'gauche' | 'droite' | 'centre'
  /** Valeur affichée */
  rendu?: (ligne: T) => ReactNode
  /** Valeur utilisée pour le tri (par défaut : ligne[cle]) */
  valeur?: (ligne: T) => string | number | null | undefined
  /** Total affiché en pied de colonne */
  total?: (lignes: T[]) => ReactNode
}

/**
 * Liste façon Sage : en-têtes cliquables pour trier, sélection d'une ligne
 * à la souris ou aux flèches, double-clic ou Entrée pour ouvrir.
 */
export function Grille<T extends { id: number | string }>({
  colonnes,
  lignes,
  selection,
  surSelection,
  surOuverture,
  classeLigne,
  vide = 'Aucun élément',
  chargement = false,
}: {
  colonnes: Colonne<T>[]
  lignes: T[]
  selection?: T['id'] | null
  surSelection?: (ligne: T | null) => void
  surOuverture?: (ligne: T) => void
  classeLigne?: (ligne: T) => string | undefined
  vide?: string
  chargement?: boolean
}) {
  const [tri, setTri] = useState<{ cle: string; sens: 1 | -1 } | null>(null)
  const corps = useRef<HTMLTableSectionElement>(null)

  const triees = useMemo(() => {
    if (!tri) return lignes
    const col = colonnes.find((c) => c.cle === tri.cle)
    if (!col) return lignes
    const v = col.valeur ?? ((l: T) => (l as Record<string, unknown>)[col.cle] as string | number)
    return [...lignes].sort((a, b) => {
      const x = v(a) ?? ''
      const y = v(b) ?? ''
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * tri.sens
      return String(x).localeCompare(String(y), 'fr', { numeric: true }) * tri.sens
    })
  }, [lignes, tri, colonnes])

  const index = triees.findIndex((l) => l.id === selection)

  useEffect(() => {
    if (index < 0 || !corps.current) return
    const tr = corps.current.children[index] as HTMLElement | undefined
    tr?.scrollIntoView({ block: 'nearest' })
  }, [index])

  function clavier(e: React.KeyboardEvent) {
    if (!triees.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = e.key === 'ArrowDown' ? Math.min(index + 1, triees.length - 1) : Math.max(index - 1, 0)
      surSelection?.(triees[n] ?? null)
    } else if (e.key === 'Home') {
      surSelection?.(triees[0])
    } else if (e.key === 'End') {
      surSelection?.(triees[triees.length - 1])
    } else if (e.key === 'Enter' && index >= 0) {
      e.preventDefault()
      surOuverture?.(triees[index])
    }
  }

  const aDesTotaux = colonnes.some((c) => c.total)
  const classeAlign = (c: Colonne<T>) => (c.align === 'droite' ? 'num' : c.align === 'centre' ? 'centre' : undefined)

  return (
    <div className="grille" tabIndex={0} onKeyDown={clavier} role="grid" aria-rowcount={triees.length}>
      <table>
        <colgroup>
          {colonnes.map((c) => (
            <col key={c.cle} style={c.largeur ? { width: c.largeur } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {colonnes.map((c) => (
              <th
                key={c.cle}
                className={classeAlign(c)}
                onClick={() =>
                  setTri((t) => (t?.cle === c.cle ? (t.sens === 1 ? { cle: c.cle, sens: -1 } : null) : { cle: c.cle, sens: 1 }))
                }
                aria-sort={tri?.cle === c.cle ? (tri.sens === 1 ? 'ascending' : 'descending') : undefined}
              >
                {c.titre}
                {tri?.cle === c.cle ? <span className="tri">{tri.sens === 1 ? '▲' : '▼'}</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody ref={corps}>
          {triees.length === 0 ? (
            <tr>
              <td className="vide" colSpan={colonnes.length}>
                {chargement ? 'Chargement…' : vide}
              </td>
            </tr>
          ) : (
            triees.map((l) => {
              const sel = l.id === selection
              return (
                <tr
                  key={l.id}
                  className={[sel ? 'selection' : '', classeLigne?.(l) ?? ''].join(' ').trim() || undefined}
                  onClick={() => surSelection?.(l)}
                  onDoubleClick={() => surOuverture?.(l)}
                  aria-selected={sel}
                >
                  {colonnes.map((c) => (
                    <td key={c.cle} className={classeAlign(c)}>
                      {c.rendu ? c.rendu(l) : String((l as Record<string, unknown>)[c.cle] ?? '')}
                    </td>
                  ))}
                </tr>
              )
            })
          )}
        </tbody>
        {aDesTotaux && triees.length > 0 ? (
          <tfoot>
            <tr>
              {colonnes.map((c, i) => (
                <td key={c.cle} className={classeAlign(c)}>
                  {c.total ? c.total(triees) : i === 0 ? `${triees.length} ligne${triees.length > 1 ? 's' : ''}` : ''}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  )
}
