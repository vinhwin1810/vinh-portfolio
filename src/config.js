// Everything you are likely to change lives here.

// One entry per destination. `color` is the star and also the page it opens.
export const ROUTES = [
  { id: 'projects', label: '/projects', color: '#FFC45E', light: '#FFF3D6', deep: '#EE7F3B', ink: '#2A1503' },
  { id: 'me',       label: '/me',       color: '#8FE3D4', light: '#EAFFF9', deep: '#3C9FA3', ink: '#04211F' },
];

export const COPY = {
  hint: 'Drag back, aim, let go.',
  tooShort: 'Pull further back, then let go.',
  miss: 'So close. Again.',
  manyMisses: 'Keep missing? Scroll. The stars hold still up there.',
};

export const TUNING = {
  gravity: 1.25,        // screen heights per second squared
  starLife: 10,         // seconds a star stays up
  starFade: 0.9,        // seconds to fade in or out
  secondStarDelay: 5,   // how long after one star the next may appear
  travel: 2.6,          // how far the camera climbs, in screen heights
  hitRadius: 0.05,      // of screen height, never under 36px
};
