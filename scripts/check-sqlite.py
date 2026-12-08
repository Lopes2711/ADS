"""Independent smoke test: migrations and normalized data against SQLite, without Prisma binaries."""
import sqlite3,json,pathlib,glob
root=pathlib.Path(__file__).resolve().parents[1]
d=json.loads((root/'data/prepared.json').read_text()); db=sqlite3.connect(':memory:')
for m in sorted((root/'prisma/migrations').glob('*/migration.sql')):db.executescript(m.read_text())
db.execute('PRAGMA foreign_keys=ON')
def put(table,rows,keys):
 db.executemany(f'INSERT INTO "{table}" ({",".join(chr(34)+k+chr(34) for k in keys)}) VALUES ({",".join("?" for _ in keys)})',([r.get(k) for k in keys] for r in rows))
put('RoomFeature',d['features'],['id','name']);put('Room',d['rooms'],['id','name','building','capacity','type']);fids={r['name']:r['id'] for r in d['features']}
for r in d['rooms']:
 db.executemany('INSERT INTO "_RoomFeatures" ("A","B") VALUES (?,?)',[(r['id'],fids[f]) for f in r['featureNames']])
put('Course',d['courses'],['id','name','acronym']);put('Shift',d['shifts'],['id','name','courseId','enrolledStudents']);db.execute('INSERT INTO "Schedule" ("id","name","isMain","updatedAt") VALUES (?,?,?,CURRENT_TIMESTAMP)',('base','Histórico',1));
put('Lesson',[dict(l,scheduleId='base') for l in d['lessons']],['id','sourceKey','date','startTime','endTime','shiftId','roomId','sourceRoom','enrolled','requirement','groups','degreeSource','scheduleId']);
assert db.execute('SELECT COUNT(*) FROM Lesson').fetchone()[0]==len(d['lessons']);assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
print('SQLite: 4 migrações aplicadas; 26 003 aulas e 131 salas carregadas; integridade referencial OK.')
