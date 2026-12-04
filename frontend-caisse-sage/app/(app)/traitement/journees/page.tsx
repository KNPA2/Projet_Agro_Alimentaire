'use client'

import { useState } from 'react'
import { api, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useDonnees } from '@/lib/useDonnees'
import { NATURES, STATUTS_JOURNEE, STATUTS_OPERATION, date, dateHeure, montant } from '@/lib/format'
import type { Caisse, Journee, Operation, Page, Solde, StatutJournee } from '@/lib/types'
import { Bandeau, Fenetre, Statut } from '@/components/sage/Fenetre'
import { Grille, type Colonne } from '@/components/sage/Grille'
import { Dialogue, useMessages } from '@/components/sage/Dialogue'
import { Icone } from '@/components/sage/Icone'
import { useActualisation } from '@/components/sage/Coque'

/** Contrôle et validation des journées (le responsable valide : la journée est verrouillée) */
export default function Journees() {
  const { a } = useAuth()
  const messages = useMessages()
  const [statut, setStatut] = useState<StatutJournee | ''>('cloturee')
  const [caisseId, setCaisseId] = useState<number | ''>('')
  const [selection, setSelection] = useState<Journee | null>(null)
  const [detail, setDetail] = useState<Journee | null>(null)
  const [reouverture, setReouverture] = useState<Journee | null>(null)

  const { donnees: caisses } = useDonnees<Caisse[]>('/caisses')
  const liste = useDonnees<Page<Journee>>(`/journees${qs({ statut, caisseId })}`)
  useActualisation(liste.recharger)
  const responsable = a('responsable', 'admin')

  async function valider(j: Journee) {
    const ok = await messages.confirmer(
      <>
        Valider la journée du <b>{date(j.date, true)}</b> (caisse {j.caisse?.sageCaNo}) ?
        <br />
        Elle sera verrouillée et ses opérations passeront « validées », prêtes pour le transfert vers Sage.
      </>,
      'Validation de la journée'
    )
    if (!ok) return
    try {
      await api.post(`/journees/${j.id}/validation`)
      await liste.recharger()
      setSelection(null)
    } catch (e) {
      messages.erreur((e as Error).message)
    }
  }

  const colonnes: Colonne<Journee>[] = [
    { cle: 'date', titre: 'Date', largeur: 85, rendu: (j) => date(j.date, true), valeur: (j) => j.date },
    { cle: 'caisse', titre: 'Caisse', rendu: (j) => (j.caisse ? `${j.caisse.sageCaNo} — ${j.caisse.intitule}` : '') },
    { cle: 'statut', titre: 'Statut', largeur: 90, rendu: (j) => <Statut code={j.statut} libelle={STATUTS_JOURNEE[j.statut]} /> },
    { cle: 'fond', titre: 'Fond', largeur: 95, align: 'droite', valeur: (j) => j.fondOuverture, rendu: (j) => montant(j.fondOuverture) },
    { cle: 'theorique', titre: 'Théorique', largeur: 95, align: 'droite', valeur: (j) => j.theoriqueEspeces, rendu: (j) => montant(j.theoriqueEspeces) },
    { cle: 'compte', titre: 'Compté', largeur: 95, align: 'droite', valeur: (j) => j.compteEspeces, rendu: (j) => montant(j.compteEspeces) },
    {
      cle: 'ecart',
      titre: 'Écart',
      largeur: 80,
      align: 'droite',
      valeur: (j) => j.ecart,
      rendu: (j) => (j.ecart ? <span className="negatif">{montant(j.ecart)}</span> : montant(j.ecart)),
    },
    { cle: 'ouvreur', titre: 'Ouverte par', largeur: 100, rendu: (j) => j.ouvreur?.nom ?? '' },
    { cle: 'clotureur', titre: 'Clôturée par', largeur: 100, rendu: (j) => j.clotureur?.nom ?? '' },
    { cle: 'validateur', titre: 'Validée par', largeur: 100, rendu: (j) => j.validateur?.nom ?? '' },
  ]

  const filtre = (s: StatutJournee | '', libelle: string) => (
    <button type="button" className={statut === s ? 'actif' : undefined} onClick={() => setStatut(s)}>
      {libelle}
    </button>
  )

  return (
    <Fenetre
      titre="Contrôle et validation des journées"
      icone="valider"
      complement={liste.donnees ? `${liste.donnees.meta.total} journée(s)` : undefined}
      pied={
        <>
          <button type="button" className="btn" disabled={!selection} onClick={() => selection && setDetail(selection)}>
            <Icone nom="ouvrir" /> Détail
          </button>
          {responsable ? (
            <>
              <button
                type="button"
                className="btn"
                disabled={selection?.statut !== 'cloturee'}
                onClick={() => selection && valider(selection)}
              >
                <Icone nom="valider" /> Valider
              </button>
              <button
                type="button"
                className="btn"
                disabled={selection?.statut !== 'cloturee'}
                onClick={() => selection && setReouverture(selection)}
              >
                <Icone nom="caisse" /> Rouvrir
              </button>
            </>
          ) : null}
          <div className="droite">
            <button type="button" className="btn" onClick={() => window.print()}>
              <Icone nom="imprimer" /> Imprimer
            </button>
          </div>
        </>
      }
    >
      {liste.erreur ? <Bandeau type="erreur">{liste.erreur}</Bandeau> : null}
      <div className="liste-avec-volet">
        <div className="volet">
          <div className="groupe">Statut</div>
          {filtre('cloturee', 'À valider (clôturées)')}
          {filtre('ouverte', 'Ouvertes')}
          {filtre('validee', 'Validées')}
          {filtre('', 'Toutes')}
          {(caisses?.length ?? 0) > 1 ? (
            <>
              <div className="groupe">Caisse</div>
              <button type="button" className={caisseId === '' ? 'actif' : undefined} onClick={() => setCaisseId('')}>
                Toutes
              </button>
              {caisses!.map((c) => (
                <button key={c.id} type="button" className={caisseId === c.id ? 'actif' : undefined} onClick={() => setCaisseId(c.id)}>
                  {c.sageCaNo} — {c.intitule}
                </button>
              ))}
            </>
          ) : null}
        </div>
        <Grille
          colonnes={colonnes}
          lignes={liste.donnees?.data ?? []}
          chargement={liste.chargement}
          selection={selection?.id ?? null}
          surSelection={setSelection}
          surOuverture={setDetail}
          vide="Aucune journée"
        />
      </div>

      {detail ? (
        <DetailJournee
          id={detail.id}
          surFermer={() => setDetail(null)}
          peutValider={responsable}
          surValider={(j) => {
            setDetail(null)
            valider(j)
          }}
        />
      ) : null}
      {reouverture ? (
        <DialogueReouverture
          journee={reouverture}
          surFermer={() => setReouverture(null)}
          surRouverte={async () => {
            setReouverture(null)
            await liste.recharger()
          }}
        />
      ) : null}
    </Fenetre>
  )
}

function DetailJournee({
  id,
  surFermer,
  peutValider,
  surValider,
}: {
  id: number
  surFermer: () => void
  peutValider: boolean
  surValider: (j: Journee) => void
}) {
  const [onglet, setOnglet] = useState<'synthese' | 'operations' | 'comptage'>('synthese')
  const { donnees } = useDonnees<{ journee: Journee; solde: Solde }>(`/journees/${id}`)
  const ops = useDonnees<Page<Operation>>(`/operations${qs({ journeeId: id })}`)
  const j = donnees?.journee
  const s = donnees?.solde

  const colonnes: Colonne<Operation>[] = [
    { cle: 'numero', titre: 'N°', largeur: 50, align: 'droite', valeur: (o) => o.numero },
    { cle: 'nature', titre: 'Nature', largeur: 140, rendu: (o) => NATURES[o.nature] },
    { cle: 'tiers', titre: 'Tiers / compte', largeur: 170, rendu: (o) => (o.tiers ? `${o.tiers.sageCtNum} — ${o.tiers.intitule}` : (o.compte ?? '')) },
    { cle: 'libelle', titre: 'Libellé' },
    { cle: 'mode', titre: 'Mode', largeur: 90, rendu: (o) => o.modeReglement?.intitule ?? '' },
    { cle: 'montant', titre: 'Montant', largeur: 90, align: 'droite', valeur: (o) => o.montant, rendu: (o) => (o.annuleId ? `-${montant(o.montant)}` : montant(o.montant)) },
    { cle: 'statut', titre: 'Statut', largeur: 90, rendu: (o) => STATUTS_OPERATION[o.statut] },
  ]

  return (
    <Dialogue
      titre={j ? `Journée du ${date(j.date, true)} — caisse ${j.caisse?.sageCaNo ?? ''}` : 'Journée'}
      largeur={820}
      surFermer={surFermer}
      pied={
        <>
          {peutValider && j?.statut === 'cloturee' ? (
            <button type="button" className="btn defaut" onClick={() => surValider(j)}>
              Valider la journée
            </button>
          ) : null}
          <button type="button" className="btn" onClick={surFermer}>
            Fermer
          </button>
        </>
      }
    >
      <div className="onglets" role="tablist">
        {(
          [
            ['synthese', 'Synthèse'],
            ['operations', 'Opérations'],
            ['comptage', 'Comptage'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={onglet === k} className={onglet === k ? 'actif' : undefined} onClick={() => setOnglet(k)}>
            {l}
          </button>
        ))}
      </div>
      <div style={{ paddingTop: 10, minHeight: 300, display: 'flex', flexDirection: 'column' }}>
        {!j || !s ? (
          <div className="chargement">Chargement…</div>
        ) : onglet === 'synthese' ? (
          <div className="formulaire" style={{ gridTemplateColumns: '200px 1fr' }}>
            <span>Statut</span>
            <span>
              <Statut code={j.statut} libelle={STATUTS_JOURNEE[j.statut]} />
            </span>
            <span>Ouverture</span>
            <span>
              {dateHeure(j.ouverteLe)} par {j.ouvreur?.nom}
            </span>
            <span>Fond de caisse</span>
            <b>{montant(s.fond)}</b>
            <span>Entrées en espèces</span>
            <b>{montant(s.entreesEspeces)}</b>
            <span>Sorties en espèces</span>
            <b>{montant(s.sortiesEspeces)}</b>
            <span>Espèces théoriques</span>
            <b>{montant(s.theoriqueEspeces)}</b>
            <span>Autres modes (chèques, virements…)</span>
            <b>{montant(s.autresModes)}</b>
            <span>Espèces comptées</span>
            <b>{montant(j.compteEspeces)}</b>
            <span>Écart</span>
            <b className={j.ecart ? 'negatif' : 'positif'}>{montant(j.ecart)}</b>
            <span>Commentaire</span>
            <span>{j.commentaireEcart ?? '—'}</span>
            <span>Clôture</span>
            <span>{j.clotureeLe ? `${dateHeure(j.clotureeLe)} par ${j.clotureur?.nom ?? ''}` : '—'}</span>
            <span>Validation</span>
            <span>{j.valideeLe ? `${dateHeure(j.valideeLe)} par ${j.validateur?.nom ?? ''}` : '—'}</span>
          </div>
        ) : onglet === 'operations' ? (
          <Grille colonnes={colonnes} lignes={ops.donnees?.data ?? []} chargement={ops.chargement} vide="Aucune opération" classeLigne={(o) => (o.annuleId || o.annulation ? 'annulee' : undefined)} />
        ) : (
          <div className="billetage" style={{ gridTemplateColumns: '1fr' }}>
            <table>
              <thead>
                <tr>
                  <th>Coupure</th>
                  <th style={{ textAlign: 'right' }}>Quantité</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {(j.comptages ?? []).map((c) => (
                  <tr key={c.id}>
                    <td>
                      {c.type === 'billet' ? 'Billet' : 'Pièce'} de {montant(c.valeur)}
                    </td>
                    <td style={{ textAlign: 'right' }}>{c.quantite}</td>
                    <td style={{ textAlign: 'right' }}>{montant(c.quantite * c.valeur)}</td>
                  </tr>
                ))}
                {!j.comptages?.length ? (
                  <tr>
                    <td colSpan={3} className="aide">
                      Pas encore de comptage.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Dialogue>
  )
}

function DialogueReouverture({ journee, surFermer, surRouverte }: { journee: Journee; surFermer: () => void; surRouverte: () => void }) {
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  async function valider() {
    if (motif.trim().length < 5) return setErreur('Indiquez le motif (5 caractères au moins).')
    try {
      await api.post(`/journees/${journee.id}/reouverture`, { motif: motif.trim() })
      surRouverte()
    } catch (e) {
      setErreur((e as Error).message)
    }
  }

  return (
    <Dialogue
      titre="Rouvrir la journée"
      largeur={460}
      surFermer={surFermer}
      pied={
        <>
          <button type="button" className="btn defaut" onClick={valider}>
            Rouvrir
          </button>
          <button type="button" className="btn" onClick={surFermer}>
            Annuler
          </button>
        </>
      }
    >
      <div className="message">
        <Icone nom="attention" />
        <div>
          La journée du <b>{date(journee.date, true)}</b> redevient ouverte. Le comptage est effacé : il faudra recompter
          à la nouvelle clôture. L&apos;ancien comptage reste dans le journal d&apos;audit.
        </div>
      </div>
      <div className="formulaire" style={{ marginTop: 10, gridTemplateColumns: '70px 1fr' }}>
        <label htmlFor="motif-r" className="obligatoire">
          Motif
        </label>
        <textarea id="motif-r" value={motif} onChange={(e) => setMotif(e.target.value)} />
      </div>
      {erreur ? <p className="negatif">{erreur}</p> : null}
    </Dialogue>
  )
}
