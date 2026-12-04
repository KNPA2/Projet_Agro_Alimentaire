/*
| Point d'entrée des commandes Ace (`node ace ...`).
| Ne pas modifier : il charge ts-node pour exécuter le TypeScript, puis bin/console.ts.
*/
import 'ts-node-maintained/register/esm'

await import('./bin/console.js')
