# Constat

[![tests](https://github.com/lincyexe/constat/actions/workflows/tests.yml/badge.svg)](https://github.com/lincyexe/constat/actions/workflows/tests.yml)

**Ce qui va et ce qui coince sur un site web, expliqué à un commerçant.** · [English](README.md)

Vous tapez une adresse [sur le site](https://constat-web.pages.dev) ou dans un terminal. Vous recevez une note sur 100, les 3 choses à corriger d'abord, puis le détail de 28 points : ce qui a été mesuré, pourquoi c'est important, comment le corriger, en combien de temps et par qui. Le rapport s'enregistre en PDF.

![Rapport d'un commerce fictif](docs/images/report.fr.png)

*Le commerce montré ici est inventé.*

## Pourquoi

Les outils d'audit existants parlent aux développeurs. Celui-ci parle au patron d'une boulangerie : pas de jargon, pas de peur inutile, et la phrase exacte à envoyer à son prestataire.

## En ligne de commande

Il faut Node 22 ou plus, et rien d'autre.

```bash
npx github:lincyexe/constat exemple.fr --lang fr
npx github:lincyexe/constat exemple.fr --lang fr --format html --output rapport.html --author "Votre nom"
```

Le second crée un rapport HTML en un seul fichier, à envoyer à un client. Toutes les options, l'action GitHub et le format pour agents de code sont décrits dans le [README anglais](README.md#all-options).

## Comment ça marche

```
adresse ──► garde ──► téléchargement ──► faits ──► 28 règles ──► rapport
           guard.js   net.js, collect.js  page.js   rules/        report.js
```

- **Les faits et les jugements sont séparés.** Le collecteur mesure, les règles jugent. Les règles sont des fonctions pures, faciles à tester.
- **« Je ne sais pas » est une réponse.** Ce qui n'a pas pu être vérifié ne compte pas dans la note, ni en bien ni en mal.
- **Aucune bibliothèque à l'exécution.** Page statique et une fonction Cloudflare Pages.

## Trois problèmes intéressants

**Tenir dans 10 ms de calcul.** L'offre gratuite de Cloudflare coupe une requête qui calcule trop longtemps. `HTMLRewriter`, l'analyseur fourni, demande un aller-retour vers JavaScript à chaque balise : 57 ms pour une page de 1 500 balises. Un lecteur HTML écrit à la main, en une seule passe, descend à 4,3 ms (mesures en local, `node scripts/bench.mjs`). Sur 15 pages réelles, il compte les mêmes titres, images, liens et champs que Chromium.

**Télécharger l'adresse d'un inconnu sans se faire piéger.** Un visiteur peut donner l'adresse d'un réseau privé, ou d'un site qui redirige vers elle. Chaque adresse, chaque redirection et chaque fichier repasse par le même garde. Le nombre de requêtes, leur durée et leur taille sont bornés, y compris vers un site tiers cité par la page.

**Peser un fichier sans le télécharger.** `HEAD` ne donne pas toujours la taille. L'outil demande un seul octet : le serveur répond avec la taille totale.

## Limites

- Une seule page est lue, et son JavaScript n'est pas exécuté. Si la page est vide sans lui, le rapport le dit au lieu de donner de faux reproches.
- Le temps de réponse est mesuré depuis Cloudflare, pas depuis le téléphone d'un client.
- 25 fichiers sont pesés au plus, d'après la taille annoncée par leur serveur.
- La limite d'usage (10 analyses en 10 minutes) est approximative : elle est comptée par centre de données.
- Ce n'est pas un avis juridique.

## Lancer le projet

Il faut Node 22 ou plus.

```bash
npm install
npm run dev    # http://127.0.0.1:8450
npm test
```

Le détail (faits, règles, seuils, calcul de la note) est dans [docs/CONTRACT.md](docs/CONTRACT.md).

## Crédits

Projet de [Lincy](https://lincy-portfolio.pages.dev), étudiant en première année à Epitech, construit avec des agents IA (Claude et Gemini) qu'il a dirigés. Polices Barlow Condensed et Geist, licence OFL. Code sous licence MIT.
