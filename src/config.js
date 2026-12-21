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

export const COPY = {
  hint: 'Drag back, aim, let go.',
  tooShort: 'Pull further back, then let go.',
  miss: 'So close. Again.',
  manyMisses: 'Keep missing? Scroll. The stars hold still up there.',
  bounce: 'Ow. Aim at the stars, please.',
  kid: 'Follow the lights.',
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
