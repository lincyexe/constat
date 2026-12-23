// Loaded before the first paint: if the address asks for a report, the home page is hidden right away.
const params = new URLSearchParams(location.search);
if (params.get('site')?.trim() || params.has('exemple') || params.has('example')) {
  document.documentElement.classList.add('mode-rapport');
}
