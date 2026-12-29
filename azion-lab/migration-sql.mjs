export const MIGRATIONS = [
  {
    "path": "migrations/0001_init.sql",
    "sql": "CREATE TABLE accounts (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  username TEXT NOT NULL UNIQUE COLLATE NOCASE,\n  email TEXT NOT NULL UNIQUE COLLATE NOCASE,\n  pass_hash TEXT NOT NULL,\n  terms_at INTEGER NOT NULL,\n  created_at INTEGER NOT NULL\n);\nCREATE TABLE sessions (\n  token_hash TEXT PRIMARY KEY,\n  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,\n  expires_at INTEGER NOT NULL,\n  created_at INTEGER NOT NULL\n);\nCREATE INDEX idx_sessions_account ON sessions(account_id);\nCREATE TABLE rate_limits (\n  key TEXT PRIMARY KEY,\n  count INTEGER NOT NULL,\n  window_start INTEGER NOT NULL\n);\nCREATE TABLE characters (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,\n  name TEXT NOT NULL UNIQUE COLLATE NOCASE,\n  class TEXT NOT NULL,\n  hair_color INTEGER NOT NULL,\n  hair_style INTEGER NOT NULL,\n  level INTEGER NOT NULL DEFAULT 1,\n  xp INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),\n  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),\n  str INTEGER NOT NULL, agi INTEGER NOT NULL, vit INTEGER NOT NULL, ene INTEGER NOT NULL,\n  hp INTEGER NOT NULL, mp INTEGER NOT NULL,\n  gold INTEGER NOT NULL DEFAULT 0 CHECK (gold >= 0),\n  map TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL,\n  created_at INTEGER NOT NULL\n);\nCREATE INDEX idx_characters_account ON characters(account_id);\nCREATE TABLE items (\n  id TEXT PRIMARY KEY,\n  char_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,\n  item_key TEXT NOT NULL,\n  qty INTEGER NOT NULL CHECK (qty > 0),\n  slot INTEGER NOT NULL,\n  equip TEXT,\n  rarity INTEGER NOT NULL DEFAULT 0\n);\nCREATE INDEX idx_items_char ON items(char_id);\nCREATE UNIQUE INDEX idx_items_slot ON items(char_id, slot) WHERE equip IS NULL;\nCREATE UNIQUE INDEX idx_items_equip ON items(char_id, equip) WHERE equip IS NOT NULL;\nCREATE TABLE item_log (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  char_id INTEGER NOT NULL,\n  action TEXT NOT NULL,\n  item_id TEXT,\n  item_key TEXT,\n  qty INTEGER NOT NULL DEFAULT 0,\n  gold_delta INTEGER NOT NULL DEFAULT 0,\n  at INTEGER NOT NULL\n);\nCREATE INDEX idx_item_log_char ON item_log(char_id);\n"
  },
  {
    "path": "migrations/0002_parties.sql",
    "sql": "CREATE TABLE parties (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  leader_char INTEGER NOT NULL,\n  mode INTEGER NOT NULL DEFAULT 0,\n  created_at INTEGER NOT NULL\n);\nCREATE TABLE party_members (\n  char_id INTEGER PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,\n  party_id INTEGER NOT NULL REFERENCES parties(id) ON DELETE CASCADE,\n  name TEXT NOT NULL\n);\nCREATE INDEX idx_party_members_party ON party_members(party_id);\n"
  },
  {
    "path": "migrations/0003_item_plus.sql",
    "sql": "ALTER TABLE items ADD COLUMN plus INTEGER NOT NULL DEFAULT 0;\n"
  },
  {
    "path": "migrations/0004_admin.sql",
    "sql": "ALTER TABLE accounts ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;\nALTER TABLE accounts ADD COLUMN banned INTEGER NOT NULL DEFAULT 0;\nCREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);\nCREATE TABLE admin_log (id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id INTEGER NOT NULL, action TEXT NOT NULL, detail TEXT, at INTEGER NOT NULL);\n"
  },
  {
    "path": "migrations/0005_item_opts.sql",
    "sql": "ALTER TABLE items ADD COLUMN opts TEXT;\n"
  },
  {
    "path": "migrations/0006_progression.sql",
    "sql": "ALTER TABLE characters ADD COLUMN resets INTEGER NOT NULL DEFAULT 0;\nALTER TABLE characters ADD COLUMN master_level INTEGER NOT NULL DEFAULT 0;\nALTER TABLE characters ADD COLUMN master_xp INTEGER NOT NULL DEFAULT 0;\nALTER TABLE characters ADD COLUMN master_points INTEGER NOT NULL DEFAULT 0;\nALTER TABLE characters ADD COLUMN master_tree TEXT;\nCREATE INDEX idx_characters_rank ON characters(resets DESC, master_level DESC, level DESC);\n"
  },
  {
    "path": "migrations/0007_master_reset.sql",
    "sql": "-- Master Reset: depois de 25 Resets o personagem pode fazer um Master Reset\nALTER TABLE characters ADD COLUMN master_resets INTEGER NOT NULL DEFAULT 0;\nDROP INDEX IF EXISTS idx_characters_rank;\nCREATE INDEX idx_characters_rank ON characters(master_resets DESC, resets DESC, master_level DESC, level DESC);\n"
  },
  {
    "path": "migrations/0008_quests.sql",
    "sql": "-- Missões da Capitã Lyra: guarda a missão ativa do personagem ({\"id\":\"q_...\",\"have\":N})\nALTER TABLE characters ADD COLUMN quest TEXT NOT NULL DEFAULT '';\n"
  },
  {
    "path": "migrations/0009_guilds.sql",
    "sql": "-- Guildas (0.36.0)\nCREATE TABLE guilds (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  name TEXT NOT NULL UNIQUE COLLATE NOCASE,\n  tag TEXT NOT NULL UNIQUE COLLATE NOCASE,\n  color INTEGER NOT NULL DEFAULT 0,\n  leader_char INTEGER NOT NULL,\n  notice TEXT NOT NULL DEFAULT '',\n  created_at INTEGER NOT NULL\n);\nCREATE TABLE guild_members (\n  char_id INTEGER PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,\n  guild_id INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,\n  name TEXT NOT NULL,\n  rank INTEGER NOT NULL DEFAULT 0,\n  joined_at INTEGER NOT NULL\n);\nCREATE INDEX idx_guild_members_guild ON guild_members(guild_id);\n"
  },
  {
    "path": "migrations/0010_achievements.sql",
    "sql": "-- Conquistas (0.40.0): contadores, conquistas e título escolhido, em JSON\nALTER TABLE characters ADD COLUMN ach TEXT NOT NULL DEFAULT '';\n"
  }
];
