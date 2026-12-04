'use client'

import { useState } from 'react'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useDonnees } from '@/lib/useDonnees'
import type { ModeReglement } from '@/lib/types'
import { Bandeau, Fenetre } from '@/components/sage/Fenetre'
import { Grille } from '@/components/sage/Grille'
import { useMessages } from '@/components/sage/Dialogue'
import { useActualisation } from '@/components/sage/Coque'

/**
 * Modes de règlement copiés de Sage (P_REGLEMENT). L'administrateur indique
 * lesquels sont des espèces : seuls ceux-là comptent dans le tiroir de caisse.
 */
export default function Modes() {
  const { a } = useAuth()
  const messages = useMessages()
  const liste = useDonnees<ModeReglement[]>('/modes-reglement')
  const [selection, setSelection] = useState<ModeReglement | null>(null)
  useActualisation(liste.recharger)

  async function basculer(m: ModeReglement) {
    try {
      await api.patch(`/modes-reglement/${m.id}`, { especes: !m.especes })
      await liste.recharger()
    } catch (e) {
      messages.erreur((e as Error).message)
    }
  }

  return (
    <Fenetre
      titre="Modes de règlement"
      icone="piece"
      pied={
        a('admin') ? (
          <button type="button" className="btn" disabled={!selection} onClick={() => selection && basculer(selection)}>
            {selection?.especes ? 'Ne plus compter comme espèces' : 'Compter comme espèces'}
          </button>
        ) : undefined
      }
    >
      <Bandeau>
        « N° Sage » est la valeur écrite dans F_CREGLEMENT.N_Reglement. Vérifiez la colonne « Espèces » : elle décide de ce
        qui est compté dans le tiroir à la clôture.
      </Bandeau>
      {liste.erreur ? <Bandeau type="erreur">{liste.erreur}</Bandeau> : null}
      <Grille
        colonnes={[
          { cle: 'sageIndice', titre: 'N° Sage', largeur: 80, align: 'droite', valeur: (m) => m.sageIndice },
          { cle: 'intitule', titre: 'Intitulé', largeur: 260 },
          { cle: 'code', titre: 'Code', largeur: 100, rendu: (m) => m.code ?? '' },
          { cle: 'especes', titre: 'Espèces', largeur: 80, align: 'centre', rendu: (m) => (m.especes ? '✔' : '') },
          { cle: 'actif', titre: 'Actif', largeur: 70, align: 'centre', rendu: (m) => (m.actif ? 'Oui' : 'Non') },
        ]}
        lignes={liste.donnees ?? []}
        chargement={liste.chargement}
        selection={selection?.id ?? null}
        surSelection={setSelection}
        surOuverture={a('admin') ? basculer : undefined}
      />
    </Fenetre>
  )
}
