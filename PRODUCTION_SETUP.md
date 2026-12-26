# Configuration de production SIGGIL

## Administration

La route privée actuelle est `https://siggilshop.vercel.app/#/sgl7f3c9a2d`.
L’URL n’est qu’une discrétion de navigation. Supabase Auth et les politiques RLS restent les contrôles d’accès.

## Confirmation du compte administrateur

Dans Supabase Auth, règle l’URL du site sur `https://siggilshop.vercel.app` et ajoute cette même origine à la liste des redirections autorisées. Ajoute aussi `http://localhost:5173` et `http://localhost:5174` pour le développement local.

La confirmation revient à la boutique Vercel. Le code consomme les jetons de confirmation, établit la session, retire les jetons de l’URL et ouvre ensuite l’administration.

## Paiement Stripe

Les Edge Functions sont déployées, mais la boutique conserve `checkout_enabled = false`. Il faut ajouter les secrets dans Supabase, sous Edge Functions puis Secrets. Ne les place pas dans GitHub, dans `.env.example` ni dans le code du navigateur.

- `SITE_URL` avec `https://siggilshop.vercel.app`
- `STRIPE_SECRET_KEY` avec la clé du mode de test pendant la recette
- `STRIPE_WEBHOOK_SECRET` avec la signature du webhook Stripe
- `RESEND_API_KEY` avec la clé du fournisseur d’e-mail autorisée
- `RESEND_FROM_EMAIL` avec une adresse expéditrice vérifiée chez Resend

Configure ensuite le webhook Stripe sur `https://dgdxvdercbfikmystyob.supabase.co/functions/v1/stripe-webhook` pour les événements `checkout.session.completed` et `checkout.session.async_payment_succeeded`.

Le paiement ne doit être activé qu’après un paiement test réussi, la réception de l’événement webhook et l’envoi d’un reçu de vérification. La fonction serveur recalcule les montants, réserve le stock, traite les paiements de manière idempotente et enregistre les reçus dans une file persistante.

## E-mails de commande

Après confirmation Stripe, le reçu est transmis à Resend avec le nom, l’adresse e-mail, la référence, les articles et les montants. Si les secrets d’e-mail sont absents ou si Resend refuse l’envoi, l’élément reste dans `siggil_email_outbox` avec son état. Depuis une commande payée, l’administration peut relancer l’envoi.

## Analytique

Les visites comptent les ouvertures de routes de la boutique, hors routes d’administration. Les vues produit et clics sont agrégés par visiteur et par jour après consentement analytique. Cela ne compte pas les requêtes HTTP des images ou des fichiers statiques.

Les exemples marqués démo sont exclus des ventes, du chiffre d’affaires et des recommandations de stock. Les recommandations actuelles sont calculées depuis les commandes payées réelles, le stock et l’intérêt produit. Elles sont déterministes et nécessitent davantage de ventes réelles pour produire des estimations utiles.

## Reçus et factures

Le document PDF est un reçu de commande. SIGGIL ne doit pas le présenter comme facture fiscale avant ajout des coordonnées légales du vendeur et des règles fiscales applicables.
