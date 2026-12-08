"""Back up existing SQLite database and remove obsolete staff schema; preserve schedules."""
from pathlib import Path
import sqlite3, datetime
root=Path(__file__).resolve().parents[1]
path=root/'prisma/dev.db'
if not path.exists(): raise SystemExit('Base inexistente: use npm run setup:data')
with sqlite3.connect(path) as db:
    cols={r[1] for r in db.execute('PRAGMA table_info(Lesson)')}
    if 'sourceKey' not in cols: raise SystemExit('Esquema anterior incompatível: use uma instalação nova ou migre primeiro para R2/R4/R8.')
    if 'professorId' not in cols:
        print('Base já atualizada.'); raise SystemExit(0)
    backup=path.with_name('dev.db.backup-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
    with sqlite3.connect(backup) as dest: db.backup(dest)
    print('Cópia de segurança:',backup)
    count=db.execute('SELECT COUNT(*) FROM Lesson').fetchone()[0]
    db.executescript((root/'prisma/migrations/20261208010000_remove_professors/migration.sql').read_text())
    assert db.execute('SELECT COUNT(*) FROM Lesson').fetchone()[0]==count
    assert not db.execute('PRAGMA foreign_key_check').fetchall()
    print('Atualização concluída; aulas preservadas:',count)
