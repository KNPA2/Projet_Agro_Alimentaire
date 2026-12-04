'use client'

import { useState } from 'react'
import { api } from '@/lib/api'
import { useDonnees } from '@/lib/useDonnees'
import { date, dateHeure, montant } from '@/lib/format'
import type { EtatRapprochement, LigneRapprochement, Rapprochement } from '@/lib/types'
import { Bandeau, Fenetre } from '@/components/sage/Fenetre'
import { Grille } from '@/components/sage/Grille'
import { Icone } from '@/components/sage/Icone'
import { useMessages } from '@/components/sage/Dialogue'
import { useActualisation } from '@/components/sage/Coque'
import { CriteresPeriode, usePeriode } from '@/components/etats/CriteresPeriode'

const ETATS: Record<EtatRapprochement, [string, 'ok' | 'ko' | 'neutre']> = {
  ok: ['Comptabilisée', 'ok'],
  non_comptabilisee: ['Dans Sage, pas encore comptabilisée', 'neutre'],
  absente_sage: ['Absente de Sage', 'ko'],
  montant_sage_different: ['Montant Sage différent', 'ko'],
  ecriture_absente: ['Écriture comptable introuvable', 'ko'],
  montant_compta_different: ['Montant comptable différent', 'ko'],
  orpheline_sage: ['Ligne Sage sans opération', 'ko'],
}

type Ligne = LigneRapprochement & { id: string }

/** Rapprochement application ↔ règlements Sage (F_CREGLEMENT) ↔ comptabilité (F_ECRITUREC) */
export default function RapprochementSage() {
  const messages = useMessages()
  const [p, modifier] = usePeriode()
  const [courant, setCourant] = useState<Rapprochement | null>(null)
  const [enCours, setEnCours] = useState(false)
  const historique = useDonnees<Rapprochement[]>('/sage/rapprochements')
  useActualisation(historique.recharger)

  async function lancer() {
    setEnCours(true)
    try {
      setCourant(await api.post<Rapprochement>('/sage/rapprochements', { caisseId: p.caisseId || undefined, du: p.du, au: p.au }))
      historique.recharger()
    } catch (e) {
      messages.erreur((e as Error).message)
    } finally {
      setEnCours(false)
    }
  }

  async function ouvrir(r: Rapprochement | null) {
    if (!r) return
    try {
      setCourant(await api.get<Rapprochement>(`/sage/rapprochements/${r.id}`))
    } catch (e) {
      messages.erreur((e as Error).message)
    }
  }

  const lignes: Ligne[] = (courant?.detail?.lignes ?? []).map((l, i) => ({ ...l, id: `${l.operationId ?? 'x'}-${l.cbMarq ?? i}` }))
  const ecart = (a: number, b: number) => (a === b ? <span className="positif">identique</span> : <span className="negatif">écart {montant(b - a)}</span>)

  return (
    <Fenetre
      titre="Rapprochement Sage"
      icone="valider"
      pied={
        <div className="droite">
          <button type="button" className="btn defaut" onClick={lancer} disabled={enCours}>
            <Icone nom="actualiser" /> {enCours ? 'Rapprochement…' : 'Lancer le rapprochement'}
          </button>
        </div>
      }
    >
      <CriteresPeriode p={p} modifier={modifier} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 6, flex: 1, minHeight: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0 }}>
          {courant ? (
            <>
              <Bandeau type={courant.equilibre ? 'ok' : 'erreur'}>
                Rapprochement du {date(courant.du)} au {date(courant.au)} :{' '}
                {courant.equilibre ? 'aucun écart.' : 'des écarts sont à examiner.'} {courant.nbComptabilisees} opération(s)
                passée(s) en « comptabilisée ».
              </Bandeau>
              <div className="totaux">
                <span>
                  Application : <b>{montant(courant.totalApplication)}</b>
                </span>
                <span>
                  Sage (règlements) : <b>{montant(courant.totalSage)}</b> {ecart(courant.totalApplication, courant.totalSage)}
                </span>
                <span>
                  Comptabilité : <b>{montant(courant.totalComptabilite)}</b>
                </span>
              </div>
            </>
          ) : (
            <Bandeau>
              Compare chaque opération transférée à sa ligne dans Sage, puis à son écriture comptable une fois la mise à jour
              comptable faite dans Sage. Les opérations retrouvées en comptabilité passent au statut « comptabilisée ».
            </Bandeau>
          )}
          <Grille<Ligne>
            colonnes={[
              { cle: 'numero', titre: 'N°', largeur: 55, align: 'droite', rendu: (l) => l.numero ?? '' },
              {
                cle: 'etat',
                titre: 'État',
                largeur: 230,
                rendu: (l) => <span className={`etiquette-etat ${ETATS[l.etat][1]}`}>{ETATS[l.etat][0]}</span>,
              },
              { cle: 'montantApp', titre: 'Application', largeur: 105, align: 'droite', rendu: (l) => montant(l.montantApp) },
              { cle: 'montantSage', titre: 'Sage', largeur: 105, align: 'droite', rendu: (l) => montant(l.montantSage) },
              { cle: 'montantCompta', titre: 'Comptabilité', largeur: 105, align: 'droite', rendu: (l) => montant(l.montantCompta) },
              { cle: 'cbMarq', titre: 'cbMarq', largeur: 70, align: 'droite', rendu: (l) => l.cbMarq ?? '' },
              { cle: 'ecNo', titre: 'EC_No', largeur: 70, align: 'droite', rendu: (l) => l.ecNo ?? '' },
            ]}
            lignes={lignes}
            vide={courant ? 'Aucune opération transférée sur cette période' : 'Lancez un rapprochement ou ouvrez-en un dans l’historique.'}
          />
        </div>
        <fieldset className="cadre" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <legend>Historique</legend>
          <Grille<Rapprochement>
            colonnes={[
              { cle: 'createdAt', titre: 'Lancé le', largeur: 120, rendu: (r) => dateHeure(r.createdAt) },
              { cle: 'periode', titre: 'Période', rendu: (r) => (r.du === r.au ? date(r.du) : `${date(r.du)} – ${date(r.au)}`) },
              { cle: 'equilibre', titre: '', largeur: 30, rendu: (r) => (r.equilibre ? <Icone nom="valider" /> : <Icone nom="attention" />) },
            ]}
            lignes={historique.donnees ?? []}
            selection={courant?.id ?? null}
            surSelection={ouvrir}
            vide="Aucun rapprochement"
          />
        </fieldset>
      </div>
    </Fenetre>
  )
}
