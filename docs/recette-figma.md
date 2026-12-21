# Recette Figma de PlateMate

## Couverture des cadres prêts pour le développement

Les 21 cadres ordinateur et les 14 cadres mobiles marqués prêts pour le développement ont été comparés aux captures du navigateur à 1 440 et 393 px. Les données proviennent de l’API simulée. La comparaison porte sur la disposition, les proportions, la typographie et les états représentés. Elle ne valide pas les écrans hébergés par Auth0 ou Stripe.

Dans `frontend`, lancer `npm run build` puis `npm run test:browser` avec `PM_FIGMA=1` et `PM_QA_DIR` défini sur un dossier de sortie. Ce mode masque la barre de défilement pour donner au contenu toute la largeur du cadre et utilise un menu de quatre plats. Sans `PM_FIGMA`, la suite conserve ses contrôles à 320, 390 et 1 440 px.

| Cadres desktop Ready for dev | Captures ou comportement vérifié |
| --- | --- |
| À propos `516:2247` | `a-propos` |
| Explorer `371:725` | `explorer-public-live`, avec `explorer-connected-live` pour la variante connectée |
| Devenir hôte `448:984` | `devenir-hote`, lecture et FAQ testées en navigateur |
| Menu `460:371` | `experience`, ordre du ticket vérifié après le menu sur mobile |
| Candidature `722:1467`, `722:1620`, `722:1713`, `722:1782` | `host-application-1` à `host-application-4` |
| Confirmation du profil `995:7471` | `profile-confirmation` |
| Connexion `516:2813` | `login` et `login-error`. La saisie se déroule dans Auth0 Universal Login |
| Création de repas `986:6967` | `creation-empty`, `creation` et cinq captures mobile à 393 px |
| Création du profil `516:2871`, `516:2976`, `516:3108` | `profile-step-1` à `profile-step-3` |
| Portefeuille hôte `745:5032` | `portefeuille-hote`, disposition des soldes et historique vérifiés |
| Profil hôte et invité `769:5506`, `778:2253` | `mon-profil-hote`, `mon-profil-invite` |
| Mes repas invité et hôte `793:2402`, `815:2783` | `meals-guest-accepted`, `meals-host-populated` |
| Mes repas vides `942:5355`, `942:5537` | `meals-empty-guest`, `meals-empty-host` |

Les profils conservent leurs contrôles de confidentialité, les actions sur les données et la limite de présentation de 1 000 caractères. La candidature hôte confie les justificatifs à Stripe. Le portefeuille garde l’actualisation manuelle. Le pied de page conserve le plan du site et la charte hôte. Ces choix et le volume des données modifient la hauteur de certains écrans. Les états de chargement et d’erreur sans cadre dédié ne sont pas tous couverts.

## Création de repas

Le cadre [Création de repas vide](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=986-6967) mesure 3 211 px de haut à 1 440 px de large. La page connectée avec l’API simulée mesure 3 260 px sur la même largeur.

Les cinq sections commencent à 270, 922, 1 254, 1 922 et 2 384 px, comme dans la maquette. La dernière inclut le code postal, la ville, une aide sur les langues et un volet pour les régimes, les allergènes et les centres d’intérêt. Le champ des langues existe déjà dans Figma.

`PM_QA_DIR` permet à `npm run test:browser` dans `frontend` de produire les captures et les mesures de cette page.

### Références mobiles

Les 14 cadres mobiles prêts pour le développement ont été comparés à 393 px. Les références À propos, Devenir hôte, profils, portefeuille et ajout d’un plat sont des maquettes de travail. La suite navigateur contrôle également les parcours à 390 et 1440 px.

| Écran | Référence mobile |
| --- | --- |
| Accueil | [1199:5249](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1199-5249) |
| Explorer public et connecté | [1203:1028](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1203-1028), [1205:1137](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1205-1137) |
| Menu | [1211:5276](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1211-5276) |
| Devenir hôte | [1213:5855](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1213-5855) |
| À propos | [1215:6488](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1215-6488) |
| Portefeuille | [1230:9165](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=1230-9165) |
| Profils hôte et invité | `1262:6019`, `1262:6590` |
| Création de repas | `1217:7118`, `1223:5098`, `1223:5471`, `1223:5844`, `1223:6217` |
| Ajout d’un plat | `1218:1682` |
| Après le repas (invité) | `1226:8092`, `1227:1781`, `1227:1784`, `1227:1787` |
| Après le repas (hôte) | `1230:8755` |

La création de repas affiche une étape à la fois sur mobile. Les captures `creation-mobile-393-step-1` à `-5` utilisent un brouillon rechargé. La suite vérifie les champs requis, le retour arrière, l’aperçu, le montant de la commission et la reprise de publication après erreur. L’ajout et la modification dans la fenêtre `creation-dish-393` isolent les changements jusqu’à validation. Les régimes et allergènes du plat restent distincts des critères du repas entier. Le volet des options conserve la description, la photo, le choix du service et les valeurs personnalisées. La dernière étape permet de modifier le code postal et la ville. Si l’un des deux manque, les champs sont visibles immédiatement.

Les captures `aftermeal-mobile-393-step-1` à `-4` couvrent confirmation, notes, avis et pourboire. Le test vérifie la conservation des réponses, le signalement et l’envoi à la dernière étape. Le récapitulatif hôte est contrôlé séparément.

## Connexion

Le [cadre Connexion](https://www.figma.com/design/qtiIzlBfRLB3xK20yCRfuj?node-id=516-2813) affiche Google et Apple. Le MVP délègue le formulaire d'inscription et de connexion à Auth0 Universal Login et utilise la connexion par adresse e-mail. Voir [Décisions produit](decisions.md#arbitrages-du-mvp).

## Profils invité et hôte

Sur mobile, le profil invité regroupe les hôtes rencontrés et les cuisines découvertes. Le nombre de repas et la date d’inscription figurent sous le nom. Le badge dépend du statut de vérification renvoyé par le serveur. Le crayon ouvre les champs de localisation ou les réglages de consentement de la section choisie. Seuls les centres d’intérêt sélectionnés pour le profil public sont partagés.

Sur ordinateur et mobile, la carte « Ma table » résume les données enregistrées. La modification redonne le focus au crayon après enregistrement ou annulation. Les préférences d’invité restent accessibles dans un volet. La jauge de l’hôte reprend le calcul du serveur (prénom, nom, ville, langues, ambiances et centres d’intérêt). Elle indique 100 % pour tout profil qui remplit ces six champs obligatoires, indépendamment de la vérification d’identité.

## Menu et réservation

Le ticket apparaît après le menu sur mobile et à côté sur ordinateur. Les dates suivent le fuseau de Paris. Le total est le prix par personne multiplié par le nombre d’invités. La référence du repas laisse place au numéro de demande après l’envoi. Les moyennes et les avis affichés sur la fiche concernent uniquement les repas organisés en tant qu’hôte. La même règle s’applique à la note du profil et de la réservation dans « Mes repas ». Un critère sans note ne produit aucune moyenne.

La suite navigateur avec API simulée contrôle le changement de date, la capacité, le calcul du prix, le tri et la pagination des avis, la récupération après erreur et le blocage d’un second envoi. Si un créneau se remplit pendant la saisie, le bouton d’actualisation permet de recharger les places disponibles. Les tests d’intégration vérifient séparément les avis et les statistiques dans PostgreSQL.

## À propos

Sur mobile, les six portraits sont disposés en deux colonnes. Le bloc « Assistance PlateMate » précède le pied de page et utilise l’adresse des mentions légales. La suite vérifie le lien sur ordinateur et sur mobile.

## Explorer, Devenir hôte et portefeuille

- Sur mobile, Explorer affiche l’adresse sur toute la largeur, la date et la cuisine sur la même ligne et le bouton de recherche en pleine largeur. Les cartes publiques et connectées affichent l'affiche et les détails côte à côte. La suite vérifie la connexion, les liens de détail, la pagination, les erreurs, les résultats vides et la réinitialisation des filtres.
- Sur les déploiements Vercel Preview uniquement (`VERCEL_ENV=preview`), le catalogue propose huit tables marquées « Démo ». Les quatre premières précèdent les repas enregistrés. Les quatre autres suivent ces repas. Les exemples sont définis dans `backend/mvp/src/services/preview-tables.ts`, sans écriture en base. Les fiches n’ont ni créneau, ni paiement, ni messagerie. Un filtre de date ou un profil qui déclare une allergie ou une intolérance exclut ces exemples.
- Les trois repas « TEST SANDBOX » de la recette Stripe sont masqués par identifiant sur l’accueil et dans Explorer en préproduction. Les liens directs et l’historique restent accessibles. Les autres repas, même avec le même titre, restent visibles.
- Devenir hôte mobile : tailles de titres, hauteur de la photo, marges du lecteur et de la FAQ rapprochées du cadre Figma. La suite navigateur contrôle l'ouverture de la FAQ et le chargement de la vidéo.
- Portefeuille hôte mobile : le solde disponible précède les autres soldes et l'historique s'affiche en cartes. La suite contrôle cet ordre à 390 px, le tableau à 1440 px et les filtres avec l'API simulée.
