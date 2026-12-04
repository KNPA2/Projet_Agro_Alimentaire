/*
| Tests de comparaison : les lignes construites par l'application sont
| comparées aux lignes relevées dans les captures Profiler.
| Fin d'étape 5 : « identiques, hors différences attendues ».
*/
import { test } from '@japa/runner'
import {
  COLONNES_F_CREGLEMENT,
  ErreurTransfert,
  heureSage,
  ligneCreglement,
  marqueur,
  pieceSuivante,
  valeurSql,
  type ContexteCaisse,
  type OperationATransferer,
} from '#domain/sage_creglement'
import { comparerLignes, normaliser, verifierNumerotation } from '#domain/comparaison'
import { estMarqueur, rapprocher } from '#domain/rapprochement'

const GUID = '{77384016-921F-472F-B56D-1D563B7DDF3C}'
const CAIS: ContexteCaisse = { caNo: 3, journal: 'CAIS', compteTresorerie: '5310', caissierNo: 4 }

/* INSERT capturé le 09/11 : sortie de 14 000 en espèces, libellé « test », compte 21810 */
const VALEURS_0911 = [2, null, '2026-11-09', '', 'test', 14000, 0, 3, 0, 0, 0, null, 2, 0, 0, 'CAIS', '5310',
  '1753-01-01', '21810', 4, '000153105', '2', 3, 3, 4, 4, 0, 0, 0, 1, 0, null, '1753-01-01', null, null, 0, 0, 1,
  0, 0, 0, 'COLS', GUID]
const REF_0911 = Object.fromEntries(COLONNES_F_CREGLEMENT.map((c, i) => [c, VALEURS_0911[i]]))

/* Règlement client par chèque du 13/11 (colonnes relevées) */
const REF_1311 = {
  RG_No: 7, CT_NumPayeur: 'DBIJOUX', RG_Libelle: 'CHQ N°1', RG_Montant: 16000, RG_MontantDev: 0,
  N_Reglement: 1, RG_Type: 0, RG_TypeReg: 0, CG_Num: '4110000', RG_Piece: '7',
}

const sortie0911: OperationATransferer = {
  numero: 12, nature: 'sortie', montant: 14000, libelle: 'test', reference: null, date: '2026-11-09',
  heure: '15:31:05', contrePassation: false, tiers: null, compte: '21810', modeSageIndice: 3,
}

const cheque1311: OperationATransferer = {
  numero: 13, nature: 'reglement_client', montant: 16000, libelle: 'CHQ N°1', reference: null, date: '2026-11-13',
  heure: '10:02:00', contrePassation: false, tiers: { ctNum: 'DBIJOUX', compteCollectif: '4110000' }, compte: null,
  modeSageIndice: 1,
}

test.group('Ligne F_CREGLEMENT — comparaison aux captures', () => {
  test('sortie du 09/11 : identique hors différences attendues', ({ assert }) => {
    const l = ligneCreglement(sortie0911, CAIS, { rgNo: 41, piece: '19' }, {
      cbCreateur: 'COLS', cbCreationUser: GUID, valide: 0, rgReference: 'marqueur', contrePassation: 'negatif',
    })
    const r = comparerLignes(REF_0911, l)
    assert.isTrue(r.identique)
    assert.equal(r.colonnes, 43)
    assert.deepEqual(r.differences.map((d) => d.colonne), ['RG_No', 'RG_Reference', 'RG_Piece', 'RG_Valide'])
  })

  test('sortie du 09/11 avec les réglages « comme Sage » : seuls les numéros diffèrent', ({ assert }) => {
    const l = ligneCreglement(sortie0911, CAIS, { rgNo: 2, piece: '2' }, {
      cbCreateur: 'COLS', cbCreationUser: GUID, valide: 1, rgReference: 'reference', contrePassation: 'negatif',
    })
    const r = comparerLignes(REF_0911, l)
    assert.equal(r.differences.length, 0)
  })

  test('règlement client par chèque du 13/11 : identique hors différences attendues', ({ assert }) => {
    const l = ligneCreglement(cheque1311, CAIS, { rgNo: 7, piece: '7' })
    const r = comparerLignes(REF_1311, l)
    assert.equal(r.differences.length, 0)
  })

  test('règlement : CG_NumCont nul et date d’échéance = date (trace_test)', ({ assert }) => {
    const l = ligneCreglement(cheque1311, CAIS, { rgNo: 7, piece: '7' })
    assert.isNull(l.CG_NumCont)
    assert.equal(l.RG_DateEchCont, '2026-11-13')
    assert.equal(l.CT_NumPayeurOrig, 'DBIJOUX')
  })

  test('une différence non attendue est signalée', ({ assert }) => {
    const l = ligneCreglement({ ...sortie0911, compte: '21310' }, CAIS, { rgNo: 2, piece: '2' })
    const r = comparerLignes(REF_0911, l)
    assert.isFalse(r.identique)
    const d = r.differences.find((x) => x.colonne === 'CG_Num')!
    assert.isFalse(d.attendue)
  })

  test('entrée : RG_TypeReg 5 ; fournisseur : RG_Type 1', ({ assert }) => {
    assert.equal(ligneCreglement({ ...sortie0911, nature: 'entree' }, CAIS, { rgNo: 1, piece: '1' }).RG_TypeReg, 5)
    const f = ligneCreglement({ ...cheque1311, nature: 'reglement_fournisseur', tiers: { ctNum: 'FOURN', compteCollectif: '4010000' } }, CAIS, { rgNo: 1, piece: '1' })
    assert.equal(f.RG_Type, 1)
    assert.equal(f.RG_TypeReg, 0)
  })

  test('annulation : montant négatif', ({ assert }) => {
    assert.equal(ligneCreglement({ ...sortie0911, contrePassation: true }, CAIS, { rgNo: 1, piece: '1' }).RG_Montant, -14000)
  })

  test('libellé coupé à 35 caractères', ({ assert }) => {
    const l = ligneCreglement({ ...sortie0911, libelle: 'x'.repeat(50) }, CAIS, { rgNo: 1, piece: '1' })
    assert.equal(String(l.RG_Libelle).length, 35)
  })

  test('tiers sans compte collectif : erreur claire', ({ assert }) => {
    try {
      ligneCreglement({ ...cheque1311, tiers: { ctNum: 'X', compteCollectif: null } }, CAIS, { rgNo: 1, piece: '1' })
      assert.isTrue(false)
    } catch (e) {
      assert.isTrue(e instanceof ErreurTransfert)
      assert.equal((e as ErreurTransfert).code, 'E_COMPTE')
    }
  })
})

test.group('Formats Sage', () => {
  test('RG_Heure', ({ assert }) => {
    assert.equal(heureSage('15:31:05'), '000153105')
    assert.equal(heureSage('08:05:00'), '000080500')
  })
  test('compteur de pièce', ({ assert }) => {
    assert.equal(pieceSuivante('7'), '8')
    assert.equal(pieceSuivante('RG00099'), 'RG00100')
    assert.equal(pieceSuivante('A999'), 'A1000')
  })
  test('marqueur anti-doublon', ({ assert }) => {
    assert.equal(marqueur(3, 123), 'CS3-000123')
    assert.isTrue(estMarqueur('CS3-000123'))
    assert.isFalse(estMarqueur('CHQ 1234'))
  })
  test('dates envoyées en AAAAMMJJ', ({ assert }) => {
    assert.equal(valeurSql('RG_Date', '2026-11-30'), '20261130')
    assert.equal(valeurSql('RG_Libelle', '2026-11-30'), '2026-11-30')
  })
  test('normalisation des valeurs relues', ({ assert }) => {
    assert.equal(normaliser('2026-11-30T00:00:00.000Z'), '2026-11-30')
    assert.equal(normaliser(GUID.toLowerCase()), GUID.slice(1, -1))
    assert.equal(normaliser('14000.000000'), 14000)
    assert.equal(normaliser('test   '), 'test')
  })
})

test.group('Numérotation en concurrence', () => {
  test('suite continue sans doublon', ({ assert }) => {
    const r = verifierNumerotation([3, 1, 2, 4].map((n) => ({ rgNo: 100 + n, piece: String(20 + n) })))
    assert.isTrue(r.ok)
  })
  test('doublon et trou détectés', ({ assert }) => {
    const r = verifierNumerotation([
      { rgNo: 101, piece: 'RG0021' },
      { rgNo: 101, piece: 'RG0022' },
      { rgNo: 103, piece: 'RG0022' },
    ])
    assert.isFalse(r.ok)
    assert.deepEqual(r.doublonsRgNo, [101])
    assert.deepEqual(r.doublonsPiece, ['RG0022'])
    assert.deepEqual(r.trousRgNo, [102])
  })
})

test.group('Rapprochement', () => {
  const ops = [
    { id: 1, numero: 1, montant: 14000, cbMarq: 50, marqueur: 'CS3-000001' },
    { id: 2, numero: 2, montant: 16000, cbMarq: 51, marqueur: 'CS3-000002' },
    { id: 3, numero: 3, montant: 500, cbMarq: 52, marqueur: 'CS3-000003' },
    { id: 4, numero: 4, montant: 900, cbMarq: 99, marqueur: 'CS3-000004' },
  ]
  const sage = [
    { cbMarq: 50, RG_Reference: 'CS3-000001', RG_Montant: 14000, RG_Compta: 1, EC_No: 700 },
    { cbMarq: 51, RG_Reference: 'CS3-000002', RG_Montant: 16000, RG_Compta: 0, EC_No: 0 },
    { cbMarq: 52, RG_Reference: 'CS3-000003', RG_Montant: 600, RG_Compta: 0, EC_No: 0 },
    { cbMarq: 60, RG_Reference: 'CS3-000077', RG_Montant: 1000, RG_Compta: 0, EC_No: 0 },
    { cbMarq: 61, RG_Reference: 'CHQ 12', RG_Montant: 3000, RG_Compta: 0, EC_No: 0 },
  ]
  test('chaque cas reçoit son état', ({ assert }) => {
    const r = rapprocher(ops, sage, [{ EC_No: 700, montant: 14000 }], estMarqueur)
    assert.deepEqual(
      r.lignes.map((l) => l.etat),
      ['ok', 'non_comptabilisee', 'montant_sage_different', 'absente_sage', 'orpheline_sage']
    )
    assert.deepEqual(r.aComptabiliser, [{ operationId: 1, ecNo: 700 }])
    assert.isFalse(r.equilibre)
    assert.deepEqual(r.totaux, { application: 31400, sage: 31600, comptabilite: 14000 })
  })
  test('tout concorde', ({ assert }) => {
    const r = rapprocher(ops.slice(0, 2), sage.slice(0, 2), [{ EC_No: 700, montant: 14000 }], estMarqueur)
    assert.isTrue(r.equilibre)
  })
})
