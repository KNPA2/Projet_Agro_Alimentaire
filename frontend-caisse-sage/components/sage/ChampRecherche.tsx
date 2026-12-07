'use client'

import { useEffect, useRef, useState } from 'react'

export interface Option {
  id: number | string
  code: string
  libelle: string
}

/**
 * Zone de saisie avec liste de recherche (équivalent de la touche F4 de Sage) :
 * on tape le début du code ou une partie de l'intitulé, la liste se filtre,
 * Entrée ou clic choisit.
 */
const affiche = (o: Option) => (o.libelle ? `${o.code} — ${o.libelle}` : o.code)

export function ChampRecherche({
  id,
  valeur,
  surChoix,
  chercher,
  placeholder,
  desactive,
  invalide,
}: {
  id?: string
  valeur: Option | null
  surChoix: (o: Option | null) => void
  chercher: (texte: string) => Promise<Option[]>
  placeholder?: string
  desactive?: boolean
  invalide?: boolean
}) {
  const [texte, setTexte] = useState(valeur ? affiche(valeur) : '')
  const [options, setOptions] = useState<Option[]>([])
  const [ouvert, setOuvert] = useState(false)
  const [actif, setActif] = useState(0)
  const minuteur = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const boite = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setTexte(valeur ? affiche(valeur) : '')
  }, [valeur])

  useEffect(() => {
    const clic = (e: MouseEvent) => {
      if (!boite.current?.contains(e.target as Node)) setOuvert(false)
    }
    document.addEventListener('mousedown', clic)
    return () => document.removeEventListener('mousedown', clic)
  }, [])

  function lancer(t: string) {
    clearTimeout(minuteur.current)
    minuteur.current = setTimeout(async () => {
      try {
        const r = await chercher(t)
        setOptions(r)
        setActif(0)
        setOuvert(true)
      } catch {
        setOptions([])
      }
    }, 200)
  }

  function choisir(o: Option) {
    surChoix(o)
    setTexte(affiche(o))
    setOuvert(false)
  }

  function clavier(e: React.KeyboardEvent) {
    if (e.key === 'F4' || (e.key === 'ArrowDown' && !ouvert)) {
      e.preventDefault()
      lancer(valeur ? '' : texte)
      return
    }
    if (!ouvert) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActif((a) => Math.min(a + 1, options.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActif((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter' && options[actif]) {
      e.preventDefault()
      e.stopPropagation()
      choisir(options[actif])
    } else if (e.key === 'Escape') {
      e.stopPropagation()
      setOuvert(false)
    }
  }

  return (
    <div className="recherche" ref={boite}>
      <input
        id={id}
        className={invalide ? 'erreur-champ' : undefined}
        value={texte}
        placeholder={placeholder}
        disabled={desactive}
        autoComplete="off"
        role="combobox"
        aria-expanded={ouvert}
        onChange={(e) => {
          setTexte(e.target.value)
          if (valeur) surChoix(null)
          lancer(e.target.value)
        }}
        onFocus={(e) => e.target.select()}
        onKeyDown={clavier}
      />
      <button
        type="button"
        className="liste-bouton"
        tabIndex={-1}
        disabled={desactive}
        title="Liste (F4)"
        onClick={() => (ouvert ? setOuvert(false) : lancer(''))}
      >
        ▾
      </button>
      {ouvert ? (
        <ul className="liste-recherche" role="listbox">
          {options.length === 0 ? <li className="vide">Aucun résultat</li> : null}
          {options.map((o, i) => (
            <li
              key={o.id}
              role="option"
              aria-selected={i === actif}
              className={i === actif ? 'actif' : undefined}
              onMouseDown={(e) => {
                e.preventDefault()
                choisir(o)
              }}
              onMouseEnter={() => setActif(i)}
            >
              <span className="code">{o.code}</span>
              <span>{o.libelle}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
