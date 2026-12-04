import { test } from '@japa/runner'
import {
  calculerSolde,
  verifierAction,
  verifierAnnulable,
  verifierCloture,
  verifierModifiable,
  verifierSaisie,
  type SaisieOperation,
} from '#domain/regles'
import { totalComptage } from '#domain/billetage'
import { planifierSynchro, ressembleAEspeces } from '#domain/synchro'
import { RegleMetierError } from '#domain/types'

const PARAMS = {
  comptesAutorises: {
    reglement_client: [],
    reglement_fournisseur: [],
    entree: ['1', '2', '4', '5', '7'],
    sortie: ['2', '4', '5', '6'],
  },
  justificatifObligatoire: ['sortie' as const],
  plafondOperation: 0,
}

const especes = { especes: true, actif: true }
const cheque = { especes: false, actif: true }
const client = { type: 'client' as const, actif: true, compteCollectif: '4111000' }

function code(fn: () => unknown): string | null {
  try {
    fn()
    return null
  } catch (e) {
    if (e instanceof RegleMetierError) return e.code
    throw e
  }
}

test.group('Saisie d\'une opération', () => {
  test('un règlement client en espèces correct passe', ({ assert }) => {
    const s: SaisieOperation = {
      nature: 'reglement_client',
      montant: 11111,
      libelle: 'S2 especes',
      tiers: client,
      mode: especes,
      aUnJustificatif: false,
    }
    assert.isNull(code(() => verifierSaisie(s, PARAMS)))
  })

  test('montant nul, négatif ou à virgule refusé', ({ assert }) => {
    for (const montant of [0, -5, 10.5]) {
      assert.equal(
        code(() =>
          verifierSaisie({ nature: 'reglement_client', montant, libelle: 'x', tiers: client, mode: especes, aUnJustificatif: false }, PARAMS)
        ),
        'E_MONTANT'
      )
    }
  })

  test('règlement client sans client, ou avec un fournisseur, refusé', ({ assert }) => {
    const base = { nature: 'reglement_client' as const, montant: 5000, libelle: 'x', mode: especes, aUnJustificatif: false }
    assert.equal(code(() => verifierSaisie({ ...base, tiers: null }, PARAMS)), 'E_TIERS')
    assert.equal(
      code(() => verifierSaisie({ ...base, tiers: { ...client, type: 'fournisseur' } }, PARAMS)),
      'E_TIERS'
    )
    assert.equal(code(() => verifierSaisie({ ...base, tiers: { ...client, actif: false } }, PARAMS)), 'E_TIERS')
  })

  test('règlement : le compte ne se choisit pas', ({ assert }) => {
    assert.equal(
      code(() =>
        verifierSaisie(
          { nature: 'reglement_client', montant: 5000, libelle: 'x', tiers: client, compte: { numero: '571000', actif: true }, mode: especes, aUnJustificatif: false },
          PARAMS
        )
      ),
      'E_COMPTE'
    )
  })

  test('dépense : compte de classe 6 accepté, classe 7 refusée, justificatif obligatoire', ({ assert }) => {
    const base = { nature: 'sortie' as const, montant: 6666, libelle: 'S7 depense', mode: especes }
    assert.isNull(code(() => verifierSaisie({ ...base, compte: { numero: '605000', actif: true }, aUnJustificatif: true }, PARAMS)))
    assert.equal(
      code(() => verifierSaisie({ ...base, compte: { numero: '701000', actif: true }, aUnJustificatif: true }, PARAMS)),
      'E_COMPTE'
    )
    assert.equal(
      code(() => verifierSaisie({ ...base, compte: { numero: '605000', actif: true }, aUnJustificatif: false }, PARAMS)),
      'E_JUSTIFICATIF'
    )
  })

  test('mouvement de caisse : en espèces seulement, sans tiers', ({ assert }) => {
    const base = { nature: 'entree' as const, montant: 5555, libelle: 'S6 apport', compte: { numero: '21810', actif: true }, aUnJustificatif: false }
    assert.isNull(code(() => verifierSaisie({ ...base, mode: especes }, PARAMS)))
    assert.equal(code(() => verifierSaisie({ ...base, mode: cheque }, PARAMS)), 'E_MODE')
    assert.equal(code(() => verifierSaisie({ ...base, mode: especes, tiers: client }, PARAMS)), 'E_TIERS')
  })

  test('plafond respecté', ({ assert }) => {
    const p = { ...PARAMS, plafondOperation: 100000 }
    assert.equal(
      code(() =>
        verifierSaisie({ nature: 'reglement_client', montant: 100001, libelle: 'x', tiers: client, mode: especes, aUnJustificatif: false }, p)
      ),
      'E_PLAFOND'
    )
  })
})

test.group('Solde et clôture', () => {
  test('le théorique ne compte que les espèces et tient compte des annulations', ({ assert }) => {
    const s = calculerSolde(50000, [
      { nature: 'reglement_client', montant: 11111, especes: true, contrePassation: false },
      { nature: 'reglement_client', montant: 22222, especes: false, contrePassation: false }, // chèque
      { nature: 'entree', montant: 5555, especes: true, contrePassation: false },
      { nature: 'sortie', montant: 6666, especes: true, contrePassation: false },
      { nature: 'reglement_fournisseur', montant: 1000, especes: true, contrePassation: false },
      // annulation du règlement de 11 111 : l'argent ressort
      { nature: 'reglement_client', montant: 11111, especes: true, contrePassation: true },
    ])
    assert.equal(s.entreesEspeces, 11111 + 5555)
    assert.equal(s.sortiesEspeces, 6666 + 1000 + 11111)
    assert.equal(s.theoriqueEspeces, 50000 + 5555 - 6666 - 1000)
    assert.equal(s.autresModes, 22222)
  })

  test('comptage FCFA', ({ assert }) => {
    const total = totalComptage([
      { type: 'billet', valeur: 10000, quantite: 4 },
      { type: 'billet', valeur: 500, quantite: 1 },
      { type: 'piece', valeur: 500, quantite: 2 },
      { type: 'piece', valeur: 25, quantite: 3 },
    ])
    assert.equal(total, 40000 + 500 + 1000 + 75)
    assert.equal(code(() => totalComptage([{ type: 'billet', valeur: 300, quantite: 1 }])), 'E_COUPURE')
    assert.equal(code(() => totalComptage([{ type: 'piece', valeur: 100, quantite: -1 }])), 'E_COUPURE')
    assert.equal(
      code(() =>
        totalComptage([
          { type: 'piece', valeur: 100, quantite: 1 },
          { type: 'piece', valeur: 100, quantite: 2 },
        ])
      ),
      'E_COUPURE'
    )
  })

  test('un écart exige un commentaire', ({ assert }) => {
    assert.equal(verifierCloture(48000, 48000, null), 0)
    assert.equal(code(() => verifierCloture(48000, 47000, '')), 'E_ECART_SANS_COMMENTAIRE')
    assert.equal(verifierCloture(48000, 47000, 'Pièce de 1000 manquante'), -1000)
  })
})

test.group('Droits et états', () => {
  test('un caissier ne valide pas ; on ne saisit pas sur une journée clôturée', ({ assert }) => {
    assert.equal(code(() => verifierAction('valider', 'cloturee', 'caissier')), 'E_DROIT')
    assert.isNull(code(() => verifierAction('valider', 'cloturee', 'responsable')))
    assert.equal(code(() => verifierAction('saisir', 'cloturee', 'caissier')), 'E_ETAT_JOURNEE')
    assert.equal(code(() => verifierAction('rouvrir', 'validee', 'admin')), 'E_ETAT_JOURNEE')
    assert.equal(code(() => verifierAction('saisir', 'ouverte', 'comptable')), 'E_DROIT')
  })

  test('modification et annulation', ({ assert }) => {
    assert.isNull(code(() => verifierModifiable('brouillon', false, false)))
    assert.equal(code(() => verifierModifiable('validee', false, false)), 'E_ETAT_OPERATION')
    assert.equal(code(() => verifierModifiable('brouillon', true, false)), 'E_ETAT_OPERATION')
    assert.equal(code(() => verifierAnnulable(false, true)), 'E_ETAT_OPERATION')
    assert.equal(code(() => verifierAnnulable(true, false)), 'E_ETAT_OPERATION')
  })
})

test.group('Synchronisation', () => {
  test('création, modification, désactivation', ({ assert }) => {
    const existants = new Map([
      ['DBIJOUX', { id: 1, valeurs: { sage_ct_num: 'DBIJOUX', intitule: 'Bijoux', actif: true } }],
      ['ANCIEN', { id: 2, valeurs: { sage_ct_num: 'ANCIEN', intitule: 'Ancien', actif: true } }],
      ['DORT', { id: 3, valeurs: { sage_ct_num: 'DORT', intitule: 'Dort', actif: false } }],
    ])
    const plan = planifierSynchro(
      existants,
      [
        { sage_ct_num: 'DBIJOUX', intitule: 'D Bijoux', actif: true },
        { sage_ct_num: 'NOUVEAU', intitule: 'Nouveau', actif: true },
      ],
      (l) => String(l.sage_ct_num)
    )
    assert.deepEqual(plan.aCreer.map((c) => c.sage_ct_num), ['NOUVEAU'])
    assert.deepEqual(plan.aModifier, [{ id: 1, valeurs: { intitule: 'D Bijoux' } }])
    assert.deepEqual(plan.aDesactiver, [2])
  })

  test('mode espèces deviné', ({ assert }) => {
    assert.isTrue(ressembleAEspeces('Espèces'))
    assert.isTrue(ressembleAEspeces('ESPECE'))
    assert.isFalse(ressembleAEspeces('Chèque'))
    assert.isFalse(ressembleAEspeces('Virement'))
  })
})
