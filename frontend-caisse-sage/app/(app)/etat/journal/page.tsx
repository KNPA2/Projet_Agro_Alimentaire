'use client'

import { useState } from 'react'
import { api, qs } from '@/lib/api'
import { STATUTS_JOURNEE, STATUTS_OPERATION, date, montant } from '@/lib/format'
import type { JournalCaisse } from '@/lib/types'
import { Bandeau, Fenetre } from '@/components/sage/Fenetre'
import { Icone } from '@/components/sage/Icone'
import { useMessages } from '@/components/sage/Dialogue'
import { CriteresPeriode, usePeriode } from '@/components/etats/CriteresPeriode'

/** État « Journal de caisse » : aperçu à l'écran, impression PDF, export Excel */
export default function JournalDeCaisse() {
  const messages = useMessages()
  const [p, modifier] = usePeriode()
  const [journal, setJournal] = useState<JournalCaisse | null>(null)
  const [chargement, setChargement] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const filtres = (format?: string) => qs({ caisseId: p.caisseId, du: p.du, au: p.au, format })

  async function apercu() {
    setChargement(true)
    setErreur(null)
    try {
      setJournal(await api.get<JournalCaisse>(`/rapports/journal${filtres()}`))
    } catch (e) {
      setErreur((e as Error).message)
    } finally {
      setChargement(false)
    }
  }

  async function exporter(format: 'pdf' | 'xlsx') {
    try {
      await api.telecharger(`/rapports/journal${filtres(format)}`, `journal-caisse.${format}`)
    } catch (e) {
      messages.erreur((e as Error).message)
    }
  }

  return (
    <Fenetre
      titre="Journal de caisse"
      icone="imprimer"
      complement={journal ? `${journal.sections.length} journée(s), ${journal.nombreOperations} opération(s)` : undefined}
      pied={
        <>
          <button type="button" className="btn defaut" onClick={apercu} disabled={chargement}>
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
      <CriteresPeriode p={p} modifier={modifier} />
      {erreur ? <Bandeau type="erreur">{erreur}</Bandeau> : null}

      <div className="grille">
        <table>
          <colgroup>
            <col style={{ width: 48 }} />
            <col style={{ width: 52 }} />
            <col style={{ width: 150 }} />
            <col />
            <col style={{ width: 170 }} />
            <col style={{ width: 90 }} />
            <col style={{ width: 95 }} />
            <col style={{ width: 95 }} />
            <col style={{ width: 105 }} />
            <col style={{ width: 90 }} />
          </colgroup>
          <thead>
            <tr>
              <th className="droite">N°</th>
              <th>Heure</th>
              <th>Nature</th>
              <th>Libellé</th>
              <th>Tiers / compte</th>
              <th>Mode</th>
              <th className="droite">Entrée</th>
              <th className="droite">Sortie</th>
              <th className="droite">Solde espèces</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            {!journal ? (
              <tr>
                <td colSpan={10} style={{ color: '#666' }}>
                  Choisissez la caisse et la période puis cliquez sur Aperçu.
                </td>
              </tr>
            ) : journal.sections.length === 0 ? (
              <tr>
                <td colSpan={10}>Aucune journée sur cette période.</td>
              </tr>
            ) : (
              journal.sections.flatMap((s) => [
                <tr key={`s${s.journeeId}`} className="ligne-section">
                  <td colSpan={10}>
                    {s.caisse} — journée du {date(s.date, true)} ({STATUTS_JOURNEE[s.statut]})
                  </td>
                </tr>,
                <tr key={`f${s.journeeId}`}>
                  <td />
                  <td />
                  <td>Fond de caisse</td>
                  <td />
                  <td />
                  <td>Espèces</td>
                  <td />
                  <td />
                  <td className="droite">{montant(s.fond)}</td>
                  <td />
                </tr>,
                ...s.lignes.map((l) => (
                  <tr key={`${s.journeeId}-${l.numero}`} className={l.annulation ? 'annulation' : undefined}>
                    <td className="droite">{l.numero}</td>
                    <td>{l.heure}</td>
                    <td>{l.nature}</td>
                    <td title={l.libelle}>{l.libelle}</td>
                    <td title={l.tiersOuCompte}>{l.tiersOuCompte}</td>
                    <td>{l.mode}</td>
                    <td className="droite">{l.entree ? montant(l.entree) : ''}</td>
                    <td className="droite">{l.sortie ? montant(l.sortie) : ''}</td>
                    <td className="droite">{montant(l.soldeEspeces)}</td>
                    <td>{STATUTS_OPERATION[l.statut]}</td>
                  </tr>
                )),
                <tr key={`t${s.journeeId}`} className="ligne-total">
                  <td />
                  <td />
                  <td colSpan={4}>Total de la journée</td>
                  <td className="droite">{montant(s.totalEntrees)}</td>
                  <td className="droite">{montant(s.totalSorties)}</td>
                  <td className="droite">{montant(s.theoriqueEspeces)}</td>
                  <td />
                </tr>,
                <tr key={`n${s.journeeId}`} className="ligne-note">
                  <td />
                  <td />
                  <td colSpan={8}>
                    {s.compteEspeces === null ? (
                      'Comptage : journée non clôturée'
                    ) : (
                      <>
                        Comptage {montant(s.compteEspeces)} — écart{' '}
                        <span className={s.ecart ? 'negatif' : undefined}>{montant(s.ecart ?? 0)}</span>
                        {s.commentaireEcart ? ` (${s.commentaireEcart})` : ''}
                      </>
                    )}
                  </td>
                </tr>,
              ])
            )}
          </tbody>
        </table>
      </div>

      {journal ? (
        <div className="totaux">
          <span>
            Total des entrées : <b>{montant(journal.totalEntrees)}</b>
          </span>
          <span>
            Total des sorties : <b>{montant(journal.totalSorties)}</b>
          </span>
        </div>
      ) : null}
    </Fenetre>
  )
}
