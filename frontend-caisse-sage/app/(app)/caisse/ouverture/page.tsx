'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useCaisseActive } from '@/lib/caisseActive'
import { STATUTS_JOURNEE, date, dateHeure, lireMontant, montant } from '@/lib/format'
import type { Journee } from '@/lib/types'
import { Bandeau, Fenetre, Statut } from '@/components/sage/Fenetre'
import { Icone } from '@/components/sage/Icone'
import { useMessages } from '@/components/sage/Dialogue'
import { useActualisation } from '@/components/sage/Coque'
import { EnteteCaisse } from '@/components/ecrans/EnteteCaisse'

/** Ouverture de caisse : le fond est repris du comptage de la dernière clôture */
export default function Ouverture() {
  const { a } = useAuth()
  const router = useRouter()
  const messages = useMessages()
  const c = useCaisseActive()
  const [fondTexte, setFondTexte] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  useActualisation(c.recharger)

  const etat = c.etat
  const premiere = etat && etat.fondRepris === null
  const derniere = etat?.derniereJournee

  async function ouvrir() {
    if (!c.caisseId) return
    setErreur(null)
    let fond: number | undefined
    if (premiere) {
      const f = lireMontant(fondTexte)
      if (f === null || f < 0 || !Number.isInteger(f)) return setErreur('Saisissez le fond de caisse initial.')
      fond = f
    }
    setEnvoi(true)
    try {
      const j = await api.post<Journee>('/journees', { caisseId: c.caisseId, fond })
      await c.recharger()
      await messages.informer(
        <>
          Caisse ouverte pour la journée du <b>{date(j.date, true)}</b>.
          <br />
          Fond de caisse : <b>{montant(j.fondOuverture)} FCFA</b>.
        </>,
        'Ouverture de caisse'
      )
      router.push('/caisse/reglements-clients')
    } catch (e) {
      setErreur((e as Error).message)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Fenetre
      titre="Ouverture de caisse"
      icone="caisse"
      pied={
        <div className="droite">
          <button
            type="button"
            className="btn defaut"
            disabled={!etat || Boolean(etat.journee) || envoi || (premiere && !a('responsable', 'admin'))}
            onClick={ouvrir}
          >
            <Icone nom="valider" /> Ouvrir la caisse
          </button>
        </div>
      }
    >
      <EnteteCaisse c={c} avecSolde={false} />
      {c.erreur ? <Bandeau type="erreur">{c.erreur}</Bandeau> : null}

      {etat?.journee ? (
        <Bandeau type="ok">
          La caisse est déjà ouverte depuis le {dateHeure(etat.journee.ouverteLe)} (fond {montant(etat.journee.fondOuverture)}{' '}
          FCFA).
        </Bandeau>
      ) : null}

      {etat && !etat.journee ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, maxWidth: 900 }}>
          <fieldset className="cadre">
            <legend>Ouverture</legend>
            <div className="formulaire">
              <span>Date de la journée</span>
              <input readOnly value={date(new Date().toISOString(), true)} style={{ width: 110 }} />
              <label htmlFor="fond" className={premiere ? 'obligatoire' : undefined}>
                Fond de caisse (FCFA)
              </label>
              {premiere ? (
                <input
                  id="fond"
                  className="montant"
                  style={{ width: 140 }}
                  inputMode="numeric"
                  value={fondTexte}
                  disabled={!a('responsable', 'admin')}
                  onChange={(e) => setFondTexte(e.target.value.replace(/[^\d\s]/g, ''))}
                  onBlur={() => {
                    const f = lireMontant(fondTexte)
                    if (f !== null) setFondTexte(montant(f))
                  }}
                />
              ) : (
                <input id="fond" className="montant" readOnly style={{ width: 140 }} value={montant(etat.fondRepris)} />
              )}
            </div>
            <p className="aide" style={{ marginBottom: 0 }}>
              {premiere
                ? a('responsable', 'admin')
                  ? 'Première ouverture de cette caisse : saisissez le fond initial.'
                  : 'Première ouverture de cette caisse : le fond initial doit être saisi par le responsable.'
                : 'Le fond est repris automatiquement du comptage de la dernière clôture.'}
            </p>
          </fieldset>

          <fieldset className="cadre">
            <legend>Dernière journée</legend>
            {derniere ? (
              <div className="formulaire">
                <span>Date</span>
                <span>
                  {date(derniere.date, true)} <Statut code={derniere.statut} libelle={STATUTS_JOURNEE[derniere.statut]} />
                </span>
                <span>Espèces comptées</span>
                <b>{montant(derniere.compteEspeces)}</b>
                <span>Écart</span>
                <b className={derniere.ecart ? 'negatif' : undefined}>{montant(derniere.ecart)}</b>
              </div>
            ) : (
              <p className="aide">Aucune journée pour cette caisse.</p>
            )}
          </fieldset>
        </div>
      ) : null}

      {erreur ? <Bandeau type="erreur">{erreur}</Bandeau> : null}
    </Fenetre>
  )
}
