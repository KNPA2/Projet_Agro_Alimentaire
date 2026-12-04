'use client'

import { useEffect, useState } from 'react'
import { api, ErreurApi, qs } from '@/lib/api'
import { NATURES, STATUTS_OPERATION, dateHeure, lireMontant, montant as fmt } from '@/lib/format'
import type { Compte, ModeReglement, Nature, Operation, Page, Parametres, Tiers } from '@/lib/types'
import { Dialogue } from '@/components/sage/Dialogue'
import { ChampRecherche, type Option } from '@/components/sage/ChampRecherche'
import { Bandeau } from '@/components/sage/Fenetre'

const estReglement = (n: Nature) => n === 'reglement_client' || n === 'reglement_fournisseur'

/**
 * Fenêtre de saisie d'une opération (règlement ou mouvement de caisse).
 * `operation` absente : création. Présente : consultation ou modification
 * (modification seulement en brouillon, dans une journée ouverte).
 */
export function FicheOperation({
  caisseId,
  naturesPossibles,
  operation,
  modifiable,
  modes,
  parametres,
  surFermer,
  surEnregistre,
}: {
  caisseId: number
  naturesPossibles: Nature[]
  operation?: Operation | null
  modifiable: boolean
  modes: ModeReglement[]
  parametres: Parametres | null
  surFermer: () => void
  surEnregistre: (op: Operation) => void
}) {
  const creation = !operation
  const lectureSeule = !creation && !modifiable

  const [nature, setNature] = useState<Nature>(operation?.nature ?? naturesPossibles[0])
  const [tiers, setTiers] = useState<Option | null>(
    operation?.tiers ? { id: operation.tiers.id, code: operation.tiers.sageCtNum, libelle: operation.tiers.intitule } : null
  )
  const [compte, setCompte] = useState<Option | null>(
    operation?.compte ? { id: operation.compte, code: operation.compte, libelle: '' } : null
  )
  const modesActifs = modes.filter((m) => m.actif)
  const modeEspeces = modesActifs.find((m) => m.especes)
  const [modeId, setModeId] = useState<number | ''>(
    operation?.modeReglementId ?? (estReglement(nature) ? '' : (modeEspeces?.id ?? ''))
  )
  const [montantTexte, setMontantTexte] = useState(operation ? fmt(operation.montant) : '')
  const [libelle, setLibelle] = useState(operation?.libelle ?? '')
  const [reference, setReference] = useState(operation?.reference ?? '')
  const [banque, setBanque] = useState(operation?.banque ?? '')
  const [fichier, setFichier] = useState<File | null>(null)
  const [erreur, setErreur] = useState<{ message: string; champ?: string } | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const reglement = estReglement(nature)
  const mode = modes.find((m) => m.id === modeId)
  const justificatifObligatoire = parametres?.justificatifObligatoire.includes(nature) ?? nature === 'sortie'

  /* Un mouvement de caisse se fait toujours en espèces */
  useEffect(() => {
    if (!reglement && modeEspeces) setModeId(modeEspeces.id)
  }, [reglement, modeEspeces])

  /* Libellé proposé, comme Sage le fait à partir du tiers */
  useEffect(() => {
    if (creation && reglement && tiers && !libelle) setLibelle(`Règlement ${tiers.libelle}`.slice(0, 69))
  }, [tiers]) // eslint-disable-line react-hooks/exhaustive-deps

  async function chercherTiers(t: string): Promise<Option[]> {
    const type = nature === 'reglement_client' ? 'client' : 'fournisseur'
    const r = await api.get<Page<Tiers>>(`/tiers${qs({ type, q: t, actifs: 1 })}`)
    return r.data.map((x) => ({ id: x.id, code: x.sageCtNum, libelle: x.intitule }))
  }

  async function chercherCompte(t: string): Promise<Option[]> {
    const r = await api.get<Page<Compte>>(`/comptes${qs({ nature, q: t })}`)
    return r.data.map((x) => ({ id: x.sageCgNum, code: x.sageCgNum, libelle: x.intitule }))
  }

  async function enregistrer() {
    if (lectureSeule || envoi) return
    setErreur(null)
    const m = lireMontant(montantTexte)
    if (!m || m <= 0 || !Number.isInteger(m)) return setErreur({ message: 'Saisissez un montant entier en FCFA.', champ: 'montant' })
    if (reglement && !tiers) return setErreur({ message: `Choisissez le ${nature === 'reglement_client' ? 'client' : 'fournisseur'}.`, champ: 'tiersId' })
    if (!reglement && !compte) return setErreur({ message: 'Choisissez le compte de contrepartie.', champ: 'compte' })
    if (!modeId) return setErreur({ message: 'Choisissez le mode de règlement.', champ: 'modeReglementId' })
    if (!libelle.trim()) return setErreur({ message: 'Le libellé est obligatoire.', champ: 'libelle' })
    if (justificatifObligatoire && !fichier && !operation?.aUnJustificatif) {
      return setErreur({ message: 'Joignez la photo du justificatif.', champ: 'justificatif' })
    }

    const f = new FormData()
    f.set('caisseId', String(caisseId))
    f.set('nature', nature)
    f.set('montant', String(m))
    f.set('libelle', libelle.trim())
    f.set('modeReglementId', String(modeId))
    if (reference.trim()) f.set('reference', reference.trim())
    if (banque.trim() && reglement && mode && !mode.especes) f.set('banque', banque.trim())
    if (reglement && tiers) f.set('tiersId', String(tiers.id))
    if (!reglement && compte) f.set('compte', compte.code)
    if (fichier) f.set('justificatif', fichier)

    setEnvoi(true)
    try {
      const op = creation ? await api.post<Operation>('/operations', f) : await api.put<Operation>(`/operations/${operation!.id}`, f)
      surEnregistre(op)
    } catch (e) {
      const err = e as ErreurApi
      setErreur({ message: err.message, champ: err.champ })
    } finally {
      setEnvoi(false)
    }
  }

  const titre = creation
    ? reglement
      ? nature === 'reglement_client'
        ? 'Nouveau règlement client'
        : 'Nouveau règlement fournisseur'
      : 'Nouveau mouvement de caisse'
    : `${NATURES[nature]} — pièce n° ${operation!.numero}`

  const inv = (champ: string) => (erreur?.champ === champ ? 'erreur-champ' : undefined)

  return (
    <Dialogue
      titre={titre}
      largeur={560}
      surFermer={surFermer}
      surValider={lectureSeule ? undefined : enregistrer}
      pied={
        <>
          {!lectureSeule ? (
            <button type="button" className="btn defaut" onClick={enregistrer} disabled={envoi}>
              {envoi ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          ) : null}
          <button type="button" className="btn" onClick={surFermer}>
            {lectureSeule ? 'Fermer' : 'Annuler'}
          </button>
        </>
      }
    >
      {lectureSeule && operation ? (
        <Bandeau>
          {operation.annuleId
            ? `Opération d'annulation. Motif : ${operation.motifAnnulation ?? ''}`
            : operation.annulation
              ? `Opération annulée par la pièce n° ${operation.annulation.numero}.`
              : `Opération ${STATUTS_OPERATION[operation.statut].toLowerCase()} : elle ne peut plus être modifiée.`}
        </Bandeau>
      ) : null}

      <div className="formulaire" style={{ marginTop: lectureSeule ? 8 : 0 }}>
        {!reglement ? (
          <>
            <span>Sens</span>
            <div className="radios">
              {(['entree', 'sortie'] as Nature[]).map((n) => (
                <label key={n}>
                  <input
                    type="radio"
                    name="sens"
                    checked={nature === n}
                    disabled={!creation}
                    onChange={() => {
                      setNature(n)
                      setCompte(null)
                    }}
                  />
                  {n === 'entree' ? 'Entrée de caisse' : 'Sortie de caisse (dépense)'}
                </label>
              ))}
            </div>
          </>
        ) : null}

        {reglement ? (
          <>
            <label htmlFor="op-tiers" className="obligatoire">
              {nature === 'reglement_client' ? 'Client' : 'Fournisseur'}
            </label>
            <ChampRecherche
              id="op-tiers"
              valeur={tiers}
              surChoix={setTiers}
              chercher={chercherTiers}
              placeholder="Code ou nom (F4 : liste)"
              desactive={lectureSeule}
              invalide={erreur?.champ === 'tiersId'}
            />
          </>
        ) : (
          <>
            <label htmlFor="op-compte" className="obligatoire">
              Compte
            </label>
            <ChampRecherche
              id="op-compte"
              valeur={compte}
              surChoix={setCompte}
              chercher={chercherCompte}
              placeholder="N° de compte ou intitulé (F4 : liste)"
              desactive={lectureSeule}
              invalide={erreur?.champ === 'compte'}
            />
          </>
        )}

        <label htmlFor="op-mode" className="obligatoire">
          Mode de règlement
        </label>
        <select
          id="op-mode"
          className={inv('modeReglementId')}
          value={modeId}
          disabled={lectureSeule || !reglement}
          onChange={(e) => setModeId(e.target.value ? Number(e.target.value) : '')}
        >
          <option value="">—</option>
          {(reglement ? modesActifs : modesActifs.filter((m) => m.especes)).map((m) => (
            <option key={m.id} value={m.id}>
              {m.intitule}
            </option>
          ))}
        </select>

        <label htmlFor="op-montant" className="obligatoire">
          Montant (FCFA)
        </label>
        <input
          id="op-montant"
          className={['montant', inv('montant')].filter(Boolean).join(' ')}
          inputMode="numeric"
          value={montantTexte}
          readOnly={lectureSeule}
          onChange={(e) => setMontantTexte(e.target.value.replace(/[^\d\s]/g, ''))}
          onBlur={() => {
            const m = lireMontant(montantTexte)
            if (m) setMontantTexte(fmt(m))
          }}
          style={{ width: 160 }}
        />

        <label htmlFor="op-libelle" className="obligatoire">
          Libellé
        </label>
        <input id="op-libelle" className={inv('libelle')} maxLength={35} value={libelle} readOnly={lectureSeule} onChange={(e) => setLibelle(e.target.value)} />

        <label htmlFor="op-reference">{mode && !mode.especes ? 'N° chèque / référence' : 'Référence'}</label>
        <input id="op-reference" maxLength={17} value={reference} readOnly={lectureSeule} onChange={(e) => setReference(e.target.value)} style={{ width: 200 }} />

        {reglement && mode && !mode.especes ? (
          <>
            <label htmlFor="op-banque">Banque</label>
            <input id="op-banque" maxLength={35} value={banque} readOnly={lectureSeule} onChange={(e) => setBanque(e.target.value)} />
          </>
        ) : null}

        {!reglement || operation?.aUnJustificatif ? (
          <>
            <label htmlFor="op-justificatif" className={justificatifObligatoire ? 'obligatoire' : undefined}>
              Justificatif (photo)
            </label>
            <div className="ligne-champ">
              {!lectureSeule ? (
                <input
                  id="op-justificatif"
                  type="file"
                  accept="image/*,application/pdf"
                  capture="environment"
                  className={inv('justificatif')}
                  onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
                />
              ) : null}
              {operation?.aUnJustificatif ? (
                <button type="button" className="btn" onClick={() => api.ouvrirFichier(`/operations/${operation.id}/justificatif`)}>
                  Voir le justificatif
                </button>
              ) : null}
            </div>
          </>
        ) : null}

        {operation ? (
          <>
            <span>Saisie</span>
            <span className="aide">
              {dateHeure(operation.createdAt)} par {operation.auteur?.nom ?? '—'} · statut {STATUTS_OPERATION[operation.statut]}
            </span>
          </>
        ) : null}
      </div>

      {erreur ? (
        <div style={{ marginTop: 10 }}>
          <Bandeau type="erreur">{erreur.message}</Bandeau>
        </div>
      ) : null}
    </Dialogue>
  )
}
