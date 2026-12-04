import { test } from '@japa/runner'
import {
  documentJournal,
  formatMontant,
  journalDeCaisse,
  recapitulatif,
  type JourneeRapport,
  type OperationRapport,
} from '#domain/rapports'

function op(p: Partial<OperationRapport> & Pick<OperationRapport, 'numero' | 'nature' | 'montant'>): OperationRapport {
  return {
    id: p.numero,
    date: '2026-11-30',
    heure: '09:00',
    libelle: 'x',
    reference: null,
    tiers: null,
    compte: null,
    mode: 'Espèces',
    especes: true,
    contrePassation: false,
    statut: 'validee',
    caissier: 'Awa',
    ...p,
  }
}

/* Journée de référence : fond 50 000, deux tickets espèces comme dans la capture
   du 30/11 (483,60 et 789,36 arrondis en FCFA), un chèque, une sortie annulée. */
const J: JourneeRapport = {
  id: 1,
  caisse: 'CAIS',
  date: '2026-11-30',
  statut: 'cloturee',
  fond: 50_000,
  compteEspeces: 50_273,
  ecart: -1_000,
  commentaireEcart: 'Billet manquant',
  operations: [
    op({ numero: 3, nature: 'sortie', montant: 14_000, compte: '21810' }),
    op({ numero: 1, nature: 'reglement_client', montant: 484, tiers: 'COMPTOIR' }),
    op({ numero: 2, nature: 'reglement_client', montant: 789, tiers: 'COMPTOIR' }),
    op({ numero: 4, nature: 'reglement_client', montant: 16_000, tiers: 'DBIJOUX', mode: 'Chèque', especes: false }),
    op({ numero: 5, nature: 'sortie', montant: 14_000, compte: '21810', contrePassation: true }),
  ],
}

test.group('Journal de caisse', () => {
  test('les opérations sont triées par numéro et le solde espèces court', ({ assert }) => {
    const j = journalDeCaisse([J])
    const s = j.sections[0]
    assert.deepEqual(s.lignes.map((l) => l.numero), [1, 2, 3, 4, 5])
    assert.deepEqual(
      s.lignes.map((l) => l.soldeEspeces),
      [50_484, 51_273, 37_273, 37_273, 51_273]
    )
  })

  test("un chèque ne change pas le solde espèces mais compte dans les entrées", ({ assert }) => {
    const s = journalDeCaisse([J]).sections[0]
    const cheque = s.lignes[3]
    assert.equal(cheque.entree, 16_000)
    assert.equal(s.totalEntrees, 484 + 789 + 16_000 + 14_000)
    assert.equal(s.entreesEspeces, 484 + 789 + 14_000)
  })

  test("l'annulation d'une sortie apparaît en entrée", ({ assert }) => {
    const l = journalDeCaisse([J]).sections[0].lignes[4]
    assert.equal(l.entree, 14_000)
    assert.equal(l.sortie, 0)
    assert.isTrue(l.annulation)
    assert.equal(l.nature, 'Annulation sortie de caisse')
  })

  test('le théorique égale fond + entrées espèces - sorties espèces', ({ assert }) => {
    const s = journalDeCaisse([J]).sections[0]
    assert.equal(s.theoriqueEspeces, s.fond + s.entreesEspeces - s.sortiesEspeces)
    assert.equal(s.theoriqueEspeces, 51_273)
  })

  test('chaque journée repart de son propre fond', ({ assert }) => {
    const veille = { ...J, id: 0, date: '2026-11-29', fond: 10_000, operations: [op({ numero: 1, nature: 'entree', montant: 5_000, date: '2026-11-29' })] }
    const j = journalDeCaisse([J, veille])
    assert.deepEqual(j.sections.map((s) => s.date), ['2026-11-29', '2026-11-30'])
    assert.equal(j.sections[0].theoriqueEspeces, 15_000)
    assert.equal(j.sections[1].lignes[0].soldeEspeces, 50_484)
    assert.equal(j.nombreOperations, 6)
  })

  test('le document imprimable a une ligne de fond, les opérations et un total', ({ assert }) => {
    const d = documentJournal(journalDeCaisse([J]), { societe: 'BIJOU', periode: 'journée du 30/11/2026' })
    assert.equal(d.blocs.length, 1)
    assert.equal(d.blocs[0].lignes.length, 6)
    assert.equal(d.blocs[0].lignes[0][9], 50_000)
    assert.equal(d.blocs[0].pied![0][9], 51_273)
    assert.equal(d.blocs[0].notes![1], 'Comptage 50 273 — écart -1 000 (Billet manquant)')
  })
})

test.group('Récapitulatifs', () => {
  test('par nature : la sortie annulée a un net nul', ({ assert }) => {
    const r = recapitulatif(J.operations, 'nature')
    assert.deepEqual(r.lignes.map((l) => l.cle), ['reglement_client', 'sortie'])
    const sortie = r.lignes[1]
    assert.equal(sortie.nombre, 2)
    assert.equal(sortie.net, 0)
    assert.equal(r.total.net, 484 + 789 + 16_000)
  })

  test('par mode de règlement', ({ assert }) => {
    const r = recapitulatif(J.operations, 'mode')
    assert.deepEqual(
      r.lignes.map((l) => [l.cle, l.net]),
      [
        ['Chèque', 16_000],
        ['Espèces', 1_273],
      ]
    )
  })

  test('le total est la somme des lignes', ({ assert }) => {
    for (const axe of ['nature', 'mode', 'jour', 'caissier', 'compte'] as const) {
      const r = recapitulatif(J.operations, axe)
      assert.equal(r.total.entrees, r.lignes.reduce((s, l) => s + l.entrees, 0))
      assert.equal(r.total.nombre, J.operations.length)
    }
  })

  test('format des montants sans espace insécable', ({ assert }) => {
    assert.equal(formatMontant(1_272_960), '1 272 960')
    assert.equal(formatMontant(-1000), '-1 000')
    assert.equal(formatMontant(0), '0')
  })
})
