'use client'

import { useState } from 'react'
import { api, qs } from '@/lib/api'
import { montant } from '@/lib/format'
import type { AxeRecap, Recapitulatif } from '@/lib/types'
import { Bandeau, Fenetre } from '@/components/sage/Fenetre'
import { Grille } from '@/components/sage/Grille'
import { Icone } from '@/components/sage/Icone'
import { useMessages } from '@/components/sage/Dialogue'
import { CriteresPeriode, usePeriode } from '@/components/etats/CriteresPeriode'

const AXES: Record<AxeRecap, string> = {
  nature: 'Nature',
  mode: 'Mode de règlement',
  jour: 'Jour',
  caissier: 'Caissier',
  compte: 'Tiers / compte',
}

type Ligne = Recapitulatif['lignes'][number] & { id: string }

/** Récapitulatifs par nature, mode de règlement, jour, caissier ou compte */
export default function Recapitulatifs() {
  const messages = useMessages()
  const [p, modifier] = usePeriode()
  const [axe, setAxe] = useState<AxeRecap>('nature')
  const [recap, setRecap] = useState<Recapitulatif | null>(null)
  const [chargement, setChargement] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const filtres = (a: AxeRecap, format?: string) => qs({ caisseId: p.caisseId, du: p.du, au: p.au, axe: a, format })

  async function apercu(a = axe) {
    setChargement(true)
    setErreur(null)
    try {
      setRecap(await api.get<Recapitulatif>(`/rapports/recapitulatif${filtres(a)}`))
    } catch (e) {
      setErreur((e as Error).message)
    } finally {
      setChargement(false)
    }
  }

  async function exporter(format: 'pdf' | 'xlsx') {
    try {
      await api.telecharger(`/rapports/recapitulatif${filtres(axe, format)}`, `recapitulatif.${format}`)
    } catch (e) {
      messages.erreur((e as Error).message)
    }
  }

  const lignes: Ligne[] = (recap?.lignes ?? []).map((l) => ({ ...l, id: l.cle }))

  return (
    <Fenetre
      titre="Récapitulatifs"
      icone="imprimer"
      pied={
        <>
          <button type="button" className="btn defaut" onClick={() => apercu()} disabled={chargement}>
            <Icone nom="rechercher" /> {chargement ? 'Calcul…' : 'Aperçu'}
          </button>
          <div className="droite">
            <button type="button" className="btn" onClick={() => exporter('pdf')}>
              <Icone nom="imprimer" /> Imprimer (PDF)
            </button>
            <button type="button" className="btn" onClick={() => exporter('xlsx')}>
              <Icone nom="enregistrer" /> Exporter (Excel)
            </button>
          </div>
        </>
      }
    >
      <CriteresPeriode
        p={p}
        modifier={modifier}
        enfants={
          <label className="ligne-champ">
            Regrouper par
            <select
              value={axe}
              onChange={(e) => {
                const a = e.target.value as AxeRecap
                setAxe(a)
                if (recap) apercu(a)
              }}
            >
              {Object.entries(AXES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        }
      />
      {erreur ? <Bandeau type="erreur">{erreur}</Bandeau> : null}
      <Grille<Ligne>
        colonnes={[
          { cle: 'libelle', titre: AXES[axe], total: () => 'Total' },
          { cle: 'nombre', titre: 'Nombre', largeur: 80, align: 'droite', total: () => recap?.total.nombre },
          { cle: 'entrees', titre: 'Entrées', largeur: 120, align: 'droite', rendu: (l) => montant(l.entrees), total: () => montant(recap?.total.entrees) },
          { cle: 'sorties', titre: 'Sorties', largeur: 120, align: 'droite', rendu: (l) => montant(l.sorties), total: () => montant(recap?.total.sorties) },
          {
            cle: 'net',
            titre: 'Net',
            largeur: 120,
            align: 'droite',
            rendu: (l) => <span className={l.net < 0 ? 'negatif' : undefined}>{montant(l.net)}</span>,
            total: () => <b>{montant(recap?.total.net)}</b>,
          },
        ]}
        lignes={lignes}
        chargement={chargement}
        vide={recap ? 'Aucune opération sur cette période' : 'Choisissez la période puis cliquez sur Aperçu.'}
      />
    </Fenetre>
  )
}
