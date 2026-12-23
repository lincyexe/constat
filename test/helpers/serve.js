// Sert le site de test sur un port fixe, pour essayer l'action GitHub : node test/helpers/serve.js 3000
import { startSite } from "./site.js";

const { host } = await startSite(Number(process.argv[2]) || 3000);
console.log(`http://${host}/`);
