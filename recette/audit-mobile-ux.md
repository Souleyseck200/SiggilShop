# Audit mobile UX public SIGGIL

Date de vérification 21 décembre 2026

## Périmètre et méthode

Contrôle manuel des vues publiques dans Chrome, en émulation iPhone 12 Pro à 390 × 844 px. Les tests ont couvert l’affichage initial, les parcours visibles et les panneaux/modales publics. Ce contrôle porte sur le front public. L’administration et l’utilisation sur un appareil physique ne sont pas couvertes.

## Vues et interactions vérifiées

- Accueil avec héros, catégories, nouveautés, favoris, raccourcis, pied de page et navigation basse.
- Catalogue avec recherche, catégories, résultats, panneau de filtres, tri, taille, prix, stock, application et réinitialisation.
- Fiche produit avec galerie, commandes de taille, guide des tailles, bouton d’ajout au panier, détails et produits associés.
- Favoris et panier, y compris les contrôles de quantité et de retrait.
- Passage du panier au paiement, sans soumission de commande.
- Page de retour Stripe `#/gracias`, testée directement car le paiement est désactivé.
- Suivi de commande, demandes de retour, conditions de livraison et confidentialité.
- Sélecteur de langue français/espagnol, dans les deux sens.

## Corrections effectuées

- Le panneau de filtres s’ouvrait sans produire d’effet à cause d’une clé de modal différente entre le catalogue et le routeur. Les clés concordent désormais.
- Le lien de suivi dans le pied de page pointait vers une route incorrecte. Il ouvre maintenant la vue de suivi.
- La grille catalogue laissait une case grise après une dernière carte seule. Le fond de cette zone est maintenant blanc.
- Les données internes de fabrication, de contact et de référencement, ainsi que les valeurs de test non pertinentes, ne sont plus exposées dans les détails publics d’un produit.
- Le bouton de fermeture des panneaux porte un libellé accessible dans la langue active.
- La langue de la page et le titre du document suivent maintenant le choix français/espagnol. Le contrôle a confirmé `lang="fr"` et `lang="es"` après chaque changement.
- L’espace sous le contenu de fiche produit tient compte de la barre d’action fixe sur mobile.

## Résultat UX mobile

Aucun débordement horizontal bloquant n’a été constaté à 390 px. Les grilles restent en deux colonnes, les panneaux bas restent dans la hauteur disponible et peuvent défiler, et la page de paiement présente son récapitulatif sans demander de données personnelles. La sélection d’une taille puis l’ajout au panier fonctionnent. Le panier résultant a été vérifié, puis le hoodie ajouté pour le test a été retiré afin de rétablir le panier initial avec le bonnet seul.

## Points encore bloqués avant ouverture commerciale

- Le paiement Stripe est désactivé. Aucune commande ne peut être payée ni confirmée depuis le site.
- Le retour Stripe ne valide pas de transaction tant que le service de confirmation sécurisé n’est pas branché.
- Les conditions de livraison et de retour restent à renseigner. La demande de retour demeure indisponible tant que le flux de commande et d’expédition n’existe pas.
- Les mesures du guide des tailles ne sont pas encore renseignées pour le hoodie testé.
- Les prix, descriptions et stocks de ce catalogue sont des données de test. Il faut les remplacer ou les valider avant une mise en production.

Ces éléments bloquent des fonctions métier. Ils ne sont pas des défauts de mise en page mobile.

## Vérifications techniques

- `npm test` réussi avec 12 tests sur 12.
- `npm run build` réussi, compilation TypeScript et build Vite inclus.
- Vite signale des directives `use client` ignorées dans des dépendances. Ces avertissements ne bloquent pas le build.
- npm signale une configuration d’environnement `http-proxy` inconnue. Le build et les tests aboutissent malgré cet avertissement.

## Conclusion

Le parcours public vérifié est utilisable sur le format mobile émulé. Les défauts de navigation, de filtre, de grille et de langue rencontrés pendant l’audit ont été corrigés et contrôlés. Le front public ne peut pas être déclaré prêt à vendre tant que Stripe, les conditions de livraison/retour et les données commerciales finales ne sont pas configurés.

## Revue ciblée supplémentaire du rendu mobile

Vérification complémentaire du héros, des catégories, de la mise en avant du bonnet et de la fiche produit à 390 × 844 px.

- Le héros gardait un mouvement horizontal pendant son zoom. L’image pouvait laisser apparaître le fond sur un bord et son cadrage coupait le visage. Le déplacement latéral a été supprimé, le zoom est désormais centré sur le modèle et la position mobile affiche son visage au centre.
- Les catégories mesuraient 48 px de haut avec une miniature de 32 px. Elles mesurent maintenant 80 px avec une miniature de 52 px et restent accessibles dans le rail horizontal.
- La mise en avant du bonnet conserve la photo, le nom, le prix et la flèche. L’image occupe maintenant la carte de manière stable et le bouton flèche reste distinct du libellé.
- Les deux commandes d’agrandissement de la fiche produit ouvrent la même visionneuse plein écran. Elle se ferme avec Échap ou son bouton de fermeture. Les commandes de navigation et le balayage sont prévus pour les produits ayant plusieurs photos.
- Les images PNG France et Espagne ont été ajoutées dans `public/media/flags/` et remplacent les émojis du sélecteur de langue.
- Les transitions de vues utilisent une légère rotation en perspective. Le logo SIGGIL reçoit une extrusion par couches et une rotation 3D continue, sans pause, dans un cadre de 68 × 52 px. Le réglage de mouvement réduit reste respecté.

## Vérification de cette revue

- Contrôle visuel manuel en émulation mobile 390 × 844 px. Héros, drapeaux, rail de catégories, carte du bonnet, fiche produit et visionneuse ont été observés.
- Le bouton d’agrandissement et l’image du produit ouvrent la visionneuse. Échap la ferme.
- Les 12 tests passent. `npm run build` réussit avec TypeScript et Vite.
- La galerie testée sur le bonnet n’a qu’une photo active pour la variante choisie. Les flèches et le balayage multi-photos n’ont donc pas été exercés sur ce produit.
- Le contrôle a été fait dans un navigateur mobile émulé. Aucun appareil physique n’a été testé.
