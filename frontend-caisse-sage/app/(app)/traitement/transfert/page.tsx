'use client'

import { useState } from 'react'
import { api, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useDonnees } from '@/lib/useDonnees'
import { NATURES, date, dateHeure, montant } from '@/lib/format'
import type { EtatSage, Operation, Transfert } from '@/lib/types'
import { Bandeau, Fenetre, Statut } from '@/components/sage/Fenetre'
import { Grille } from '@/components/sage/Grille'
import { Icone } from '@/components/sage/Icone'
import { useMessages } from '@/components/sage/Dialogue'
import { useActualisation } from '@/components/sage/Coque'
import { CriteresPeriode, usePeriode } from '@/components/etats/CriteresPeriode'

const RESULTATS = { ecrite: 'Écrite', rattachee: 'Déjà dans Sage', erreur: 'Erreur' } as const
const STATUTS_LOT = { en_cours: 'En cours', termine: 'Terminé', erreurs: 'Avec erreurs', echec: 'Échec' } as const

/**
 * Transfert vers Sage : écrit dans F_CREGLEMENT les opérations des journées
 * validées. La comptabilisation reste faite dans Sage (Mise à jour comptable).
 */
export default function TransfertSage() {
  const { a } = useAuth()
  const messages = useMessages()
  const [p, modifier] = usePeriode()
  const [lot, setLot] = useState<Transfert | null>(null)
  const [enCours, setEnCours] = useState(false)
  const peutTransferer = a('comptable', 'admin')

  const etat = useDonnees<EtatSage>(`/sage/etat${qs({ caisseId: p.caisseId })}`)
  const prets = useDonnees<Operation[]>(`/sage/a-transferer${qs({ caisseId: p.caisseId, du: p.du, au: p.au })}`)
  const lots = useDonnees<Transfert[]>('/sage/transferts')
  useActualisation(() => {
    etat.recharger()
    prets.recharger()
    lots.recharger()
  })

  const ops = prets.donnees ?? []
  const total = ops.reduce((s, o) => s + (o.annuleId ? -o.montant : o.montant), 0)

  async function transferer() {
    const ok = await messages.confirmer(
      <>
        Écrire <b>{ops.length}</b> opération(s) pour <b>{montant(total)}</b> dans la base Sage ?
        <br />
        Les lignes arrivent dans les règlements de la caisse. La clôture et la mise à jour comptable se font ensuite dans Sage.
      </>,
      'Transfert vers Sage'
    )
    if (!ok) return
    setEnCours(true)
    try {
      setLot(await api.post<Transfert>('/sage/transferts', { caisseId: p.caisseId || undefined, du: p.du, au: p.au }))
    } catch (e) {
      messages.erreur((e as Error).message)
    } finally {
      setEnCours(false)
      etat.recharger()
      prets.recharger()
      lots.recharger()
    }
  }

  return (
    <Fenetre
      titre="Transfert vers Sage"
      icone="synchro"
      complement={`${ops.length} opération(s) prête(s)`}
      pied={
        <>
          <span>
            Total à transférer : <b>{montant(total)}</b>
          </span>
          <div className="droite">
            {peutTransferer ? (
              <button
                type="button"
                className="btn defaut"
                disabled={enCours || !ops.length || !etat.donnees?.ecritureActive}
                onClick={transferer}
              >
                <Icone nom="synchro" /> {enCours ? 'Transfert…' : 'Transférer vers Sage'}
              </button>
            ) : null}
          </div>
        </>
      }
    >
      {etat.donnees && !etat.donnees.ecritureActive ? (
        <Bandeau type="erreur">
          L&apos;écriture dans Sage est désactivée. Elle s&apos;active après la revue des captures, sur la copie de la base
          (SAGE_ECRITURE_ACTIVE=true). La liste ci-dessous montre ce qui partirait.
        </Bandeau>
      ) : (
        <Bandeau>
          Seules les opérations des journées <b>validées</b> partent. Chaque ligne porte la référence CS&lt;caisse&gt;-&lt;n°&gt; :
          relancer un transfert ne crée jamais de doublon. Les lignes arrivent non validées ; la clôture de caisse Sage les valide et les scelle.
        </Bandeau>
      )}
      {lot ? (
        <Bandeau type={lot.nbErreurs ? 'erreur' : 'ok'}>
          Lot n°{lot.id} : {lot.nbEcrites} écrite(s), {lot.nbRattachees} déjà présente(s), {lot.nbErreurs} erreur(s).
          {lot.message ? ` ${lot.message}` : ''}
        </Bandeau>
      ) : null}
      <CriteresPeriode p={p} modifier={modifier} />
      {prets.erreur ? <Bandeau type="erreur">{prets.erreur}</Bandeau> : null}

      <Grille<Operation>
        colonnes={[
          { cle: 'numero', titre: 'N°', largeur: 55, align: 'droite' },
          { cle: 'date', titre: 'Date', largeur: 85, rendu: (o) => date(o.date) },
          { cle: 'nature', titre: 'Nature', largeur: 150, rendu: (o) => (o.annuleId ? 'Annulation ' : '') + NATURES[o.nature] },
          { cle: 'libelle', titre: 'Libellé' },
          { cle: 'tiers', titre: 'Tiers / compte', largeur: 170, rendu: (o) => (o.tiers ? `${o.tiers.sageCtNum} - ${o.tiers.intitule}` : (o.compte ?? '')) },
          { cle: 'mode', titre: 'Mode', largeur: 100, rendu: (o) => o.modeReglement?.intitule ?? '' },
          {
            cle: 'montant',
            titre: 'Montant',
            largeur: 100,
            align: 'droite',
            valeur: (o) => (o.annuleId ? -o.montant : o.montant),
            rendu: (o) => montant(o.annuleId ? -o.montant : o.montant),
            total: () => montant(total),
          },
          {
            cle: 'erreur',
            titre: 'Dernière erreur',
            largeur: 220,
            rendu: (o) => (o.transfertErreur ? <span className="negatif" title={o.transfertErreur}>{o.transfertErreur}</span> : ''),
          },
        ]}
        lignes={ops}
        chargement={prets.chargement}
        vide="Aucune opération validée en attente de transfert"
      />

      <fieldset className="cadre" style={{ maxHeight: 210, display: 'flex', flexDirection: 'column' }}>
        <legend>Historique des transferts</legend>
        <Grille<Transfert>
          colonnes={[
            { cle: 'id', titre: 'Lot', largeur: 50, align: 'droite' },
            { cle: 'debut', titre: 'Début', largeur: 130, rendu: (t) => dateHeure(t.debut) },
            {
              cle: 'statut',
              titre: 'Résultat',
              largeur: 110,
              rendu: (t) => (
                <Statut
                  code={t.statut === 'termine' ? 'validee' : t.statut === 'en_cours' ? 'cloturee' : 'brouillon'}
                  libelle={STATUTS_LOT[t.statut]}
                />
              ),
            },
            { cle: 'nbEcrites', titre: 'Écrites', largeur: 70, align: 'droite' },
            { cle: 'nbRattachees', titre: 'Déjà dans Sage', largeur: 100, align: 'droite' },
            { cle: 'nbErreurs', titre: 'Erreurs', largeur: 70, align: 'droite' },
            {
              cle: 'detail',
              titre: 'Détail',
              rendu: (t) =>
                t.message ??
                (t.detail ?? [])
                  .slice(0, 6)
                  .map((d) => `n°${d.numero} ${RESULTATS[d.resultat]}${d.piece ? ` (pièce ${d.piece})` : ''}${d.message ? ` : ${d.message}` : ''}`)
                  .join(' · '),
            },
          ]}
          lignes={lots.donnees ?? []}
          chargement={lots.chargement}
          vide="Aucun transfert"
        />
      </fieldset>
    </Fenetre>
  )
}
