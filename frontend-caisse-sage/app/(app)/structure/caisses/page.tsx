'use client'

import { useState } from 'react'
import { useDonnees } from '@/lib/useDonnees'
import type { Caisse } from '@/lib/types'
import { Bandeau, Fenetre } from '@/components/sage/Fenetre'
import { Grille } from '@/components/sage/Grille'
import { useActualisation } from '@/components/sage/Coque'

export default function Caisses() {
  const liste = useDonnees<Caisse[]>('/caisses')
  const [selection, setSelection] = useState<Caisse | null>(null)
  useActualisation(liste.recharger)

  return (
    <Fenetre titre="Caisses" icone="caisse" pied={<span className="aide">Caisses copiées de Sage (F_CAISSE)</span>}>
      {liste.erreur ? <Bandeau type="erreur">{liste.erreur}</Bandeau> : null}
      <Grille
        colonnes={[
          { cle: 'sageCaNo', titre: 'N° caisse', largeur: 90, align: 'droite', valeur: (c) => c.sageCaNo },
          { cle: 'intitule', titre: 'Intitulé', largeur: 300 },
          { cle: 'journalCode', titre: 'Journal', largeur: 100, rendu: (c) => c.journalCode ?? '' },
          { cle: 'actif', titre: 'Active', largeur: 80, align: 'centre', rendu: (c) => (c.actif ? 'Oui' : 'Non') },
        ]}
        lignes={liste.donnees ?? []}
        chargement={liste.chargement}
        selection={selection?.id ?? null}
        surSelection={setSelection}
      />
    </Fenetre>
  )
}
