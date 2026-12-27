// Regras e conteúdo do jogo. Todos os números de balanceamento ficam aqui.
export const CONFIG = {
  tickMs: 50, testCommands: true, aoiRadius: 22, pointsPerLevel: 5, maxLevel: 400, playerSpeed: 5,
  attackRange: 1.7, invSize: 45, startGold: 100, saveEveryMs: 60000, dropOwnMs: 5000, dropLifeMs: 30000, mobDropCut: .25, mobGoldChance: .5, xpRate: .6, mobJewelCut: .7, mobMaxItems: 1, // monstros comuns soltam menos itens (chefes não mudam)
};
export type Slot = 'weapon' | 'helm' | 'armor' | 'pants' | 'boots' | 'wings' | 'ring' | 'amulet' | 'pet';
export const SLOTS: Slot[] = ['weapon', 'helm', 'armor', 'pants', 'boots', 'wings', 'ring', 'amulet', 'pet'];
export const SLOT_NAMES: Record<Slot, string> = { weapon: 'Arma', helm: 'Elmo', armor: 'Armadura', pants: 'Calças', boots: 'Botas', wings: 'Asas', ring: 'Anel', amulet: 'Amuleto', pet: 'Pet' };
export interface PetBonus { atk?: number; abs?: number; def?: number; gold?: number; crit?: number; hp?: number }
export interface ItemDef {
  key: string; name: string; kind: Slot | 'potion' | 'material' | 'jewel' | 'pack' | 'box'; lvl: number; price: number;
  dmg?: number; def?: number; hp?: number; heal?: number; mana?: number; tint?: string; blade?: string; wtype?: WType; set?: string; cls?: string; wtier?: number; pet?: PetBonus;
}
// Sets: cada peça equipada do mesmo set soma bônus (2 peças: defesa, 3: vida, 4: ataque %)
export interface SetDef { cls?: string; key: string; name: string; of: string; lvl: number; color: string; trim: string; cape: string; power: number; price: number; bonus: { def: number; hp: number; atk: number }; /** protege do golpe de % de vida dos monstros do nível 400 (25% por peça) */ ward?: boolean }
export const SETS: Record<string, SetDef> = {
  boar: { key: 'boar', name: 'Javali de Ferro', of: 'do', lvl: 12, color: '#6a5a4e', trim: '#c9b48a', cape: '#3e332a', power: 1.3, price: 1800, bonus: { def: 5, hp: 45, atk: .06 } },
  minotaur: { key: 'minotaur', name: 'Minotauro Implacável', of: 'do', lvl: 58, color: '#5a2a1e', trim: '#e0a03a', cape: '#2e120c', power: 7.2, price: 600000, bonus: { def: 62, hp: 620, atk: .4 } },
  fox: { key: 'fox', name: 'Raposa Mística', of: 'da', lvl: 20, color: '#d9702a', trim: '#fff0d8', cape: '#8c3a14', power: 2, price: 7000, bonus: { def: 11, hp: 110, atk: .1 } },
  sphinx: { key: 'sphinx', name: 'Esfinge Astral', of: 'da', lvl: 60, color: '#c9a85a', trim: '#3a7fd0', cape: '#1f3f7a', power: 7.5, price: 700000, bonus: { def: 64, hp: 650, atk: .41 } },
  deer: { key: 'deer', name: 'Cervo Silvestre', of: 'do', lvl: 22, color: '#9a6a3c', trim: '#e8dcc0', cape: '#4a6b3a', power: 2.2, price: 9000, bonus: { def: 13, hp: 125, atk: .11 } },
  hummingbird: { key: 'hummingbird', name: 'Beija-flor Prismático', of: 'do', lvl: 56, color: '#2fa89a', trim: '#ff6ad5', cape: '#6a3fd0', power: 6.8, price: 450000, bonus: { def: 58, hp: 590, atk: .37 } },
  falcon: { key: 'falcon', name: 'Falcão Rúnico', of: 'do', lvl: 20, color: '#6a5442', trim: '#6fd6ff', cape: '#3a2c20', power: 2, price: 7000, bonus: { def: 11, hp: 110, atk: .1 } },
  wyvern: { key: 'wyvern', name: 'Wyvern Prateada', of: 'da', lvl: 58, color: '#aab6c6', trim: '#7dffb0', cape: '#4a5a6e', power: 7.2, price: 600000, bonus: { def: 62, hp: 620, atk: .4 } },
  skull: { key: 'skull', name: 'Caveira Lunar', of: 'da', lvl: 32, color: '#2e2a3a', trim: '#cfe0ff', cape: '#1a1726', power: 3.3, price: 35000, bonus: { def: 25, hp: 230, atk: .18 } },
  reaper: { key: 'reaper', name: 'Ceifador Espectral', of: 'do', lvl: 62, color: '#1a1a24', trim: '#7dfff0', cape: '#0c0c14', power: 8, price: 800000, bonus: { def: 68, hp: 700, atk: .43 } },
  salamander: { key: 'salamander', name: 'Salamandra Arcana', of: 'da', lvl: 14, color: '#c2452d', trim: '#ffd23f', cape: '#7d2416', power: 1.4, price: 2500, bonus: { def: 6, hp: 50, atk: .07 } },
  bat: { key: 'bat', name: 'Morcego Noturno', of: 'do', lvl: 14, color: '#3b2a55', trim: '#d86bff', cape: '#21163a', power: 1.4, price: 2500, bonus: { def: 6, hp: 50, atk: .07 } },
  wolf: { key: 'wolf', name: 'Lobo Rúnico', of: 'do', lvl: 16, color: '#8a98a8', trim: '#6fd6ff', cape: '#3e4c5e', power: 1.6, price: 3500, bonus: { def: 8, hp: 80, atk: .08 } },
  spider: { key: 'spider', name: 'Aranha Viúva', of: 'da', lvl: 24, color: '#241a28', trim: '#ff3b4f', cape: '#14101a', power: 2.4, price: 12000, bonus: { def: 16, hp: 140, atk: .13 } },
  scorpion: { key: 'scorpion', name: 'Escorpião Negro', of: 'do', lvl: 25, color: '#2a2430', trim: '#e8c23a', cape: '#17131c', power: 2.5, price: 14000, bonus: { def: 17, hp: 150, atk: .13 } },
  manticore: { key: 'manticore', name: 'Mantícora Carmesim', of: 'da', lvl: 36, color: '#9a2f2f', trim: '#e0b04a', cape: '#5a1616', power: 3.8, price: 55000, bonus: { def: 29, hp: 270, atk: .2 } },
  pegasus: { key: 'pegasus', name: 'Pégaso Aurora', of: 'do', lvl: 44, color: '#f0e6ff', trim: '#ff9fd8', cape: '#b48cd8', power: 5, price: 150000, bonus: { def: 40, hp: 400, atk: .27 } },
  hydra: { key: 'hydra', name: 'Hidra Sombria', of: 'da', lvl: 48, color: '#2f4a3a', trim: '#9affc8', cape: '#16281e', power: 5.8, price: 240000, bonus: { def: 48, hp: 480, atk: .31 } },
  chimera: { key: 'chimera', name: 'Quimera Estelar', of: 'da', lvl: 50, color: '#3a2f8f', trim: '#9ff0ff', cape: '#1e1752', power: 6.2, price: 300000, bonus: { def: 52, hp: 520, atk: .33 } },
  axolotl: { key: 'axolotl', name: 'Axolote Encantado', of: 'do', lvl: 12, color: '#f2a6c4', trim: '#ff5f9e', cape: '#d65a92', power: 1.25, price: 1500, bonus: { def: 5, hp: 40, atk: .06 } },
  bear: { key: 'bear', name: 'Urso Ancião', of: 'do', lvl: 18, color: '#7a4f2a', trim: '#c49a6c', cape: '#4b2f18', power: 1.8, price: 5000, bonus: { def: 10, hp: 110, atk: .09 } },
  owl: { key: 'owl', name: 'Coruja Lunar', of: 'da', lvl: 26, color: '#4a55a8', trim: '#ffe9a8', cape: '#2b3270', power: 2.6, price: 16000, bonus: { def: 18, hp: 160, atk: .14 } },
  tiger: { key: 'tiger', name: 'Tigre Escarlate', of: 'do', lvl: 34, color: '#e0762a', trim: '#1d1620', cape: '#a12a1e', power: 3.5, price: 45000, bonus: { def: 27, hp: 250, atk: .19 } },
  kraken: { key: 'kraken', name: 'Kraken Abissal', of: 'do', lvl: 42, color: '#5c3290', trim: '#56e0d0', cape: '#2d1a52', power: 4.7, price: 120000, bonus: { def: 38, hp: 370, atk: .26 } },
  demon: { key: 'demon', name: 'Demônio Soberano', of: 'do', lvl: 54, color: '#7a1430', trim: '#ffcf3a', cape: '#3a0816', power: 7, price: 500000, bonus: { def: 60, hp: 600, atk: .38 } },
  griffin: { key: 'griffin', name: 'Grifo Celeste', of: 'do', lvl: 15, color: '#c9d8ee', trim: '#7fb3e8', cape: '#3f6fb5', power: 1.5, price: 3000, bonus: { def: 8, hp: 60, atk: .08 } },
  lion: { key: 'lion', name: 'Leão Dourado', of: 'do', lvl: 22, color: '#d9a62e', trim: '#b5651d', cape: '#a8441e', power: 2.2, price: 9000, bonus: { def: 14, hp: 120, atk: .12 } },
  serpent: { key: 'serpent', name: 'Serpente Esmeralda', of: 'da', lvl: 30, color: '#2c9a60', trim: '#b7e85a', cape: '#14573a', power: 3, price: 25000, bonus: { def: 22, hp: 200, atk: .16 } },
  phoenix: { key: 'phoenix', name: 'Fênix Rubra', of: 'da', lvl: 38, color: '#c8352a', trim: '#ffb13d', cape: '#ff7a2b', power: 4, price: 70000, bonus: { def: 32, hp: 300, atk: .22 } },
  dragon: { key: 'dragon', name: 'Dragão Dessecado', of: 'do', lvl: 46, color: '#3d3547', trim: '#7dffb0', cape: '#2a2430', power: 5.5, price: 200000, bonus: { def: 45, hp: 450, atk: .3 } },
  mammoth: { key: 'mammoth', name: 'Mamute Glacial', of: 'do', lvl: 72, color: '#7a5a40', trim: '#e8f2ff', cape: '#46321f', power: 8.6, price: 1200000, bonus: { def: 78, hp: 800, atk: 0.46 } },
  titan: { key: 'titan', name: 'Titã de Obsidiana', of: 'do', lvl: 86, color: '#2a2630', trim: '#ff6a2b', cape: '#120e16', power: 10.5, price: 3000000, bonus: { def: 100, hp: 1050, atk: 0.55 } },
  djinn: { key: 'djinn', name: 'Gênio do Deserto', of: 'do', lvl: 72, color: '#2a6fc0', trim: '#ffd76a', cape: '#173f78', power: 8.6, price: 1200000, bonus: { def: 78, hp: 800, atk: 0.46 } },
  oracle: { key: 'oracle', name: 'Oráculo Solar', of: 'do', lvl: 86, color: '#e6b23a', trim: '#fff3b8', cape: '#a8561e', power: 10.5, price: 3000000, bonus: { def: 100, hp: 1050, atk: 0.55 } },
  peacock: { key: 'peacock', name: 'Pavão Real', of: 'do', lvl: 72, color: '#14808a', trim: '#6ae0ff', cape: '#0c4a5c', power: 8.6, price: 1200000, bonus: { def: 78, hp: 800, atk: 0.46 } },
  unicorn: { key: 'unicorn', name: 'Unicórnio Lunar', of: 'do', lvl: 86, color: '#eee8fa', trim: '#b48cff', cape: '#8a78c8', power: 10.5, price: 3000000, bonus: { def: 100, hp: 1050, atk: 0.55 } },
  rhino: { key: 'rhino', name: 'Rinoceronte de Ferro', of: 'do', lvl: 72, color: '#6c7480', trim: '#ffb13d', cape: '#3a4048', power: 8.6, price: 1200000, bonus: { def: 78, hp: 800, atk: 0.46 } },
  basilisk: { key: 'basilisk', name: 'Basilisco Dourado', of: 'do', lvl: 86, color: '#b8902a', trim: '#7dffb0', cape: '#5a4410', power: 10.5, price: 3000000, bonus: { def: 100, hp: 1050, atk: 0.55 } },
  mummy: { key: 'mummy', name: 'Múmia Ancestral', of: 'da', lvl: 72, color: '#c9bb92', trim: '#3fd6c0', cape: '#7a6c48', power: 8.6, price: 1200000, bonus: { def: 78, hp: 800, atk: 0.46 } },
  lich: { key: 'lich', name: 'Lich Imortal', of: 'do', lvl: 86, color: '#3a1f5a', trim: '#9dff6b', cape: '#1c0f30', power: 10.5, price: 3000000, bonus: { def: 100, hp: 1050, atk: 0.55 } },
};
// Cada classe veste somente os sets dela
for (const [c, l] of Object.entries({ dark_warrior: ['boar', 'bear', 'lion', 'tiger', 'dragon', 'minotaur', 'mammoth', 'titan'], arcane_wizard: ['salamander', 'fox', 'owl', 'phoenix', 'chimera', 'sphinx', 'djinn', 'oracle'], mystic_archer: ['axolotl', 'griffin', 'deer', 'serpent', 'pegasus', 'hummingbird', 'peacock', 'unicorn'], spell_knight: ['wolf', 'falcon', 'scorpion', 'manticore', 'hydra', 'wyvern', 'rhino', 'basilisk'], shadow_summoner: ['bat', 'spider', 'skull', 'kraken', 'demon', 'reaper', 'mummy', 'lich'] })) for (const k of l) SETS[k].cls = c;
// Sets dos mundos de alto nível (120, 180, 240 e 300): só caem dos monstros
Object.assign(SETS, {
  colosso: { cls: 'dark_warrior', key: 'colosso', name: 'Colosso de Lava', of: 'do', lvl: 120, color: '#3a1a14', trim: '#ff7a2b', cape: '#1c0c08', power: 14.2, price: 5110427, bonus: { def: 135, hp: 1420, atk: 0.67 } },
  behemoth: { cls: 'dark_warrior', key: 'behemoth', name: 'Behemoth Ancião', of: 'do', lvl: 180, color: '#4a3a2a', trim: '#ffd76a', cape: '#241a10', power: 20.8, price: 13082694, bonus: { def: 198, hp: 2080, atk: 0.88 } },
  leviata: { cls: 'dark_warrior', key: 'leviata', name: 'Leviatã das Profundezas', of: 'do', lvl: 240, color: '#14405a', trim: '#4af0ff', cape: '#08202e', power: 27.4, price: 33491697, bonus: { def: 260, hp: 2740, atk: 1.09 } },
  apocalipse: { cls: 'dark_warrior', key: 'apocalipse', name: 'Cavaleiro do Apocalipse', of: 'do', lvl: 300, color: '#1a1014', trim: '#ff4a6a', cape: '#0a0608', power: 34.0, price: 85738746, bonus: { def: 323, hp: 3400, atk: 1.3 } },
  arcanjo: { cls: 'arcane_wizard', key: 'arcanjo', name: 'Arcanjo Celeste', of: 'do', lvl: 120, color: '#e8eef8', trim: '#ffd76a', cape: '#8aa0c8', power: 14.2, price: 5110427, bonus: { def: 135, hp: 1420, atk: 0.67 } },
  eclipse: { cls: 'arcane_wizard', key: 'eclipse', name: 'Eclipse Arcano', of: 'do', lvl: 180, color: '#2a1a4a', trim: '#ffb13d', cape: '#140a28', power: 20.8, price: 13082694, bonus: { def: 198, hp: 2080, atk: 0.88 } },
  nebulosa: { cls: 'arcane_wizard', key: 'nebulosa', name: 'Nebulosa Estelar', of: 'da', lvl: 240, color: '#3a2a8a', trim: '#ff9df0', cape: '#1a1450', power: 27.4, price: 33491697, bonus: { def: 260, hp: 2740, atk: 1.09 } },
  infinito: { cls: 'arcane_wizard', key: 'infinito', name: 'Mago do Infinito', of: 'do', lvl: 300, color: '#0f1a3a', trim: '#7affd8', cape: '#060c1e', power: 34.0, price: 85738746, bonus: { def: 323, hp: 3400, atk: 1.3 } },
  kitsune: { cls: 'mystic_archer', key: 'kitsune', name: 'Kitsune de Nove Caudas', of: 'da', lvl: 120, color: '#f0a050', trim: '#fff2d8', cape: '#a8501e', power: 14.2, price: 5110427, bonus: { def: 135, hp: 1420, atk: 0.67 } },
  cervoastral: { cls: 'mystic_archer', key: 'cervoastral', name: 'Cervo Astral', of: 'do', lvl: 180, color: '#8ab0e0', trim: '#fff2b0', cape: '#3a5a8a', power: 20.8, price: 13082694, bonus: { def: 198, hp: 2080, atk: 0.88 } },
  aguia: { cls: 'mystic_archer', key: 'aguia', name: 'Águia Imperial', of: 'da', lvl: 240, color: '#7a5a2a', trim: '#ffe27a', cape: '#3a2a10', power: 27.4, price: 33491697, bonus: { def: 260, hp: 2740, atk: 1.09 } },
  aurora: { cls: 'mystic_archer', key: 'aurora', name: 'Aurora Boreal', of: 'da', lvl: 300, color: '#1a5a5a', trim: '#9dff6b', cape: '#0a2e2e', power: 34.0, price: 85738746, bonus: { def: 323, hp: 3400, atk: 1.3 } },
  cerbero: { cls: 'spell_knight', key: 'cerbero', name: 'Cérbero Rúnico', of: 'do', lvl: 120, color: '#3a1a1a', trim: '#ff7a2b', cape: '#1a0a0a', power: 14.2, price: 5110427, bonus: { def: 135, hp: 1420, atk: 0.67 } },
  grifoguerra: { cls: 'spell_knight', key: 'grifoguerra', name: 'Grifo de Guerra', of: 'do', lvl: 180, color: '#9aa6b8', trim: '#4af0ff', cape: '#4a5466', power: 20.8, price: 13082694, bonus: { def: 198, hp: 2080, atk: 0.88 } },
  paladino: { cls: 'spell_knight', key: 'paladino', name: 'Paladino Rúnico', of: 'do', lvl: 240, color: '#d8d0b8', trim: '#7fc8ff', cape: '#7a6c48', power: 27.4, price: 33491697, bonus: { def: 260, hp: 2740, atk: 1.09 } },
  valquiria: { cls: 'spell_knight', key: 'valquiria', name: 'Valquíria Eterna', of: 'da', lvl: 300, color: '#c0c8e0', trim: '#ffd76a', cape: '#4a5070', power: 34.0, price: 85738746, bonus: { def: 323, hp: 3400, atk: 1.3 } },
  banshee: { cls: 'shadow_summoner', key: 'banshee', name: 'Banshee Uivante', of: 'da', lvl: 120, color: '#2a3a4a', trim: '#bdf0ff', cape: '#141e28', power: 14.2, price: 5110427, bonus: { def: 135, hp: 1420, atk: 0.67 } },
  necromante: { cls: 'shadow_summoner', key: 'necromante', name: 'Necromante Supremo', of: 'do', lvl: 180, color: '#1a2a1a', trim: '#7dffb0', cape: '#0a140a', power: 20.8, price: 13082694, bonus: { def: 198, hp: 2080, atk: 0.88 } },
  pesadelo: { cls: 'shadow_summoner', key: 'pesadelo', name: 'Pesadelo Vivo', of: 'do', lvl: 240, color: '#2a0a2a', trim: '#ff4af0', cape: '#140414', power: 27.4, price: 33491697, bonus: { def: 260, hp: 2740, atk: 1.09 } },
  abismal: { cls: 'shadow_summoner', key: 'abismal', name: 'Senhor Abismal', of: 'do', lvl: 300, color: '#0a0a1a', trim: '#7a4aff', cape: '#04040c', power: 34.0, price: 85738746, bonus: { def: 323, hp: 3400, atk: 1.3 } },
  // Sets do Vazio Eterno (340): os mais fortes do jogo, só caem no Vazio Eterno e do Kaorth
  imperador: { cls: 'dark_warrior', key: 'imperador', name: 'Imperador Eterno', of: 'do', lvl: 340, color: '#2a0c10', trim: '#ffcf4a', cape: '#5a0a14', power: 39.0, price: 190000000, bonus: { def: 365, hp: 3850, atk: 1.45 } },
  arquimago: { cls: 'arcane_wizard', key: 'arquimago', name: 'Arquimago do Vazio', of: 'do', lvl: 340, color: '#141a4a', trim: '#8fd8ff', cape: '#0a0e2e', power: 39.0, price: 190000000, bonus: { def: 365, hp: 3850, atk: 1.45 } },
  cacador: { cls: 'mystic_archer', key: 'cacador', name: 'Caçador Estelar', of: 'do', lvl: 340, color: '#1e3a24', trim: '#e8c36a', cape: '#2e2410', power: 39.0, price: 190000000, bonus: { def: 365, hp: 3850, atk: 1.45 } },
  celestial: { cls: 'spell_knight', key: 'celestial', name: 'Guardião Celestial', of: 'do', lvl: 340, color: '#e4e8f4', trim: '#5ad0ff', cape: '#2a3a6a', power: 39.0, price: 190000000, bonus: { def: 365, hp: 3850, atk: 1.45 } },
  rainhavazio: { cls: 'shadow_summoner', key: 'rainhavazio', name: 'Rainha do Vazio', of: 'da', lvl: 340, color: '#1a0a2a', trim: '#ff6af0', cape: '#0c0418', power: 39.0, price: 190000000, bonus: { def: 365, hp: 3850, atk: 1.45 } },
  // Sets Supremos (400): o último set de cada classe; cada peça anula 25% do golpe mínimo dos monstros do nível 400 (as 4 peças anulam tudo)
  titarubro: { cls: 'dark_warrior', key: 'titarubro', name: 'Titã Rubro', of: 'do', lvl: 400, color: '#3a0608', trim: '#ffe08a', cape: '#8a0a10', power: 43.0, price: 300000000, bonus: { def: 420, hp: 4400, atk: 1.55 }, ward: true },
  oraculo: { cls: 'arcane_wizard', key: 'oraculo', name: 'Oráculo Celestial', of: 'do', lvl: 400, color: '#0e2a6a', trim: '#e8f4ff', cape: '#061a4a', power: 43.0, price: 300000000, bonus: { def: 420, hp: 4400, atk: 1.55 }, ward: true },
  falcaoreal: { cls: 'mystic_archer', key: 'falcaoreal', name: 'Falcão Real', of: 'do', lvl: 400, color: '#24401e', trim: '#ffd27a', cape: '#3a2a0e', power: 43.0, price: 300000000, bonus: { def: 420, hp: 4400, atk: 1.55 }, ward: true },
  divino: { cls: 'spell_knight', key: 'divino', name: 'Paladino Divino', of: 'do', lvl: 400, color: '#f4f0e4', trim: '#ffcf4a', cape: '#7a1a1a', power: 43.0, price: 300000000, bonus: { def: 420, hp: 4400, atk: 1.55 }, ward: true },
  imperatriz: { cls: 'shadow_summoner', key: 'imperatriz', name: 'Imperatriz Astral', of: 'da', lvl: 400, color: '#1e0a3a', trim: '#c8a2ff', cape: '#0e0420', power: 43.0, price: 300000000, bonus: { def: 420, hp: 4400, atk: 1.55 }, ward: true },
} as Record<string, SetDef>);
export const SET_PIECES = ['helm', 'armor', 'pants', 'boots'] as const;
const PIECE = { helm: ['Elmo', 11, 40, 1], armor: ['Couraça', 20, 90, 1.6], pants: ['Grevas', 14, 50, 1.1], boots: ['Botas', 8, 30, .9] } as const;
// Asas: exclusivas por classe, em 3 níveis
export const WING_THEME: Record<string, { name: string; style: 'bat' | 'feather' | 'blade' | 'leaf' | 'bone' | 'angel' | 'fairy' | 'hawk' | 'dragon'; c: string; c2: string }> = {
  dark_warrior: { name: 'de Morcego', style: 'bat', c: '#5a1424', c2: '#ff4a5e' }, arcane_wizard: { name: 'Angelicais', style: 'angel', c: '#5c86f2', c2: '#c4d8ff' }, mystic_archer: { name: 'de Falcão', style: 'hawk', c: '#4a6b3a', c2: '#c99a4a' },
  spell_knight: { name: 'Dracônicas', style: 'dragon', c: '#4a2f8a', c2: '#ffb13d' }, shadow_summoner: { name: 'do Abismo', style: 'bone', c: '#3a2458', c2: '#d9d2bb' },
};
export const WING_TIER = [{ name: 'Noviças', lvl: 20, def: 15, hp: 100, atk: .12, abs: .1, price: 30000 }, { name: 'Ancestrais', lvl: 40, def: 45, hp: 300, atk: .22, abs: .2, price: 250000 }, { name: 'Soberanas', lvl: 60, def: 100, hp: 700, atk: .35, abs: .3, price: 1500000 },
  // asas de mundo alto (0.34): criadas a partir das Soberanas
  { name: 'Imperiais', lvl: 150, def: 320, hp: 2600, atk: .45, abs: .35, price: 15000000 }, { name: 'Divinas', lvl: 240, def: 650, hp: 5200, atk: .55, abs: .39, price: 60000000 }, { name: 'Eternas', lvl: 330, def: 1100, hp: 9000, atk: .66, abs: .43, price: 200000000 }];
const WING_ITEMS: ItemDef[] = Object.entries(WING_THEME).flatMap(([c, t]) => WING_TIER.map((w, i) => ({ key: `wing_${c}_${i}`, name: `Asas ${w.name} ${t.name}`, kind: 'wings' as const, lvl: w.lvl, price: w.price, def: w.def, hp: w.hp, tint: t.c, blade: t.c2, cls: c, wtier: i })));
// Pets: companheiros que seguem o jogador, dão bônus e recolhem os itens caídos por perto
export const PET_LOOT_RADIUS = 4.5;
/** 0.63: poder das montarias. Dispara sozinho a cada cd ms enquanto o cavaleiro luta (também no AUTO), em todos os monstros a até r tiles.
 *  Dano de cada pulso = ataque do personagem × mult (com crítico); até n monstros. */
export interface MountPower { name: string; desc: string; cd: number; r: number; mult: number; n: number; pulses: number; slow?: number; color: string }
export const MOUNT_POWER: Record<string, MountPower> = {
  pet_fenrir: { name: 'Fúria do Trovão', desc: 'raios elétricos saem da Fenrir e acertam todos os monstros em volta, deixando-os lentos', cd: 9000, r: 3.5, mult: 1.4, n: 8, pulses: 1, slow: 2000, color: '#8fe0ff' },
  pet_dragon: { name: 'Redemoinho de Fogo', desc: 'o dragão gira e solta um anel de fogo duas vezes em volta, queimando todos os monstros perto', cd: 10000, r: 4, mult: 1, n: 10, pulses: 2, color: '#ff7a2c' },
};
export const PET_ITEMS: ItemDef[] = [
  { key: 'pet_angel', name: 'Anjo Guardião', kind: 'pet', lvl: 1, price: 100000, tint: '#f4f1ff', blade: '#ffe08a', pet: { abs: .08, hp: 150 } },
  { key: 'pet_imp', name: 'Diabinho', kind: 'pet', lvl: 40, price: 1000000, tint: '#d8323a', blade: '#ffcf3a', pet: { atk: .15 } },
  { key: 'pet_unicorn', name: 'Unicórnio', kind: 'pet', lvl: 80, price: 5000000, tint: '#f6f4ff', blade: '#d58bff', pet: { def: .1, gold: .3, hp: 800 } },
  { key: 'pet_fenrir', name: 'Fenrir', kind: 'pet', lvl: 150, price: 25000000, tint: '#3a3f55', blade: '#6ad0ff', pet: { atk: .22, crit: .03 } },
  { key: 'pet_dragon', name: 'Dragão Ancestral', kind: 'pet', lvl: 260, price: 120000000, tint: '#c8402a', blade: '#ffd76a', pet: { atk: .28, abs: .06, hp: 4000 } },
];
export const PET_RECIPES: Record<string, { gold: number; mats: [string, number][] }> = {
  pet_angel: { gold: 100000, mats: [['shard', 5]] }, pet_imp: { gold: 1000000, mats: [['magma_heart', 5]] }, pet_unicorn: { gold: 5000000, mats: [['plume', 5], ['ancient_scale', 3]] },
  pet_fenrir: { gold: 25000000, mats: [['ancient_scale', 10], ['chaos_feather', 5]] }, pet_dragon: { gold: 120000000, mats: [['chaos_feather', 20], ['void_crystal', 5]] },
};
export const petText = (b: PetBonus) => [b.atk && `+${Math.round(b.atk * 100)}% ataque`, b.abs && `${Math.round(b.abs * 100)}% de absorção`, b.def && `+${Math.round(b.def * 100)}% defesa`, b.gold && `+${Math.round(b.gold * 100)}% moedas`, b.crit && `+${Math.round(b.crit * 100)}% crítico`, b.hp && `+${b.hp} vida`].filter(Boolean).join(' · ');
// Receitas do Artífice: asas só existem por criação
export const WING_RECIPES: { gold: number; mats: [string, number][] }[] = [{ gold: 30000, mats: [['shard', 10], ['plume', 1]] }, { gold: 250000, mats: [['plume', 3], ['magma_heart', 2]] }, { gold: 1500000, mats: [['plume', 5], ['magma_heart', 5], ['ancient_scale', 1]] },
  { gold: 15000000, mats: [['ancient_scale', 10], ['chaos_feather', 5]] }, { gold: 60000000, mats: [['ancient_scale', 20], ['chaos_feather', 15], ['void_crystal', 3]] }, { gold: 200000000, mats: [['chaos_feather', 30], ['void_crystal', 12], ['jewel_eclipse', 50]] }];
// Itens excelentes: opções especiais sorteadas no drop
export const EXC_WEAPON = ['atk', 'crit', 'speed', 'lifek', 'manak'], EXC_ARMOR = ['hp', 'mp', 'absorb', 'reflect', 'goldx', 'dodge'];
export const EXC_TEXT: Record<string, string> = { atk: '+6% de ataque', crit: '+8% de crítico', speed: '+7% de velocidade de ataque', lifek: 'Recupera 8% da vida ao matar', manak: 'Recupera 10% da mana ao matar', hp: '+4% de vida', mp: '+4% de mana', absorb: '-4% de dano recebido', reflect: 'Reflete 5% do dano', goldx: '+30% de moedas', dodge: '+3% de esquiva' };
// Armas por tipo e nível
export type WType = 'sword' | 'axe' | 'staff' | 'bow' | 'mace' | 'spear' | 'gsword' | 'scepter' | 'crossbow';
export const WTYPE_NAME: Record<WType, string> = { sword: 'Espadas', gsword: 'Espadões', axe: 'Machados', mace: 'Maças e Martelos', spear: 'Lanças', staff: 'Cajados', scepter: 'Cetros', bow: 'Arcos', crossbow: 'Bestas' };
const WEAPON_TIERS: [number, number, number][] = [[12, 30, 1500], [26, 62, 8000], [44, 135, 60000], [56, 200, 400000], [70, 310, 2500000], [90, 430, 9000000], [110, 580, 25000000],
  [120, 650, 30000000], [150, 860, 42000000], [180, 1080, 59000000], [210, 1300, 82000000], [240, 1520, 115000000], [270, 1750, 160000000], [300, 1980, 225000000], [340, 2300, 315000000]];
/** Níveis das armas e acessórios que só caem nos mundos de alto nível (um por mundo). */
export const HI_TIERS = [120, 150, 180, 210, 240, 270, 300, 340];
const HI_EPI: [string, string][] = [['da Hidra', '#9dff6b'], ['do Inverno Eterno', '#bdf0ff'], ['do Vulcão', '#ff7a2b'], ['do Lich Rei', '#7dffb0'], ['da Floresta Sombria', '#c77dff'], ['do Abismo', '#4af0ff'], ['do Caos', '#ff4a6a'], ['do Vazio Eterno', '#ff4af0']];
const HI_NOUN: Record<string, string> = { sword: 'Espada', axe: 'Machado', staff: 'Cajado', bow: 'Arco', mace: 'Martelo', spear: 'Lança', gsword: 'Montante', scepter: 'Cetro', crossbow: 'Besta' };
/** Multiplicador de dano de cada tipo (bestas e arcos um pouco menos porque atacam de longe). */
const WTYPE_DMG: Record<WType, number> = { sword: 1, axe: 1.08, staff: 1, bow: .92, mace: 1.04, spear: 1.05, gsword: 1.1, scepter: 1.03, crossbow: .96 };
const WEAPON_LINES: Record<WType, [string, string][]> = {
  sword: [['Gládio de Aço', '#d6dee8'], ['Sabre Lunar', '#b8d8ff'], ['Espada do Crepúsculo', '#c77dff'], ['Lâmina do Apocalipse', '#ff5a4a'], ['Aurora Eterna', '#fff2b0'], ['Lâmina Estelar', '#9ffcff'], ['Espada do Rei Eterno', '#ffe27a']],
  axe: [['Machadinha de Guerra', '#b4bfcc'], ['Machado Rúnico', '#7fc8ff'], ['Ceifador Sombrio', '#9a6bff'], ['Devastador Titânico', '#ffb13d'], ['Juízo Final', '#ffe9a8'], ['Machado do Cometa', '#8ff0ff'], ['Fúria dos Deuses', '#ff7ad9']],
  staff: [['Bastão de Cristal', '#9fe8ff'], ['Cajado Astral', '#8f9bff'], ['Cetro do Vazio', '#d86bff'], ['Báculo Divino', '#ffe08a'], ['Cetro do Firmamento', '#b8f0ff'], ['Cajado das Marés Astrais', '#7affd8'], ['Báculo da Criação', '#fff2b0']],
  bow: [['Arco Composto', '#9a7a4a'], ['Arco Lunar', '#b8d8ff'], ['Arco do Vento Negro', '#6d5a9a'], ['Arco Celestial', '#ffe9a8'], ['Arco do Zênite', '#ffd9f0'], ['Arco da Tempestade', '#9fd7ff'], ['Arco da Fênix Eterna', '#ffb07a']],
  mace: [['Maça de Ferro', '#b4bfcc'], ['Maça Estrelada', '#ffd76a'], ['Martelo do Trovão', '#8fd0ff'], ['Maça do Abismo', '#b06bff'], ['Malho Vulcânico', '#ff7a3c'], ['Martelo Celestial', '#fff2b0'], ['Maça do Fim dos Tempos', '#ff4a6a']],
  spear: [['Lança de Caça', '#cfd8e3'], ['Lança Glacial', '#9fe8ff'], ['Alabarda Rúnica', '#7fc8ff'], ['Tridente Abissal', '#5ad6c8'], ['Lança do Dragão', '#ff6a3c'], ['Lança Solar', '#ffe08a'], ['Lança do Eclipse', '#d86bff']],
  gsword: [['Espadão de Guerra', '#d6dee8'], ['Espadão Sanguíneo', '#ff6a6a'], ['Montante do Trovão', '#9fd0ff'], ['Espadão das Sombras', '#a67dff'], ['Montante Infernal', '#ff7a2c'], ['Espadão Dourado', '#ffe9a8'], ['Montante do Juízo', '#fff8e0']],
  scepter: [['Cetro de Âmbar', '#ffb54a'], ['Cetro Lunar', '#c9e0ff'], ['Orbe do Arcano', '#8f9bff'], ['Cetro das Almas', '#9dff6b'], ['Cetro do Inferno', '#ff5a4a'], ['Cetro Sagrado', '#fff2b0'], ['Cetro do Infinito', '#e07aff']],
  crossbow: [['Besta de Caça', '#9a7a4a'], ['Besta de Aço', '#cfd8e3'], ['Besta Glacial', '#9fe8ff'], ['Besta Sombria', '#8a6bd8'], ['Besta de Repetição', '#ffb13d'], ['Besta Celestial', '#ffe9a8'], ['Besta do Dragão', '#ff6a4a']],
};
// Acessórios: anel (ataque e vida) e amuleto (defesa e vida), para todas as classes
export const ACC_LVLS = [10, 30, 50, 70, 90, 110, 120, 150, 180, 210, 240, 270, 300, 340];
const ACC_ITEMS: ItemDef[] = [
  ...([['Anel de Cobre', '#c98a4a', '#ff8a5c', 6, 20, 3000], ['Anel de Prata Lunar', '#d6dee8', '#8fd0ff', 16, 60, 25000], ['Anel do Fogo Eterno', '#e0b03a', '#ff5a2c', 34, 140, 150000], ['Anel do Vazio', '#6b5a8a', '#c77dff', 60, 260, 900000], ['Anel dos Céus', '#e8f4ff', '#7affd8', 95, 420, 5000000], ['Anel do Imperador', '#f0cf65', '#ff4a6a', 140, 650, 15000000]] as [string, string, string, number, number, number][])
    .concat(([[160, 720], [210, 920], [260, 1120], [310, 1320], [360, 1520], [410, 1720], [460, 1920], [530, 2200]] as [number, number][]).map(([d, h], i) => [`Anel ${HI_EPI[i][0]}`, i % 2 ? '#e8f4ff' : '#f0cf65', HI_EPI[i][1], d, h, 30000000 * 1.4 ** i] as [string, string, string, number, number, number]))
    .map(([name, tint, blade, dmg, hp, price], i) => ({ key: `ring_${ACC_LVLS[i]}`, name, kind: 'ring' as const, lvl: ACC_LVLS[i], price: Math.round(price), dmg, hp, tint, blade })),
  ...([['Amuleto de Osso', '#e8e0c8', '#bdf0ff', 5, 40, 3000], ['Pingente de Jade', '#c9a44c', '#7dffb0', 14, 120, 25000], ['Colar de Rubi', '#e0b03a', '#ff4a6a', 30, 260, 150000], ['Talismã Abissal', '#7a8aa0', '#5ad6c8', 52, 480, 900000], ['Medalhão Solar', '#f0cf65', '#ffd76a', 80, 760, 5000000], ['Coração da Eternidade', '#e8f4ff', '#ff9df0', 120, 1100, 15000000]] as [string, string, string, number, number, number][])
    .concat(([[135, 1200], [175, 1500], [215, 1800], [255, 2100], [295, 2400], [335, 2700], [375, 3000], [430, 3400]] as [number, number][]).map(([d, h], i) => [`Amuleto ${HI_EPI[i][0]}`, i % 2 ? '#f0cf65' : '#e8f4ff', HI_EPI[i][1], d, h, 30000000 * 1.4 ** i] as [string, string, string, number, number, number]))
    .map(([name, tint, blade, def, hp, price], i) => ({ key: `amulet_${ACC_LVLS[i]}`, name, kind: 'amulet' as const, lvl: ACC_LVLS[i], price: Math.round(price), def, hp, tint, blade })),
];
for (const [w, l] of Object.entries(WEAPON_LINES)) l.push(...HI_EPI.map(([e, c]) => [`${HI_NOUN[w]} ${e}`, c] as [string, string]));
const WTYPES = Object.keys(WEAPON_LINES) as WType[], WTYPE_ORDER = Object.keys(WTYPE_NAME) as WType[];
const WEAPON_ITEMS: ItemDef[] = Object.entries(WEAPON_LINES).flatMap(([wt, l]) => l.map(([name, blade], i) => ({ key: `w_${wt}_${WEAPON_TIERS[i][0]}`, name, kind: 'weapon' as const, lvl: WEAPON_TIERS[i][0], dmg: Math.round(WEAPON_TIERS[i][1] * WTYPE_DMG[wt as WType]), price: WEAPON_TIERS[i][2], blade, wtype: wt as WType })));
// a chance é dividida entre os tipos para não multiplicar a quantidade de armas que cai
const wep = (lvl: number, ch: number) => WTYPES.map(w => [`w_${w}_${lvl}`, ch * 4 / WTYPES.length] as [string, number]);
const SET_ITEMS: ItemDef[] = Object.values(SETS).sort((a, b) => a.lvl - b.lvl).flatMap(s => SET_PIECES.map(p => ({ key: `${s.key}_${p}`, name: `${PIECE[p][0]} ${s.of} ${s.name}`, kind: p, lvl: s.lvl, price: Math.round(s.price * PIECE[p][3]), def: Math.round(PIECE[p][1] * s.power), hp: Math.round(PIECE[p][2] * s.power), tint: s.color, set: s.key })));
const setDrops = (s: string, ch: number) => SET_PIECES.map(p => [`${s}_${p}`, ch] as [string, number]);
export const ITEMS: Record<string, ItemDef> = Object.fromEntries(([
  { key: 'pot_hp', name: 'Poção de Vida', kind: 'potion', lvl: 1, price: 20, heal: 80 },
  { key: 'pot_mp', name: 'Poção de Mana', kind: 'potion', lvl: 1, price: 20, mana: 50 },
  { key: 'pot_hp2', name: 'Grande Poção de Vida', kind: 'potion', lvl: 1, price: 150, heal: 450 },
  { key: 'pot_mp2', name: 'Grande Poção de Mana', kind: 'potion', lvl: 1, price: 150, mana: 260 },
  { key: 'pot_hp3', name: 'Elixir de Vida', kind: 'potion', lvl: 1, price: 900, heal: 2200 },
  { key: 'pot_mp3', name: 'Elixir de Mana', kind: 'potion', lvl: 1, price: 900, mana: 1100 },
  { key: 'box_bronze', name: 'Baú de Bronze', kind: 'box', lvl: 1, price: 5000, blade: '#c98a4a' },
  { key: 'box_prata', name: 'Baú de Prata', kind: 'box', lvl: 1, price: 30000, blade: '#d6dee8' },
  { key: 'box_ouro', name: 'Baú de Ouro', kind: 'box', lvl: 1, price: 200000, blade: '#ffd76a' },
  { key: 'box_rei', name: 'Baú do Rei', kind: 'box', lvl: 1, price: 1500000, blade: '#ff6ad5' },
  { key: 'box_mitico', name: 'Baú Mítico', kind: 'box', lvl: 1, price: 6000000, blade: '#7affd8' },
  { key: 'jewel_aurora', name: 'Joia da Aurora', kind: 'jewel', lvl: 1, price: 6000, blade: '#ffe08a' },
  { key: 'jewel_destiny', name: 'Joia do Destino', kind: 'jewel', lvl: 1, price: 30000, blade: '#6fd6ff' },
  { key: 'jewel_eclipse', name: 'Joia do Eclipse', kind: 'jewel', lvl: 1, price: 120000, blade: '#d86bff' },
  { key: 'pack_aurora', name: 'Pacote de 10 Joias da Aurora', kind: 'pack', lvl: 1, price: 60000, blade: '#ffe08a' },
  { key: 'pack_destiny', name: 'Pacote de 10 Joias do Destino', kind: 'pack', lvl: 1, price: 300000, blade: '#6fd6ff' },
  { key: 'pack_eclipse', name: 'Pacote de 10 Joias do Eclipse', kind: 'pack', lvl: 1, price: 1200000, blade: '#d86bff' },
  { key: 'plume', name: 'Pluma Gélida', kind: 'material', lvl: 1, price: 2000, blade: '#cfefff' },
  { key: 'magma_heart', name: 'Coração de Magma', kind: 'material', lvl: 1, price: 8000, blade: '#ff6a2b' },
  { key: 'ancient_scale', name: 'Escama Ancestral', kind: 'material', lvl: 1, price: 60000, blade: '#ffd76a' },
  { key: 'arena_ticket', name: 'Convite da Arena', kind: 'material', lvl: 1, price: 75000, blade: '#ff4a5a' },
  { key: 'chaos_feather', name: 'Pena do Caos', kind: 'material', lvl: 1, price: 250000, blade: '#ff5ad1' },
  { key: 'void_crystal', name: 'Cristal do Vazio', kind: 'material', lvl: 1, price: 1500000, blade: '#9a7bff' },
  { key: 'shard', name: 'Estilhaço Gélido', kind: 'material', lvl: 1, price: 15 },
  { key: 'short_sword', name: 'Espada Curta', kind: 'weapon', lvl: 1, price: 120, dmg: 8, blade: '#cfd8e3', wtype: 'sword' },
  { key: 'app_staff', name: 'Cajado do Aprendiz', kind: 'weapon', lvl: 1, price: 120, dmg: 8, blade: '#b58cff', wtype: 'staff' },
  { key: 'oak_bow', name: 'Arco de Carvalho', kind: 'weapon', lvl: 1, price: 120, dmg: 7, blade: '#8a5a2f', wtype: 'bow' },
  { key: 'rune_staff', name: 'Cajado Rúnico', kind: 'weapon', lvl: 8, price: 700, dmg: 22, blade: '#63e0c8', wtype: 'staff' },
  { key: 'long_bow', name: 'Arco Longo', kind: 'weapon', lvl: 8, price: 700, dmg: 18, blade: '#6d7f3a', wtype: 'bow' },
  { key: 'glacier_staff', name: 'Cetro Glacial', kind: 'weapon', lvl: 18, price: 3500, dmg: 44, blade: '#7fe3ff', wtype: 'staff' },
  { key: 'aurora_bow', name: 'Arco da Aurora', kind: 'weapon', lvl: 18, price: 3500, dmg: 38, blade: '#a4f5d0', wtype: 'bow' },
  { key: 'iron_axe', name: 'Machado de Ferro', kind: 'weapon', lvl: 8, price: 700, dmg: 20, blade: '#9aa7b5', wtype: 'axe' },
  { key: 'frost_blade', name: 'Lâmina Boreal', kind: 'weapon', lvl: 18, price: 3500, dmg: 42, blade: '#7fe3ff', wtype: 'sword' },
  { key: 'ember_blade', name: 'Lâmina Ígnea', kind: 'weapon', lvl: 34, price: 18000, dmg: 90, blade: '#ff8a3c', wtype: 'sword' },
  { key: 'ember_axe', name: 'Machado de Magma', kind: 'weapon', lvl: 34, price: 18000, dmg: 98, blade: '#e8501c', wtype: 'axe' },
  { key: 'ember_staff', name: 'Cetro da Cinza Viva', kind: 'weapon', lvl: 34, price: 18000, dmg: 94, blade: '#ff5a2c', wtype: 'staff' },
  { key: 'ember_bow', name: 'Arco de Brasa', kind: 'weapon', lvl: 34, price: 18000, dmg: 82, blade: '#ff9d3c', wtype: 'bow' },
  { key: 'leather_helm', name: 'Capuz de Couro', kind: 'helm', lvl: 1, price: 90, def: 3, tint: '#7a5230' },
  { key: 'leather_armor', name: 'Gibão de Couro', kind: 'armor', lvl: 1, price: 150, def: 6, hp: 20, tint: '#7a5230' },
  { key: 'leather_pants', name: 'Calças de Couro', kind: 'pants', lvl: 1, price: 100, def: 4, tint: '#5e4026' },
  { key: 'leather_boots', name: 'Botas de Couro', kind: 'boots', lvl: 1, price: 80, def: 2, tint: '#4b3320' },
  { key: 'rime_helm', name: 'Elmo de Escarcha', kind: 'helm', lvl: 12, price: 1500, def: 11, hp: 40, tint: '#6aa9d8' },
  { key: 'rime_armor', name: 'Couraça de Escarcha', kind: 'armor', lvl: 12, price: 2400, def: 20, hp: 90, tint: '#5b9bd0' },
  { key: 'rime_pants', name: 'Grevas de Escarcha', kind: 'pants', lvl: 12, price: 1700, def: 14, hp: 50, tint: '#477fb0' },
  { key: 'rime_boots', name: 'Botas de Escarcha', kind: 'boots', lvl: 12, price: 1300, def: 8, hp: 30, tint: '#3c6c98' },
] as ItemDef[]).concat(SET_ITEMS, WING_ITEMS, WEAPON_ITEMS, ACC_ITEMS, PET_ITEMS).map(i => [i.key, i]));
// Joias: faixa de melhoria, chance e quantos + perde ao falhar
export const JEWELS: Record<string, { min: number; max: number; chance: number; fail: number; safe?: number; steps?: Record<number, number> }> = { jewel_aurora: { min: 0, max: 6, chance: 1, fail: 0 }, jewel_destiny: { min: 6, max: 9, chance: .6, fail: 1 },
  // Eclipse: chance cai a cada nível (+9→+10 60% … +14→+15 35%); até +12 a falha não tira nível, depois cai só 1 (antes caía 2 sempre e o +15 era quase impossível)
  jewel_eclipse: { min: 9, max: 15, chance: .5, fail: 1, safe: 12, steps: { 9: .6, 10: .55, 11: .5, 12: .45, 13: .4, 14: .35 } } };
/** Chance real de uma joia num item +plus; `conf` é a chance configurada no admin (escala a tabela). */
export const jewelChance = (key: string, plus: number, conf?: number) => { const j = JEWELS[key]; if (!j) return 0; const base = j.steps?.[plus] ?? j.chance, mul = conf == null ? 1 : conf / (JEWELS_BASE[key] || 1); return Math.max(0, Math.min(1, base * mul)); };
const JEWELS_BASE: Record<string, number> = { jewel_aurora: 1, jewel_destiny: .6, jewel_eclipse: .5 };
/** Itens empilháveis juntam até 1000 unidades no mesmo espaço da bolsa. */
export const STACK_MAX = 1000;
export const isStack = (d: ItemDef) => d.kind === 'potion' || d.kind === 'material' || d.kind === 'box' || d.kind === 'jewel' || d.kind === 'pack';
export const JEWEL_PACKS: Record<string, string> = { jewel_aurora: 'pack_aurora', jewel_destiny: 'pack_destiny', jewel_eclipse: 'pack_eclipse' };
export const glowTier = (p: number) => p >= 13 ? '#ff6ad5' : p >= 11 ? '#ffd76a' : p >= 9 ? '#7dffb0' : p >= 7 ? '#9fc8ff' : null;
export const RARITY = [
  { name: 'Comum', mult: 1, color: '#e8e6df' }, { name: 'Incomum', mult: 1.25, color: '#6fdc7e' }, { name: 'Raro', mult: 1.6, color: '#68b6ff' }, { name: 'Excelente', mult: 1.8, color: '#7dffb0' },
  { name: 'Ancestral', mult: 2.2, color: '#ff9d3c' }, // muito raro: 2 ou 3 opções excelentes
];
export const SHOPS: Record<string, string[]> = {
  alquimista: ['pot_hp', 'pot_mp', 'pot_hp2', 'pot_mp2', 'pot_hp3', 'pot_mp3'],
  armeira: SET_ITEMS.filter(i => i.lvl <= 86).map(i => i.key),
  wings: [],
  chest: [],
  reset: [],
  press: [],
  ferreira: ['jewel_aurora', ...Object.values(ITEMS).filter(i => i.kind === 'weapon' && i.lvl < 70).sort((a, b) => WTYPE_ORDER.indexOf(a.wtype!) - WTYPE_ORDER.indexOf(b.wtype!) || a.lvl - b.lvl).map(i => i.key), 'leather_helm', 'leather_armor', 'leather_pants', 'leather_boots'],
};
export interface MobDef {
  key: string; name: string; level: number; hp: number; dmg: number; def: number; speed: number; detect: number; leash: number;
  attackMs: number; xp: number; respawnMs: number; gold: [number, number]; drops: [string, number][]; boss?: boolean; reach?: number; bolt?: string; nova?: string;
  /** dano mínimo por golpe, em fração da vida máxima do jogador (reinos do nível 400) */ pct?: number;
}
const EMBER: [string, number][] = [['ember_blade', 1], ['ember_axe', 1], ['ember_staff', 1], ['ember_bow', 1]];
const ember = (ch: number) => EMBER.map(([k]) => [k, ch] as [string, number]);
export const MOBS: Record<string, MobDef> = {
  spider: { key: 'spider', name: 'Aranha Tecelã', level: 11, hp: 320, dmg: 34, def: 14, speed: 3, detect: 6.5, leash: 12, attackMs: 1200, xp: 130, respawnMs: 11000, gold: [18, 40], drops: [['pot_hp', .2], ['shard', .25], ['plume', .004], ...wep(12, .008), ...setDrops('axolotl', .012), ...setDrops('bat', .012)] },
  elf: { key: 'elf', name: 'Elfo Renegado', level: 15, hp: 480, dmg: 46, def: 18, speed: 3, detect: 8, leash: 13, attackMs: 1500, xp: 230, respawnMs: 13000, gold: [28, 60], reach: 5.5, bolt: '#d6ffa8', drops: [['pot_mp', .25], ['jewel_aurora', .02], ...wep(12, .012), ...setDrops('salamander', .014), ...setDrops('wolf', .014)] },
  sprite: { key: 'sprite', name: 'Fada Sombria', level: 17, hp: 620, dmg: 58, def: 16, speed: 3.4, detect: 7, leash: 12, attackMs: 1400, xp: 300, respawnMs: 13000, gold: [32, 70], reach: 4.5, bolt: '#c77dff', drops: [['pot_mp', .3], ['jewel_aurora', .025], ['plume', .008], ...setDrops('griffin', .012)] },
  treant: { key: 'treant', name: 'Ente Corrompido', level: 19, hp: 1100, dmg: 66, def: 30, speed: 1.6, detect: 6, leash: 11, attackMs: 1800, xp: 520, respawnMs: 18000, gold: [50, 110], drops: [['pot_hp', .3], ['jewel_aurora', .03], ['plume', .012], ...setDrops('boar', .012), ...setDrops('fox', .012), ...setDrops('deer', .012), ...setDrops('falcon', .012), ...setDrops('bear', .016), ...wep(26, .006)] },
  aracnia: { key: 'aracnia', name: 'Aracnia, Mãe da Teia', level: 28, hp: 14000, dmg: 110, def: 40, speed: 3, detect: 10, leash: 18, attackMs: 1300, xp: 9000, respawnMs: 900000, gold: [2000, 4000], boss: true, reach: 2.8, nova: '#9dff6b', drops: [['pot_hp', 1], ['plume', 1], ['jewel_aurora', 1], ['jewel_destiny', .6], ...wep(26, .3), ...setDrops('owl', .15), ...setDrops('spider', .15), ...setDrops('scorpion', .15), ...setDrops('lion', .15)] },
  skeleton: { key: 'skeleton', name: 'Esqueleto Guerreiro', level: 33, hp: 3200, dmg: 150, def: 70, speed: 2.8, detect: 7, leash: 13, attackMs: 1400, xp: 1500, respawnMs: 15000, gold: [150, 300], drops: [['pot_hp', .35], ['jewel_destiny', .012], ...wep(26, .012), ...setDrops('lion', .014), ...setDrops('owl', .014)] },
  bonearcher: { key: 'bonearcher', name: 'Arqueiro Ossudo', level: 36, hp: 3600, dmg: 170, def: 66, speed: 2.6, detect: 9, leash: 14, attackMs: 1600, xp: 1900, respawnMs: 16000, gold: [170, 340], reach: 6, bolt: '#e8e0cc', drops: [['pot_mp', .35], ['jewel_destiny', .015], ...setDrops('spider', .014), ...setDrops('scorpion', .014)] },
  ashdemon: { key: 'ashdemon', name: 'Demônio das Cinzas', level: 41, hp: 7000, dmg: 240, def: 100, speed: 3, detect: 8, leash: 13, attackMs: 1500, xp: 4200, respawnMs: 22000, gold: [320, 640], drops: [['magma_heart', .05], ['jewel_destiny', .03], ['jewel_eclipse', .005], ...setDrops('tiger', .012), ...setDrops('manticore', .012), ...wep(44, .008)] },
  cryptknight: { key: 'cryptknight', name: 'Cavaleiro da Cripta', level: 47, hp: 12000, dmg: 310, def: 150, speed: 2.4, detect: 7, leash: 12, attackMs: 1600, xp: 7800, respawnMs: 26000, gold: [550, 1000], drops: [['magma_heart', .07], ['jewel_eclipse', .01], ...setDrops('skull', .014), ...setDrops('phoenix', .012), ...setDrops('kraken', .012), ...wep(44, .014)] },
  vorgath: { key: 'vorgath', name: 'Vorgath, Rei da Cripta', level: 65, hp: 200000, dmg: 560, def: 220, speed: 2.8, detect: 12, leash: 16, attackMs: 1500, xp: 260000, respawnMs: 2400000, gold: [25000, 50000], boss: true, reach: 3, nova: '#b06bff', drops: [['pot_hp', 1], ['magma_heart', 1], ['ancient_scale', .6], ['jewel_destiny', 1], ['jewel_eclipse', .7], ...wep(44, .3), ...wep(56, .08), ...setDrops('kraken', .2), ...setDrops('phoenix', .25), ...setDrops('dragon', .12)] },
  sentinel: { key: 'sentinel', name: 'Sentinela de Mármore', level: 62, hp: 30000, dmg: 480, def: 240, speed: 2.2, detect: 7, leash: 12, attackMs: 1700, xp: 26000, respawnMs: 28000, gold: [1200, 2200], drops: [['jewel_destiny', .06], ['jewel_eclipse', .02], ['ancient_scale', .006], ...setDrops('pegasus', .014), ...setDrops('hydra', .012), ...wep(56, .006)] },
  seraph: { key: 'seraph', name: 'Serafim Caído', level: 68, hp: 34000, dmg: 560, def: 200, speed: 3, detect: 9, leash: 14, attackMs: 1500, xp: 38000, respawnMs: 30000, gold: [1500, 2800], reach: 6.5, bolt: '#fff2b0', drops: [['jewel_eclipse', .03], ['ancient_scale', .01], ...setDrops('chimera', .012), ...setDrops('dragon', .012), ...wep(56, .01)] },
  ogriffin: { key: 'ogriffin', name: 'Grifo Ancião', level: 74, hp: 52000, dmg: 720, def: 260, speed: 4.2, detect: 9, leash: 15, attackMs: 1200, xp: 62000, respawnMs: 32000, gold: [2200, 4000], drops: [['jewel_eclipse', .04], ['ancient_scale', .016], ...setDrops('demon', .006), ...setDrops('chimera', .016), ...wep(56, .014)] },
  archon: { key: 'archon', name: 'Arconte Dourado', level: 82, hp: 120000, dmg: 900, def: 340, speed: 2.8, detect: 8, leash: 13, attackMs: 1700, xp: 130000, respawnMs: 40000, gold: [4000, 7000], drops: [...wep(90, .004), ['jewel_eclipse', .08], ['ancient_scale', .03], ...setDrops('minotaur', .008), ...setDrops('sphinx', .008), ...setDrops('hummingbird', .008), ...setDrops('wyvern', .008), ...setDrops('reaper', .008), ...setDrops('demon', .012), ...setDrops('dragon', .02), ...wep(70, .006)] },
  sandscarab: { key: 'sandscarab', name: 'Escaravelho das Dunas', level: 76, hp: 60000, dmg: 760, def: 280, speed: 3.6, detect: 8, leash: 13, attackMs: 1300, xp: 78000, respawnMs: 30000, gold: [2500, 4500], drops: [['jewel_destiny', .08], ['jewel_eclipse', .04], ['ancient_scale', .016], ...setDrops('mammoth', .012), ...setDrops('djinn', .012), ...setDrops('peacock', .012), ...setDrops('rhino', .012), ...setDrops('mummy', .012)] },
  dunemummy: { key: 'dunemummy', name: 'Guardião Mumificado', level: 84, hp: 130000, dmg: 950, def: 350, speed: 2.4, detect: 8, leash: 13, attackMs: 1600, xp: 140000, respawnMs: 38000, gold: [4000, 7500], drops: [...wep(90, .006), ['jewel_eclipse', .08], ['ancient_scale', .03], ...setDrops('mammoth', .016), ...setDrops('djinn', .016), ...setDrops('peacock', .016), ...setDrops('rhino', .016), ...setDrops('mummy', .016), ...wep(70, .012)] },
  sanddjinn: { key: 'sanddjinn', name: 'Djinn da Tempestade', level: 92, hp: 170000, dmg: 1100, def: 380, speed: 3, detect: 10, leash: 15, attackMs: 1500, xp: 200000, respawnMs: 42000, gold: [6000, 10000], reach: 6.5, bolt: '#6ae0ff', drops: [...wep(90, .01), ...wep(110, .003), ['jewel_eclipse', .1], ['ancient_scale', .04], ...setDrops('titan', .007), ...setDrops('oracle', .007), ...setDrops('unicorn', .007), ...setDrops('basilisk', .007), ...setDrops('lich', .007), ...wep(70, .018)] },
  khepri: { key: 'khepri', name: 'Khepri, o Rei das Areias', level: 110, hp: 900000, dmg: 1700, def: 480, speed: 3.2, detect: 14, leash: 20, attackMs: 1400, xp: 2500000, respawnMs: 3600000, gold: [120000, 200000], boss: true, reach: 3.4, nova: '#ffcf5a', drops: [...wep(90, .3), ...wep(110, .1), ['pot_hp', 1], ['ancient_scale', 1], ['jewel_eclipse', 1], ...setDrops('titan', .12), ...setDrops('oracle', .12), ...setDrops('unicorn', .12), ...setDrops('basilisk', .12), ...setDrops('lich', .12)] },
  aethon: { key: 'aethon', name: 'Aethon, o Eterno', level: 95, hp: 600000, dmg: 1400, def: 420, speed: 3.4, detect: 14, leash: 20, attackMs: 1400, xp: 1500000, respawnMs: 3600000, gold: [80000, 150000], boss: true, reach: 3.4, nova: '#fff2b0', drops: [...wep(90, .15), ['pot_hp', 1], ['ancient_scale', 1], ['jewel_eclipse', 1], ...setDrops('minotaur', .12), ...setDrops('sphinx', .12), ...setDrops('hummingbird', .12), ...setDrops('wyvern', .12), ...setDrops('reaper', .12), ...wep(70, .4), ...setDrops('demon', .2), ...setDrops('chimera', .25), ...setDrops('hydra', .25), ...setDrops('pegasus', .25), ...setDrops('dragon', .25)] },
  imp: { key: 'imp', name: 'Diabrete Cinzento', level: 22, hp: 900, dmg: 70, def: 34, speed: 2.8, detect: 7, leash: 12, attackMs: 1500, xp: 380, respawnMs: 12000, gold: [50, 110], reach: 4.5, bolt: '#ff9d3c',
    drops: [['pot_hp', .3], ['pot_mp', .25], ['shard', .3], ['jewel_aurora', .03], ['jewel_destiny', .004], ...setDrops('griffin', .012)] },
  hound: { key: 'hound', name: 'Cão de Enxofre', level: 29, hp: 1900, dmg: 110, def: 50, speed: 4, detect: 8, leash: 14, attackMs: 1100, xp: 850, respawnMs: 15000, gold: [90, 190],
    drops: [['pot_hp', .35], ['pot_mp', .25], ...setDrops('griffin', .02), ...setDrops('lion', .01), ...wep(26, .01), ...setDrops('owl', .012), ['jewel_aurora', .05], ['jewel_destiny', .01]] },
  magma: { key: 'magma', name: 'Colosso de Magma', level: 37, hp: 5200, dmg: 190, def: 85, speed: 2, detect: 6.5, leash: 12, attackMs: 1800, xp: 2400, respawnMs: 22000, gold: [220, 420],
    drops: [['pot_hp', .4], ...setDrops('lion', .02), ...setDrops('serpent', .01), ...setDrops('tiger', .012), ['magma_heart', .03], ...wep(44, .006), ...setDrops('manticore', .012), ['jewel_destiny', .03], ['jewel_eclipse', .004], ...ember(.012)] },
  wyrm: { key: 'wyrm', name: 'Serpe Carbonizada', level: 45, hp: 9500, dmg: 260, def: 120, speed: 3, detect: 8, leash: 14, attackMs: 1700, xp: 6000, respawnMs: 30000, gold: [500, 900], reach: 5.5, bolt: '#ff5a2c',
    drops: [['pot_hp', .5], ...setDrops('serpent', .025), ...setDrops('phoenix', .012), ...setDrops('kraken', .012), ['magma_heart', .06], ...wep(44, .012), ...setDrops('pegasus', .01), ['jewel_destiny', .05], ['jewel_eclipse', .012], ...ember(.03)] },
  ignarok: { key: 'ignarok', name: 'Ignarok, o Dragão Ancestral', level: 60, hp: 120000, dmg: 420, def: 170, speed: 3, detect: 12, leash: 20, attackMs: 1500, xp: 150000, respawnMs: 1800000, gold: [15000, 30000], boss: true, reach: 3.2, nova: '#ff7a2b',
    drops: [['pot_hp', 1], ['pot_mp', 1], ...ember(.4), ...setDrops('phoenix', .3), ...setDrops('dragon', .15), ...setDrops('kraken', .2), ['plume', 1], ['magma_heart', 1], ['ancient_scale', .5], ...wep(44, .2), ...wep(56, .05), ...setDrops('demon', .05), ['jewel_destiny', 1], ['jewel_eclipse', .6], ...setDrops('pegasus', .1), ...setDrops('hydra', .08), ...setDrops('chimera', .08)] },
  slime: { key: 'slime', name: 'Gelatina Gélida', level: 2, hp: 45, dmg: 9, def: 1, speed: 1.6, detect: 4.5, leash: 10, attackMs: 1500, xp: 20, respawnMs: 8000, gold: [3, 9],
    drops: [['pot_hp', .12], ['shard', .2], ['leather_boots', .03], ['leather_helm', .03]] },
  wolf: { key: 'wolf', name: 'Lobo Geladiço', level: 7, hp: 150, dmg: 22, def: 7, speed: 3.4, detect: 7, leash: 13, attackMs: 1200, xp: 70, respawnMs: 12000, gold: [10, 25],
    drops: [['pot_hp', .15], ['pot_mp', .1], ['shard', .25], ['leather_armor', .04], ['leather_pants', .04], ['iron_axe', .02], ['rune_staff', .02], ['long_bow', .02], ['jewel_aurora', .01]] },
  golem: { key: 'golem', name: 'Colosso de Granizo', level: 14, hp: 520, dmg: 44, def: 20, speed: 1.9, detect: 6, leash: 12, attackMs: 1800, xp: 240, respawnMs: 20000, gold: [35, 80],
    drops: [['pot_hp', .25], ['shard', .4], ['iron_axe', .05], ['rune_staff', .05], ['long_bow', .05], ['rime_helm', .03], ['rime_boots', .03], ['rime_pants', .025], ['rime_armor', .02], ...setDrops('griffin', .012), ['plume', .015], ['jewel_aurora', .03], ...wep(12, .02), ...setDrops('axolotl', .02), ...setDrops('salamander', .015), ...setDrops('bat', .015), ...setDrops('wolf', .015)] },
  boss: { key: 'boss', name: 'Hrímara, a Soberana', level: 24, hp: 6500, dmg: 70, def: 32, speed: 2.7, detect: 9, leash: 16, attackMs: 1400, xp: 4000, respawnMs: 600000, gold: [800, 1500], boss: true,
    drops: [['frost_blade', .4], ['glacier_staff', .4], ['aurora_bow', .4], ['rime_armor', .5], ['rime_helm', .5], ['pot_hp', 1], ['pot_mp', 1], ['plume', .6], ['jewel_aurora', 1], ['jewel_destiny', .5], ...wep(26, .2), ...setDrops('scorpion', .1), ...setDrops('spider', .1), ...setDrops('bear', .25), ...setDrops('owl', .1), ...setDrops('lion', .25), ...setDrops('serpent', .1), ...setDrops('phoenix', .04), ...setDrops('dragon', .015)] },
};
// ---------- Mundos de alto nível (120 a 380) ----------
/** Atributos crescem com o nível, calibrados para um jogador do mesmo nível com equipamento da época. */
const lerpT = (L: number, t: [number, number][]) => { for (let i = 1; i < t.length; i++) if (L <= t[i][0]) { const [a, va] = t[i - 1], [b, vb] = t[i]; return va + (vb - va) * (L - a) / (b - a); } return t[t.length - 1][1]; };
const TOP_SETS = ['titan', 'oracle', 'unicorn', 'basilisk', 'lich'];
function hiMob(key: string, name: string, L: number, o: { boss?: boolean; reach?: number; bolt?: string; nova?: string } = {}): MobDef {
  // recalibrado para quem usa o equipamento do próprio mundo (armas/sets de alto nível): ~3x mais forte que o de nível 110
  const b = !!o.boss, hp = Math.round(lerpT(L, [[120, 300000], [150, 407000], [180, 550000], [210, 693000], [240, 900000], [270, 1100000], [300, 1375000], [340, 1700000], [380, 1930000], [400, 2050000]]) * (b ? 6 : 1) / 1000) * 1000;
  const dmg = Math.round(lerpT(L, [[120, 1810], [150, 2006], [180, 2660], [210, 2940], [240, 3620], [270, 3995], [300, 4678], [340, 5240], [380, 5585], [400, 5800]]) * (b ? 1.5 : 1));
  const def = Math.round(lerpT(L, [[120, 675], [150, 925], [180, 1250], [210, 1575], [240, 2050], [270, 2500], [300, 3125], [340, 3875], [380, 4375], [400, 4600]]) * (b ? 1.2 : 1));
  // arma/acessório do nível do mundo (e o anterior); set do nível mais alto que o monstro alcança
  const wt = HI_TIERS.filter(t => t <= L).pop() ?? 110, wp = HI_TIERS[HI_TIERS.indexOf(wt) - 1] ?? 110, ST = [120, 180, 240, 300, 340, 400], st = ST.filter(t => t <= L).pop(), sets = st ? Object.values(SETS).filter(s => s.lvl === st).map(s => s.key) : TOP_SETS,
    prevSets = st && b ? Object.values(SETS).filter(s => s.lvl === ST[ST.indexOf(st) - 1]).map(s => s.key) : []; // chefes também soltam o set do mundo anterior
  const drops: [string, number][] = b ? [...wep(wt, .5), ...wep(wp, .6), ['ancient_scale', 1], ['jewel_eclipse', 1], ['jewel_destiny', 1], ['magma_heart', 1], ...sets.flatMap(s => setDrops(s, .2)), ...prevSets.flatMap(s => setDrops(s, .1)), ['box_mitico', L >= 200 ? .5 : .25], ['chaos_feather', 1], ['chaos_feather', L >= 240 ? 1 : .6], ...(L >= 210 ? [['void_crystal', L >= 300 ? 1 : .5] as [string, number]] : [])]
    : [...wep(wt, .006), ...wep(wp, .008), ['jewel_eclipse', .1], ['ancient_scale', .05], ['magma_heart', .05], ...sets.flatMap(s => setDrops(s, .005)), ['box_mitico', L >= 200 ? .004 : .002], ['chaos_feather', L >= 150 ? .012 : .006], ...(L >= 210 ? [['void_crystal', L >= 300 ? .004 : .002] as [string, number]] : [])];
  return { key, name, level: L, hp, dmg, def, speed: b ? 3.2 : 3, detect: b ? 14 : 9, leash: b ? 20 : 14, attackMs: b ? 1400 : 1500, xp: Math.round(hp * (b ? 2.5 : 1.15)), respawnMs: b ? 3600000 : 42000, gold: b ? [L * 1400, L * 2400] : [L * 55, L * 95], drops, boss: b || undefined, reach: o.reach ?? (b ? 3.4 : undefined), bolt: o.bolt, nova: o.nova };
}
/** Monstros dos reinos do nível 400: base de nível alto multiplicada pela força média de quem tem `mr` Master Resets (≈3 a 4). */
export const MR_MULT = (mr: number) => ({ hp: 1 + mr * .15, dmg: 1 + mr * .2, def: 1 + mr * .12, xp: (1 + mr * .2) * 1.3 });
function mrMob(key: string, name: string, L: number, mr: number, o: { boss?: boolean; reach?: number; bolt?: string; nova?: string } = {}): MobDef {
  const m = hiMob(key, name, L, o), k = MR_MULT(mr), b = !!o.boss;
  m.pct = Math.round((.11 + (mr - 3) * .04) * (b ? 1.6 : 1) * 1000) / 1000; // cada golpe tira no mínimo 11% (1º reino) a 15% (5º) da vida máxima; chefes 1,6×
  m.hp = Math.round(m.hp * k.hp / 1000) * 1000; m.dmg = Math.round(m.dmg * k.dmg); m.def = Math.round(m.def * k.def); m.xp = Math.round(m.xp * k.xp); m.gold = [Math.round(m.gold[0] * k.hp), Math.round(m.gold[1] * k.hp)];
  // drops melhores: mais Eclipse, Baú Mítico, penas e cristais; o chefe garante joias e baús
  m.drops = [...m.drops, ...(b ? [['jewel_eclipse', 1], ['jewel_eclipse', .3 + mr * .03], ['box_mitico', 1], ['box_mitico', Math.min(1, .2 + mr * .03)], ['void_crystal', 1], ['chaos_feather', 1]] as [string, number][]
    : [['jewel_eclipse', .02 + mr * .004], ['box_mitico', .004 + mr * .0008], ['void_crystal', .004 + mr * .0006], ['chaos_feather', .01]] as [string, number][])];
  return m;
}
Object.assign(MOBS, Object.fromEntries([
  mrMob('rubyknight', 'Cavaleiro Rubi', 400, 3), mrMob('bloodmage', 'Mago de Sangue', 402, 3, { reach: 7, bolt: '#ff3a4a' }), mrMob('crimsonbeast', 'Fera Carmesim', 404, 3), mrMob('sanguis', 'Sanguis, o Senhor Rubro', 410, 3, { boss: true, nova: '#ff3a4a' }),
  mrMob('fallenangel', 'Anjo Caído', 410, 3.25, { reach: 7, bolt: '#ffe08a' }), mrMob('goldgolem', 'Golem Dourado', 412, 3.25), mrMob('skyserpent', 'Serpente Celeste', 414, 3.25), mrMob('azrael', 'Azrael, Anjo da Ruína', 420, 3.25, { boss: true, nova: '#fff1a8' }),
  mrMob('titansmith', 'Ferreiro Titã', 420, 3.5), mrMob('magmawyrm', 'Serpe de Magma', 422, 3.5), mrMob('emberlord', 'Lorde das Brasas', 424, 3.5, { reach: 7, bolt: '#ff8a2a' }), mrMob('vulkan', 'Vulkan, o Titã da Forja', 430, 3.5, { boss: true, nova: '#ff8a2a' }),
  mrMob('astralknight', 'Cavaleiro Astral', 430, 3.75), mrMob('cometbeast', 'Fera Cometa', 432, 3.75), mrMob('nebulawitch', 'Bruxa da Nebulosa', 434, 3.75, { reach: 7.5, bolt: '#b07aff' }), mrMob('cosmara', 'Cosmara, Rainha das Estrelas', 440, 3.75, { boss: true, nova: '#b07aff' }),
  mrMob('primordial', 'Primordial', 440, 4), mrMob('genesisdragon', 'Dragão Gênese', 442, 4), mrMob('voidking', 'Rei do Nada', 444, 4, { reach: 7.5, bolt: '#ffffff' }), mrMob('origem', 'Origem, o Primeiro', 450, 4, { boss: true, nova: '#ffffff' }),
].map(m => [m.key, m])));
Object.assign(MOBS, Object.fromEntries([
  hiMob('bogtoad', 'Sapo do Pântano', 120), hiMob('venomspider', 'Aranha Peçonhenta', 128), hiMob('swamphag', 'Bruxa do Brejo', 135, { reach: 6, bolt: '#9dff6b' }), hiMob('hydraqueen', 'Rainha Hidra', 150, { boss: true, nova: '#9dff6b' }),
  hiMob('frostgolem', 'Golem de Gelo Eterno', 150), hiMob('icewyrm', 'Serpe Glacial', 158), hiMob('frostseraph', 'Serafim da Nevasca', 165, { reach: 6.5, bolt: '#bdf0ff' }), hiMob('glacius', 'Glacius, o Inverno', 180, { boss: true, nova: '#bdf0ff' }),
  hiMob('lavagolem', 'Golem de Lava', 180), hiMob('flamehound', 'Cão Flamejante', 188), hiMob('pyromancer', 'Piromante', 195, { reach: 6.5, bolt: '#ff7a2b' }), hiMob('pyros', 'Pyros, Senhor do Vulcão', 210, { boss: true, nova: '#ff7a2b' }),
  hiMob('wraith', 'Espectro Faminto', 210), hiMob('deathknight', 'Cavaleiro da Morte', 218), hiMob('bonedragon', 'Dragão de Ossos', 225), hiMob('morthul', 'Morthul, o Lich Rei', 240, { boss: true, nova: '#7dffb0' }),
  hiMob('darktreant', 'Ent Sombrio', 240), hiMob('shadowelf', 'Elfo das Sombras', 248, { reach: 7, bolt: '#c77dff' }), hiMob('nightwolf', 'Lobo da Noite', 255), hiMob('sylvara', 'Sylvara, Mãe da Floresta', 270, { boss: true, nova: '#d6ff6a' }),
  hiMob('crystalgolem', 'Golem de Cristal', 270), hiMob('voidsprite', 'Fada do Abismo', 278, { reach: 6.5, bolt: '#4af0ff' }), hiMob('abyssknight', 'Guardião do Abismo', 285), hiMob('xalathar', 'Xalathar, o Devorador', 300, { boss: true, nova: '#c9a0ff' }),
  hiMob('chaosimp', 'Diabrete do Caos', 300), hiMob('chaoshound', 'Cão do Caos', 310), hiMob('chaoslord', 'Lorde do Caos', 320), hiMob('kaorth', 'Kaorth, Rei do Caos', 340, { boss: true, nova: '#ff4a6a' }),
  hiMob('voidseraph', 'Serafim do Vazio', 340, { reach: 7, bolt: '#7a4aff' }), hiMob('starbeast', 'Fera Estelar', 350), hiMob('eternalarchon', 'Arconte Eterno', 360, { reach: 6.5, bolt: '#9fd8ff' }), hiMob('nihilus', 'Nihilus, o Fim', 380, { boss: true, nova: '#ff4af0' }),
].map(m => [m.key, m])));
// Baús e acessórios caem de todos os monstros, conforme o nível (chefes têm chance bem maior)
for (const m of Object.values(MOBS)) {
  const L = m.level, acc = ACC_LVLS.filter(l => l <= L + 5).pop();
  if (acc) m.drops.push([`ring_${acc}`, m.boss ? .15 : .004], [`amulet_${acc}`, m.boss ? .15 : .004]);
  if (m.boss) m.drops.push(L >= 60 ? ['box_rei', .3] : L >= 30 ? ['box_ouro', .5] : ['box_prata', .6]);
  else if (L >= 60) m.drops.push(['box_ouro', .008], ['box_prata', .006]);
  else if (L >= 30) m.drops.push(['box_prata', .01], ['box_bronze', .006]);
  else m.drops.push(['box_bronze', .012]);
}
export type SkillKind = 'spin' | 'dash' | 'splash' | 'multi' | 'summon' | 'curse' | 'buff' | 'heal' | 'drain' | 'spirits' | 'cone' | 'chain' | 'wave' | 'meteor' | 'nova' | 'twister' | 'teleport';
export interface Skill { el?: Elem; desc?: string; lvl?: number; slow?: number; buff?: 'atk' | 'def'; heal?: number; curse?: number; n: number; name: string; kind: SkillKind; mana: number; cd: number; mult: number; radius?: number; range?: number; count?: number; pet?: string; color?: string; ms?: number; arc?: number }
export interface ClassDef {
  key: string; name: string; desc: string; base: { str: number; agi: number; vit: number; ene: number }; range: number; magic: boolean;
  atk: [number, number, number]; color: string; pants: string; weapon: string; weapons: string[]; bolt: string | null; skills: Skill[];
}
// atk = pesos de Força, Agilidade e Energia no ataque
export const CLASSES: Record<string, ClassDef> = {
  dark_warrior: { key: 'dark_warrior', name: 'Dark Warrior', desc: 'Corpo a corpo, muita resistência.', base: { str: 28, agi: 20, vit: 25, ene: 10 }, range: 1.7, magic: false, atk: [.333, 0, 0], color: '#4d5873', pants: '#373b52', weapon: 'short_sword', weapons: ['sword', 'axe', 'mace', 'spear', 'gsword'], bolt: null, skills: [
    { n: 1, name: 'Golpe Descendente', desc: 'Golpe forte de cima para baixo em quem está à frente.', kind: 'cone', mana: 8, cd: 2500, mult: 1.6, radius: 2.4, arc: 70, color: '#ffe3a0' },
    { n: 2, name: 'Investida', desc: 'Avança até o alvo e golpeia.', kind: 'dash', mana: 14, cd: 6000, mult: 2, range: 7 },
    { n: 3, lvl: 8, name: 'Golpe Ascendente', desc: 'Golpe de baixo para cima que atinge o alvo e quem está colado nele.', kind: 'splash', mana: 14, cd: 4000, mult: 2, radius: 1.5, range: 2.6, color: '#ffb35a' },
    { n: 4, lvl: 12, name: 'Ciclone', desc: 'Gira a arma e atinge todos ao redor.', kind: 'spin', mana: 16, cd: 4500, mult: 1.5, radius: 2.5 },
    { n: 5, lvl: 15, name: 'Vitalidade Ampliada', desc: 'Aumenta a defesa por 15 s.', kind: 'buff', buff: 'def', mana: 25, cd: 25000, mult: 0, ms: 15000, color: '#7dffa1' },
    { n: 6, lvl: 20, name: 'Grito de Guerra', desc: 'Aumenta o ataque por 15 s.', kind: 'buff', buff: 'atk', mana: 25, cd: 25000, mult: 0, ms: 15000, color: '#ff8a5c' },
    { n: 7, lvl: 25, name: 'Corte Giratório', desc: 'Giro amplo que corta todos em volta.', kind: 'spin', mana: 32, cd: 8000, mult: 2.3, radius: 3.4, color: '#ffd76a' },
    { n: 8, lvl: 40, name: 'Golpe Furioso', desc: 'Golpeia o chão com fúria: o solo explode ao redor após um instante.', kind: 'nova', mana: 45, cd: 11000, mult: 3, radius: 4.2, color: '#ff8a3c' },
    { n: 9, lvl: 60, name: 'Estocada Mortal', desc: 'Estocada que atravessa todos em linha reta.', kind: 'wave', mana: 50, cd: 9000, mult: 3.6, radius: 1, range: 5, color: '#ffe3a0' },
    { n: 10, lvl: 90, name: 'Golpe Devastador', desc: 'Corte em leque largo e muito forte.', kind: 'cone', mana: 65, cd: 12000, mult: 4.2, radius: 4.4, arc: 170, color: '#ff6a4a' },
    { n: 11, lvl: 130, name: 'Ira do Titã', desc: 'Giro devastador de grande alcance.', kind: 'spin', mana: 80, cd: 15000, mult: 4.6, radius: 4.8, color: '#ff8a3c' },
    { n: 12, lvl: 180, name: 'Lâmina do Apocalipse', desc: 'Investida brutal contra um alvo distante.', kind: 'dash', mana: 100, cd: 18000, mult: 6.2, range: 10 },
    { n: 13, lvl: 260, name: 'Fissura Sísmica', desc: 'Parte o chão: explosão enorme ao redor depois de concentrar a força.', kind: 'nova', mana: 140, cd: 24000, mult: 7, radius: 6, color: '#ff5a2c' }] },
  arcane_wizard: { key: 'arcane_wizard', name: 'Arcane Wizard', desc: 'Magia à distância, dano alto, pouca defesa.', base: { str: 18, agi: 18, vit: 15, ene: 32 }, range: 7, magic: true, atk: [0, 0, .4], color: '#3f4fa8', pants: '#2d3778', weapon: 'app_staff', weapons: ['staff', 'scepter'], bolt: '#8fd0ff', skills: [
    { n: 1, name: 'Esfera de Energia', desc: 'Esfera mágica rápida e barata.', kind: 'splash', mana: 4, cd: 1200, mult: 1.2, radius: .8, range: 8, color: '#8fe8ff' },
    { n: 2, name: 'Bola de Fogo', desc: 'Bola de fogo que explode no alvo.', kind: 'splash', mana: 10, cd: 3000, mult: 1.6, radius: 1.8, range: 8, color: '#ff8a3c' },
    { n: 3, lvl: 5, name: 'Onda de Poder', desc: 'Onda de energia que atravessa os inimigos em linha.', kind: 'wave', mana: 12, cd: 3500, mult: 1.6, radius: .8, range: 8, color: '#c6a8ff' },
    { n: 4, lvl: 8, name: 'Relâmpago', desc: 'Raio que salta para 2 inimigos próximos.', kind: 'multi', mana: 14, cd: 4000, mult: 1.8, radius: 2.5, count: 2, range: 8, color: '#f6f07a' },
    { n: 5, lvl: 10, name: 'Teletransporte', desc: 'Some e reaparece no ponto escolhido (até 7 tiles).', kind: 'teleport', mana: 18, cd: 4000, mult: 0, range: 7, color: '#9fe8ff' },
    { n: 6, lvl: 18, name: 'Meteorito', desc: 'Uma pedra em chamas cai do céu sobre o alvo.', kind: 'meteor', mana: 26, cd: 7000, mult: 2.6, radius: 2.4, range: 9, color: '#ff6a2c' },
    { n: 7, lvl: 22, name: 'Gelo', desc: 'Congela o alvo e quem está perto, deixando-os lentos.', kind: 'splash', mana: 22, cd: 6000, mult: 2, radius: 1.8, range: 8, slow: 5000, color: '#7fe3ff' },
    { n: 8, lvl: 26, name: 'Veneno', desc: 'Envenena até 3 inimigos, que passam a receber mais dano.', kind: 'multi', mana: 24, cd: 7000, mult: 1.6, radius: 3, count: 3, range: 8, curse: 6000, color: '#9dff6b' },
    { n: 9, lvl: 30, name: 'Barreira de Alma', desc: 'Escudo mágico: aumenta a defesa por 15 s.', kind: 'buff', buff: 'def', mana: 30, cd: 25000, mult: 0, ms: 15000, color: '#8fd0ff' },
    { n: 10, lvl: 34, name: 'Chamas', desc: 'Coluna de fogo que queima uma área grande.', kind: 'splash', mana: 34, cd: 8000, mult: 2.8, radius: 3, range: 9, color: '#ff5a2c' },
    { n: 11, lvl: 38, name: 'Tornado', desc: 'Um tornado avança em linha e atinge várias vezes.', kind: 'twister', mana: 36, cd: 9000, mult: 1.2, radius: 1.4, range: 9, count: 5, color: '#cfe8ff' },
    { n: 12, lvl: 45, name: 'Espíritos Malignos', desc: 'Espíritos giram ao redor e atingem tudo várias vezes.', kind: 'spirits', mana: 50, cd: 10000, mult: .9, radius: 4.6, count: 4, color: '#9fe8ff' },
    { n: 13, lvl: 60, name: 'Fogo do Inferno', desc: 'Concentra o fogo e explode tudo ao redor.', kind: 'nova', mana: 60, cd: 12000, mult: 3.4, radius: 4.5, color: '#ff3c2a' },
    { n: 14, lvl: 80, name: 'Raio Aquático', desc: 'Raio de água concentrada que atravessa tudo em linha.', kind: 'wave', mana: 70, cd: 12000, mult: 4.2, radius: 1.2, range: 10, color: '#59c8ff' },
    { n: 15, lvl: 110, name: 'Inferno', desc: 'Anel de fogo enorme ao redor do mago.', kind: 'nova', mana: 90, cd: 15000, mult: 4.6, radius: 5.5, color: '#ff6a2c' },
    { n: 16, lvl: 150, name: 'Tempestade de Gelo', desc: 'Granizo cai sobre uma área grande e congela os inimigos.', kind: 'meteor', mana: 110, cd: 17000, mult: 5, radius: 4, range: 10, slow: 6000, color: '#a8e8ff' },
    { n: 17, lvl: 220, name: 'Nova', desc: 'Junta energia por um instante e libera uma explosão gigante.', kind: 'nova', mana: 150, cd: 22000, mult: 7, radius: 6.5, color: '#ffd76a' },
    { n: 18, lvl: 260, name: 'Cometa', desc: 'Um cometa cai do céu com força devastadora.', kind: 'meteor', mana: 160, cd: 24000, mult: 7.4, radius: 3.4, range: 11, color: '#ff3c7a' }] },
  mystic_archer: { key: 'mystic_archer', name: 'Mystic Archer', desc: 'Arqueira veloz com um espírito auxiliar.', base: { str: 20, agi: 34, vit: 18, ene: 12 }, range: 8, magic: false, atk: [0, .34, 0], color: '#4f7a45', pants: '#3a5a33', weapon: 'oak_bow', weapons: ['bow', 'crossbow'], bolt: '#f1e3b8', skills: [
    { n: 1, name: 'Flecha Tripla', desc: 'Três flechas em três inimigos.', kind: 'multi', mana: 10, cd: 4000, mult: 1.2, radius: 3.5, count: 3, range: 9, color: '#f1e3b8' },
    { n: 2, name: 'Espírito da Mata', desc: 'Invoca um espírito que luta ao seu lado por 30 s.', kind: 'summon', mana: 22, cd: 12000, mult: .7, pet: 'wisp', ms: 30000 },
    { n: 3, lvl: 5, name: 'Cura', desc: 'Recupera 35% da vida.', kind: 'heal', heal: .35, mana: 28, cd: 14000, mult: 0, color: '#7dffa1' },
    { n: 4, lvl: 12, name: 'Flecha Perfurante', desc: 'Flecha que atravessa todos em linha reta.', kind: 'wave', mana: 20, cd: 6000, mult: 2.2, radius: .9, range: 10, color: '#f1e3b8' },
    { n: 5, lvl: 15, name: 'Defesa Ampliada', desc: 'Aumenta a defesa por 15 s.', kind: 'buff', buff: 'def', mana: 25, cd: 25000, mult: 0, ms: 15000, color: '#8fd0ff' },
    { n: 6, lvl: 20, name: 'Dano Ampliado', desc: 'Aumenta o ataque por 15 s.', kind: 'buff', buff: 'atk', mana: 25, cd: 25000, mult: 0, ms: 15000, color: '#ffb35a' },
    { n: 7, lvl: 25, name: 'Flecha de Gelo', desc: 'Flecha congelante: dano e lentidão.', kind: 'splash', mana: 22, cd: 6000, mult: 2, radius: 1.3, range: 10, slow: 6000, color: '#a8e8ff' },
    { n: 8, lvl: 30, name: 'Chuva de Flechas', desc: 'Flechas caem do céu sobre uma área.', kind: 'meteor', mana: 34, cd: 9000, mult: 2.4, radius: 3.4, range: 10, color: '#f1e3b8' },
    { n: 9, lvl: 45, name: 'Multidisparo', desc: 'Leque de flechas à frente.', kind: 'cone', mana: 40, cd: 8000, mult: 2.8, radius: 8, arc: 60, color: '#f1e3b8' },
    { n: 10, lvl: 70, name: 'Salva Perfurante', desc: 'Sete flechas em sete inimigos.', kind: 'multi', mana: 55, cd: 12000, mult: 3, radius: 6, count: 7, range: 11, color: '#6ae0ff' },
    { n: 11, lvl: 110, name: 'Tornado de Flechas', desc: 'Um redemoinho de flechas avança em linha.', kind: 'twister', mana: 70, cd: 14000, mult: 1.8, radius: 1.6, range: 10, count: 5, color: '#d6ffa8' },
    { n: 12, lvl: 160, name: 'Chuva Estelar', desc: 'Estrelas caem do céu sobre uma área enorme.', kind: 'meteor', mana: 110, cd: 19000, mult: 5.6, radius: 5.2, range: 11, color: '#ffe08a' },
    { n: 13, lvl: 240, name: 'Flecha Celestial', desc: 'Flecha divina que atravessa tudo com força total.', kind: 'wave', mana: 140, cd: 22000, mult: 7, radius: 1.4, range: 12, color: '#fff3c0' }] },
  spell_knight: { key: 'spell_knight', name: 'Spell Knight', desc: 'Híbrido de força e energia.', base: { str: 26, agi: 24, vit: 20, ene: 22 }, range: 1.7, magic: false, atk: [.2, 0, .18], color: '#7a3f5e', pants: '#552c43', weapon: 'short_sword', weapons: ['sword', 'axe', 'mace', 'gsword'], bolt: null, skills: [
    { n: 1, name: 'Lâmina Arcana', desc: 'Corte mágico que atravessa quem está à frente.', kind: 'wave', mana: 10, cd: 3000, mult: 1.6, radius: 1.3, range: 3.5, color: '#d58cff' },
    { n: 2, name: 'Bola de Fogo', desc: 'Bola de fogo que explode no alvo.', kind: 'splash', mana: 10, cd: 3000, mult: 1.5, radius: 1.8, range: 8, color: '#ff8a3c' },
    { n: 3, lvl: 10, name: 'Corte Flamejante', desc: 'Corte em leque com fogo: os atingidos recebem mais dano.', kind: 'cone', mana: 18, cd: 5000, mult: 2, radius: 3, arc: 140, color: '#ff8a3c' },
    { n: 4, lvl: 12, name: 'Escudo Rúnico', desc: 'Aumenta a defesa por 15 s.', kind: 'buff', buff: 'def', mana: 25, cd: 25000, mult: 0, ms: 15000, color: '#c9a4ff' },
    { n: 5, lvl: 15, name: 'Relâmpago', desc: 'Raio que salta para 2 inimigos próximos.', kind: 'multi', mana: 14, cd: 4000, mult: 1.8, radius: 2.5, count: 2, range: 8, color: '#f6f07a' },
    { n: 6, lvl: 25, name: 'Corte Dimensional', desc: 'Avança até o alvo e golpeia.', kind: 'dash', mana: 30, cd: 9000, mult: 3, range: 8 },
    { n: 7, lvl: 30, name: 'Meteorito', desc: 'Uma pedra em chamas cai do céu sobre o alvo.', kind: 'meteor', mana: 30, cd: 8000, mult: 2.8, radius: 2.4, range: 9, color: '#ff6a2c' },
    { n: 8, lvl: 45, name: 'Golpe Flamejante', desc: 'Golpe de fogo em meio círculo à frente.', kind: 'cone', mana: 45, cd: 9000, mult: 3.2, radius: 3.8, arc: 180, color: '#ff5a2c' },
    { n: 9, lvl: 55, name: 'Tornado', desc: 'Um tornado avança em linha e atinge várias vezes.', kind: 'twister', mana: 45, cd: 10000, mult: 1.4, radius: 1.4, range: 9, count: 5, color: '#cfe8ff' },
    { n: 10, lvl: 70, name: 'Espíritos Malignos', desc: 'Espíritos giram ao redor e atingem tudo várias vezes.', kind: 'spirits', mana: 60, cd: 11000, mult: 1, radius: 4.6, count: 4, color: '#d58cff' },
    { n: 11, lvl: 90, name: 'Corte Espiral', desc: 'Giro de lâminas mágicas ao redor.', kind: 'spin', mana: 70, cd: 12000, mult: 3.8, radius: 4.6, color: '#d58cff' },
    { n: 12, lvl: 150, name: 'Tempestade Gigante', desc: 'Concentra energia e libera uma tempestade ao redor.', kind: 'nova', mana: 110, cd: 18000, mult: 5.6, radius: 6, color: '#c58bff' },
    { n: 13, lvl: 220, name: 'Julgamento Rúnico', desc: 'Runas explodem sobre o alvo com força total.', kind: 'meteor', mana: 140, cd: 22000, mult: 6.8, radius: 4.4, range: 9, color: '#ffd76a' }] },
  shadow_summoner: { key: 'shadow_summoner', name: 'Shadow Summoner', desc: 'Invoca sombras e amaldiçoa inimigos.', base: { str: 16, agi: 20, vit: 18, ene: 34 }, range: 6.5, magic: true, atk: [0, 0, .34], color: '#4a2f6b', pants: '#33214a', weapon: 'app_staff', weapons: ['staff', 'scepter'], bolt: '#b06bff', skills: [
    { n: 1, name: 'Invocar Sombra', desc: 'Invoca uma sombra que luta ao seu lado por 35 s.', kind: 'summon', mana: 22, cd: 10000, mult: 1, pet: 'shade', ms: 35000 },
    { n: 2, name: 'Fraqueza', desc: 'Amaldiçoa o alvo: ele recebe mais dano.', kind: 'curse', mana: 12, cd: 5000, mult: .8, range: 8, ms: 8000, color: '#b06bff' },
    { n: 3, lvl: 8, name: 'Dreno Vital', desc: 'Rouba vida do alvo.', kind: 'drain', heal: .5, mana: 18, cd: 6000, mult: 1.6, range: 8, color: '#ff5a7a' },
    { n: 4, lvl: 15, name: 'Corrente de Relâmpagos', desc: 'Raio que pula de inimigo em inimigo.', kind: 'chain', mana: 26, cd: 7000, mult: 2, radius: 4, count: 5, range: 8, color: '#a8e4ff' },
    { n: 5, lvl: 20, name: 'Sono', desc: 'Faz os inimigos ao redor ficarem lentos e sonolentos.', kind: 'spin', mana: 24, cd: 12000, mult: .4, radius: 4, slow: 7000, color: '#c9a4ff' },
    { n: 6, lvl: 25, name: 'Fúria Sombria', desc: 'Aumenta o ataque por 15 s.', kind: 'buff', buff: 'atk', mana: 25, cd: 25000, mult: 0, ms: 15000, color: '#ff5a7a' },
    { n: 7, lvl: 32, name: 'Praga Sombria', desc: 'Contamina até 6 inimigos.', kind: 'multi', curse: 8000, mana: 40, cd: 11000, mult: 2.2, radius: 4.5, count: 6, range: 9, color: '#9dff6b' },
    { n: 8, lvl: 45, name: 'Choque Relampejante', desc: 'Junta energia e solta um choque ao redor.', kind: 'nova', mana: 48, cd: 11000, mult: 3, radius: 4.2, color: '#a8e4ff' },
    { n: 9, lvl: 55, name: 'Correntes Sombrias', desc: 'Correntes que prendem e deixam lentos vários inimigos.', kind: 'chain', mana: 50, cd: 10000, mult: 2.6, radius: 4, count: 6, range: 8, slow: 3000, color: '#b06bff' },
    { n: 10, lvl: 75, name: 'Tempestade Rubra', desc: 'Uma tempestade vermelha cai sobre o alvo.', kind: 'meteor', mana: 65, cd: 12000, mult: 3.8, radius: 3.8, range: 10, color: '#ff3c5a' },
    { n: 11, lvl: 100, name: 'Legião de Almas', desc: 'Almas atacam até 8 inimigos.', kind: 'multi', curse: 10000, mana: 75, cd: 14000, mult: 3.2, radius: 6, count: 8, range: 10, color: '#c77dff' },
    { n: 12, lvl: 150, name: 'Réquiem', desc: 'Canto fúnebre que explode ao redor depois de um instante.', kind: 'nova', mana: 110, cd: 18000, mult: 5.4, radius: 5.5, color: '#c58bff' },
    { n: 13, lvl: 220, name: 'Colheita da Morte', desc: 'Rouba muita vida de um alvo.', kind: 'drain', heal: .8, mana: 130, cd: 20000, mult: 6.4, range: 10, color: '#ff3c5a' }] },
};
/** 0.64: elemento visual de cada habilidade (fogo, gelo, água, raio, veneno, sombra, sangue, luz, terra, vento, arcano ou físico), pelo nome. */
export type Elem = 'fire' | 'ice' | 'water' | 'bolt' | 'poison' | 'shadow' | 'blood' | 'holy' | 'earth' | 'wind' | 'arcane' | 'phys';
export function skillElem(name: string): Elem {
  const n = name.toLowerCase();
  if (/barreira|vitalidade|defesa ampliada/.test(n)) return 'holy';
  if (/gelo|congel|neve/.test(n)) return 'ice';
  if (/aquátic|água/.test(n)) return 'water';
  if (/relâmp|raio|trov|choque|elétric|tempestade gigante/.test(n)) return 'bolt';
  if (/fogo|chama|flamej|inferno|meteor|brasa|cometa|furioso|ira do titã/.test(n)) return 'fire';
  if (/veneno|praga/.test(n)) return 'poison';
  if (/dreno|rubra|colheita|fúria sombria/.test(n)) return 'blood';
  if (/sombr|maligno|alma|réquiem|morte|fraqueza|sono/.test(n)) return 'shadow';
  if (/^nova$|celest|estelar|julgamento|cura|vitalidade|defesa|barreira/.test(n)) return 'holy';
  if (/sísmic|fissura/.test(n)) return 'earth';
  if (/tornado|ciclone|giratório|espiral/.test(n)) return 'wind';
  if (/arcan|energia|rúnic|teletrans|poder|escudo|dimension/.test(n)) return 'arcane';
  return 'phys';
}
for (const c of Object.values(CLASSES)) for (const s of c.skills) s.el ??= skillElem(s.name);
/** Até onde a habilidade alcança a partir do personagem: alcance declarado ou, nos golpes de perto (leque, giro, nova), o próprio raio. */
export const skillReach = (sk: Skill) => sk.range ?? sk.radius ?? 2.5;
/** Habilidades que acontecem em volta do próprio personagem (não precisam mirar, mas precisam de monstros por perto). */
export const selfArea = (sk: Skill) => sk.kind === 'spin' || sk.kind === 'spirits' || sk.kind === 'nova';
export const classOf = (name?: string): ClassDef => Object.values(CLASSES).find(c => c.name === name) ?? CLASSES.dark_warrior;
export const canWield = (c: ClassDef, d: ItemDef) => d.kind === 'wings' ? d.cls === c.key : d.set ? SETS[d.set].cls === c.key : d.kind !== 'weapon' || c.weapons.includes(d.wtype!);
export const HAIR_COLORS = ['#2b2230', '#7a4a22', '#d9b24a', '#b23a2e', '#d8dde6', '#3f6fb5'];
export const HAIR_STYLES = ['Curto', 'Espetado', 'Longo'];
export const xpToNext = (lv: number) => Math.floor(50 * Math.pow(lv, 1.9) + 40);

/** Master Level começa a contar a partir deste número de Resets. */
export const MASTER_RESETS = 1;
/** Master Reset: pede 25 Resets e nível de Reset; zera os Resets e dá pontos permanentes a cada Master Reset. */
export const MR_RESETS = 25, MR_GOLD = 50_000_000, MR_POINTS = 5000;
export const fmtRes = (resets: number, mr = 0) => mr ? `MR${mr} · R${resets}` : `R${resets}`;
export const MASTER_MAX = 200, MASTER_NODE_MAX = 30, masterNext = (ml: number) => Math.floor(5e6 * Math.pow(1.06, ml));
export const MASTER_NODES: Record<string, string> = { atk: 'Ataque +1%', def: 'Defesa +1%', hp: 'Vida +1%', crit: 'Crítico +0,3%' };
export interface Base { mtree?: Record<string, number>; cls?: string; level: number; str: number; agi: number; vit: number; ene: number }
export interface ItemInst { id: string; key: string; qty: number; slot: number; equip: string | null; rarity: number; plus?: number; opts?: string[] }
export const sellPrice = (i: ItemInst) => Math.floor(ITEMS[i.key].price * .3 * (1 + i.rarity * .5) * (1 + (i.plus ?? 0) * .3));
export const itemStat = (i: ItemInst, f: 'dmg' | 'def' | 'hp') => Math.round((ITEMS[i.key][f] ?? 0) * RARITY[i.rarity].mult * (1 + (i.plus ?? 0) * .08));
export function setCounts(items: ItemInst[]) { const m: Record<string, number> = {}; for (const i of items) { const s = i.equip && ITEMS[i.key].set; if (s) m[s] = (m[s] ?? 0) + 1; } return m; }
export const fullSetOf = (keys: (string | null | undefined)[]) => { const s = keys.map(k => k ? ITEMS[k]?.set : undefined); return s.length === 4 && s[0] && s.every(x => x === s[0]) ? s[0] : null; };
export function derive(b: Base, items: ItemInst[]) {
  let dmg = 0, def = 0, hp = 0; const w = classOf(b.cls).atk;
  for (const i of items) if (i.equip) { dmg += itemStat(i, 'dmg'); def += itemStat(i, 'def'); hp += itemStat(i, 'hp'); }
  let wa = 0, wabs = 0, pdef = 0, pgold = 0, pcrit = 0; const O: Record<string, number> = {}; for (const i of items) if (i.equip) { const d = ITEMS[i.key]; if (d.kind === 'wings') { wa += WING_TIER[d.wtier!].atk; wabs += WING_TIER[d.wtier!].abs; } if (d.pet) { wa += d.pet.atk ?? 0; wabs += d.pet.abs ?? 0; pdef += d.pet.def ?? 0; pgold += d.pet.gold ?? 0; pcrit += d.pet.crit ?? 0; hp += d.pet.hp ?? 0; } for (const o of i.opts ?? []) O[o] = (O[o] ?? 0) + 1; }
  const q0 = (k: string) => O[k] ?? 0;
  const mt = b.mtree ?? {}, mv = (k: string) => mt[k] ?? 0;
  let ward = 0; for (const [k, n] of Object.entries(setCounts(items))) if (SETS[k].ward) ward += n * .25;
  let pct = mv('atk') * .01; for (const [k, n] of Object.entries(setCounts(items))) { const q = SETS[k].bonus; if (n >= 2) def += q.def; if (n >= 3) hp += q.hp; if (n >= 4) pct += q.atk; }
  return {
    ward: Math.min(1, ward),
    maxHp: Math.floor((70 + b.level * 3 + b.vit * 3 + hp) * (1 + q0('hp') * .04 + mv('hp') * .01)), maxMp: Math.floor((20 + b.level + b.ene * 2) * (1 + q0('mp') * .04)),
    atk: Math.floor((b.str * w[0] + b.agi * w[1] + b.ene * w[2] + dmg) * (1 + pct + wa + q0('atk') * .06)), def: Math.floor((b.agi / 5 + def) * (1 + mv('def') * .01 + pdef)),
    attackMs: Math.max(280, (1000 - b.agi * 3) * (1 - q0('speed') * .07)), crit: Math.min(.6, .05 + b.agi * .0007 + q0('crit') * .08 + mv('crit') * .003 + pcrit), dodge: Math.min(.4, b.agi * .0008 + q0('dodge') * .03),
    absorb: Math.min(.6, wabs + q0('absorb') * .04), reflect: q0('reflect') * .05, goldPct: q0('goldx') * .3 + pgold, lifeK: q0('lifek') * .08, manaK: q0('manak') * .1,
  };
}
export const rollDamage = (atk: number, def: number, rnd: number) => Math.max(1, Math.round((atk - def * .6) * (.85 + rnd * .3)));

// ---------- raridade das quedas ----------
/** Quanto melhor o item, menor a chance de cair: multiplicador (0 a 1) aplicado à chance de cada item na tabela do monstro.
 *  `good` vem do painel admin: 1 = padrão, 0.5 = itens bons caem metade, 2 = o dobro (nunca passa da chance original). */
const GOOD_FIXED: Record<string, number> = {
  jewel_aurora: .8, jewel_destiny: .6, jewel_eclipse: .45, box_bronze: 1, box_prata: .8, box_ouro: .6, box_rei: .5, box_mitico: .4,
  plume: .7, magma_heart: .7, ancient_scale: .65, chaos_feather: .6, void_crystal: .5,
};
export function goodFactor(key: string, good = 1): number {
  const d = ITEMS[key]; if (!d) return 1;
  let f = GOOD_FIXED[key];
  if (f === undefined) {
    if (!SLOTS.includes(d.kind as Slot)) return 1; // poções, fragmentos e afins: sem mudança
    f = Math.min(1, 1.5 / (1 + d.lvl / 60)); // nível 30: 1 · 86: 0,62 · 150: 0,43 · 250: 0,29 · 340: 0,23
    if (d.set) f *= .7; if (d.kind === 'ring' || d.kind === 'amulet') f *= .6;
  }
  return Math.min(1, f * good);
}
/** Chance de um item caído virar Excelente/Ancestral, já com o peso do nível do item (quanto mais alto, mais raro). */
/** Melhoria (+) com que um equipamento cai. Monstros comuns: de +0 a +8, quase sempre baixo.
 *  +9 ou mais só sai de chefes e dos baús do Rei e Mítico. */
export function rollPlus(src: 'mob' | 'boss' | 'box_rei' | 'box_mitico'): number {
  const r = Math.random(), pick = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
  if (src === 'mob') return r < .5 ? 0 : r < .74 ? pick(1, 2) : r < .9 ? pick(3, 4) : r < .97 ? pick(5, 6) : pick(7, 8);
  if (src === 'boss') return r < .3 ? pick(2, 4) : r < .65 ? pick(5, 7) : r < .8 ? 8 : r < .95 ? pick(9, 11) : pick(12, 13);
  if (src === 'box_rei') return r < .45 ? pick(4, 6) : r < .75 ? pick(7, 8) : r < .95 ? pick(9, 10) : 11;
  return r < .3 ? pick(6, 8) : r < .75 ? pick(9, 11) : r < .95 ? 12 : 13; // box_mitico
}
/** Equipamento que pode ter melhoria (+): tudo que vai no corpo, menos pet. */
export const canPlus = (key: string) => { const d = ITEMS[key]; return !!d && SLOTS.includes(d.kind as Slot) && d.kind !== 'pet'; };
export const excChance = (lvl: number, lm: number, exc: number) => .025 * lm * exc / (1 + lvl / 250);
export const ancChance = (lvl: number, lm: number, exc: number) => .0022 * lm * exc / (1 + lvl / 250);

// ---------- configurações editáveis no painel /admin ----------
export interface MobOverride { hp?: number; dmg?: number; def?: number; xp?: number; respawnMs?: number; drop?: number }
export interface Settings { resetLevel: number; resetPoints: number; resetGold: number; good: number; exc: number; xp: number; gold: number; drop: number; jewel: number; hp: number; dmg: number; respawn: number; test: boolean; jewels: Record<string, number>; mobs: Record<string, MobOverride> }
export const DEFAULT_SETTINGS: Settings = { resetLevel: 400, resetPoints: 500, resetGold: 1000000, good: 1, exc: 1, xp: 1, gold: 1, drop: 1, jewel: 1, hp: 1, dmg: 1, respawn: 1, test: CONFIG.testCommands, jewels: {}, mobs: {} };
const clampN = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
/** Aceita só campos conhecidos e dentro de limites seguros. */
export function cleanSettings(x: any): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS, jewels: {}, mobs: {} };
  for (const k of ['good', 'exc', 'xp', 'gold', 'drop', 'jewel', 'hp', 'dmg', 'respawn'] as const) s[k] = clampN(x?.[k], k === 'respawn' || k === 'hp' ? .05 : 0, 1000) ?? 1;
  s.test = x?.test === true;
  s.resetLevel = Math.round(clampN(x?.resetLevel, 2, CONFIG.maxLevel) ?? 400); s.resetPoints = Math.round(clampN(x?.resetPoints, 0, 100000) ?? 500); s.resetGold = Math.round(clampN(x?.resetGold, 0, 2e9) ?? 1000000);
  for (const k of Object.keys(JEWELS)) { const v = clampN(x?.jewels?.[k], 0, 1); if (v !== null && x?.jewels?.[k] !== '' && x?.jewels?.[k] != null) s.jewels[k] = v; }
  for (const k of Object.keys(MOBS)) { const o = x?.mobs?.[k]; if (!o || typeof o !== 'object') continue; const r: MobOverride = {}; const lim: Record<keyof MobOverride, [number, number]> = { hp: [1, 1e9], dmg: [0, 1e7], def: [0, 1e6], xp: [0, 1e9], respawnMs: [1000, 864e5], drop: [0, 1000] };
    for (const f of Object.keys(lim) as (keyof MobOverride)[]) if (o[f] !== '' && o[f] != null) { const v = clampN(o[f], lim[f][0], lim[f][1]); if (v !== null) r[f] = v; } if (Object.keys(r).length) s.mobs[k] = r; }
  return s;
}

// Guildas
export const GUILD_LVL = 100, GUILD_GOLD = 5000000, GUILD_MAX = 30, GUILD_XP = .05, GUILD_XP_MAX = 4;
export const GUILD_COLORS = ['#ffd76a', '#ff6a5a', '#6ad0ff', '#7ce08a', '#c58bff', '#ff9ee6', '#ffffff', '#ff9d3c'];
export const GUILD_RANKS = ['Membro', 'Assistente', 'Mestre'];
export const cleanGuildName = (s: unknown) => typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : '';
export const validGuildName = (s: string) => /^[\p{L}\p{N} ]{3,16}$/u.test(s);
export const validGuildTag = (s: string) => /^[A-Za-z0-9]{2,4}$/.test(s);

// ---------- painel admin: criar itens e editar personagens ----------
export interface AdminItem { key: string; qty: number; rarity: number; plus: number; opts: string[] }
/** Valida um item criado pelo admin. Devolve o item pronto ou uma mensagem de erro. */
export function adminItem(x: any): AdminItem | string {
  const d = ITEMS[x?.key]; if (!d) return 'Item não encontrado.';
  const stack = isStack(d), qty = Math.floor(Number(x.qty ?? 1));
  if (!Number.isFinite(qty) || qty < 1 || qty > (stack ? 45000 : 20)) return stack ? 'Quantidade: de 1 a 45.000.' : 'Quantidade: de 1 a 20 (cada unidade ocupa um espaço).';
  const gear = SLOTS.includes(d.kind as Slot), rare = gear && d.kind !== 'wings' && d.kind !== 'pet';
  const rarity = rare ? Math.floor(Number(x.rarity ?? 0)) : 0; if (!(rarity >= 0 && rarity <= 4)) return 'Raridade inválida.';
  const plus = gear && d.kind !== 'pet' ? Math.floor(Number(x.plus ?? 0)) : 0; if (!(plus >= 0 && plus <= 15)) return 'Nível de melhoria: de +0 a +15.';
  const pool = d.kind === 'weapon' || d.kind === 'ring' ? EXC_WEAPON : EXC_ARMOR, opts = rarity >= 3 && Array.isArray(x.opts) ? [...new Set(x.opts.filter((o: unknown) => pool.includes(o as string)) as string[])] : [];
  if (opts.length > 3) return 'No máximo 3 opções excelentes.';
  return { key: d.key, qty, rarity, plus, opts };
}
export const ADMIN_FIELDS: Record<string, [string, number, number]> = { // campo → [coluna no banco, mínimo, máximo]
  level: ['level', 1, CONFIG.maxLevel], resets: ['resets', 0, 10000], mr: ['master_resets', 0, 1000], ml: ['master_level', 0, MASTER_MAX], points: ['points', 0, 10000000], mpts: ['master_points', 0, 100000],
  str: ['str', 1, 1000000], agi: ['agi', 1, 1000000], vit: ['vit', 1, 1000000], ene: ['ene', 1, 1000000], gold: ['gold', 0, 2000000000],
};
/** Valida as mudanças de um personagem feitas pelo admin (só campos conhecidos, dentro dos limites). */
export function adminSet(x: any): Record<string, number> | string {
  const out: Record<string, number> = {}; if (!x || typeof x !== 'object') return 'Nada para mudar.';
  for (const [k, [, lo, hi]] of Object.entries(ADMIN_FIELDS)) { if (x[k] === undefined || x[k] === '' || x[k] === null) continue; const n = Math.floor(Number(x[k])); if (!Number.isFinite(n) || n < lo || n > hi) return `Valor inválido em ${k} (de ${lo} a ${hi}).`; out[k] = n; }
  return out;
}

// Arena dos Demônios
export const ARENA_TICKET_PRICE = 300000;
