const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(process.env.APPDATA, 'Cursor', 'User', 'workspaceStorage', '22fd44c04a3d423c915dab30df0857bc', 'state.vscdb');
console.log('Opening:', dbPath);

const db = new Database(dbPath, { readonly: true });

// List tables
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log('Tables:', tables.map(t => t.name));

// Check each table for keys containing nexus or html
for (const table of tables) {
    const cols = db.prepare(`PRAGMA table_info('${table.name}')`).all();
    console.log(`\n=== Table: ${table.name} ===`);
    console.log('Columns:', cols.map(c => c.name));
    
    // Get row count
    const count = db.prepare(`SELECT COUNT(*) as c FROM '${table.name}'`).get();
    console.log('Row count:', count.c);
    
    // If it has a 'key' column, search for relevant keys
    if (cols.some(c => c.name === 'key')) {
        const rows = db.prepare(`SELECT key FROM '${table.name}' WHERE key LIKE '%Nexus%' OR key LIKE '%nexus%' OR key LIKE '%hot%' OR key LIKE '%backup%' OR key LIKE '%untitled%'`).all();
        if (rows.length > 0) {
            console.log('Matching keys:', rows.map(r => r.key));
        }
        
        // Also look for keys with "workingCopy" or "textFileEditor"
        const rows2 = db.prepare(`SELECT key FROM '${table.name}' WHERE key LIKE '%workingCop%' OR key LIKE '%textFile%' OR key LIKE '%hotExit%'`).all();
        if (rows2.length > 0) {
            console.log('Working copy/hot exit keys:', rows2.map(r => r.key));
        }
    }
}

db.close();
