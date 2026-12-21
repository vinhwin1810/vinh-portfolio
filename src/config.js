// Everything you are likely to change lives here.

// One entry per destination. `color` is the star and also the page it opens.
export const ROUTES = [
  { id: 'projects', label: '/projects', color: '#FFC45E', light: '#FFF3D6', deep: '#EE7F3B', ink: '#2A1503' },
  { id: 'me',       label: '/me',       color: '#8FE3D4', light: '#EAFFF9', deep: '#3C9FA3', ink: '#04211F' },
];

// Stars that change who you are instead of opening a page. Each one only shows
// up while you are somebody else.
export const FORMS = [
  { id: 'game',   to: 'kid',    label: 'want to play a game?', color: '#FF9C86', light: '#FFF1E8', deep: '#D9503C' },
  { id: 'archer', to: 'archer', label: 'be the archer again',  color: '#BFDBF2', light: '#F5FBFF', deep: '#5C8DB5' },
];

// What stands on the bench in /projects, in this order. The id picks the thing
// in src/toys.js. `photo` hangs on the wall beside it and opens the list row.
export const PROJECTS = [
  {
    id: 'my-college', name: 'My College', made: 'three.js',
    text: 'The Union College campus at dusk. You walk it as a grey cat, and a squirrel keeps you company.',
    photo: 'img/my-college.jpg', alt: 'The round stone Nott Memorial among autumn trees, in 3D',
    links: [['Play it', 'https://vinhwin1810.github.io/my-college/'], ['Code', 'https://github.com/vinhwin1810/my-college']],
  },
  {
    id: 'mini-db-go', name: 'mini-db-go', made: 'Go',
    text: 'A database written from scratch, still early. The cabinet shows its rule: a page that fills up splits in two.',
    links: [['Code', 'https://github.com/vinhwin1810/mini-db-go']],
  },
  {
    id: 'ba-son-world', name: 'Ba Son 3D', made: 'three.js, map data',
    text: 'Two kilometres of Saigon around the Ba\u00a0Son bridge, with 37,379 buildings where they really stand.',
    photo: 'img/ba-son-3d.jpg', alt: 'The leaning pylon of the Ba Son bridge over the Saigon river, in 3D',
    links: [['Fly over it', 'https://vinhwin1810.github.io/ba-son-world/'], ['Code', 'https://github.com/vinhwin1810/ba-son-world']],
  },
  {
    id: 'chess-mind', name: 'ChessMind AI', made: 'Next.js, Python, Stockfish',
    text: 'Paste in a chess game, step through it, and see what Stockfish makes of every move.',
    links: [['Code', 'https://github.com/vinhwin1810/chess-mind']],
  },
  {
    id: 'vertex-learning', name: 'Vertex', made: 'Next.js',
    text: 'A learning site, still being built. The plan: ask a question, land on the second of the video that answers it.',
    links: [['Code', 'https://github.com/vinhwin1810/vertex-learning']],
  },
];

export const COPY = {
  hint: 'Drag back, aim, let go.',
  tooShort: 'Pull further back, then let go.',
  miss: 'So close. Again.',
  manyMisses: 'Keep missing? Scroll. The stars hold still up there.',
  bounce: 'Ow. Aim at the stars, please.',
  kid: 'Follow the lights.',
  shop: 'Things I built. Walk up and poke them.',
  list: 'Things I built.',
};

export const TUNING = {
  gravity: 1.25,        // arrows, screen heights per second squared
  starLife: 11,         // seconds a star stays up
  starFade: 0.9,        // seconds to fade in or out
  secondStarDelay: 3.2, // how long after one star the next may appear
  travel: 2.6,          // how far the camera climbs, in screen heights
  hitRadius: 0.05,      // of screen height, never under 36px
  bounce: 0.55,         // how much speed an arrow keeps off the headline
};

// The small one. Speeds are in screen heights per second.
export const KID = {
  size: 0.54,           // of the archer's height
  run: 0.56,
  deep: 1.0,            // walking in and out of the screen
  gravity: 2.5,
  jump: 1.02,           // off the ground
  flap: 0.86,           // every press after that, as many as you like
  fall: 1.2,            // fastest it can drop
  starLife: 16,
};
