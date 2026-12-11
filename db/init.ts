import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';

export function initDatabase(): { db: any; dbAvailable: boolean } {
  let db: any;
  let dbAvailable = false;

  try {
    const dbPath = process.env.DB_PATH || 'dnd_tracker.db';
    db = new Database(dbPath);
    db.pragma('foreign_keys = ON');
    dbAvailable = true;

    db.exec(`
      CREATE TABLE IF NOT EXISTS encounters (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        currentRound INTEGER DEFAULT 1,
        isEncounterActive INTEGER DEFAULT 0,
        showSummary INTEGER DEFAULT 0,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS combatants (
        id TEXT PRIMARY KEY,
        encounterId TEXT,
        name TEXT NOT NULL,
        initiative INTEGER DEFAULT 0,
        hp_current INTEGER DEFAULT 0,
        hp_max INTEGER DEFAULT 0,
        ac INTEGER DEFAULT 0,
        speed TEXT,
        subtitle TEXT,
        avatar TEXT,
        type TEXT,
        isCurrentTurn INTEGER DEFAULT 0,
        conditions TEXT,
        tags TEXT,
        stats TEXT,
        actions TEXT,
        abilities TEXT,
        FOREIGN KEY (encounterId) REFERENCES encounters(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS monsters (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        hp INTEGER DEFAULT 0,
        maxHp INTEGER DEFAULT 0,
        ac INTEGER DEFAULT 0,
        speed TEXT,
        avatar TEXT,
        xp INTEGER DEFAULT 0,
        description TEXT,
        cr TEXT,
        type TEXT,
        stats TEXT,
        actions TEXT,
        abilities TEXT
      );
    `);

    const migrations: [string, string][] = [
      ['encounters', 'currentTurnIndex INTEGER DEFAULT 0'],
      ['encounters', "backgroundImage TEXT DEFAULT ''"],
      ['encounters', "youtubeUrl TEXT DEFAULT ''"],
      ['encounters', "encounterStats TEXT DEFAULT ''"],
      ['encounters', "folder TEXT DEFAULT ''"],
      ['encounters', "musicUrl TEXT DEFAULT ''"],
      ['encounters', 'completedAt DATETIME'],
      ['encounters', "difficulty TEXT DEFAULT ''"],
      ['encounters', 'backgroundOpacity REAL DEFAULT 0.22'],
      ['encounters', 'panelOpacity REAL DEFAULT 0.92'],
      ['encounters', "animationLevel TEXT DEFAULT 'minimal'"],
      ['encounters', 'soundIds TEXT DEFAULT NULL'],
      ['encounters', "huePreset TEXT DEFAULT ''"],
      ['encounters', 'sessionId TEXT DEFAULT NULL'],
      ['encounters', 'trackingData TEXT DEFAULT NULL'],
      ['encounters', 'combatTiming TEXT DEFAULT NULL'],
      ['combatants', 'tempHp INTEGER DEFAULT 0'],
      ['combatants', 'ownerId TEXT DEFAULT NULL'],
      ['combatants', "customTagDescriptions TEXT DEFAULT '{}'"],
      ['combatants', "conditionTimers TEXT DEFAULT '{}'"],
      ['combatants', 'concentratingOn TEXT DEFAULT NULL'],
      ['combatants', 'concentrationTargets TEXT DEFAULT NULL'],
      ['combatants', 'deathSaves TEXT DEFAULT NULL'],
      ['combatants', "spells TEXT DEFAULT '[]'"],
      ['combatants', 'playerId TEXT DEFAULT NULL'],
      ['monsters', "source TEXT DEFAULT 'custom'"],
      ['monsters', "tags TEXT DEFAULT '[]'"],
      ['monsters', "spells TEXT DEFAULT '[]'"],
      ['monsters', "data_hash TEXT DEFAULT ''"],
      ['monsters', "vulnerabilities TEXT DEFAULT '[]'"],
      ['monsters', "resistances TEXT DEFAULT '[]'"],
      ['monsters', "damageImmunities TEXT DEFAULT '[]'"],
      ['monsters', "conditionImmunities TEXT DEFAULT '[]'"],
      ['combatants', "vulnerabilities TEXT DEFAULT '[]'"],
      ['combatants', "resistances TEXT DEFAULT '[]'"],
      ['combatants', "damageImmunities TEXT DEFAULT '[]'"],
      ['combatants', "conditionImmunities TEXT DEFAULT '[]'"],
      ['combatants', 'spellSlots TEXT DEFAULT NULL'],
      ['combatants', 'featureUses TEXT DEFAULT NULL'],
      ['combatants', "spellIds TEXT DEFAULT '[]'"],
      ['combatants', "featureIds TEXT DEFAULT '[]'"],
      ['combatants', 'legendaryActions TEXT DEFAULT NULL'],
      ['combatants', 'isFriendly INTEGER DEFAULT 0'],
      ['encounters', 'lairActionsEnabled INTEGER DEFAULT 0'],
      ['encounters', 'favorite INTEGER DEFAULT 0'],
      ['encounters', 'notes TEXT DEFAULT NULL'],
      ['encounters', "waves TEXT DEFAULT '[]'"],
      ['encounters', 'playerViewSettings TEXT DEFAULT NULL'],
      ['encounters', "weather TEXT DEFAULT 'none'"],
      ['combatants', 'hidden INTEGER DEFAULT 0'],
      ['combatants', "waveId TEXT DEFAULT 'default'"],
      ['combatants', 'foundryTokenId TEXT DEFAULT NULL'],
      ['encounters', 'budget TEXT DEFAULT NULL'],
      ['encounters', "variants TEXT DEFAULT '[]'"],
      ['monsters', 'imported_at TEXT DEFAULT NULL'],
      ['encounters', 'sceneStart TEXT DEFAULT NULL'],
    ];

    for (const [table, col] of migrations) {
      try { db.exec(`ALTER TABLE ${table} ADD COLUMN ${col}`); } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }
    }

    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS folder_settings (
          folder TEXT PRIMARY KEY,
          backgroundImage TEXT DEFAULT '',
          musicUrl TEXT DEFAULT ''
        );
      `);
    } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }

    db.exec(`
      CREATE TABLE IF NOT EXISTS spells (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        level INTEGER DEFAULT 0,
        school TEXT,
        time TEXT,
        range TEXT,
        components TEXT,
        duration TEXT,
        description TEXT,
        higherLevels TEXT,
        classes TEXT,
        source TEXT
      );

      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        dndBeyondId TEXT UNIQUE,
        hp_max INTEGER DEFAULT 0,
        ac INTEGER DEFAULT 10,
        speed TEXT DEFAULT '30 ft.',
        subtitle TEXT DEFAULT '',
        avatar TEXT DEFAULT '',
        stats TEXT DEFAULT '{"str":10,"dex":10,"con":10,"int":10,"wis":10,"cha":10}',
        lastImported TEXT
      );
    `);

    const playerMigrations = [
      'passive_perception INTEGER DEFAULT 10',
      'level INTEGER DEFAULT 1',
      "actions TEXT DEFAULT '[]'",
      "abilities TEXT DEFAULT '[]'",
      "spells TEXT DEFAULT '[]'",
      "spell_ids TEXT DEFAULT '[]'",
      "feature_ids TEXT DEFAULT '[]'",
      "spell_slots TEXT DEFAULT '{}'",
      "feature_uses TEXT DEFAULT '{}'",
      "data_hash TEXT DEFAULT ''",
      'hp_current INTEGER DEFAULT NULL',
      'imported_at TEXT DEFAULT NULL',
      'imported_from TEXT DEFAULT NULL',
      'foundryWorldId TEXT DEFAULT NULL',
      'foundryActorId TEXT DEFAULT NULL',
    ];
    for (const col of playerMigrations) {
      try { db.exec(`ALTER TABLE players ADD COLUMN ${col}`); } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }
    }

    try { db.exec('CREATE INDEX IF NOT EXISTS idx_monsters_name_source ON monsters (name, source);'); } catch (e) {}
    try { db.exec('CREATE INDEX IF NOT EXISTS idx_players_dndBeyondId ON players (dndBeyondId);'); } catch (e) {}
    try { db.exec('CREATE INDEX IF NOT EXISTS idx_players_foundry_provenance ON players (foundryWorldId, foundryActorId);'); } catch (e) {}
    try { db.exec('CREATE INDEX IF NOT EXISTS idx_combatants_foundry_token ON combatants (foundryTokenId);'); } catch (e) {}

    try {
      db.exec(`CREATE TABLE IF NOT EXISTS class_features (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        className TEXT NOT NULL,
        classSource TEXT NOT NULL,
        level INTEGER NOT NULL DEFAULT 1,
        source TEXT,
        description TEXT,
        subclassName TEXT,
        isSubclass INTEGER NOT NULL DEFAULT 0
      )`);
    } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }

    try {
      db.exec(`CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);
    } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }

    // Seed default admin user if none exist
    const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as any).cnt;
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (userCount === 0) {
      const password = adminPassword ?? crypto.randomUUID().slice(0, 12);
      const hash = bcrypt.hashSync(password, 10);
      db.prepare('INSERT INTO users (id, username, password_hash, role) VALUES (?, ?, ?, ?)').run(crypto.randomUUID(), 'admin', hash, 'admin');
      if (!adminPassword) console.log(`\n⚠️  No ADMIN_PASSWORD env var set. Generated admin password: ${password}\n   Change it after first login!\n`);
    }

    // Backfill monster sources
    const alreadyBackfilled = (db.prepare("SELECT COUNT(*) as count FROM monsters WHERE source = '5etools'").get() as any)?.count > 0;
    if (!alreadyBackfilled) db.exec("UPDATE monsters SET source = '5etools' WHERE source = 'custom'");

    db.exec(`
      CREATE TABLE IF NOT EXISTS campaigns (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT DEFAULT '',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        campaignId TEXT NOT NULL,
        name TEXT NOT NULL,
        date TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaignId) REFERENCES campaigns(id) ON DELETE CASCADE
      );
    `);

    for (const table of ['encounters', 'players']) {
      try {
        db.exec(`ALTER TABLE ${table} ADD COLUMN campaignId TEXT REFERENCES campaigns(id) ON DELETE SET NULL`);
      } catch (e: any) {
        if (!/duplicate column/i.test(e.message)) throw e;
      }
    }

    try { db.exec("ALTER TABLE campaigns ADD COLUMN mapImage TEXT DEFAULT ''"); } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }

    db.exec(`
      CREATE TABLE IF NOT EXISTS sounds (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        category TEXT DEFAULT 'custom',
        tags TEXT DEFAULT '[]',
        spellId TEXT DEFAULT NULL,
        volume REAL DEFAULT 1.0,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    try { db.exec("ALTER TABLE sounds ADD COLUMN isFavorite INTEGER NOT NULL DEFAULT 0"); } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }
    const soundMetadataMigrations = [
      'sourceType TEXT DEFAULT NULL',
      'sourceReference TEXT DEFAULT NULL',
      'storageType TEXT DEFAULT NULL',
      'filePath TEXT DEFAULT NULL',
      'duration REAL DEFAULT NULL',
      'fileSize INTEGER DEFAULT NULL',
      'checksum TEXT DEFAULT NULL',
      'license TEXT DEFAULT NULL',
    ];
    for (const column of soundMetadataMigrations) {
      try { db.exec(`ALTER TABLE sounds ADD COLUMN ${column}`); } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }
    }
    db.exec(`
      UPDATE sounds
      SET
        sourceType = CASE
          WHEN url LIKE '/uploads/sounds/%' THEN 'upload'
          WHEN url LIKE '/audio/local/%' OR url LIKE '/audio/ambiences/%' THEN 'local'
          WHEN url LIKE '/api/sound-proxy%' THEN 'tabletopaudio'
          ELSE 'url'
        END,
        sourceReference = url,
        storageType = CASE
          WHEN url LIKE '/uploads/sounds/%' THEN 'managed-file'
          WHEN url LIKE '/audio/local/%' OR url LIKE '/audio/ambiences/%' THEN 'mounted-file'
          WHEN url LIKE '/api/sound-proxy%' THEN 'proxied-stream'
          ELSE 'external-stream'
        END,
        filePath = CASE WHEN url LIKE '/uploads/sounds/%' THEN SUBSTR(url, LENGTH('/uploads/sounds/') + 1) ELSE NULL END
      WHERE sourceType IS NULL
    `);
    try { db.exec(`ALTER TABLE combatants ADD COLUMN polymorph_form TEXT`); } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }

    db.exec(`
      CREATE TABLE IF NOT EXISTS foundry_hp_sync (
        playerId TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
        hp INTEGER NOT NULL,
        tempHp INTEGER NOT NULL DEFAULT 0,
        revision INTEGER NOT NULL DEFAULT 1,
        pending INTEGER NOT NULL DEFAULT 1
      );
      CREATE TRIGGER IF NOT EXISTS foundry_hp_changed
      AFTER UPDATE OF hp_current, tempHp ON combatants
      WHEN NEW.type = 'player'
        AND (NEW.polymorph_form IS NULL OR NEW.polymorph_form = 'null')
        AND (NEW.hp_current IS NOT OLD.hp_current OR COALESCE(NEW.tempHp, 0) != COALESCE(OLD.tempHp, 0))
        AND EXISTS (SELECT 1 FROM players WHERE id = NEW.playerId AND dndBeyondId LIKE 'foundry:%')
      BEGIN
        INSERT INTO foundry_hp_sync (playerId, hp, tempHp, revision, pending)
        VALUES (NEW.playerId, NEW.hp_current, COALESCE(NEW.tempHp, 0), 1, 1)
        ON CONFLICT(playerId) DO UPDATE SET
          hp = excluded.hp, tempHp = excluded.tempHp,
          revision = foundry_hp_sync.revision + 1, pending = 1;
      END;
    `);

    db.exec(`
      CREATE TABLE IF NOT EXISTS foundry_actor_sync (
        actorId TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        hp INTEGER NOT NULL DEFAULT 0,
        tempHp INTEGER NOT NULL DEFAULT 0,
        maxHp INTEGER NOT NULL DEFAULT 0,
        ac INTEGER NOT NULL DEFAULT 0,
        initiative INTEGER NOT NULL DEFAULT 0,
        conditions TEXT NOT NULL DEFAULT '[]',
        spellSlots TEXT NOT NULL DEFAULT '{}',
        worldId TEXT,
        tokenId TEXT,
        sourceHash TEXT,
        lastSyncedAt TEXT,
        revision INTEGER NOT NULL DEFAULT 1,
        pending INTEGER NOT NULL DEFAULT 0
      );
    `);

    db.exec('DROP TRIGGER IF EXISTS foundry_actor_changed');
    db.exec(`
      CREATE TRIGGER foundry_actor_changed
      AFTER UPDATE OF name, hp_current, hp_max, tempHp, ac, initiative, conditions, spellSlots ON combatants
      WHEN NEW.name IS NOT OLD.name
        OR NEW.hp_current IS NOT OLD.hp_current
        OR NEW.hp_max IS NOT OLD.hp_max
        OR COALESCE(NEW.tempHp, 0) IS NOT COALESCE(OLD.tempHp, 0)
        OR NEW.ac IS NOT OLD.ac
        OR NEW.initiative IS NOT OLD.initiative
        OR COALESCE(NEW.conditions, '[]') IS NOT COALESCE(OLD.conditions, '[]')
        OR COALESCE(NEW.spellSlots, '{}') IS NOT COALESCE(OLD.spellSlots, '{}')
      BEGIN
        INSERT INTO foundry_actor_sync (actorId, name, hp, tempHp, maxHp, ac, initiative, conditions, spellSlots, revision, pending)
        SELECT s.actorId, NEW.name, NEW.hp_current, COALESCE(NEW.tempHp, 0), NEW.hp_max, NEW.ac, NEW.initiative, COALESCE(NEW.conditions, '[]'), COALESCE(NEW.spellSlots, '{}'), s.revision + 1, 1
        FROM foundry_actor_sync s
        WHERE (NEW.foundryTokenId IS NOT NULL AND s.tokenId = NEW.foundryTokenId)
          OR EXISTS (
            SELECT 1 FROM players p
            WHERE p.id = NEW.playerId
              AND ((p.foundryWorldId IS NOT NULL AND p.foundryWorldId = s.worldId AND p.foundryActorId = s.actorId)
                OR p.dndBeyondId = 'foundry:' || s.actorId)
          )
        ON CONFLICT(actorId) DO UPDATE SET
          name = excluded.name, hp = excluded.hp, tempHp = excluded.tempHp, maxHp = excluded.maxHp,
          ac = excluded.ac, initiative = excluded.initiative, conditions = excluded.conditions,
          spellSlots = excluded.spellSlots, revision = excluded.revision, pending = 1;
      END;
    `);

    for (const col of ['worldId TEXT', 'tokenId TEXT', 'sourceHash TEXT', 'lastSyncedAt TEXT']) {
      try { db.exec(`ALTER TABLE foundry_actor_sync ADD COLUMN ${col}`); } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }
    }

    // Seed one default sound if empty
    const soundCount = (db.prepare('SELECT COUNT(*) as count FROM sounds').get() as any).count;
    if (soundCount === 0) {
      console.log('Seeding default sound library...');
      db.prepare('INSERT INTO sounds (id, name, url, category, tags, spellId, volume) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        'spell-fireball', 'Fireball / Fire Bolt',
        'https://www.myinstants.com/media/sounds/a1-0001_pitbull-fireball-edited00086400-online-audio-converter.mp3',
        'spells', '["fire","explosion","evocation"]', 'fireball', 0.9
      );
    }

    // Settings table (used by lights/hue and home assistant)
    try {
      db.exec(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
    } catch (e: any) { if (!/duplicate column|already exists/i.test(e.message)) throw e; }

  } catch (error) {
    console.error('Database initialization failed. Running without persistent storage.', error);
    dbAvailable = false;
  }

  return { db, dbAvailable };
}
