# caisse-sage-front

Interface de la caisse, en Next.js. Elle est branchée sur l'API `caisse-sage-api`.

## Une interface « Sage classique »

L'interface reprend les repères de Sage 100c, pour que les caissiers et les comptables ne soient pas dépaysés :

- une barre de titre, des menus texte (**Fichier, Structure, Traitement, Administration, Fenêtre, ?**) et une barre d'outils avec des icônes ;
- une **barre de navigation** à gauche, avec ses sections (Caisse, Traitement, Structure, Administration) et la liste des tâches de la section choisie ;
- les fenêtres ouvertes en **onglets**, et une **barre d'état** en bas (société, utilisateur, caisse, date) ;
- des **listes grises** : clic sur un en-tête pour trier, flèches pour se déplacer, Entrée ou double-clic pour ouvrir, et une ligne de totaux ;
- les boutons **Nouveau / Ouvrir / Annuler l'opération / Imprimer** en bas des fenêtres, comme dans Sage ;
- des fenêtres de saisie modales : Échap ferme, Entrée enregistre, et la touche F4 ouvre la liste de recherche d'un client ou d'un compte ;
- la police Tahoma en 12 px, des champs blancs bordés de bleu et des montants alignés à droite, sans décimales.

Le style vient de `app/globals.css`, sans bibliothèque d'interface. Les composants du cadre Sage sont dans `components/sage/`.

## Changements par rapport à la version précédente

- **`lib/store.tsx` (données simulées) est remplacé par `lib/api.ts`**, qui appelle le vrai serveur. Les écrans n'ont plus de données en dur.
- **Le style shadcn est remplacé par le thème Sage classique.** Le cahier des charges parlait de React avec shadcn. Le choix d'un thème Sage est à noter dans le compte rendu de la revue.

## Écrans

| Menu | Écran |
|---|---|
| Caisse | Ouverture, Saisie des règlements clients, Règlements fournisseurs, Mouvements de caisse (entrées et dépenses avec photo), Fermeture (comptage des billets et pièces FCFA) |
| Traitement | Contrôle et validation des journées (synthèse, opérations, comptage ; valider ou rouvrir), Transfert vers Sage (opérations prêtes, lancement, historique des lots), Rapprochement Sage (application, règlements Sage, comptabilité) |
| État | Journal de caisse et Récapitulatifs : aperçu à l'écran, impression PDF, export Excel |
| Structure | Clients, Fournisseurs, Plan comptable, Caisses, Modes de règlement (copiés de Sage, en lecture) |
| Administration | Utilisateurs, Journal d'audit (filtrable par poste), Postes de travail (nom, machine, adresse IP, dernier utilisateur ; renommer, autoriser ou bloquer), Synchronisation Sage |

## Installation

```bash
npm install
cp .env.local.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:3333/api
npm run dev                        # http://localhost:3000
```

L'API doit tourner, et son `CORS_ORIGIN` doit contenir l'adresse du frontend.

## Git

Une branche par partie, comme pour les autres :

- `frontend` : ce dossier, `caisse-sage-front` ;
- `backend` (à créer) : le dossier `caisse-sage-api`.
