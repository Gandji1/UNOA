import type { MetadataRoute } from 'next';

export const dynamic = 'force-dynamic';

// Le site public est indexable ; tout le reste ne l'est pas.
//
// Les espaces authentifiés sont déjà fermés par l'autorisation serveur, mais
// leurs adresses n'ont rien à faire dans un moteur de recherche : une liste de
// chemins indexés apprendrait la structure interne de l'établissement, et un
// lien profond partagé par mégarde y resterait visible. L'interdiction est
// déclarée par préfixe, afin qu'un écran ajouté sous l'un d'eux soit couvert
// sans qu'on y pense.
const privateAreas = [
  '/administration/', '/api/', '/espace', '/documents/', '/finances', '/etudiant',
  '/apprendre/', '/evaluations', '/resultats', '/candidature', '/preferences',
  '/memoires/mes', '/memoires/projet', '/doctorat', '/stages', '/carriere',
  '/recherche', '/connexion', '/invitation/', '/paiement/',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: privateAreas },
  };
}
