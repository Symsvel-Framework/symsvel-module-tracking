# Tracking

Documentation développeur.

## Traductions Svelte

Pour chaque scope Svelte du module (bo, app, front), placer les dictionnaires dans `<scope>/src/lib/translations/<lang>.ts` uniquement si des libellés sont nécessaires. Format obligatoire : `export default {"title":"Texte"} as const;` (objet JSON strict, pas de code TypeScript exécuté par Tooling). Clé publique : `<scope>.tracking.<key>`. Tooling déploie les fichiers sous `<scope>/src/lib/translations/tracking/<lang>.ts`, puis Languages persiste les clés après migrations. Le dossier initial est vide ; ne pas inventer de clés.

## État du chantier (27/11/2026)

Catalogue de traceurs tiers et chargement conditionnel dans App/Front, jamais dans BO.

Voir [ADR 0001](../adr/0001-architecture.md) pour le périmètre cible et les décisions à valider.

`Consent/TrackingPolicy` refuse toute portée non App/Front, un catalogue de scopes invalide, un module désactivé ou une autorisation absente. Les tests couvrent ces refus. Aucun chargement de script, API ou stockage de consentement n'est encore raccordé.

Validation : composer qa puis CI, intégration et crash-tests XT avant publication fonctionnelle.

## Catalogue interne : première brique

`Catalog/TrackerDefinition` porte les métadonnées validées : identifiant stable, fournisseur, nom, finalité, description, URL HTTPS de confidentialité sans identifiants, scopes App/Front, état et révision positive. Les données de configuration technique sont séparées et validées par le registre des fournisseurs autorisés. `TrackerCatalog` refuse les doublons, filtre de manière déterministe les entrées actives du scope et vérifie la révision courante. Le BO ne peut jamais être un scope de chargement ; les scopes inconnus ne renvoient rien. Une révision ancienne, une entrée inactive ou hors scope n'autorise aucun chargement. Ces classes ne constituent pas une API publique, ne prouvent pas le consentement et ne réalisent aucune requête réseau. Les traductions, le chargement des scripts et le raccordement GDPR restent à implémenter.

## Fournisseurs et identifiants techniques (27/11/2026)

`Provider/TrackerProviderRegistry` collecte les services tagués `symsvel.tracking.provider`. Le module fournit les validateurs natifs `google-analytics` (identifiant GA4 préfixé G-) et `meta-pixel` (identifiant décimal non nul). `Catalog/TrackerConfiguration` associe la définition d'un traceur à son identifiant normalisé par le fournisseur déclaré ; un fournisseur inconnu, une déclaration dupliquée ou un identifiant invalide est refusé. Le BO ne doit jamais accepter de snippet JavaScript. Ces validations syntaxiques ne confirment pas l'existence d'un compte externe ni son propriétaire. Un adaptateur supplémentaire doit être développé dans le code et enregistré explicitement comme service Symfony ; son intégration front devra également être prévue et testée. GTM est volontairement absent du registre tant que le contrôle des tags internes et de leurs consentements n'est pas garanti. Aucun script n'est exécuté par ces classes. La persistance et l'API BO utilisent la configuration validée ; les tests de consentement et de chargement restent requis.

## Persistance et administration BO (27/11/2026)

La migration Schema `Version20261127120001` crée la table `symsvel_tracking_catalog`, déclarée dans module.json. Le dépôt DBAL `TrackerRepository` stocke les métadonnées et l'identifiant technique public validé, avec deux booléens de scope (app/front), un état et une révision. `TrackerAdministration` crée un ID aléatoire non recyclé, actif à la révision 1. La mise à jour exige la révision attendue et incrémente systématiquement celle-ci, même pour un changement de libellé ; une édition concurrente est refusée. Il n'existe pas de suppression physique à ce stade : désactiver préserve l'identité et évite la réutilisation d'un ancien consentement. Les écritures utilisent des paramètres DBAL typés, aucun SQL spécifique à un SGBD.

API BO : `GET /apibo/tracking` (ACL tracking:list, catalogue, fournisseurs et can_manage), `POST /apibo/tracking` (tracking:manage, création active, HTTP 201), `PUT /apibo/tracking/{id}` (tracking:manage, remplacement des champs et état, révision obligatoire, HTTP 409 en cas de conflit). Les champs de création sont provider, identifier, name, purpose, description, privacy_url, scopes ; la modification ajoute active et revision. Aucune entrée BO dans les scopes, aucun snippet. Les réponses ne sont pas mises en cache. Les tests SQLite utilisent la migration réelle et contrôlent les écritures, les révisions, les ACL et les refus. Le CT sur les quatre SGBD demeure nécessaire. L'interface BO est livrée ; l'API publique, le consentement GDPR et les loaders ne sont pas encore raccordés. Une entrée active en BDD ne provoque donc aucune requête tierce.

## Interface BO (27/11/2026)

Le module déclare un panneau facultatif `settingsPanel` dans navigation.ts (probe GET /apibo/tracking, ACL tracking:list) et conserve la route /tracking sans entrée dédiée dans le menu. Le tableau réutilise DataTable, recherche, tri et pagination ; le formulaire Modal utilise InputField, Dropdown, Button et Alert du BO, avec choix App/Front seulement. La création transmet les champs éditables sans active ni revision ; la modification et l'activation/désactivation transmettent la révision attendue. Un 409 indique une édition concurrente, sans écraser le catalogue. Dictionnaires FR/EN sous bo/src/lib/translations et surcharge par generatedTranslation. L'interface est statique et ne charge aucun SDK. CI assemble le module dans le BO hôte dev, vérifie TypeScript/lint/build et exécute les tests unitaires de présentation. CT navigateur et intégration GDPR restent requis.

Correctif du contrôle TypeScript de l'assemblage BO : les limites `maxlength` des composants InputField sont transmises comme nombres, conformément au contrat HTMLInputAttributes du composant hôte. Le contrôle svelte-check reste obligatoire.

## Raccordement du catalogue à GDPR

Tracking dépend désormais explicitement de GDPR, sans cycle. Le provider tagué `symsvel.gdpr.consent_purpose_provider` expose uniquement les entrées actives du scope App/Front et leurs métadonnées publiques, jamais leur identifiant technique. Le service interne AuthorizedTrackers relit le catalogue et le dernier choix GDPR et ne projette les identifiants techniques que pour un grant courant, de même scope, sujet et révision. La présence du module constitue ici l'activation globale Tracking ; chaque traceur conserve son état individuel. L'appelant devra fournir l'état GDPR issu de GdprConfiguration et un jeton navigateur authentifié. Aucun endpoint ni loader ne consomme encore ce service. En cas d'erreur le futur adaptateur HTTP doit échouer fermé. Tests intermodules SQLite avec les deux migrations réelles. Composer cible temporairement la branche de la PR GDPR #1 : remplacer par dev-dev après merge puis par une version distribuée compatible avant release. Le CT réseau et multi-SGBD reste requis.

La CI autonome de Tracking déclare temporairement Settings dev-dev dans require-dev : Composer doit autoriser explicitement cette dépendance transitive instable de GDPR au niveau racine. Ne pas assouplir minimum-stability globalement ; supprimer cette contrainte temporaire lors du passage aux releases compatibles.

## Projection publique des traceurs autorisés

POST /apiopen/tracking/{app|front}/authorized exige une origine exacte du scope et HTTPS hors développement local, le jeton Bearer de consentement signé GDPR et un objet JSON {version: string}. Aucune identité compte ni cookie. Le serveur relit les paramètres GDPR et la sélection complète actuelle ; une version obsolète, un catalogue révisé ou un choix expiré renvoie 409, sans identifiant technique. Le service vérifie une seconde fois la version lors de la lecture du snapshot et les révisions de chaque traceur. La réponse no-store contient data.version, data.expires_at et data.trackers (subject, revision, provider, identifier) uniquement pour des grants courants. Refus intégral : tableau vide. 401/403/409/503 ou échec de requête imposent l'arrêt de tout chargement. Le client doit vérifier la version attendue, l'expiration et les changements de catalogue, notamment au retrait et à la reprise de visibilité. Il n'existe pas de garantie d'arrêt instantané dans un autre navigateur ou face à une modification distante entre deux appels ; une revalidation et un arrêt local effectifs restent nécessaires. Tests HTTP directs avec SQLite, Settings réels et migrations Tracking/GDPR. Aucun SDK ni loader encore activé.

## Client de projection App/Front (28/11/2026)

`AuthorizedTrackingApi` est identique dans les deux scopes et réutilise le type ConsentPermit et la validation de jeton de GDPR. Sans autorisation locale courante, aucun appel. Le seul réseau est le POST vers la projection autorisée du Back, sans cookies, redirection, cache ou token de compte. La réponse doit correspondre exactement à la version et à l'expiration GDPR ; les sujets/révisions et identifiants GA4/Meta sont validés, les fournisseurs inconnus et configurations dupliquées refusés. Un AbortSignal du futur orchestrateur permet d'invalider une réponse en vol lors d'une modification de consentement ; la validité temporelle est vérifiée avant et après la requête. Une erreur doit arrêter tout chargement, jamais réutiliser la projection précédente. Aucun SDK tiers, script, pixel ou montage de layout n'est introduit. Les tests Vitest sont exécutés sur App et Front assemblés avec le client GDPR de la PR #1 ; la référence CI provisoire devra pointer dev après merge. Une configuration dupliquée est rejetée côté client par prudence ; améliorer sa validation BO avant publication.

## Préconfiguration des fournisseurs (28/11/2026)

Le formulaire BO utilise `trackerPreset(provider, locale, scopes)` à la création et lors d'un changement de fournisseur. Les deux fournisseurs enregistrés GA4 et Meta proposent un nom, une finalité, une description et le lien HTTPS vers leur politique de confidentialité, avec clés Languages FR/EN. L'identifiant est toujours vide, les scopes restent sélectionnables, les métadonnées sont éditables et la création active le traceur dans le catalogue. Un changement de fournisseur remet à zéro l'identifiant et remplace les anciennes suggestions (les scopes sont conservés) ; l'ouverture d'un traceur existant conserve ses champs. Un fournisseur sans préconfiguration conserve des champs vides. Ce sont des propositions génériques à adapter aux traitements réels, pas une preuve de conformité. Les libellés sont enregistrés dans la langue du formulaire ; la traduction dynamique des métadonnées par visiteur reste à traiter. Aucun nouveau SDK n'est introduit, ni nouveau fournisseur exposé avant son adaptateur de chargement. CI BO assemble aussi les dictionnaires et teste la préconfiguration.

## Cycle de vie des adaptateurs (28/11/2026)

`TrackingRuntime` est commun à App et Front. L'hôte doit fournir un client AuthorizedTrackingApi et les adaptateurs natifs par fournisseur ; aucun appel ou SDK au constructeur. `setPermit(null)` et tout changement de version/identité arrêtent synchroniquement les handles et invalident les requêtes en vol. Une nouvelle autorisation appelle la projection du Back, vérifie la présence de tous les adaptateurs, démarre uniquement les configurations autorisées et évite les doubles initialisations. `revalidate()` réconcilie les configurations actives ; une erreur bloque tout. `dispose()` invalide définitivement le runtime. Un échec d'arrêt rend l'instance définitivement inutilisable et appelle le signal d'échec de l'hôte pour un reset sûr du document. Les adaptateurs doivent retourner un handle d'arrêt synchronique, gérer les démarrages partiels et ne pas confondre l'annulation d'une requête de projection avec le retrait d'un SDK déjà actif. Le signal de démarrage est un garde de la génération courante ; le handle reste responsable de son arrêt. Tests unitaires avec doubles, sans services tiers. Le montage hôte, les timers de revalidation, les scripts fournisseurs, la gestion réelle des cookies et des SDK restent à implémenter et valider avant activation.

## Adaptateur GA4 natif (28/11/2026)

GoogleAnalyticsAdapter charge gtag.js une seule fois par document, uniquement sur start() d'une configuration autorisée. Il refuse un tag Google préexistant non géré, ne configure que les destinations acceptées, laisse les consentements publicitaires refusés, désactive Google Signals et le pageview automatique de config. Les pageviews explicites utilisent send_to et un identifiant de route public (sans query, fragment, titre utilisateur ni URL brute). Plusieurs IDs GA4 sont possibles ; l'arrêt positionne immédiatement ga-disable-ID, retire l'initialisation en attente si nécessaire et ne prétend pas décharger le JavaScript déjà exécuté. Le gestionnaire d'erreur doit invalider le runtime. Sources techniques : https://developers.google.com/tag-platform/security/guides/privacy et https://developers.google.com/analytics/devguides/collection/ga4/views. Google précise que les mesures améliorées peuvent envoyer des pageviews d'historique même avec send_page_view:false : désactiver ces mesures automatiques et les destinations Google Ads connectées dans les propriétés concernées avant CT. Les réglages distants ne sont pas contrôlables par le module. Il reste à traiter le nettoyage des cookies et le reset sûr du document si nécessaire, le montage hôte, la navigation et les tests réseau Chromium. Les tests unitaires utilisent un DOM simulé sans requête tierce ; aucun chargement automatique activé pour l'instant.

## Adaptateur Meta Pixel natif (28/11/2026)

MetaPixelAdapter initialise une file fbq en consentement révoqué, injecte fbevents.js uniquement après autorisation, puis active le consentement et initialise seulement les IDs acceptés lorsque le SDK est chargé. Aucun matching avancé, CAPI ni donnée compte explicitement transmis. AutoConfig et suivi historique automatique désactivés ; les pageviews explicites ciblent chaque ID via trackSingle. Consentement Meta global : tout retrait révoque l'ensemble des pixels et rend l'adaptateur inutilisable dans ce document ; le handle signale un reset requis au runtime, qui doit arrêter les autres fournisseurs et coordonner un rechargement sûr après l'écriture du choix. Ne jamais réaccorder un consentement global dans un document qui contient un ancien pixel retiré. Le SDK peut lire l'URL réelle et d'autres métadonnées : le montage reste interdit tant que le périmètre des pages publiques autorisées et les navigations sensibles ne sont pas contrôlés. Le filtre des pageviews explicites n'est pas une garantie de protection du SDK. Sources : https://github.com/meta/GoogleTagManager-WebTemplate-For-FacebookPixel/blob/main/template.tpl et https://developers.facebook.com/docs/meta-pixel/implementation/gdpr . Tests DOM simulés, pas de requêtes réelles. Nettoyage cookies, coordination du reset, réseau Chromium et montage restent à valider.

## Nettoyage ciblé des cookies (28/11/2026)

GA4 configure un préfixe symsvel, cookie_domain:none et cookie_path:/ ; le retrait désactive l'ID avant expiration des noms dédiés symsvel_ga_ID et, au dernier arrêt, symsvel_ga. Meta révoque globalement puis expire _fbp et _fbc au chemin racine sur l'hôte et les domaines parents possibles (le navigateur rejette les suffixes publics). Aucun cookie Auth ni valeur lue. Les cookies tiers, HttpOnly, de chemin différent et noms inconnus peuvent subsister ; vérifier les noms effectivement créés par le SDK et son arrêt réseau en CT. Le nettoyage Meta peut affecter les autres sous-domaines partageant ces cookies : ne pas mélanger avec une intégration Meta non gérée. Pas de montage Tracking à cette étape. Tests unitaires des noms et écritures.

## Périmètre des routes de tracking (28/11/2026)

Un SDK tiers exécuté dans le document peut lire son URL, DOM et stockage accessible. Un pageview filtré n'est pas une isolation. TrackingRoutes définit donc une liste explicite de routes statiques publiques auditées (future variable de build PUBLIC_TRACKING_ROUTES, liste séparée par virgules). Par défaut seul `/` de Front est éligible et aucune route App ; une valeur vide désactive tous les chargements. Les routes d'authentification, profil, dashboard, comptes et paiements connues sont interdites, même en liste ; URL réelle identique à route.id, aucun query/fragment, aucune route dynamique. Les routes métier contenant des données privées doivent rester exclues même si leur nom ne figure pas dans la liste de garde. Le futur montage doit quitter le document via navigation complète avant d'entrer dans une route non éligible si un SDK a été chargé ; un simple arrêt de callback n'isole pas le JavaScript déjà exécuté. La liste est une décision prudente à valider avec le mainteneur ; l'ajout d'un tracker ou changement d'ID reste runtime sans rebuild. Tests unitaires. Aucun SDK monté dans cette passe.

Correctif CI du 28/11 : le dépôt VCS Mails est déclaré dans le composer.json racine de Tracking pour la résolution de la dépendance transitive GDPR. Composer ne charge pas les dépôts déclarés par les dépendances. Aucun changement de stabilité globale ni ajout de dépendance directe de runtime.

## Consommateur GDPR (28/11/2026)

Le fichier optionnel `consent-consumer.ts` exporte `createConsentConsumer(scope, apiOrigin)` et assemble les deux adaptateurs natifs, la garde de routes et la projection du Back. Aucun SDK avant permit courant, route publique confirmée et projection valide. La variable de build `PUBLIC_TRACKING_ROUTES` est facultative (Front /, App aucune route par défaut) ; une chaîne vide désactive toutes les routes. Toute configuration doit être auditée avant activation réelle. La revalidation périodique (60 s, document visible) et au retour de visibilité peut réessayer une projection échouée ; un permit expiré est invalidé indépendamment. Une navigation invalide immédiatement la projection en cours. Dès qu'un démarrage de SDK a été tenté, toute transition requiert un nouveau document, même entre deux routes publiques. Un retrait ou changement de permit retire définitivement ce runtime ; le rechargement local intervient uniquement après selectionCommitted, jamais pendant le PUT GDPR. En cas de retrait externe, d'expiration ou d'erreur fournisseur, l'arrêt est immédiat et le document demeure sans réactivation jusqu'à une navigation complète ou un choix confirmé ; ne pas promettre de décharger un script tiers déjà exécuté. Une page conservée dans le cache de navigation est arrêtée à pagehide et rechargée si elle contenait un SDK. Les tests Vitest couvrent les adaptateurs réellement assemblés avec un DOM simulé ; les tests Chromium du véritable layout avec SDK interceptés et les CT restent obligatoires avant merge.

## Tests réseau intégrés (28/11/2026)

La CI assemble désormais les vrais layouts App/Front et les fichiers GDPR et Tracking. Deux routes synthétiques non distribuées permettent d'exercer la navigation sans compte, avec la liste explicite /tracking-public. Playwright intercepte les API de consentement et de projection, sert des doubles des SDK et bloque toute autre requête tierce. Les scénarios couvrent refus, choix individuel, deux fournisseurs, retrait avec PUT en cours, navigation complète, retour/avance, projection en vol, erreur réseau, expiration et retrait depuis un autre onglet. Les commandes GA4/Meta sont observées dans le navigateur. Ces tests ne simulent pas toutes les fonctionnalités internes des SDK réels ; CT avec fournisseurs configurés et audit des écritures concurrentes GDPR restent nécessaires.

Correctif et diagnostic de la première CI navigateur : la factory fournit explicitement fetch lié au Window, le runtime GDPR initialise la route au montage et la suite Playwright distingue désormais la sauvegarde GDPR de l'appel à la projection. Les traces de tests synthétiques sont conservées en cas d'échec, sans journaliser la valeur du jeton. Aucun relâchement des règles d'autorisation ou des assertions réseau.

Diagnostic Chromium résolu : les logs ont montré que la factory était bien montée et que la route initiale autorisée devenait nulle avant publication du permit. GDPR utilise désormais la route effective après navigation achevée. Les 16 scénarios Chromium App/Front sont passés sur les deux CI Tracking avec ce correctif ; l'instrumentation temporaire a été retirée. Les variables PUBLIC des fixtures restent définies au niveau du job et les traces Playwright conservées en cas d'échec.

Stabilisation du test de changement de choix : attendre explicitement la nouvelle navigation du document après la confirmation du second consentement avant d'inspecter les commandes SDK. Le précédent test pouvait évaluer l'ancien contexte JavaScript exactement au moment où le rechargement attendu le détruisait. Aucun changement du runtime ni des assertions de sécurité.

## Défaut fermé après restauration et revalidation

Le consommateur oublie son permit dès pagehide ; une restauration sans SDK doit attendre la relecture GDPR avant tout nouvel appel. Si une projection échoue ou si son ensemble de configurations change après qu'un SDK a été tenté, le consommateur retire définitivement le document, arrête ses handles et attend une navigation ou un choix explicitement confirmé. Une première erreur avant toute tentative SDK peut être retentée. Les tests unitaires couvrent les trois cas ; un scénario Chromium supplémentaire par scope exerce une intention de retrait concurrente d'un PUT plus ancien, avec le nouveau verrou GDPR. Les diagnostics détectent les marqueurs de blocage distincts. Aucun assouplissement du filtrage des routes.

La garde des routes interdit aussi les segments privacy et cookies, même ajoutés explicitement à l'allowlist. Les messages BO et la documentation de configuration reflètent désormais le montage effectif sous consentement, sans promettre un arrêt instantané de code tiers ni une validation réelle des fournisseurs.

GDPR est désormais intégré sur dev ; le Composer et le checkout de QA Tracking suivent `dev-dev`. La CI assemble aussi la route légale réelle `/privacy`, nécessaire au contrat du Runtime, et vérifie la navigation vers cette page sans aucun nouveau chargement SDK. L'alias dev est aligné sur la recette Flex 1.0, sans release stable.

## Activation à la création (28/11/2026)

Le POST BO valide tous les champs et crée le traceur actif à la révision 1 ; le client ne fournit toujours pas le champ active. La finalité apparaît immédiatement dans le catalogue GDPR des scopes choisis, sans autorisation de chargement tant qu'aucun consentement courant n'a été donné. Les routes autorisées et les contrôles GDPR restent inchangés. Aucune migration ni réactivation des entrées existantes : le défaut SQL défensif reste false, le dépôt écrit explicitement l'état validé. Le nouveau libellé `creationInfo` remplace l'ancien `inactiveInfo`. Tests de persistance, API BO, projection immédiate et absence de grant sans consentement.

Le CT navigateur de la page `/privacy` vérifie désormais le formulaire GDPR intégré et non le bouton de préférences flottant. La navigation depuis une page suivie garde l'exigence d'un nouveau document et aucun SDK sur la page de confidentialité. Aucun changement du moteur Tracking.

## Intégration dans Settings (29/11/2026)

Tracking exporte un `settingsPanel` découvert par Settings à l’assemblage. Le composant de la route `/tracking` accepte `embedded` : dans Settings il ne remplace pas le titre de page et ne duplique pas le titre de l’accordéon. La logique CRUD, les ACL `tracking:list` et `tracking:manage`, les révisions, le consentement et les loaders ne changent pas. L’accès via Settings nécessite également `settings:list` ; l’ancienne URL reste utilisable directement selon les ACL Tracking. Aucune dépendance inverse de Settings vers Tracking. La CI assemble Settings depuis dev (PR Settings #6 intégrée). Vérifier dans le BO réel les états autorisé, lecture seule et refusé.

## English interface fallback (2026-11-29)

Native French and English copy follows the requested normalized language, with English for unsupported locales. Module-owned dictionary keys and generated project overrides retain their priority. Existing stored catalog and project values are not translated or overwritten. No API contract changes. Local CT is required.

## Isolation des callbacks d'authentification externe

La liste de segments interdits de TrackingRoutes inclut google-login, facebook-login et callback (sans distinction de casse), dans les deux scopes. Une configuration PUBLIC_TRACKING_ROUTES contenant ces segments est rejetée intégralement, même si le callback ne contient plus de code/state dans son URL. Le garde reste indépendant des deux fournisseurs et ne nécessite aucune dépendance vers leurs modules. L'exclusion du runtime par le layout App constitue une protection complémentaire. Tests Vitest des deux scopes, y compris les routes Facebook et les variantes de casse, avec et sans paramètres OAuth ; qualification intégrée avec les deux fournisseurs encore requise.

### External authentication route isolation (EN)

App and Front reject `google-login`, `facebook-login` and `callback` path segments case-insensitively in `PUBLIC_TRACKING_ROUTES`, including after OAuth URL cleanup. The entire invalid allowlist is rejected. No dependency on either provider is introduced. App's native callback classification excludes the privacy runtime; GDPR's existing document navigation guard retires a document after any SDK execution. Vitest verifies both scopes and both providers. Assembled OAuth and real SDK crash tests remain required.

## Maintenance native / Native maintenance (02/12/2026)

FR : les clients d'autorisation des traceurs App et Front transmettent les métadonnées HTTP/JSON au détecteur natif `observeMaintenance` avant de rejeter les réponses en erreur. Le transport dédié et ses garanties (consentement, jeton, credentials omit, origine, redirections, délais et révocation) restent inchangés. Aucun traceur n'est autorisé par un 503. Le test vérifie les réponses avec booléen seul, en-têtes seuls et 503 ordinaire après blocage confirmé. Cette version nécessite les interfaces hôtes disposant du détecteur natif ; la CI assemble les hôtes et GDPR intégrés sur dev. CT navigateur réel requis.

EN: App and Front tracker authorization clients forward HTTP/JSON metadata to native `observeMaintenance` before rejecting failed responses. Dedicated transport guarantees (consent, credential, credentials omit, origin, redirects, timeouts and revocation) remain unchanged. A 503 never authorizes a tracker. Regression tests cover boolean-only, headers-only and ordinary 503 responses after confirmed blocking. Requires hosts with the native detector; CI assembles integrated dev hosts and GDPR. Real browser CT remains required.

FR : le job `bo-integration` copie également les dictionnaires natifs Settings et la fixture FR/EN `qa-settings` dans le BO jetable, conformément à la CI Settings. Les traductions de test ne sont jamais livrées en production. Les assertions sur les métadonnées et les alertes restent inchangées.

EN: `bo-integration` also assembles native Settings dictionaries and the FR/EN `qa-settings` fixture in the disposable BO, matching Settings QA. Test dictionaries are never shipped to production. Metadata and alert assertions remain unchanged.

FR : les références temporaires de qualification ont été retirées après intégration coordonnée. Les jobs App et Front suivent à nouveau dev, sans changement du transport.

EN: temporary qualification refs have been removed following coordinated integration. App and Front jobs again track dev without transport changes.


## Découverte CLI / CLI discovery

FR : les métadonnées `extra.symsvel-module.catalogue` déclarent le nom et la description FR/EN et requièrent App ou Front. Satis publie ces données pour la sélection facultative de create-project. Aucun changement de dépendances ou d'activation métier.

EN: `extra.symsvel-module.catalogue` declares EN/FR name and description and requires App or Front. Satis publishes this data for optional create-project selection. No dependency or feature activation changes.

## Design System BO (2026-12-29)

FR : Le panneau de paramétrage réutilise les classes natives ; en mode intégré à Settings, le panneau reste sans cadre ni padding. Les champs et focus suivent les jetons du BO. Aucun traceur n'est exécuté dans le BO, et aucun changement de consentement ni d'API. Utiliser le BO natif mis à jour avant la synchronisation du module (`symsvel update bo`, puis `symsvel update`). CT visuel clair/sombre et responsive requis.

EN: The settings panel reuses native classes; when embedded in Settings it remains borderless without padding. Form fields and focus follow BO tokens. No tracker runs in BO, and consent and API behavior are unchanged. Update the native BO before synchronizing the module (`symsvel update bo`, then `symsvel update`). Light/dark and responsive visual crash tests are required.

## Design System BO — formulaires / forms (29/12/2026)

FR : Le formulaire du catalogue utilise `bo-form`, `bo-label`, `bo-control`, `bo-fieldset` et `bo-field-hint` ; les cases App/Front et les composants InputField natifs sont conservés. Les styles génériques sont fournis par le BO `dev`. API, validation métier et traductions FR/EN inchangées.

EN: The catalogue form uses `bo-form`, `bo-label`, `bo-control`, `bo-fieldset` and `bo-field-hint`; native InputField components and App/Front checkboxes are retained. The generic styles are supplied by the BO `dev` host. APIs, business validation and FR/EN dictionaries are unchanged.
