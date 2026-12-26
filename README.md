# SiggilShop

Boutique en ligne SIGGIL et interface d’administration mono-propriétaire. Le dépôt contient l’application React, les modules de gestion, les migrations Supabase et un jeu de données de démonstration.

## Stack

- React 19, TypeScript, Vite et Tailwind CSS 4
- Supabase Auth, Postgres, REST et Storage
- Motion, Recharts, Phosphor Icons et React PDF

## Lancer en local

1. Installer Node.js 22 ou une version compatible avec le stripping TypeScript natif.
2. Copier `.env.example` vers `.env.local` et renseigner l’URL Supabase, la clé publishable et l’adresse propriétaire.
3. Installer les dépendances avec `npm ci`.
4. Lancer `npm run dev`.

Commandes de vérification

- `npm test`
- `npm run build`
- `npm start` pour servir le build localement

## Supabase

Appliquer les fichiers de `supabase/migrations` dans l’ordre de leur nom. Pour initialiser un nouveau projet, remplacer `replace-with-owner-email@example.com` dans `20261220163000_siggil_first_owner_allowlist.sql` par la même adresse que `VITE_OWNER_AUTH_EMAIL`. Le bucket public `siggil-product-media` héberge les images utilisées par la boutique. Le fichier `supabase/seeds/siggil_demo_data.sql` crée des données fictives cohérentes pour la démonstration. Ne pas l’exécuter sur une base contenant des commandes réelles.

L’accès à l’administration repose sur Supabase Auth et les appartenances actives de `siggil_admin_memberships`. Les routes masquées ne remplacent pas les contrôles d’accès de la base.

## État des paiements

Le checkout Stripe n’est pas activé. Les données de commandes et de finance créées par le seed sont des exemples, sans transfert d’argent. Les PDF générés sont des reçus de commande. Une facture fiscale nécessite les informations légales et fiscales du vendeur.

## Organisation

- `src/admin/` regroupe les vues et outils d’administration
- `src/` contient la vitrine et ses composants partagés
- `supabase/migrations/` décrit le schéma et les règles d’accès
- `supabase/seeds/` contient les données de démonstration
- `tests.mjs` vérifie les règles de commande, stock et navigation
