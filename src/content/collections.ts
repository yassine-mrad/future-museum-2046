import { z } from 'zod';
import { discoveryById, type Discovery } from './discoveries';
import { ROOM_IDS } from './rooms';

/**
 * Curated collections: thematic exhibitions designed by the museum. They are static, bundled
 * (so they work offline) and immutable. Visitors who want to change one create a community copy,
 * which lives in the shared Y.Doc like any other visitor exhibition.
 * Discoveries are referenced by id; their sources and documented/imagined status live in discoveries.ts.
 */
export const CollectionSchema = z.object({
  id: z.string().regex(/^collection-[a-z0-9-]+$/),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(3).max(80),
  tagline: z.string().min(3).max(140),
  description: z.array(z.string().min(20)).min(1).max(4),
  theme: z.enum(ROOM_IDS),
  discoveries: z.array(z.string().refine((id) => !!discoveryById(id), 'découverte inconnue')).min(10),
  questions: z.array(z.string().min(10)).min(3).max(6),
});
export type Collection = z.infer<typeof CollectionSchema>;

export const COLLECTIONS: Collection[] = [
  {
    id: 'collection-revolution-ia',
    slug: 'revolution-ia',
    title: 'La révolution de l’IA',
    tagline: 'Comment les machines ont appris à voir, à jouer, à parler et à aider la science.',
    description: [
      'En quinze ans, l’intelligence artificielle est passée de démonstrations spectaculaires à des outils utilisés chaque jour par des centaines de millions de personnes. Cette exposition suit les étapes techniques qui l’ont rendue possible : données, puissance de calcul, nouvelles architectures de réseaux de neurones.',
      'Elle montre aussi la réponse des sociétés, avec les premières lois qui encadrent ces systèmes, puis imagine trois futurs où l’IA sert à coopérer plutôt qu’à remplacer.',
    ],
    theme: 'ia',
    discoveries: ['watson-jeopardy', 'alexnet', 'alphago', 'transformer', 'alphafold', 'exascale', 'chatgpt', 'ai-act', 'ia-collaborative', 'quantique-utile', 'robots-reparateurs'],
    questions: [
      'Quelles décisions devraient toujours rester humaines, même si une IA les prenait plus vite ?',
      'Comment vérifier une information produite par un assistant conversationnel ?',
      'Qui devrait contrôler les grands modèles d’IA : les entreprises, les États, ou des communautés ouvertes ?',
      'Quel métier ou quelle activité aimeriez-vous voir aidé, et non remplacé, par l’IA en 2046 ?',
    ],
  },
  {
    id: 'collection-au-dela-de-la-terre',
    slug: 'au-dela-de-la-terre',
    title: 'L’humanité au-delà de la Terre',
    tagline: 'Rovers, télescopes, comètes et trous noirs : vingt ans pour regarder plus loin.',
    description: [
      'Depuis 2006, des machines envoyées par l’humanité se sont posées sur Mars, sur une comète et sur la face cachée de la Lune. Des télescopes ont photographié l’ombre d’un trou noir et observé les premières galaxies, et un hélicoptère a volé sur une autre planète.',
      'Les scénarios imaginés pour 2033–2045 prolongent cette aventure : un village de recherche sur la Lune, des pas humains sur Mars, des voiles poussées par laser vers les étoiles voisines.',
    ],
    theme: 'espace',
    discoveries: ['curiosity', 'philae', 'ondes-gravitationnelles', 'falcon9-atterrissage', 'change-4', 'trou-noir-image', 'ingenuity', 'jwst', 'dart', 'station-lunaire', 'premiers-pas-mars', 'voile-laser'],
    questions: [
      'L’exploration spatiale doit-elle rester un projet public, ou peut-elle être confiée à des entreprises ?',
      'Que nous apprennent les autres planètes sur la protection de la Terre ?',
      'Qui devrait décider de l’usage des ressources de la Lune ?',
    ],
  },
  {
    id: 'collection-sauver-la-planete',
    slug: 'sauver-la-planete',
    title: 'Sauver notre planète',
    tagline: 'Accords, sciences et inventions pour un climat stable et un vivant protégé.',
    description: [
      'Le climat et la biodiversité sont devenus des sujets de coopération mondiale. Cette exposition rassemble les accords qui ont fixé des objectifs communs, les rapports scientifiques qui les fondent, et un rare exemple de réparation réussie : la couche d’ozone.',
      'Les scénarios imaginés montrent ce que pourraient devenir les récifs, l’énergie et les corridors de vie si ces efforts se poursuivent.',
    ],
    theme: 'planete',
    discoveries: ['accord-de-paris', 'amendement-kigali', 'pacte-vert', 'giec-ar6', 'cadre-kunming-montreal', 'fusion-ignition', 'traite-haute-mer', 'ozone-retablissement', 'recifs-imprimes', 'geothermie-profonde', 'corridors-biodiversite'],
    questions: [
      'Pourquoi le Protocole de Montréal a-t-il fonctionné, et que peut-on en retenir pour le climat ?',
      'Quelle action locale, dans votre ville ou votre établissement, aurait le plus d’effet ?',
      'Faut-il attendre des technologies comme la fusion, ou agir avec celles qui existent déjà ?',
    ],
  },
  {
    id: 'collection-avenir-medecine',
    slug: 'avenir-medecine',
    title: 'L’avenir de la médecine',
    tagline: 'Des cellules reprogrammées aux vaccins conçus en quelques mois.',
    description: [
      'La médecine a appris à lire et à corriger le vivant : cellules souches induites, édition du génome, vaccins à ARN messager, prédiction de la forme des protéines. Plusieurs maladies longtemps sans réponse ont désormais un vaccin ou un traitement.',
      'Le défi des vingt prochaines années est l’accès : ces progrès ne comptent que s’ils atteignent tout le monde. Les scénarios imaginés explorent cette piste.',
    ],
    theme: 'medecine',
    discoveries: ['vaccin-hpv', 'cellules-ips', 'crispr-cas9', 'vaccin-ebola', 'vaccins-arnm', 'alphafold', 'vaccin-paludisme', 'pont-numerique-marche', 'casgevy', 'diagnostic-universel', 'organes-regeneres', 'protheses-sensibles'],
    questions: [
      'Comment garantir qu’un nouveau traitement soit accessible dans tous les pays ?',
      'Où placer la limite de l’édition du génome humain ?',
      'Quelle découverte de cette exposition a, selon vous, le plus grand impact, et pourquoi ?',
    ],
  },
  {
    id: 'collection-vivre-ensemble',
    slug: 'vivre-ensemble',
    title: 'Vivre ensemble',
    tagline: 'Droits, villes et services pensés pour celles et ceux qui les utilisent.',
    description: [
      'Les innovations sociales changent la vie aussi sûrement que les technologies : un droit reconnu, une rue rendue aux piétons, un service de paiement par SMS, des cours gratuits pour tous.',
      'Cette exposition relie des avancées très différentes, du droit à l’eau aux vélos partagés, et imagine des villes et des quartiers plus autonomes en 2046.',
    ],
    theme: 'cites',
    discoveries: ['droits-autochtones', 'm-pesa', 'velib', 'khan-academy', 'droit-eau', 'odd', 'superilles', 'ecole-mondiale', 'villes-sans-voitures', 'reseaux-locaux'],
    questions: [
      'Quel service de votre quotidien aimeriez-vous voir repensé comme les superîlots de Barcelone ?',
      'Un droit reconnu sur le papier suffit-il ? Que faut-il de plus pour qu’il devienne réel ?',
      'Comment une communauté peut-elle garder le contrôle de ses données et de ses services ?',
    ],
  },
  {
    id: 'collection-civilisation-numerique',
    slug: 'civilisation-numerique',
    title: 'La civilisation numérique',
    tagline: 'Un Web ouvert, des savoirs partagés, des données qui appartiennent aux personnes.',
    description: [
      'Le smartphone, les standards ouverts du Web, les licences libres et les bibliothèques numériques ont transformé la manière d’apprendre, de créer et de préserver la culture. Le droit a suivi, avec la protection des données personnelles.',
      'WebRTC, standardisé en 2021, permet à des navigateurs d’échanger directement : c’est ce qui relie les visiteurs de ce musée, sans serveur pour garder leurs contributions.',
    ],
    theme: 'culture',
    discoveries: ['smartphone', 'europeana', 'mooc', 'creative-commons-4', 'html5', 'arc-palmyre', 'rgpd', 'webrtc', 'notre-dame', 'langues-vivantes', 'musees-partages', 'musee-2046'],
    questions: [
      'À qui appartiennent les contenus que vous publiez en ligne ?',
      'Quels avantages et quelles limites voyez-vous à un musée sans serveur central ?',
      'Que faudrait-il numériser en priorité pour préserver le patrimoine de votre région ?',
    ],
  },
];

export const collectionBySlug = (slug: string) => COLLECTIONS.find((c) => c.slug === slug);
export const collectionById = (id: string) => COLLECTIONS.find((c) => c.id === id);

/** Discoveries of a collection in chronological order (the order its timeline is read in). */
export const collectionDiscoveries = (c: Collection): Discovery[] =>
  c.discoveries.map((id) => discoveryById(id)!).sort((a, b) => a.year - b.year);

export const collectionsWithDiscovery = (discoveryId: string) => COLLECTIONS.filter((c) => c.discoveries.includes(discoveryId));

/** Other collections ranked by the number of discoveries they share with `c`. */
export function relatedCollections(c: Collection, limit = 3): Collection[] {
  return COLLECTIONS.filter((o) => o.id !== c.id)
    .map((o) => ({ o, shared: o.discoveries.filter((d) => c.discoveries.includes(d)).length }))
    .sort((a, b) => b.shared - a.shared)
    .slice(0, limit)
    .map((x) => x.o);
}

