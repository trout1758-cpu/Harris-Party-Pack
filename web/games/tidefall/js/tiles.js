// Forgotten Island — the 24 places on the island, and which picture each one has.
//
// THE ONE PLACE to change a picture: `art` is the name of a picture in art/ (art/<art>.jpg, and
// a smaller copy in art/small/). null: there is no picture yet, so the tile shows a placeholder.
//   treasure   the treasure that can be claimed there (TREASURES)
//   start      the adventurer who starts there (rules.js, ROLES)
//   pad        the helipad
(function (root) {
  'use strict';
  const TILES = [
    { name: 'Monolith of the Dawn', art: 'dawn', treasure: 'stone' },
    { name: 'Monolith of the Dusk', art: 'dusk', treasure: 'stone' },
    { name: 'Courtyard of Sighs', art: 'terrace', treasure: 'harp' },
    { name: 'Courtyard of Echoes', art: 'chimes', treasure: 'harp' },
    { name: 'Cinder Hollow', art: 'hollow', treasure: 'torch' },
    { name: 'Brimstone Vault', art: 'lava', treasure: 'torch' },
    { name: 'Coral Sanctuary', art: 'reef', treasure: 'shell' },
    { name: 'Riptide Hall', art: 'hall', treasure: 'shell' },
    { name: 'Cloudbreak Terrace', art: 'helipad', pad: true, start: 'pilot' },
    { name: 'Bronze Gate', art: 'bronzegate', start: 'explorer' },
    { name: 'Iron Gate', art: 'seagate', start: 'diver' },
    { name: 'Silver Gate', art: 'moongate', start: 'messenger' },
    { name: 'Gold Gate', art: 'sungate', start: 'navigator' },
    { name: 'Copper Gate', art: 'disc', start: 'engineer' },
    { name: 'Desolate Precipice', art: 'cliffs' },
    { name: 'Scarlet Canopy', art: 'redforest' },
    { name: 'Shifting Sands', art: 'dunes' },
    { name: 'Hidden Basin', art: 'pool' },
    { name: 'Fogbound Bog', art: 'swamp' },
    { name: 'Celestiary', art: 'celestiary' },
    { name: 'Watchtower', art: 'watchtower' },
    { name: 'Shaded Spire', art: 'spire' },
    { name: 'Twilight Valley', art: 'valley' },
    { name: 'Broken Bridge', art: 'bridge' },
  ];
  const TREASURES = {
    stone: { name: 'The Heart of Stone', short: 'Heart', element: 'Earth', color: '#6f9a4a' },
    harp: { name: 'The Feathered Harp', short: 'Harp', element: 'Wind', color: '#9fb6d8' },
    shell: { name: 'The Nautilus Shell', short: 'Shell', element: 'Water', color: '#1f93a8' },
    torch: { name: 'The Phoenix Torch', short: 'Torch', element: 'Fire', color: '#dd5a24' },
  };
  const TIDE = { TILES, TREASURES, KINDS: Object.keys(TREASURES) };
  if (typeof module === 'object' && module.exports) module.exports = TIDE;
  else root.TILES = TIDE;
})(this);
