// Chargé avant l'affichage : si l'adresse demande un rapport, on cache l'accueil tout de suite.
const recherche = new URLSearchParams(location.search);
if (recherche.get('site')?.trim() || recherche.has('exemple')) {
  document.documentElement.classList.add('mode-rapport');
}
