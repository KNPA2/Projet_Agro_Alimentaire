'use client'

import type { useCaisseActive } from '@/lib/caisseActive'
import { STATUTS_JOURNEE, date, montant } from '@/lib/format'
import { Statut } from '@/components/sage/Fenetre'

type Caisse = ReturnType<typeof useCaisseActive>

/** Bandeau gris en haut des écrans de caisse : caisse, journée, fond et solde théorique */
export function EnteteCaisse({ c, avecSolde = true }: { c: Caisse; avecSolde?: boolean }) {
  const j = c.etat?.journee
  return (
    <div className="entete-saisie">
      <label className="ligne-champ">
        Caisse
        {c.choixPossible ? (
          <select value={c.caisseId ?? ''} onChange={(e) => c.setCaisseId(Number(e.target.value))}>
            {c.caisses.map((x) => (
              <option key={x.id} value={x.id}>
                {x.sageCaNo} — {x.intitule}
              </option>
            ))}
          </select>
        ) : (
          <input
            readOnly
            value={c.etat ? `${c.etat.caisse.sageCaNo} — ${c.etat.caisse.intitule}` : ''}
            style={{ width: 200 }}
          />
        )}
      </label>
      <span>
        Journée :{' '}
        {j ? (
          <>
            <b>{date(j.date, true)}</b> <Statut code={j.statut} libelle={STATUTS_JOURNEE[j.statut]} />
          </>
        ) : (
          <Statut code="cloturee" libelle="Caisse fermée" />
        )}
      </span>
      {j && avecSolde && c.etat?.solde ? (
        <>
          <span>
            Fond : <b>{montant(c.etat.solde.fond)}</b>
          </span>
          <span>
            Espèces en caisse (théorique) : <b>{montant(c.etat.solde.theoriqueEspeces)}</b>
          </span>
          <span>
            Autres modes : <b>{montant(c.etat.solde.autresModes)}</b>
          </span>
        </>
      ) : null}
    </div>
  )
}
