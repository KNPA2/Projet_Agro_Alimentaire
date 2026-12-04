"""
Génère la documentation de l'API à partir d'une seule description :
  - docs/api/openapi.yaml et openapi.json  (Swagger UI, Redoc, Insomnia…)
  - docs/api/caisse-sage.postman_collection.json  (Postman)

Lancer après chaque changement de route :  python docs/api/generer.py
(il faut PyYAML : pip install pyyaml)
"""
import json
import os
import uuid

import yaml

ICI = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------- briques
def ref(nom):
    return {'$ref': f'#/components/schemas/{nom}'}


def liste(schema):
    return {'type': 'array', 'items': schema}


def page(schema):
    return {
        'type': 'object',
        'properties': {'meta': ref('MetaPagination'), 'data': liste(schema)},
    }


def rep(description, schema=None, exemple=None, contenu='application/json'):
    r = {'description': description}
    if schema is not None:
        r['content'] = {contenu: {'schema': schema}}
        if exemple is not None:
            r['content'][contenu]['example'] = exemple
    return r


def corps(schema, exemple=None, contenu='application/json'):
    c = {'required': True, 'content': {contenu: {'schema': schema}}}
    if exemple is not None:
        c['content'][contenu]['example'] = exemple
    return c


def q(nom, description, schema=None, requis=False, exemple=None):
    p = {'name': nom, 'in': 'query', 'required': requis, 'description': description,
         'schema': schema or {'type': 'string'}}
    if exemple is not None:
        p['example'] = exemple
    return p


ID = {'name': 'id', 'in': 'path', 'required': True, 'schema': {'type': 'integer'}, 'description': 'Identifiant'}
DATE = {'type': 'string', 'format': 'date'}
ENTIER = {'type': 'integer'}

ERREURS = {
    '401': {'$ref': '#/components/responses/NonConnecte'},
    '403': {'$ref': '#/components/responses/Interdit'},
}
E422 = {'422': {'$ref': '#/components/responses/Invalide'}}
E404 = {'404': {'$ref': '#/components/responses/Introuvable'}}


def op(tag, resume, description, roles, reponses, parametres=None, corps_req=None, public=False, operation_id=None):
    o = {
        'tags': [tag],
        'summary': resume,
        'description': description + (f'\n\n**Rôles autorisés :** {roles}' if roles else ''),
        'responses': {**reponses, **({} if public else ERREURS)},
    }
    if operation_id:
        o['operationId'] = operation_id
    if parametres:
        o['parameters'] = parametres
    if corps_req:
        o['requestBody'] = corps_req
    if public:
        o['security'] = []
    return o


TOUS = 'tous les rôles connectés'
CAISSE = 'caissier (sa caisse), responsable, admin'
RESP = 'responsable, admin'
SUIVI = 'responsable, comptable, admin'
COMPTA = 'comptable, admin'
ADMIN = 'admin'

# ---------------------------------------------------------------- schémas
NATURES = ['reglement_client', 'reglement_fournisseur', 'entree', 'sortie']
schemas = {
    'Erreur': {
        'type': 'object',
        'description': "Toutes les erreurs ont cette forme. `field` désigne le champ fautif quand il y en a un. "
                       "Une erreur technique ne montre jamais de détail (requête, table) : seulement un message et une référence.",
        'properties': {'errors': liste({'type': 'object', 'properties': {
            'message': {'type': 'string'}, 'code': {'type': 'string'}, 'field': {'type': 'string'},
            'reference': {'type': 'string', 'description': 'Erreur technique : référence à retrouver dans le journal du serveur'}}})},
        'example': {'errors': [{'message': 'Écart de -1000 FCFA entre le comptage et le théorique : un commentaire est obligatoire.', 'code': 'E_ECART_SANS_COMMENTAIRE', 'field': 'commentaire'}]},
    },
    'MetaPagination': {'type': 'object', 'properties': {
        'total': ENTIER, 'perPage': ENTIER, 'currentPage': ENTIER, 'lastPage': ENTIER, 'firstPage': ENTIER}},
    'Utilisateur': {'type': 'object', 'properties': {
        'id': ENTIER, 'login': {'type': 'string', 'example': 'a.traore'}, 'nom': {'type': 'string', 'example': 'Awa Traoré'},
        'role': {'type': 'string', 'enum': ['caissier', 'responsable', 'comptable', 'admin']},
        'caisseId': {'type': 'integer', 'nullable': True}, 'collaborateurId': {'type': 'integer', 'nullable': True},
        'actif': {'type': 'boolean'}, 'derniereConnexion': {'type': 'string', 'format': 'date-time', 'nullable': True},
        'caisse': {'allOf': [ref('Caisse')], 'nullable': True}}},
    'Caisse': {'type': 'object', 'description': 'Copie de F_CAISSE', 'properties': {
        'id': ENTIER, 'sageCaNo': {'type': 'integer', 'example': 3}, 'intitule': {'type': 'string', 'example': 'CAIS'},
        'journalCode': {'type': 'string', 'nullable': True, 'example': 'CAIS'},
        'sageCaissierNo': {'type': 'integer', 'nullable': True}, 'actif': {'type': 'boolean'}}},
    'Tiers': {'type': 'object', 'description': 'Copie de F_COMPTET', 'properties': {
        'id': ENTIER, 'sageCtNum': {'type': 'string', 'example': 'DBIJOUX'}, 'intitule': {'type': 'string'},
        'type': {'type': 'string', 'enum': ['client', 'fournisseur']},
        'compteCollectif': {'type': 'string', 'nullable': True, 'example': '4110000'}, 'actif': {'type': 'boolean'}}},
    'Compte': {'type': 'object', 'description': 'Copie de F_COMPTEG', 'properties': {
        'id': ENTIER, 'sageCgNum': {'type': 'string', 'example': '6064000'}, 'intitule': {'type': 'string'}, 'actif': {'type': 'boolean'}}},
    'Journal': {'type': 'object', 'description': 'Copie de F_JOURNAUX', 'properties': {
        'id': ENTIER, 'sageJoNum': {'type': 'string', 'example': 'CAIS'}, 'intitule': {'type': 'string'},
        'type': ENTIER, 'compteTresorerie': {'type': 'string', 'nullable': True, 'example': '5310'}, 'actif': {'type': 'boolean'}}},
    'ModeReglement': {'type': 'object', 'description': 'Copie de P_REGLEMENT', 'properties': {
        'id': ENTIER, 'sageIndice': {'type': 'integer', 'example': 3}, 'intitule': {'type': 'string', 'example': 'Espèces'},
        'code': {'type': 'string', 'nullable': True}, 'especes': {'type': 'boolean', 'description': 'Compte dans le tiroir'},
        'actif': {'type': 'boolean'}}},
    'Collaborateur': {'type': 'object', 'description': 'Copie de F_COLLABORATEUR (caissiers)', 'properties': {
        'id': ENTIER, 'sageCoNo': ENTIER, 'nom': {'type': 'string'}, 'prenom': {'type': 'string', 'nullable': True}, 'actif': {'type': 'boolean'}}},
    'Solde': {'type': 'object', 'properties': {
        'fond': ENTIER, 'entreesEspeces': ENTIER, 'sortiesEspeces': ENTIER,
        'theoriqueEspeces': {'type': 'integer', 'description': 'fond + entrées - sorties, en espèces'},
        'autresModes': {'type': 'integer', 'description': 'Chèques, virements, mobile money'}},
        'example': {'fond': 50000, 'entreesEspeces': 16666, 'sortiesEspeces': 24166, 'theoriqueEspeces': 42500, 'autresModes': 16000}},
    'Journee': {'type': 'object', 'properties': {
        'id': ENTIER, 'caisseId': ENTIER, 'date': DATE,
        'statut': {'type': 'string', 'enum': ['ouverte', 'cloturee', 'validee']},
        'fondOuverture': ENTIER, 'ouvertePar': ENTIER, 'ouverteLe': {'type': 'string', 'format': 'date-time'},
        'theoriqueEspeces': {'type': 'integer', 'nullable': True}, 'compteEspeces': {'type': 'integer', 'nullable': True},
        'ecart': {'type': 'integer', 'nullable': True}, 'commentaireEcart': {'type': 'string', 'nullable': True},
        'clotureePar': {'type': 'integer', 'nullable': True}, 'clotureeLe': {'type': 'string', 'format': 'date-time', 'nullable': True},
        'valideePar': {'type': 'integer', 'nullable': True}, 'valideeLe': {'type': 'string', 'format': 'date-time', 'nullable': True},
        'caisse': ref('Caisse'), 'comptages': liste(ref('LigneComptage'))}},
    'LigneComptage': {'type': 'object', 'required': ['type', 'valeur', 'quantite'], 'properties': {
        'type': {'type': 'string', 'enum': ['billet', 'piece']}, 'valeur': {'type': 'integer', 'example': 10000},
        'quantite': {'type': 'integer', 'example': 4}}},
    'Operation': {'type': 'object', 'properties': {
        'id': ENTIER, 'uuid': {'type': 'string', 'format': 'uuid'}, 'caisseId': ENTIER, 'journeeId': ENTIER,
        'numero': {'type': 'integer', 'description': 'Numéro par caisse, sans trou'}, 'nature': {'type': 'string', 'enum': NATURES},
        'date': DATE, 'montant': {'type': 'integer', 'description': 'FCFA, entier positif'},
        'libelle': {'type': 'string', 'maxLength': 35}, 'reference': {'type': 'string', 'nullable': True},
        'banque': {'type': 'string', 'nullable': True}, 'tiersId': {'type': 'integer', 'nullable': True},
        'compte': {'type': 'string', 'nullable': True}, 'modeReglementId': ENTIER,
        'statut': {'type': 'string', 'enum': ['brouillon', 'validee', 'transferee', 'comptabilisee']},
        'annuleId': {'type': 'integer', 'nullable': True, 'description': "Rempli sur l'opération inverse d'une annulation"},
        'motifAnnulation': {'type': 'string', 'nullable': True}, 'aUnJustificatif': {'type': 'boolean'},
        'posteId': {'type': 'integer', 'nullable': True},
        'sageRgNo': {'type': 'integer', 'nullable': True}, 'sagePiece': {'type': 'string', 'nullable': True},
        'sageCbmarq': {'type': 'integer', 'nullable': True}, 'transfertErreur': {'type': 'string', 'nullable': True},
        'tiers': {'allOf': [ref('Tiers')], 'nullable': True}, 'modeReglement': ref('ModeReglement')}},
    'SaisieOperation': {'type': 'object', 'required': ['caisseId', 'nature', 'montant', 'libelle', 'modeReglementId'], 'properties': {
        'caisseId': {'type': 'integer', 'example': 1}, 'nature': {'type': 'string', 'enum': NATURES, 'example': 'sortie'},
        'montant': {'type': 'integer', 'minimum': 1, 'example': 6666}, 'libelle': {'type': 'string', 'maxLength': 35, 'example': 'Achat fournitures'},
        'reference': {'type': 'string', 'maxLength': 17, 'description': 'N° de chèque'}, 'banque': {'type': 'string', 'maxLength': 35},
        'tiersId': {'type': 'integer', 'description': 'Obligatoire pour un règlement'},
        'compte': {'type': 'string', 'maxLength': 13, 'description': 'Obligatoire pour une entrée ou une sortie', 'example': '6064000'},
        'modeReglementId': {'type': 'integer', 'example': 1},
        'justificatif': {'type': 'string', 'format': 'binary', 'description': 'Photo ou PDF, 5 Mo maximum. Obligatoire pour une sortie.'}}},
    'Poste': {'type': 'object', 'properties': {
        'id': ENTIER, 'identifiant': {'type': 'string', 'format': 'uuid'}, 'nom': {'type': 'string', 'nullable': True},
        'nomMachine': {'type': 'string', 'nullable': True}, 'derniereIp': {'type': 'string', 'nullable': True},
        'navigateur': {'type': 'string', 'nullable': True}, 'autorise': {'type': 'boolean'},
        'libelle': {'type': 'string', 'example': 'Caisse boutique 1'}, 'premiereVue': {'type': 'string', 'format': 'date-time'},
        'derniereVue': {'type': 'string', 'format': 'date-time'}, 'nbActions': ENTIER, 'nbOperations': ENTIER}},
    'LigneAudit': {'type': 'object', 'properties': {
        'id': ENTIER, 'userId': {'type': 'integer', 'nullable': True}, 'action': {'type': 'string', 'example': 'operation_creee'},
        'entite': {'type': 'string', 'example': 'operation'}, 'entiteId': {'type': 'integer', 'nullable': True},
        'avant': {'type': 'object', 'nullable': True}, 'apres': {'type': 'object', 'nullable': True},
        'ip': {'type': 'string', 'nullable': True}, 'posteId': {'type': 'integer', 'nullable': True},
        'createdAt': {'type': 'string', 'format': 'date-time'}, 'user': ref('Utilisateur'), 'poste': ref('Poste')}},
    'SyncRun': {'type': 'object', 'properties': {
        'id': ENTIER, 'statut': {'type': 'string', 'enum': ['en_cours', 'reussi', 'echec']},
        'detail': {'type': 'object', 'description': 'Par référentiel : ajoutés, mis à jour, mis en sommeil'},
        'message': {'type': 'string', 'nullable': True}, 'debut': {'type': 'string', 'format': 'date-time'},
        'fin': {'type': 'string', 'format': 'date-time', 'nullable': True}}},
    'JournalCaisse': {'type': 'object', 'description': 'Une section par journée, solde espèces après chaque opération', 'properties': {
        'sections': liste({'type': 'object', 'properties': {
            'journeeId': ENTIER, 'caisse': {'type': 'string'}, 'date': DATE, 'statut': {'type': 'string'}, 'fond': ENTIER,
            'lignes': liste({'type': 'object', 'properties': {
                'numero': ENTIER, 'date': DATE, 'heure': {'type': 'string'}, 'nature': {'type': 'string'}, 'libelle': {'type': 'string'},
                'tiersOuCompte': {'type': 'string'}, 'mode': {'type': 'string'}, 'entree': ENTIER, 'sortie': ENTIER,
                'soldeEspeces': ENTIER, 'statut': {'type': 'string'}, 'caissier': {'type': 'string'}, 'annulation': {'type': 'boolean'}}}),
            'totalEntrees': ENTIER, 'totalSorties': ENTIER, 'theoriqueEspeces': ENTIER,
            'compteEspeces': {'type': 'integer', 'nullable': True}, 'ecart': {'type': 'integer', 'nullable': True}}}),
        'totalEntrees': ENTIER, 'totalSorties': ENTIER, 'nombreOperations': ENTIER}},
    'Recapitulatif': {'type': 'object', 'properties': {
        'axe': {'type': 'string', 'enum': ['nature', 'mode', 'jour', 'caissier', 'compte']},
        'lignes': liste({'type': 'object', 'properties': {
            'cle': {'type': 'string'}, 'libelle': {'type': 'string'}, 'nombre': ENTIER, 'entrees': ENTIER, 'sorties': ENTIER, 'net': ENTIER}}),
        'total': {'type': 'object', 'properties': {'nombre': ENTIER, 'entrees': ENTIER, 'sorties': ENTIER, 'net': ENTIER}}}},
    'EtatSage': {'type': 'object', 'properties': {
        'ecritureActive': {'type': 'boolean', 'description': 'SAGE_ECRITURE_ACTIVE'}, 'enAttente': ENTIER, 'montantEnAttente': ENTIER,
        'parametres': {'type': 'object'}, 'differencesAttendues': {'type': 'object', 'additionalProperties': {'type': 'string'}}}},
    'Transfert': {'type': 'object', 'description': 'Un lot de transfert vers F_CREGLEMENT', 'properties': {
        'id': ENTIER, 'statut': {'type': 'string', 'enum': ['en_cours', 'termine', 'erreurs', 'echec']},
        'nbEcrites': ENTIER, 'nbRattachees': {'type': 'integer', 'description': 'Déjà présentes dans Sage (marqueur retrouvé)'},
        'nbErreurs': ENTIER, 'message': {'type': 'string', 'nullable': True},
        'detail': liste({'type': 'object', 'properties': {
            'operationId': ENTIER, 'numero': ENTIER, 'resultat': {'type': 'string', 'enum': ['ecrite', 'rattachee', 'erreur']},
            'rgNo': ENTIER, 'piece': {'type': 'string'}, 'cbMarq': ENTIER, 'message': {'type': 'string'}}}),
        'debut': {'type': 'string', 'format': 'date-time'}, 'fin': {'type': 'string', 'format': 'date-time', 'nullable': True}}},
    'Rapprochement': {'type': 'object', 'properties': {
        'id': ENTIER, 'du': DATE, 'au': DATE, 'totalApplication': ENTIER, 'totalSage': ENTIER, 'totalComptabilite': ENTIER,
        'equilibre': {'type': 'boolean'}, 'nbComptabilisees': ENTIER,
        'detail': {'type': 'object', 'properties': {
            'compte': {'type': 'object', 'additionalProperties': {'type': 'integer'}},
            'lignes': liste({'type': 'object', 'properties': {
                'operationId': {'type': 'integer', 'nullable': True}, 'numero': {'type': 'integer', 'nullable': True},
                'cbMarq': {'type': 'integer', 'nullable': True},
                'etat': {'type': 'string', 'enum': ['ok', 'non_comptabilisee', 'absente_sage', 'montant_sage_different',
                                                    'ecriture_absente', 'montant_compta_different', 'orpheline_sage']},
                'montantApp': {'type': 'integer', 'nullable': True}, 'montantSage': {'type': 'integer', 'nullable': True},
                'montantCompta': {'type': 'integer', 'nullable': True}}})}}}},
    'Comparaison': {'type': 'object', 'properties': {
        'identique': {'type': 'boolean', 'description': 'Vrai si toutes les différences sont attendues'},
        'colonnes': ENTIER,
        'differences': liste({'type': 'object', 'properties': {
            'colonne': {'type': 'string'}, 'reference': {}, 'obtenu': {}, 'attendue': {'type': 'boolean'}, 'raison': {'type': 'string'}}})}},
}

# ---------------------------------------------------------------- routes
FILTRE_PERIODE = [q('caisseId', 'Caisse (ignoré pour un caissier : toujours la sienne)', ENTIER),
                  q('du', 'Début, AAAA-MM-JJ', DATE, True, '2026-12-01'), q('au', 'Fin, AAAA-MM-JJ', DATE, True, '2026-12-01')]
FORMAT = q('format', 'json (défaut), pdf ou xlsx pour télécharger le fichier', {'type': 'string', 'enum': ['json', 'pdf', 'xlsx']})
FICHIERS = {'application/pdf': {'schema': {'type': 'string', 'format': 'binary'}},
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {'schema': {'type': 'string', 'format': 'binary'}}}

paths = {
    '/auth/login': {'post': op(
        'Session', 'Se connecter',
        "Renvoie un jeton valable 12 heures, à envoyer ensuite dans l'en-tête `Authorization: Bearer <jeton>`. "
        "Dans Swagger, le jeton est mémorisé automatiquement après cet appel ; dans Postman aussi.",
        None, {'200': rep('Connecté', {'type': 'object', 'properties': {
            'token': {'type': 'string', 'example': 'cai_MTU.xxxxxxxx'}, 'expiresAt': {'type': 'string', 'format': 'date-time'},
            'user': ref('Utilisateur')}}),
            '401': rep('Identifiant ou mot de passe incorrect, ou compte désactivé', ref('Erreur')),
            '403': rep('Poste de travail bloqué', ref('Erreur')), **E422},
        corps_req=corps({'type': 'object', 'required': ['login', 'password'], 'properties': {
            'login': {'type': 'string'}, 'password': {'type': 'string', 'format': 'password'}}},
            {'login': 'admin', 'password': 'ChangezMoi2026!'}),
        public=True, operation_id='connexion')},
    '/auth/me': {'get': op('Session', 'Utilisateur connecté', 'Le compte du jeton, avec sa caisse.', TOUS,
                           {'200': rep('OK', ref('Utilisateur'))})},
    '/auth/logout': {'post': op('Session', 'Se déconnecter', 'Supprime le jeton utilisé.', TOUS,
                                {'200': rep('OK', {'type': 'object', 'properties': {'ok': {'type': 'boolean'}}})})},
    '/auth/mot-de-passe': {'post': op('Session', 'Changer son mot de passe', '8 caractères au moins.', TOUS,
                                      {'200': rep('OK'), **E422},
                                      corps_req=corps({'type': 'object', 'required': ['actuel', 'nouveau'], 'properties': {
                                          'actuel': {'type': 'string', 'format': 'password'}, 'nouveau': {'type': 'string', 'format': 'password', 'minLength': 8}}}))},
    '/poste': {'get': op('Session', 'Poste de travail courant', "Le poste reconnu grâce à l'en-tête `X-Poste` (null s'il manque).", TOUS,
                         {'200': rep('OK', {'allOf': [ref('Poste')], 'nullable': True})})},

    '/parametres': {'get': op('Référentiels', 'Paramètres de saisie', 'Natures, coupures FCFA, comptes autorisés par nature, règles du justificatif.', TOUS,
                              {'200': rep('OK', {'type': 'object'})})},
    '/caisses': {'get': op('Référentiels', 'Caisses', 'Copie de F_CAISSE. Un caissier ne voit que la sienne.', TOUS, {'200': rep('OK', liste(ref('Caisse')))})},
    '/caisses/{id}/journee': {'get': op('Journées', "État d'une caisse", "Journée ouverte, solde théorique et fond repris de la dernière clôture.", TOUS,
                                        {'200': rep('OK', {'type': 'object', 'properties': {
                                            'caisse': ref('Caisse'), 'journee': {'allOf': [ref('Journee')], 'nullable': True},
                                            'solde': {'allOf': [ref('Solde')], 'nullable': True}, 'fondRepris': {'type': 'integer', 'nullable': True},
                                            'derniereJournee': {'allOf': [ref('Journee')], 'nullable': True}}}), **E404}, [ID])},
    '/tiers': {'get': op('Référentiels', 'Clients et fournisseurs', 'Copie de F_COMPTET, 100 par page.', TOUS,
                         {'200': rep('OK', page(ref('Tiers')))},
                         [q('type', 'client ou fournisseur', {'type': 'string', 'enum': ['client', 'fournisseur']}),
                          q('q', 'Début du code ou partie du nom', exemple='DBI'), q('actifs', '1 = actifs seulement', {'type': 'string', 'enum': ['1']}),
                          q('page', 'Page', ENTIER)])},
    '/comptes': {'get': op('Référentiels', 'Comptes généraux', 'Copie de F_COMPTEG. Avec `nature`, seulement les comptes autorisés pour cette nature.', TOUS,
                           {'200': rep('OK', page(ref('Compte')))},
                           [q('nature', 'Filtre par nature', {'type': 'string', 'enum': NATURES}), q('q', 'Début du numéro ou partie du nom'),
                            q('actifs', '1 = actifs seulement', {'type': 'string', 'enum': ['1']}), q('page', 'Page', ENTIER)])},
    '/modes-reglement': {'get': op('Référentiels', 'Modes de règlement', 'Copie de P_REGLEMENT.', TOUS, {'200': rep('OK', liste(ref('ModeReglement')))})},
    '/modes-reglement/{id}': {'patch': op('Administration', 'Dire si un mode compte dans le tiroir', 'Les modes « espèces » entrent dans le solde théorique.', ADMIN,
                                          {'200': rep('OK', ref('ModeReglement')), **E422},
                                          [ID], corps({'type': 'object', 'required': ['especes'], 'properties': {'especes': {'type': 'boolean'}}}, {'especes': True}))},
    '/journaux': {'get': op('Référentiels', 'Journaux', 'Copie de F_JOURNAUX.', TOUS, {'200': rep('OK', liste(ref('Journal')))})},

    '/journees': {
        'get': op('Journées', 'Historique des journées', '50 par page, la plus récente en premier.', TOUS,
                  {'200': rep('OK', page(ref('Journee'))), **E422},
                  [q('caisseId', 'Caisse', ENTIER), q('statut', 'Statut', {'type': 'string', 'enum': ['ouverte', 'cloturee', 'validee']}),
                   q('du', 'Début', DATE), q('au', 'Fin', DATE), q('page', 'Page', ENTIER)]),
        'post': op('Journées', 'Ouvrir la caisse',
                   "Le fond est repris du montant compté à la dernière clôture. `fond` ne sert qu'à la toute première ouverture d'une caisse. "
                   "Refusé si une journée est déjà ouverte (verrou sur la caisse).", CAISSE,
                   {'201': rep('Journée ouverte', ref('Journee')), '409': rep('Déjà ouverte', ref('Erreur')), **E422},
                   corps_req=corps({'type': 'object', 'required': ['caisseId'], 'properties': {
                       'caisseId': ENTIER, 'fond': {'type': 'integer', 'minimum': 0, 'nullable': True}}}, {'caisseId': 1}))},
    '/journees/{id}': {'get': op('Journées', "Détail d'une journée", 'Avec le solde et le comptage.', TOUS,
                                 {'200': rep('OK', {'type': 'object', 'properties': {'journee': ref('Journee'), 'solde': ref('Solde')}}), **E404}, [ID])},
    '/journees/{id}/cloture': {'post': op('Journées', 'Clôturer avec comptage',
                                          "Comptage par billets et pièces FCFA. Un écart avec le théorique exige un commentaire d'au moins 5 caractères.", CAISSE,
                                          {'200': rep('Journée clôturée', {'type': 'object', 'properties': {'journee': ref('Journee'), 'solde': ref('Solde')}}), **E422}, [ID],
                                          corps({'type': 'object', 'required': ['comptage'], 'properties': {
                                              'comptage': liste(ref('LigneComptage')), 'commentaire': {'type': 'string', 'nullable': True}}},
                                              {'comptage': [{'type': 'billet', 'valeur': 10000, 'quantite': 4}, {'type': 'billet', 'valeur': 1000, 'quantite': 2},
                                                            {'type': 'piece', 'valeur': 500, 'quantite': 1}], 'commentaire': 'Billet de 1000 manquant'}))},
    '/journees/{id}/reouverture': {'post': op('Journées', 'Rouvrir une journée clôturée', 'Motif obligatoire, tracé dans l\'audit.', RESP,
                                              {'200': rep('OK', ref('Journee')), **E422}, [ID],
                                              corps({'type': 'object', 'required': ['motif'], 'properties': {'motif': {'type': 'string', 'minLength': 5}}},
                                                    {'motif': 'Erreur de comptage'}))},
    '/journees/{id}/validation': {'post': op('Journées', 'Valider une journée',
                                             'La journée est verrouillée et ses opérations passent de « brouillon » à « validée » : elles deviennent transférables vers Sage.', RESP,
                                             {'200': rep('OK', ref('Journee')), **E422}, [ID])},

    '/operations': {
        'get': op('Opérations', 'Liste des opérations', '100 par page.', TOUS, {'200': rep('OK', page(ref('Operation'))), **E422},
                  [q('journeeId', 'Journée', ENTIER), q('caisseId', 'Caisse', ENTIER), q('nature', 'Nature', {'type': 'string', 'enum': NATURES}),
                   q('natures', 'Plusieurs natures séparées par des virgules', exemple='entree,sortie'),
                   q('statut', 'Statut', {'type': 'string', 'enum': ['brouillon', 'validee', 'transferee', 'comptabilisee']}),
                   q('du', 'Début', DATE), q('au', 'Fin', DATE), q('recherche', 'Libellé, référence ou tiers'), q('page', 'Page', ENTIER)]),
        'post': op('Opérations', 'Saisir une opération',
                   "Règlement client ou fournisseur, entrée ou sortie de caisse, dans la journée ouverte. Envoyé en multipart à cause de la photo du justificatif "
                   "(obligatoire pour une sortie). Le numéro est attribué sans trou, sous verrou.", CAISSE,
                   {'201': rep('Enregistrée en brouillon', ref('Operation')), **E422},
                   corps_req={'required': True, 'content': {
                       'multipart/form-data': {'schema': ref('SaisieOperation')},
                       'application/json': {'schema': ref('SaisieOperation'), 'example': {
                           'caisseId': 1, 'nature': 'entree', 'montant': 5555, 'libelle': 'Apport du gérant', 'compte': '4550000', 'modeReglementId': 1}}}})},
    '/operations/{id}': {
        'get': op('Opérations', "Détail d'une opération", '', TOUS, {'200': rep('OK', ref('Operation')), **E404}, [ID]),
        'put': op('Opérations', 'Modifier une opération', 'Seulement en brouillon, dans une journée ouverte.', CAISSE,
                  {'200': rep('OK', ref('Operation')), **E422}, [ID],
                  {'required': True, 'content': {'multipart/form-data': {'schema': ref('SaisieOperation')}, 'application/json': {'schema': ref('SaisieOperation')}}})},
    '/operations/{id}/annulation': {'post': op('Opérations', 'Annuler une opération',
                                               "Crée l'opération inverse (contre-passation) dans la journée ouverte : rien n'est jamais effacé.", CAISSE,
                                               {'201': rep('Opération inverse créée', ref('Operation')), **E422}, [ID],
                                               corps({'type': 'object', 'required': ['motif'], 'properties': {'motif': {'type': 'string', 'minLength': 5}}},
                                                     {'motif': 'Erreur de montant'}))},
    '/operations/{id}/justificatif': {'get': op('Opérations', 'Télécharger le justificatif', 'Photo ou PDF joint à la saisie.', TOUS,
                                                {'200': {'description': 'Le fichier', 'content': {'application/octet-stream': {'schema': {'type': 'string', 'format': 'binary'}}}}, **E404}, [ID])},

    '/rapports/journal': {'get': op('Rapports', 'Journal de caisse',
                                    'Une section par journée : fond, opérations avec le solde espèces après chacune, théorique, comptage, écart. Un an au plus.', TOUS,
                                    {'200': {'description': 'JSON, ou le fichier si format=pdf|xlsx',
                                             'content': {'application/json': {'schema': ref('JournalCaisse')}, **FICHIERS}}, **E422},
                                    FILTRE_PERIODE + [FORMAT])},
    '/rapports/recapitulatif': {'get': op('Rapports', 'Récapitulatif', 'Totaux regroupés selon un axe.', TOUS,
                                          {'200': {'description': 'JSON, ou le fichier si format=pdf|xlsx',
                                                   'content': {'application/json': {'schema': ref('Recapitulatif')}, **FICHIERS}}, **E422},
                                          FILTRE_PERIODE + [q('axe', 'Regroupement', {'type': 'string', 'enum': ['nature', 'mode', 'jour', 'caissier', 'compte']}, exemple='nature'), FORMAT])},

    '/sage/etat': {'get': op('Transfert Sage', 'État du transfert', "Écriture active ou non, nombre et montant des opérations en attente.", SUIVI,
                             {'200': rep('OK', ref('EtatSage'))}, [q('caisseId', 'Caisse', ENTIER)])},
    '/sage/a-transferer': {'get': op('Transfert Sage', 'Opérations prêtes', 'Opérations « validées » des journées validées, pas encore dans Sage.', SUIVI,
                                     {'200': rep('OK', liste(ref('Operation')))},
                                     [q('caisseId', 'Caisse', ENTIER), q('du', 'Début', DATE), q('au', 'Fin', DATE)])},
    '/sage/transferts': {
        'get': op('Transfert Sage', 'Historique des lots', 'Les 50 derniers.', SUIVI, {'200': rep('OK', liste(ref('Transfert')))}),
        'post': op('Transfert Sage', 'Lancer un transfert',
                   "Écrit chaque opération prête dans F_CREGLEMENT de la copie Sage (RG_No = MAX+1, pièce de P_COLREGLEMENT, marqueur anti-doublon CS<caisse>-<numéro>). "
                   "Refusé tant que SAGE_ECRITURE_ACTIVE=false. Relancer ne crée jamais de doublon.", COMPTA,
                   {'201': rep('Lot terminé', ref('Transfert')), '422': rep('Écriture désactivée ou lot déjà en cours', ref('Erreur'))},
                   corps_req=corps({'type': 'object', 'properties': {
                       'caisseId': ENTIER, 'du': DATE, 'au': DATE, 'operationIds': liste(ENTIER)}}, {'du': '2026-12-01', 'au': '2026-12-01'}))},
    '/sage/transferts/{id}': {'get': op('Transfert Sage', "Détail d'un lot", 'Résultat de chaque opération.', SUIVI, {'200': rep('OK', ref('Transfert')), **E404}, [ID])},
    '/sage/rapprochements': {
        'get': op('Transfert Sage', 'Historique des rapprochements', '', SUIVI, {'200': rep('OK', liste(ref('Rapprochement')))}),
        'post': op('Transfert Sage', 'Lancer un rapprochement',
                   "Compare application, F_CREGLEMENT et F_ECRITUREC ; les opérations retrouvées en comptabilité passent en « comptabilisée ».", SUIVI,
                   {'201': rep('OK', ref('Rapprochement')), **E422},
                   corps_req=corps({'type': 'object', 'required': ['du', 'au'], 'properties': {'caisseId': ENTIER, 'du': DATE, 'au': DATE}},
                                   {'du': '2026-12-01', 'au': '2026-12-01'}))},
    '/sage/rapprochements/{id}': {'get': op('Transfert Sage', "Détail d'un rapprochement", 'Avec l\'état de chaque opération.', SUIVI,
                                            {'200': rep('OK', ref('Rapprochement')), **E404}, [ID])},
    '/sage/comparaison': {'get': op('Transfert Sage', 'Test de comparaison',
                                    "Compare deux lignes F_CREGLEMENT (une saisie dans Sage, une écrite par l'application), ou une opération à sa ligne Sage. "
                                    "« identique » est vrai si seules diffèrent les colonnes attendues (RG_No, pièce, heure, marqueur…).", COMPTA,
                                    {'200': rep('OK', ref('Comparaison')), **E422},
                                    [q('reference', 'cbMarq de la ligne saisie dans Sage', ENTIER), q('obtenu', "cbMarq de la ligne écrite par l'application", ENTIER),
                                     q('operation', "Ou : id d'une opération transférée", ENTIER)])},

    '/audit': {'get': op('Audit et postes', "Journal d'audit",
                         "Toutes les actions, avec l'utilisateur, l'adresse IP, le poste de travail et l'état avant/après. Non modifiable (trigger PostgreSQL).", SUIVI,
                         {'200': rep('OK', page(ref('LigneAudit'))), **E422},
                         [q('entite', 'operation, journee, user, poste, transfert…'), q('entiteId', 'Id de l\'élément', ENTIER), q('userId', 'Utilisateur', ENTIER),
                          q('posteId', 'Poste de travail', ENTIER), q('action', 'Action'), q('du', 'Début', DATE), q('au', 'Fin', DATE), q('page', 'Page', ENTIER)])},
    '/postes': {'get': op('Audit et postes', 'Postes de travail', "Chaque ordinateur qui a utilisé l'application, avec son nombre d'actions et d'opérations.", SUIVI,
                          {'200': rep('OK', {'type': 'object', 'properties': {'approbationObligatoire': {'type': 'boolean'}, 'postes': liste(ref('Poste'))}})})},
    '/postes/{id}': {'patch': op('Audit et postes', 'Nommer, autoriser ou bloquer un poste', '', ADMIN,
                                 {'200': rep('OK', ref('Poste')), **E422}, [ID],
                                 corps({'type': 'object', 'properties': {'nom': {'type': 'string', 'nullable': True, 'maxLength': 60}, 'autorise': {'type': 'boolean'}}},
                                       {'nom': 'Caisse boutique 1', 'autorise': True}))},

    '/utilisateurs': {
        'get': op('Administration', 'Utilisateurs', '', ADMIN, {'200': rep('OK', liste(ref('Utilisateur')))}),
        'post': op('Administration', 'Créer un utilisateur', '', ADMIN, {'201': rep('Créé', ref('Utilisateur')), **E422},
                   corps_req=corps({'type': 'object', 'required': ['login', 'nom', 'password', 'role'], 'properties': {
                       'login': {'type': 'string', 'pattern': '^[a-z0-9._-]+$'}, 'nom': {'type': 'string'},
                       'password': {'type': 'string', 'format': 'password', 'minLength': 8},
                       'role': {'type': 'string', 'enum': ['caissier', 'responsable', 'comptable', 'admin']},
                       'caisseId': {'type': 'integer', 'nullable': True}, 'collaborateurId': {'type': 'integer', 'nullable': True}}},
                       {'login': 'a.traore', 'nom': 'Awa Traoré', 'password': 'Caisse2026!', 'role': 'caissier', 'caisseId': 1}))},
    '/utilisateurs/{id}': {'put': op('Administration', 'Modifier un utilisateur',
                                     'Désactiver un compte ou changer son mot de passe coupe ses sessions.', ADMIN,
                                     {'200': rep('OK', ref('Utilisateur')), **E422}, [ID],
                                     corps({'type': 'object', 'properties': {
                                         'nom': {'type': 'string'}, 'password': {'type': 'string', 'format': 'password'},
                                         'role': {'type': 'string', 'enum': ['caissier', 'responsable', 'comptable', 'admin']},
                                         'caisseId': {'type': 'integer', 'nullable': True}, 'collaborateurId': {'type': 'integer', 'nullable': True},
                                         'actif': {'type': 'boolean'}}}, {'actif': False}))},
    '/collaborateurs': {'get': op('Administration', 'Caissiers Sage', 'Copie de F_COLLABORATEUR, pour lier un utilisateur à son caissier Sage.', ADMIN,
                                  {'200': rep('OK', liste(ref('Collaborateur')))})},
    '/synchro': {
        'get': op('Administration', 'Historique des synchronisations', 'Les 30 dernières.', ADMIN, {'200': rep('OK', liste(ref('SyncRun')))}),
        'post': op('Administration', 'Synchroniser les référentiels', 'Copie caisses, caissiers, tiers, comptes, journaux et modes depuis la copie Sage.', ADMIN,
                   {'200': rep('Réussie', ref('SyncRun')), '409': rep('Déjà en cours', ref('Erreur')), '502': rep('Échec côté Sage', ref('SyncRun'))})},
    '/synchro/test': {'get': op('Administration', 'Tester la connexion à Sage', '', ADMIN, {'200': rep('OK', {'type': 'object'})})},
}

spec = {
    'openapi': '3.0.3',
    'info': {
        'title': 'API Caisse Sage 100c',
        'version': '0.3.0',
        'description': (
            "API de l'application de caisse qui remplace la Saisie de caisse décentralisée (SCD) de Sage 100c.\n\n"
            "**Pour tester :**\n"
            "1. Appeler `POST /auth/login` (section Session) avec `admin` / `ChangezMoi2026!`.\n"
            "2. Le jeton est mémorisé automatiquement (bouton Authorize). Sinon, le copier dans Authorize.\n"
            "3. Ouvrir une caisse (`POST /journees`), saisir des opérations, clôturer, valider, puis consulter les rapports.\n\n"
            "Montants en FCFA, entiers. Dates au format AAAA-MM-JJ. Chaque requête porte aussi l'en-tête `X-Poste` "
            "(identifiant du poste de travail) pour le journal d'audit."
        ),
        'contact': {'name': 'KOUAHO N\'Guetta Paul Arnaud'},
    },
    'servers': [{'url': '/api', 'description': 'Ce serveur'}, {'url': 'http://localhost:3333/api', 'description': 'Développement'}],
    'tags': [
        {'name': 'Session', 'description': 'Connexion, jeton, mot de passe'},
        {'name': 'Référentiels', 'description': 'Données copiées de Sage par la synchronisation (lecture)'},
        {'name': 'Journées', 'description': 'Ouverture, clôture avec comptage, réouverture, validation'},
        {'name': 'Opérations', 'description': 'Règlements clients et fournisseurs, entrées et sorties de caisse'},
        {'name': 'Rapports', 'description': 'Journal de caisse et récapitulatifs, en JSON, PDF ou Excel'},
        {'name': 'Transfert Sage', 'description': 'Écriture dans F_CREGLEMENT, rapprochement, tests de comparaison'},
        {'name': 'Audit et postes', 'description': "Qui a fait quoi, quand, depuis quel ordinateur"},
        {'name': 'Administration', 'description': 'Utilisateurs, modes de règlement, synchronisation'},
    ],
    'security': [{'jeton': []}],
    'paths': paths,
    'components': {
        'securitySchemes': {'jeton': {'type': 'http', 'scheme': 'bearer', 'description': 'Jeton reçu de POST /auth/login (commence par cai_)'}},
        'schemas': schemas,
        'responses': {
            'NonConnecte': rep('Pas connecté, ou jeton expiré', ref('Erreur')),
            'Interdit': rep("Rôle insuffisant, ou poste de travail bloqué", ref('Erreur')),
            'Invalide': rep('Donnée invalide ou règle métier non respectée', ref('Erreur')),
            'Introuvable': rep('Élément inexistant', ref('Erreur')),
        },
    },
}

# ---------------------------------------------------------------- Postman
EXEMPLES_VALEURS = {'id': '1'}


def exemple_schema(s):
    """Fabrique un exemple de corps à partir d'un schéma simple."""
    if '$ref' in s:
        return exemple_schema(schemas[s['$ref'].split('/')[-1]])
    if 'example' in s:
        return s['example']
    if s.get('type') == 'object':
        return {k: exemple_schema(v) for k, v in s.get('properties', {}).items() if k in s.get('required', [])}
    if s.get('type') == 'integer':
        return 1
    if s.get('type') == 'boolean':
        return True
    if s.get('type') == 'array':
        return []
    return ''


def postman():
    dossiers = {t['name']: {'name': t['name'], 'description': t['description'], 'item': []} for t in spec['tags']}
    for chemin, methodes in paths.items():
        for methode, o in methodes.items():
            url_chemin = chemin.replace('{id}', ':id')
            segments = [s for s in url_chemin.strip('/').split('/')]
            requete = {
                'method': methode.upper(),
                'header': [],
                'url': {'raw': '{{baseUrl}}' + url_chemin, 'host': ['{{baseUrl}}'], 'path': segments},
                'description': o['description'],
            }
            vars_chemin = [p for p in o.get('parameters', []) if p['in'] == 'path']
            if vars_chemin:
                requete['url']['variable'] = [{'key': 'id', 'value': '1', 'description': 'Identifiant'}]
            params = [p for p in o.get('parameters', []) if p['in'] == 'query']
            if params:
                requete['url']['query'] = [{'key': p['name'], 'value': str(p.get('example', '')), 'description': p['description'],
                                            'disabled': not p.get('required') and 'example' not in p} for p in params]
                actifs = [f"{x['key']}={x['value']}" for x in requete['url']['query'] if not x['disabled']]
                if actifs:
                    requete['url']['raw'] += '?' + '&'.join(actifs)
            rb = o.get('requestBody')
            if rb:
                if 'application/json' in rb['content']:
                    c = rb['content']['application/json']
                    corps_ex = c.get('example', exemple_schema(c['schema']))
                    requete['header'].append({'key': 'Content-Type', 'value': 'application/json'})
                    requete['body'] = {'mode': 'raw', 'raw': json.dumps(corps_ex, ensure_ascii=False, indent=2),
                                       'options': {'raw': {'language': 'json'}}}
            if o.get('security') == []:
                requete['auth'] = {'type': 'noauth'}
            item = {'name': o['summary'], 'request': requete}
            if o.get('operationId') == 'connexion':
                item['event'] = [{'listen': 'test', 'script': {'type': 'text/javascript', 'exec': [
                    "// Mémorise le jeton pour toutes les requêtes suivantes",
                    "pm.test('Connexion réussie', () => pm.response.to.have.status(200));",
                    "const r = pm.response.json();",
                    "if (r.token) { pm.collectionVariables.set('token', r.token); }",
                ]}}]
            dossiers[o['tags'][0]]['item'].append(item)
    return {
        'info': {
            '_postman_id': str(uuid.uuid5(uuid.NAMESPACE_URL, 'caisse-sage-api')),
            'name': 'API Caisse Sage 100c',
            'description': spec['info']['description'].replace('Swagger', 'Postman'),
            'schema': 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
        },
        'auth': {'type': 'bearer', 'bearer': [{'key': 'token', 'value': '{{token}}', 'type': 'string'}]},
        'event': [{'listen': 'prerequest', 'script': {'type': 'text/javascript', 'exec': [
            "// Identifie Postman comme un poste de travail dans le journal d'audit",
            "pm.request.headers.upsert({ key: 'X-Poste', value: pm.collectionVariables.get('poste') });",
        ]}}],
        'variable': [
            {'key': 'baseUrl', 'value': 'http://localhost:3333/api'},
            {'key': 'token', 'value': ''},
            {'key': 'poste', 'value': str(uuid.uuid5(uuid.NAMESPACE_URL, 'postman-caisse-sage'))},
        ],
        'item': [d for d in dossiers.values() if d['item']],
    }


if __name__ == '__main__':
    with open(os.path.join(ICI, 'openapi.yaml'), 'w', encoding='utf-8') as f:
        f.write('# Généré par docs/api/generer.py — ne pas modifier à la main\n')
        yaml.dump(spec, f, allow_unicode=True, sort_keys=False, width=140)
    with open(os.path.join(ICI, 'openapi.json'), 'w', encoding='utf-8') as f:
        json.dump(spec, f, ensure_ascii=False, indent=2)
    with open(os.path.join(ICI, 'caisse-sage.postman_collection.json'), 'w', encoding='utf-8') as f:
        json.dump(postman(), f, ensure_ascii=False, indent=2)
    nb = sum(len(m) for m in paths.values())
    print(f'{nb} routes documentées')
