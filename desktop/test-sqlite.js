const { app } = require('electron');
app.whenReady().then(() => {
  try {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE t(a)');
    db.prepare('INSERT INTO t VALUES (?)').run('ok');
    console.log('SQLITE_OK', db.prepare('SELECT a FROM t').get().a);
  } catch (e) { console.log('SQLITE_FAIL', e.message); }
  console.log('NODE', process.versions.node, 'ELECTRON', process.versions.electron);
  app.quit();
});
