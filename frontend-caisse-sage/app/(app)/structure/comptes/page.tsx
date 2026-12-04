'use client'

import type { Compte } from '@/lib/types'
import { EcranReferentiel } from '@/components/ecrans/EcranReferentiel'

export default function PlanComptable() {
  return (
    <EcranReferentiel<Compte>
      titre="Plan comptable"
      icone="piece"
      chemin="/comptes"
      colonnes={[
        { cle: 'sageCgNum', titre: 'N° compte', largeur: 140 },
        { cle: 'intitule', titre: 'Intitulé', largeur: 360 },
        { cle: 'actif', titre: 'Sommeil', largeur: 80, align: 'centre', rendu: (c) => (c.actif ? '' : 'Oui') },
      ]}
    />
  )
}
