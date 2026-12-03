export const ROOM_IDS = ['planete', 'medecine', 'ia', 'espace', 'cites', 'culture'] as const;
export type RoomId = (typeof ROOM_IDS)[number];

export interface Room {
  id: RoomId;
  number: number;
  title: string;
  tagline: string;
  intro: string;
  themes: string[];
  /** Hue used by the room's generative motif; colours stay inside the museum palette. */
  motif: 'waves' | 'helix' | 'lattice' | 'orbit' | 'grid' | 'strokes';
}

export const ROOMS: Room[] = [
  {
    id: 'planete',
    number: 1,
    title: 'Planète et environnement',
    tagline: 'Réparer ce que nous avons abîmé.',
    intro:
      "Vingt ans d'accords, de mesures et d'inventions pour une planète habitable : du ciel qui se referme au-dessus des pôles aux océans enfin protégés au-delà des frontières.",
    themes: ['Énergies renouvelables', 'Restauration des océans', 'Villes durables', 'Technologies du climat', 'Biodiversité'],
    motif: 'waves',
  },
  {
    id: 'medecine',
    number: 2,
    title: 'Médecine et humanité',
    tagline: 'Soigner mieux, soigner tout le monde.',
    intro:
      'Des cellules reprogrammées aux vaccins conçus en quelques semaines, la médecine a appris à lire et à corriger le vivant. La suite se joue sur l’accès aux soins pour tous.',
    themes: ['Médecine personnalisée', 'Prothèses avancées', 'Médecine régénérative', 'Accès aux soins'],
    motif: 'helix',
  },
  {
    id: 'ia',
    number: 3,
    title: 'IA et technologies',
    tagline: 'Des machines qui calculent à des outils qui coopèrent.',
    intro:
      "L'apprentissage profond a transformé la vision, le langage et la biologie. Les années qui viennent décideront si ces outils nous rassemblent ou nous dispersent.",
    themes: ['IA collaborative', 'Robotique', 'Calcul', 'Coopération humain-machine'],
    motif: 'lattice',
  },
  {
    id: 'espace',
    number: 4,
    title: 'Espace et exploration',
    tagline: 'Regarder plus loin pour mieux voir la Terre.',
    intro:
      'Ondes gravitationnelles, trou noir photographié, astéroïde dévié : l’exploration spatiale a changé d’échelle. Elle reste un projet collectif à l’échelle de l’humanité.',
    themes: ['Recherche lunaire', 'Exploration de Mars', 'Découvertes spatiales', 'Propulsion avancée'],
    motif: 'orbit',
  },
  {
    id: 'cites',
    number: 5,
    title: 'Villes et société',
    tagline: 'Des villes pensées pour celles et ceux qui y vivent.',
    intro:
      'Vélos partagés, argent mobile, objectifs communs pour 2030 : les innovations sociales voyagent aussi vite que les technologies quand elles répondent à un besoin réel.',
    themes: ['Transports durables', 'Infrastructures intelligentes', 'Éducation universelle', 'Innovation sociale'],
    motif: 'grid',
  },
  {
    id: 'culture',
    number: 6,
    title: 'Culture et créativité',
    tagline: 'Ce que nous créons, ce que nous transmettons.',
    intro:
      'Bibliothèques numériques, savoirs ouverts, patrimoine reconstruit pierre par pierre : la culture est la mémoire que l’humanité choisit de partager.',
    themes: ['Art numérique', 'Nouvelles pédagogies', 'Communautés créatives', 'Préservation du patrimoine'],
    motif: 'strokes',
  },
];

export const roomById = (id: string): Room | undefined => ROOMS.find((r) => r.id === id);
