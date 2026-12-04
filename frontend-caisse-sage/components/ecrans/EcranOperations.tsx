'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { api, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useCaisseActive } from '@/lib/caisseActive'
import { useDonnees } from '@/lib/useDonnees'
import { NATURES, STATUTS_OPERATION, date, montant } from '@/lib/format'
import type { ModeReglement, Nature, Operation, Page, Parametres, StatutOperation } from '@/lib/types'
import { Bandeau, Fenetre, Statut } from '@/components/sage/Fenetre'
import { Grille, type Colonne } from '@/components/sage/Grille'
import { Dialogue, useMessages } from '@/components/sage/Dialogue'
import { Icone } from '@/components/sage/Icone'
import { useActualisation } from '@/components/sage/Coque'
import { EnteteCaisse } from './EnteteCaisse'
import { FicheOperation } from './FicheOperation'

type Periode = 'journee' | 'tout'

/**
 * Liste et saisie des opérations, sur le modèle de l'écran
 * « Saisie des règlements clients » de Sage : volet de filtres à gauche,
 * liste au centre, boutons Nouveau / Ouvrir / Annuler en bas.
 */
export function EcranOperations({
  titre,
  icone,
  natures,
}: {
  titre: string
  icone: string
  natures: Nature[]
}) {
  const { a } = useAuth()
  const messages = useMessages()
  const c = useCaisseActive()
  const [periode, setPeriode] = useState<Periode>('journee')
  const [statut, setStatut] = useState<StatutOperation | ''>('')
  const [nature, setNature] = useState<Nature | ''>('')
  const [recherche, setRecherche] = useState('')
  const [selection, setSelection] = useState<Operation | null>(null)
  const [fiche, setFiche] = useState<{ op: Operation | null } | null>(null)
  const [annulation, setAnnulation] = useState<Operation | null>(null)

  const journee = c.etat?.journee ?? null
  const peutSaisir = a('caissier', 'responsable', 'admin')
  const journeeOuverte = journee?.statut === 'ouverte'

  const chemin =
    c.caisseId && (periode === 'tout' || journee)
      ? `/operations${qs({
          caisseId: c.caisseId,
          journeeId: periode === 'journee' ? journee?.id : undefined,
          natures: nature || natures.join(','),
          statut: statut || undefined,
          recherche: recherche || undefined,
        })}`
      : null
  const liste = useDonnees<Page<Operation>>(chemin)
  const { donnees: modes } = useDonnees<ModeReglement[]>('/modes-reglement')
  const { donnees: parametres } = useDonnees<Parametres>('/parametres')

  useActualisation(() => {
    liste.recharger()
    c.recharger()
  })

  /* Les mouvements de caisse regroupent entrées et sorties : on filtre côté écran */
  const lignes = useMemo(
    () => (liste.donnees?.data ?? []).filter((o) => natures.includes(o.nature)),
    [liste.donnees, natures]
  )

  const modifiable = (o: Operation) =>
    peutSaisir && journeeOuverte && o.journeeId === journee?.id && o.statut === 'brouillon' && !o.annuleId && !o.annulation

  function ouvrir(o: Operation) {
    setSelection(o)
    setFiche({ op: o })
  }

  async function apresEnregistrement(op: Operation) {
    setFiche(null)
    await Promise.all([liste.recharger(), c.recharger()])
    setSelection(op)
  }

  const colonnes: Colonne<Operation>[] = [
    { cle: 'numero', titre: 'N° pièce', largeur: 62, align: 'droite', valeur: (o) => o.numero },
    { cle: 'date', titre: 'Date', largeur: 64, rendu: (o) => date(o.date) },
    ...(natures.length > 1
      ? [
          {
            cle: 'nature',
            titre: 'Sens',
            largeur: 70,
            rendu: (o: Operation) => (o.nature === 'entree' ? 'Entrée' : o.nature === 'sortie' ? 'Sortie' : NATURES[o.nature]),
          },
          { cle: 'compte', titre: 'Compte', largeur: 90 },
        ]
      : [
          {
            cle: 'tiers',
            titre: natures[0] === 'reglement_client' ? 'Client' : 'Fournisseur',
            largeur: 210,
            valeur: (o: Operation) => o.tiers?.sageCtNum ?? '',
            rendu: (o: Operation) => (o.tiers ? `${o.tiers.sageCtNum} — ${o.tiers.intitule}` : ''),
          },
        ]),
    { cle: 'libelle', titre: 'Libellé' },
    { cle: 'mode', titre: 'Mode', largeur: 95, valeur: (o) => o.modeReglement?.intitule, rendu: (o) => o.modeReglement?.intitule ?? '' },
    { cle: 'reference', titre: 'Référence', largeur: 105, rendu: (o) => o.reference ?? '' },
    {
      cle: 'montant',
      titre: 'Montant',
      largeur: 95,
      align: 'droite',
      valeur: (o) => o.montant,
      rendu: (o) => (o.annuleId ? `-${montant(o.montant)}` : montant(o.montant)),
      total: (ls) =>
        montant(
          ls.reduce((s, o) => {
            const signe = (o.nature === 'sortie' || o.nature === 'reglement_fournisseur' ? -1 : 1) * (o.annuleId ? -1 : 1)
            return natures.length > 1 ? s + signe * o.montant : s + (o.annuleId ? -o.montant : o.montant)
          }, 0)
        ),
    },
    { cle: 'statut', titre: 'Statut', largeur: 88, rendu: (o) => <Statut code={o.statut} libelle={STATUTS_OPERATION[o.statut]} /> },
    { cle: 'auteur', titre: 'Saisi par', largeur: 100, rendu: (o) => o.auteur?.nom ?? '' },
    { cle: 'pj', titre: '', largeur: 26, align: 'centre', rendu: (o) => (o.aUnJustificatif ? <Icone nom="trombone" titre="Justificatif" /> : '') },
  ]

  const filtre = (actif: boolean, libelle: string, fn: () => void, nombre?: number) => (
    <button type="button" className={actif ? 'actif' : undefined} onClick={fn}>
      <span>{libelle}</span>
      {nombre !== undefined ? <span>{nombre}</span> : null}
    </button>
  )

  return (
    <Fenetre
      titre={titre}
      icone={icone}
      complement={liste.donnees ? `${lignes.length} opération${lignes.length > 1 ? 's' : ''}` : undefined}
      pied={
        <>
          <button
            type="button"
            className="btn"
            disabled={!peutSaisir || !journeeOuverte}
            title={!journeeOuverte ? "Ouvrez d'abord la caisse" : 'Nouvelle opération'}
            onClick={() => setFiche({ op: null })}
          >
            <Icone nom="nouveau" /> Nouveau
          </button>
          <button type="button" className="btn" disabled={!selection} onClick={() => selection && ouvrir(selection)}>
            <Icone nom="ouvrir" /> Ouvrir
          </button>
          <button
            type="button"
            className="btn"
            disabled={!selection || !peutSaisir || !journeeOuverte || Boolean(selection.annuleId) || Boolean(selection.annulation)}
            onClick={() => setAnnulation(selection)}
          >
            <Icone nom="annuler" /> Annuler l&apos;opération
          </button>
          <button
            type="button"
            className="btn"
            disabled={!selection?.aUnJustificatif}
            onClick={() =>
              selection && api.ouvrirFichier(`/operations/${selection.id}/justificatif`).catch((e) => messages.erreur(e.message))
            }
          >
            <Icone nom="trombone" /> Justificatif
          </button>
          <div className="droite">
            <button type="button" className="btn" onClick={() => window.print()}>
              <Icone nom="imprimer" /> Imprimer
            </button>
          </div>
        </>
      }
    >
      <EnteteCaisse c={c} />

      {c.erreur ? <Bandeau type="erreur">{c.erreur}</Bandeau> : null}
      {c.etat && !journee && peutSaisir ? (
        <Bandeau>
          La caisse est fermée. <Link href="/caisse/ouverture">Ouvrir la caisse</Link> pour saisir des opérations, ou
          choisissez « Toutes les dates » pour consulter l&apos;historique.
        </Bandeau>
      ) : null}
      {journee && journee.statut !== 'ouverte' ? (
        <Bandeau>La journée est clôturée : consultation seulement.</Bandeau>
      ) : null}
      {liste.erreur ? <Bandeau type="erreur">{liste.erreur}</Bandeau> : null}

      <div className="liste-avec-volet">
        <div className="volet" aria-label="Filtres">
          <div className="groupe">Période</div>
          {filtre(periode === 'journee', 'Journée en cours', () => setPeriode('journee'))}
          {filtre(periode === 'tout', 'Toutes les dates', () => setPeriode('tout'))}
          {natures.length > 1 ? (
            <>
              <div className="groupe">Sens</div>
              {filtre(nature === '', 'Tous', () => setNature(''))}
              {filtre(nature === 'entree', 'Entrées', () => setNature('entree'))}
              {filtre(nature === 'sortie', 'Sorties', () => setNature('sortie'))}
            </>
          ) : null}
          <div className="groupe">Statut</div>
          {filtre(statut === '', 'Tous', () => setStatut(''))}
          {(['brouillon', 'validee', 'transferee', 'comptabilisee'] as StatutOperation[]).map((s) => (
            <span key={s}>{filtre(statut === s, STATUTS_OPERATION[s], () => setStatut(s))}</span>
          ))}
          <div className="groupe">Rechercher</div>
          <div style={{ padding: '2px 8px' }}>
            <input
              className="champ"
              style={{ width: '100%' }}
              placeholder="Libellé, référence, tiers"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
          </div>
        </div>

        <Grille
          colonnes={colonnes}
          lignes={lignes}
          chargement={liste.chargement}
          selection={selection?.id ?? null}
          surSelection={setSelection}
          surOuverture={ouvrir}
          classeLigne={(o) => (o.annulation || o.annuleId ? 'annulee' : undefined)}
          vide={periode === 'journee' && !journee ? 'Caisse fermée' : 'Aucune opération'}
        />
      </div>

      {fiche && c.caisseId ? (
        <FicheOperation
          caisseId={c.caisseId}
          naturesPossibles={natures}
          operation={fiche.op}
          modifiable={fiche.op ? modifiable(fiche.op) : true}
          modes={modes ?? []}
          parametres={parametres}
          surFermer={() => setFiche(null)}
          surEnregistre={apresEnregistrement}
        />
      ) : null}

      {annulation ? (
        <DialogueAnnulation
          operation={annulation}
          surFermer={() => setAnnulation(null)}
          surAnnule={async (inverse) => {
            setAnnulation(null)
            await Promise.all([liste.recharger(), c.recharger()])
            setSelection(inverse)
          }}
        />
      ) : null}
    </Fenetre>
  )
}

function DialogueAnnulation({
  operation,
  surFermer,
  surAnnule,
}: {
  operation: Operation
  surFermer: () => void
  surAnnule: (inverse: Operation) => void
}) {
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  async function valider() {
    if (motif.trim().length < 5) return setErreur('Indiquez le motif (5 caractères au moins).')
    try {
      surAnnule(await api.post<Operation>(`/operations/${operation.id}/annulation`, { motif: motif.trim() }))
    } catch (e) {
      setErreur((e as Error).message)
    }
  }

  return (
    <Dialogue
      titre="Annuler l'opération"
      largeur={460}
      surFermer={surFermer}
      pied={
        <>
          <button type="button" className="btn defaut" onClick={valider}>
            Annuler l&apos;opération
          </button>
          <button type="button" className="btn" onClick={surFermer}>
            Fermer
          </button>
        </>
      }
    >
      <div className="message">
        <Icone nom="attention" />
        <div>
          Pièce n° <b>{operation.numero}</b> — {operation.libelle} — <b>{montant(operation.montant)} FCFA</b>
          <br />
          L&apos;opération n&apos;est pas effacée : une opération inverse est enregistrée aujourd&apos;hui dans la
          journée ouverte, avec le motif ci-dessous.
        </div>
      </div>
      <div className="formulaire" style={{ marginTop: 10, gridTemplateColumns: '70px 1fr' }}>
        <label htmlFor="motif" className="obligatoire">
          Motif
        </label>
        <textarea id="motif" value={motif} maxLength={500} onChange={(e) => setMotif(e.target.value)} />
      </div>
      {erreur ? <p className="negatif">{erreur}</p> : null}
    </Dialogue>
  )
}
