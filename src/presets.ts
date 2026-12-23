// Scenery cut from the player's own maps when the palette opens. Nothing from the game is stored here, only coordinates.
// `ground` also copies the floor, for pieces such as bridges that are part of it.
export const PRESETS: { name: string; map: string; x: number; y: number; w: number; h: number; ground?: boolean }[] = [
  { name: 'Cosy house', map: 'Maps/Town', x: 19, y: 80, w: 8, h: 9 },
  { name: 'Blue house', map: 'Maps/Town', x: 54, y: 54, w: 9, h: 10 },
  { name: 'Woodland cottage', map: 'Maps/Forest', x: 101, y: 27, w: 8, h: 8 },
  { name: 'Beach cabin', map: 'Maps/Beach', x: 46, y: 4, w: 5, h: 7 },
  { name: 'Manor', map: 'Maps/Town', x: 56, y: 74, w: 9, h: 13 },
  { name: 'Shop', map: 'Maps/Town', x: 38, y: 47, w: 10, h: 10 },
  { name: 'Tavern', map: 'Maps/Town', x: 40, y: 63, w: 7, h: 9 },
  { name: 'Smithy', map: 'Maps/Town', x: 91, y: 74, w: 5, h: 9 },
  { name: 'Trailer', map: 'Maps/Town', x: 69, y: 65, w: 8, h: 5 },
  { name: 'Truck', map: 'Maps/Town', x: 65, y: 79, w: 4, h: 7 },
  { name: 'Dog pen', map: 'Maps/Town', x: 51, y: 65, w: 5, h: 6 },
  { name: 'Lamp post', map: 'Maps/Town', x: 21, y: 64, w: 1, h: 4 },
  { name: 'Bench', map: 'Maps/Town', x: 42, y: 76, w: 4, h: 2 },
  { name: 'Flower pots', map: 'Maps/Town', x: 33, y: 76, w: 3, h: 3 },
  { name: 'Rowing boat', map: 'Maps/Beach', x: 43, y: 9, w: 3, h: 2 },
  { name: 'Campfire ring', map: 'Maps/Beach', x: 48, y: 20, w: 2, h: 2 },
  { name: 'Stone bridge', map: 'Maps/Town', x: 70, y: 52, w: 8, h: 5, ground: true },
  { name: 'Brick circle', map: 'Maps/Town', x: 26, y: 65, w: 6, h: 6, ground: true },
];
