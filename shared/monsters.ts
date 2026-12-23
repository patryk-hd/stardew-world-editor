/** Slimes are stored grey and coloured as they are drawn. */
export const TINTS: Record<string, string> = { 'Green Slime': '#5ce02e', 'Frost Jelly': '#4aa0f0', 'Sludge': '#e03a70', 'Big Slime': '#5ce02e' };
/** Each enemy the game can create, the code that creates it, and the size of one frame of its picture. */
export const MONSTERS: Record<string, { make: string; w: number; h: number }> = {
  'Green Slime': { make: 'new GreenSlime(at, 0)', w: 16, h: 24 }, 'Frost Jelly': { make: 'new GreenSlime(at, 40)', w: 16, h: 24 }, 'Sludge': { make: 'new GreenSlime(at, 80)', w: 16, h: 24 }, 'Tiger Slime': { make: 'TigerSlime(at)', w: 16, h: 24 }, 'Big Slime': { make: 'new BigSlime(at, 0)', w: 32, h: 32 },
  'Bat': { make: 'new Bat(at, 0)', w: 16, h: 24 }, 'Frost Bat': { make: 'new Bat(at, 40)', w: 16, h: 24 }, 'Lava Bat': { make: 'new Bat(at, 80)', w: 16, h: 24 }, 'Iridium Bat': { make: 'new Bat(at, 171)', w: 16, h: 24 },
  'Bug': { make: 'new Bug(at, 0)', w: 16, h: 16 }, 'Grub': { make: 'new Grub(at)', w: 16, h: 24 }, 'Fly': { make: 'new Fly(at)', w: 16, h: 24 }, 'Dust Spirit': { make: 'new DustSpirit(at)', w: 16, h: 24 },
  'Rock Crab': { make: 'new RockCrab(at)', w: 16, h: 24 }, 'Lava Crab': { make: 'new RockCrab(at, "Lava Crab")', w: 16, h: 24 }, 'Iridium Crab': { make: 'new RockCrab(at, "Iridium Crab")', w: 16, h: 24 }, 'Truffle Crab': { make: 'new RockCrab(at, "Truffle Crab")', w: 16, h: 24 },
  'Ghost': { make: 'new Ghost(at)', w: 16, h: 24 }, 'Carbon Ghost': { make: 'new Ghost(at, "Carbon Ghost")', w: 16, h: 24 }, 'Putrid Ghost': { make: 'new Ghost(at, "Putrid Ghost")', w: 16, h: 24 },
  'Skeleton': { make: 'new Skeleton(at)', w: 16, h: 32 }, 'Skeleton Mage': { make: 'new Skeleton(at, true)', w: 16, h: 32 }, 'Mummy': { make: 'new Mummy(at)', w: 16, h: 32 },
  'Shadow Brute': { make: 'new ShadowBrute(at)', w: 16, h: 32 }, 'Shadow Shaman': { make: 'new ShadowShaman(at)', w: 16, h: 24 }, 'Shadow Sniper': { make: 'new Shooter(at)', w: 32, h: 32 },
  'Stone Golem': { make: 'new RockGolem(at)', w: 16, h: 24 }, 'Wilderness Golem': { make: 'new RockGolem(at, 5)', w: 16, h: 24 }, 'Metal Head': { make: 'new MetalHead(at, 0)', w: 16, h: 16 }, 'Hot Head': { make: 'new HotHead(at)', w: 16, h: 16 },
  'Squid Kid': { make: 'new SquidKid(at)', w: 16, h: 16 }, 'Blue Squid': { make: 'new BlueSquid(at)', w: 24, h: 24 }, 'Serpent': { make: 'new Serpent(at)', w: 32, h: 32 }, 'Royal Serpent': { make: 'new Serpent(at, "Royal Serpent")', w: 32, h: 32 },
  'Pepper Rex': { make: 'new DinoMonster(at)', w: 32, h: 32 }, 'Spider': { make: 'new Leaper(at)', w: 32, h: 32 }, 'Dwarvish Sentry': { make: 'new DwarvishSentry(at)', w: 16, h: 16 }, 'Magma Sprite': { make: 'new Bat(at, -555)', w: 16, h: 16 }, 'Magma Sparker': { make: 'new Bat(at, -556)', w: 16, h: 16 },
};
