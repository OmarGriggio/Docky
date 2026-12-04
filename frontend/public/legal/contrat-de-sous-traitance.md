# Contrat de sous-traitance de données

*Annexe aux [conditions générales](conditions-generales.md) - version [1.0] du [DATE]*

Entre **le client** (l'entreprise titulaire du compte Docky, « le responsable ») et **[NOM DE LA RAISON INDIVIDUELLE]**, [ADRESSE] (« le sous-traitant »), au sens de l'article 9 de la loi fédérale sur la protection des données (LPD). Il est accepté avec les conditions générales et prend fin avec elles.

## 1. Objet

Le responsable enregistre dans Docky des données personnelles de ses propres clients et contacts. Le sous-traitant les traite uniquement pour fournir Docky au responsable, selon ses instructions - les présentes conditions et l'utilisation qu'il fait de l'application.

## 2. Données et personnes concernées

- **Personnes** : les clients du responsable (particuliers et entreprises), leurs personnes de contact, les régies et propriétaires mentionnés, les employés du responsable.
- **Données** : nom, titre, adresses, e-mail, téléphone, langue de correspondance, références ; les offres, factures, rappels, paiements et chantiers qui les concernent ; les fichiers joints aux chantiers ; les documents que le responsable envoie par e-mail depuis Docky (l'adresse du destinataire, l'objet et la date de l'envoi sont conservés comme preuve, tant que le document existe) ; tout texte libre que le responsable saisit.
- Docky n'est pas prévu pour des données sensibles (santé, opinions…). Le responsable s'abstient d'en saisir.

## 3. Obligations du sous-traitant

Le sous-traitant :
1. ne traite les données que pour fournir Docky, jamais pour son propre compte ;
2. veille à ce que les personnes autorisées à y accéder soient tenues à la confidentialité ;
3. prend les mesures de sécurité décrites à l'article 5 ;
4. aide le responsable, dans la mesure du possible, à répondre aux demandes des personnes concernées (accès, rectification, effacement, remise des données) ;
5. l'informe dès que possible de toute violation de la sécurité des données qui le concerne, avec ce qui est connu de sa nature et de ses conséquences ;
6. à la fin du contrat, supprime les données selon l'article 5 des conditions générales, après avoir permis au responsable de les récupérer ;
7. lui fournit les informations nécessaires pour démontrer le respect de ce contrat.

## 4. Sous-traitants ultérieurs

Le responsable autorise le recours aux sous-traitants suivants :

| Sous-traitant | Rôle | Lieu |
|---|---|---|
| Infomaniak Network SA, Genève | Hébergement du serveur, de la base de données et des fichiers ; envoi des e-mails du service et des documents que le responsable envoie à ses clients | Suisse |

Le sous-traitant informe le responsable de tout ajout ou remplacement au moins 30 jours à l'avance ; le responsable peut s'y opposer en résiliant. Il impose à chaque sous-traitant ultérieur des obligations équivalentes à celles de ce contrat. Les données ne sont pas transférées hors de Suisse.

## 5. Mesures de sécurité

- Chiffrement des échanges (HTTPS, HSTS).
- Séparation stricte des données de chaque entreprise, vérifiée par des tests automatisés.
- Mots de passe et jetons enregistrés uniquement sous forme d'empreinte ; tentatives de connexion limitées et journalisées.
- Droits d'accès par rôle, définis par l'administrateur du responsable pour ses employés.
- Serveur protégé par pare-feu, accès d'administration par clé uniquement.
- Sauvegarde quotidienne de la base de données, vérifiée par une restauration, conservée 14 jours. [Copie hors du serveur et sauvegarde des fichiers : À METTRE EN PLACE]
- Les erreurs techniques sont enregistrées sur le serveur ; la notification envoyée à l'éditeur ne contient aucune donnée personnelle.

## 6. Responsabilité du responsable

Le responsable s'assure qu'il a le droit d'enregistrer dans Docky les données de ses clients et qu'il les informe comme la loi l'exige. Il reste seul responsable du contenu des documents qu'il établit et envoie.
