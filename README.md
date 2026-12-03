# Jeux en avion — dossier de conception et état du projet

## Objectif

Deux personnes jouent sur deux iPhone en mode avion, sans Internet, avec Bluetooth activé. Jeux envisagés : UNO et SKYJO classiques. L'installation et la première autorisation Bluetooth se font avant le vol. L'utilisation des radios reste soumise aux consignes de la compagnie.

## État réel — 3 décembre 2026

- **Prototype iOS Bluetooth : code source fourni**, création/recherche d'un service BLE et échange de messages courts. Aucun Mac, compilateur Xcode ou iPhone n'est disponible ici : code non compilé et fonctionnement radio non vérifié.
- **Moteur SKYJO : première version indépendante**, exécutable avec Node.js, et trois tests automatisés réussis. Une interface web locale permet de jouer à tour de rôle sur un seul appareil ; elle n'est pas reliée au code Swift.
- **Moteur UNO : première version programmée** avec tests sur le paquet, les tours à deux et le +4. La conformité complète et certains cas limites restent à valider.
- L'ensemble **n'est pas une application jouable sur deux téléphones** et n'est pas prêt pour le vol. Il n'y a ni reconnexion automatique, ni sauvegarde, ni authentification de la partie.

## Pourquoi une application iOS ?

Une PWA sait conserver ses ressources pour fonctionner hors ligne, mais Safari sur iPhone ne fournit pas nativement Web Bluetooth. Core Bluetooth, utilisé par une application native, permet de créer un service BLE et de s'y connecter. Deux iPhone évitent le problème d'interopérabilité Android. On ne suppose pas qu'une API de proximité choisit exclusivement Bluetooth ; ici, le prototype utilise directement Core Bluetooth. Sources : [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API), [Apple Core Bluetooth](https://developer.apple.com/documentation/corebluetooth/cbperipheralmanager).

## Prototype à installer sur deux iPhone

Prérequis : un Mac avec Xcode, deux iPhone, un identifiant Apple et une signature iOS valide. L'accès à TestFlight et les conditions de signature varient selon le compte Apple. Le simulateur ne remplace pas l'essai radio sur des appareils physiques.

1. Dans Xcode, créer un projet **iOS App**, interface SwiftUI, langage Swift, par exemple `AvionJeux`.
2. Remplacer le fichier d'application généré et son ContentView par le contenu unique de `ios/AvionJeuxApp.swift` ; supprimer les fichiers Swift générés qui définiraient une deuxième entrée `@main` ou un deuxième `ContentView`.
3. Dans les propriétés Info de la cible, ajouter `Privacy - Bluetooth Always Usage Description` (`NSBluetoothAlwaysUsageDescription`) avec le texte : « Le Bluetooth permet de relier les deux téléphones pour jouer sans Internet. »
4. Dans Signing & Capabilities, choisir son équipe et un identifiant de bundle unique, puis compiler et installer sur chaque iPhone. Accepter les autorisations requises.
5. En mode avion, activer uniquement le Bluetooth. Garder les applications au premier plan. Sur l'un toucher **Créer**, sur l'autre **Rejoindre**. Attendre « Connecté », puis envoyer des messages courts dans les deux sens.
6. Couper le Bluetooth ou verrouiller un téléphone, puis réessayer manuellement avec les boutons. Noter les modèles, versions iOS, étapes, délais et erreurs.

Ce prototype se connecte au **premier service trouvé** : aucun code de confirmation ni chiffrement applicatif ne sont implémentés. Ne pas l'utiliser pour des données sensibles ni à proximité d'autres instances non fiables. Les messages sont découpés selon la taille acceptée par la connexion et limités à 16 Ko. Les envois ne constituent pas une garantie de livraison : un accusé de réception applicatif reste à développer. Le bouton Arrêter ne conserve pas de partie.

## Spécification des jeux

### SKYJO classique

Référence : [notice Magilano](https://digitalassets.sallinggroup.com/image/upload/f45176eeeb808d1afe6412fef0db9e27.pdf). 150 cartes : cinq −2, quinze 0 et dix de chaque valeur −1 et 1 à 12. Chaque joueur reçoit douze cartes face cachée en quatre colonnes de trois, et en révèle deux. La somme révélée la plus élevée commence la première manche ; ce prototype départage une égalité en faisant commencer le joueur 0. Le joueur ayant terminé la manche précédente commence la suivante.

À son tour, le joueur prend la carte visible de la défausse et l'échange obligatoirement avec une case de sa grille, ou pioche une carte cachée puis choisit de l'échanger ou de la défausser et retourner une de ses cartes cachées. Trois cartes visibles égales dans une colonne sont retirées et placées sur la défausse après la carte échangée. Après qu'un joueur révèle toutes ses cartes restantes, l'autre dispose d'un dernier tour. Les cartes restantes sont révélées, les colonnes complètes sont retirées, puis les valeurs sont additionnées. Si celui qui a terminé n'a pas strictement le plus petit score, son score positif est doublé. À 100 points cumulés ou plus pour un joueur, le plus petit total gagne.

Le moteur `game/skyjo.mjs` modélise ces actions. Il mélange la défausse en conservant la carte supérieure lorsque la pioche est vide. Sa fonction `view` masque les cartes cachées et la pioche ; l'hôte conserve néanmoins l'état complet. Il faut encore étendre les tests (toutes les fins de manche, égalités, reprise, épuisement, cartes négatives et tests de propriétés), intégrer l'interface et vérifier les cas non précisés par la notice.

### UNO

Référence choisie pour l'étude : [notice Mattel HPP33, 112 cartes](https://service.mattel.com/instruction_sheets/HPP33-Eng.pdf). Cette édition contient quatre jokers personnalisables ; décider explicitement s'ils sont exclus et si le paquet de base sera de 108 cartes. Sept cartes par joueur ; poser une carte de même couleur, chiffre ou symbole, ou un joker approprié. On peut piocher même avec une carte jouable ; seule la carte tout juste piochée peut alors être jouée durant ce tour. Les +2, passe-tour et inversions doivent être traités pour deux joueurs ; le +4 ne se joue légalement que sans carte de la couleur active, et sa contestation entraîne la pénalité prévue par la notice. Annonce UNO, pénalité, carte d'ouverture, fin sur une carte de pénalité et reconstitution de pioche exigent des tests dédiés. La partie classique totalise les points jusqu'à 500 ; le cumul des pénalités est une variante, pas une hypothèse par défaut.

Le comportement exact de l'inversion à deux et des cas de contestation en fin de manche doit être validé contre la notice de l'édition finalement retenue. Ne pas prétendre que toutes les éditions utilisent les mêmes cartes ou règles.

## Architecture cible

- Interface iOS : écrans d'accueil, salon, jeu, score et reprise.
- Transport : Core Bluetooth BLE, un périphérique GATT hôte et un central. Permissions et cycles de vie au premier plan documentés ; tester les interruptions iOS en conditions réelles.
- Protocole : version, identifiant de session, identifiants de message, numéro de coup, accusés, erreurs et limites de taille ; fragmentation pour les messages supérieurs aux limites BLE ; contrôle de flux et reprise.
- L'hôte arbitre les actions, conserve l'état complet et transmet à chacun uniquement sa vue autorisée. Un code de confirmation ou QR et un canal protégé restent à concevoir et auditer. Un hôte modifié pourra toutefois inspecter les secrets de la partie.
- Sauvegarde locale atomique après coup confirmé et réconciliation lors d'une reconnexion. La perte ou suppression des données de l'hôte reste à traiter.
- Moteur des règles séparé du transport et de l'interface, versions de règles explicites et tests reproductibles.

## Jalons restants

1. Compiler le prototype avec Xcode et valider découverte, échange, pertes et permissions sur les deux iPhone, mode avion/Bluetooth uniquement.
2. Ajouter sélection du pair, code de confirmation, authentification/chiffrement, traitement des délais, reconnexion et journal des événements.
3. Choisir la stratégie d'intégration du moteur : porter les règles en Swift ou embarquer JavaScript dans une WebView avec pont natif. Le code JavaScript présent n'est pas intégré à SwiftUI.
4. Terminer et tester le moteur SKYJO, interface des deux joueurs, persistance, synchronisation et reprise.
5. Implémenter et tester UNO et ses règles à deux, puis le relier au même protocole.
6. Effectuer des parties complètes, tests de déconnexion et d'installation sur les deux modèles d'iPhone, puis choisir un canal de distribution.

## Vérification locale du moteur

Avec Node.js 18 ou supérieur :

```sh
node tests/skyjo.test.mjs
```

Les tests ne prouvent pas le bon fonctionnement sur iPhone ou la conformité exhaustive aux règles.

## Droits et diffusion

UNO et SKYJO sont des marques de leurs détenteurs respectifs. Avant toute distribution, vérifier les droits sur les noms, graphismes et éventuelles adaptations avec les ayants droit ; le projet ne contient pas leurs visuels officiels. Cette note n'est pas un avis juridique.

## Essayer l’interface locale

Depuis le dossier `avion-jeux`, démarrer `python3 -m http.server 3000`, puis ouvrir `http://localhost:3000/web/`. Les joueurs se passent le même écran ; cette interface de développement n'est pas installable hors ligne et ne se connecte pas au Bluetooth. Ne pas s'en servir comme preuve de fonctionnement sur deux iPhone.

Le moteur UNO utilise 108 cartes. Il permet de contester un +4, mais ne montre pas encore la main du joueur contesté comme l'indique la notice ; l'annonce UNO et sa fenêtre de contestation sont simplifiées. Il faut vérifier tous les cas de fin et d'ouverture, le score, les règles d'égalité et l'expérience avant de considérer cette version complète.

Les essais automatiques se lancent avec `node tests/skyjo.test.mjs` et `node tests/uno.test.mjs`.

## Avancement Bluetooth — transmission et arbitrage

Le prototype `ios/AvionJeuxApp.swift` segmente désormais les messages UTF-8 selon la taille de paquet négociée, reconstitue les messages terminés par un saut de ligne et met les envois en file. La file est abandonnée en cas de déconnexion : il n'existe pas encore d'accusé applicatif ni de reprise automatique. L'affichage « Moi » signifie seulement que l'envoi a été placé en file, pas qu'il a été reçu. Les retours à la ligne et les messages de plus de 16 Ko sont refusés.

Le module `game/session.mjs` prépare un hôte d'arbitrage : validation des actions et de leur révision, déduplication des identifiants et transmission d'une vue qui masque la pioche et les cartes privées. Vérification : `node tests/session.test.mjs`.

**Ces deux composants ne sont pas encore reliés** : le prototype iOS envoie toujours des messages de test, pas des coups ; aucune partie ne peut encore se jouer entre les deux iPhone. Il reste à intégrer l'interface web dans l'application iOS, créer le pont entre Core Bluetooth et JavaScript, relier le protocole de session à l'interface, ajouter les accusés et la reconnexion, puis compiler et tester sur les deux appareils. La sélection du premier appareil découvert n'est pas authentifiée : ne pas transmettre de données sensibles. Aucun test Core Bluetooth ni compilation iOS n'a été possible dans cet environnement Linux.

## Intégration iOS Bluetooth — dernière mise à jour

Le projet [Cabine.xcodeproj](Cabine.xcodeproj) comprend l'interface web, son pont WebKit/Core Bluetooth et les moteurs. Sur Mac, ouvrir le projet dans Xcode, sélectionner la cible **Cabine**, puis dans **Signing & Capabilities** choisir son équipe et modifier l'identifiant de bundle `com.example.cabine` si nécessaire. Installer sur chacun des deux iPhone. Les fichiers `web` et `game` sont copiés automatiquement dans l'application pendant la compilation ; le jeu ne dépend pas d'un serveur au moment de l'utilisation.

Dans l'application, choisir **Créer une partie** sur un iPhone et **Rejoindre** sur l'autre, autoriser le Bluetooth, puis choisir un jeu côté hôte. Les actions de l'invité sont validées par l'hôte ; ce dernier transmet une vue masquée à l'autre appareil. En cas de coup sans réponse, une resynchronisation est demandée après cinq secondes. Si la connexion tombe, le bouton de reconnexion relance le rôle Bluetooth et l'hôte conserve la partie tant que son application reste ouverte.

**État de vérification :** cette intégration est écrite et la logique JavaScript est testée, mais le projet Xcode, le chargement WebKit et Core Bluetooth n'ont pas pu être compilés ni essayés sur iPhone ici. La reconnexion reste expérimentale : aucune sauvegarde durable si l'hôte ferme l'app, aucun accusé garantissant la livraison, pas de sélection ni confirmation du partenaire, et pas de mécanisme cryptographique applicatif. Ne pas considérer le jeu prêt pour un vol avant une validation sur les deux appareils. Les descriptions précédentes indiquant que les composants ne sont pas reliés sont dépassées.

## Vérification et animations

L'interface comprend des apparitions, une illustration animée, un retour visuel au toucher et une animation de fin de manche. Le réglage système « Réduire les animations » est respecté ; toutes les ressources restent locales. Les tests `node tests/ui.test.mjs` simulent le DOM et vérifient l'accueil ainsi que le début de partie des deux jeux. Ils complètent les tests des moteurs et du protocole, sans remplacer un test dans WebKit ou sur des iPhone physiques. Le serveur d'aperçu et Chromium ont été bloqués par les permissions de l'environnement : le rendu et les animations n'ont donc pas été vérifiés visuellement ici.

## État de vérification avant essai sur iPhone

L'icône iOS se trouve dans `ios/Assets.xcassets` et le bouton Règles affiche une aide directement dans le jeu. Les animations respectent le réglage de réduction des mouvements. Les tests Node couvrent plusieurs cas de pioche, de pénalité, de fin de manche, de masquage et de synchronisation ; les lancer avec `for f in tests/*.test.mjs; do node "$f" || exit 1; done`.

La conformité exhaustive des jeux n'est pas garantie. Pour UNO, la révélation de la main pendant une contestation du +4 et la fenêtre d'annonce UNO restent simplifiées ; certains cas de fin, départ et égalités doivent être vérifiés. Pour SKYJO, le départ en cas d'égalité initiale utilise le joueur 1 par convention. Les règles affichées sont un résumé, pas une preuve de conformité complète.

La première compilation Xcode, le rendu WebKit, les connexions Bluetooth sur les deux iPhone, les reprises après interruption et la distribution TestFlight restent à vérifier. L'hôte doit rester ouvert : sa fermeture fait perdre la partie ; la connexion au premier périphérique détecté n'est pas authentifiée. Ne pas considérer le jeu prêt pour un vol avant une partie complète en mode avion sur les deux appareils. Vérifier les droits sur les noms et jeux avant toute publication.

## Règles et animations — révision

La référence UNO à 108 cartes est la [notice Mattel 53641](https://service.mattel.com/instruction_sheets/53641.pdf) et, pour les règles à deux, la [notice Mattel 42003](https://service.mattel.com/instruction_sheets/42003-Eng.pdf). La référence SKYJO classique est la [notice Magilano](https://digitalassets.sallinggroup.com/image/upload/f45176eeeb808d1afe6412fef0db9e27.pdf). Les éditions et règles maison peuvent différer.

Lors d’une contestation de +4, la main au moment du coup est montrée au seul joueur qui conteste ; les pénalités et la fin sur +4 sont testées. La pioche et le retournement des cartes disposent d’animations CSS locales et respectent le réglage de réduction des mouvements. Le résultat final affiche le gagnant selon le score cumulé.

Reste à valider : tirage du premier donneur UNO (l’application choisit actuellement un donneur fixe), convention en cas d’égalité des deux cartes SKYJO révélées, fenêtre de signalement UNO dans toutes les situations, animation/rendu dans WebKit, reconnexion et partie complète sur appareils. Les tests ne prouvent pas la conformité exhaustive.
