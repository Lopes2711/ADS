"""Independent smoke test: migration of an existing schedule and normalized data."""
import sqlite3,json,pathlib,unicodedata
root=pathlib.Path(__file__).resolve().parents[1]
d=json.loads((root/'data/prepared.json').read_text(encoding="utf-8")); db=sqlite3.connect(':memory:')
migrations=sorted((root/'prisma/migrations').glob('*/migration.sql'))
for m in migrations[:-2]:db.executescript(m.read_text(encoding="utf-8"))
db.execute('PRAGMA foreign_keys=ON')
def put(table,rows,keys):
 db.executemany(f'INSERT INTO "{table}" ({",".join(chr(34)+k+chr(34) for k in keys)}) VALUES ({",".join("?" for _ in keys)})',([r.get(k) for k in keys] for r in rows))
put('RoomFeature',d['features'],['id','name']);put('Room',d['rooms'],['id','name','building','capacity','type']);fids={r['name']:r['id'] for r in d['features']}
for r in d['rooms']:db.executemany('INSERT INTO "_RoomFeatures" ("A","B") VALUES (?,?)',[(r['id'],fids[f]) for f in r['featureNames']])
put('Course',d['courses'],['id','name','acronym']);put('Shift',d['shifts'],['id','name','courseId','enrolledStudents']);db.execute('INSERT INTO "Schedule" ("id","name","isMain","updatedAt") VALUES (?,?,?,CURRENT_TIMESTAMP)',('base','Histórico',1))
put('Lesson',[dict(l,scheduleId='base') for l in d['lessons']],['id','sourceKey','date','startTime','endTime','shiftId','roomId','sourceRoom','enrolled','requirement','groups','degreeSource','scheduleId'])
academic_sql = (root/'prisma/migrations/20261208020000_academic_calendar/migration.sql').read_text(encoding='utf-8')
search_update = next(line for line in academic_sql.splitlines() if line.startswith('UPDATE "Lesson" SET "searchText"='))
db.execute(search_update)
source_shift=db.execute('SELECT shiftId FROM Lesson WHERE scheduleId=? GROUP BY shiftId HAVING COUNT(*)>1 ORDER BY COUNT(*) DESC LIMIT 1',('base',)).fetchone()
assert source_shift is not None
source_shift=source_shift[0]
source_id=db.execute('SELECT id FROM Lesson WHERE scheduleId=? AND shiftId=? LIMIT 1',('base',source_shift)).fetchone()[0]
source_key=db.execute('SELECT sourceKey FROM Lesson WHERE id=?',(source_id,)).fetchone()[0]
copy_key=db.execute('SELECT sourceKey FROM Lesson WHERE scheduleId=? AND id<>? AND shiftId=? LIMIT 1',('base',source_id,source_shift)).fetchone()[0]
assert copy_key is not None
db.execute('INSERT INTO Rule (id,code,name,description) VALUES (?,?,?,?)',('old','PROFESSOR_OVERLAP','Legado','Legado'))
db.execute('INSERT INTO Violation (id,description,severity,ruleCode,scheduleId,lessonId) VALUES (?,?,?,?,?,?)',('legacy','Legado','ERRO','PROFESSOR_OVERLAP','base',source_id))
legacy=json.dumps({'findings':[{'code':'PROFESSOR_OVERLAP'}],'metrics':[{'code':'PROFESSOR_OVERLAP'},{'code':'ROOM_CAPACITY'}]})
db.execute('INSERT INTO ScheduleChange (id,scheduleId,kind,detail,beforeJson,afterJson,policyJson) VALUES (?,?,?,?,?,?,?)',('legacy','base','Geração',json.dumps({'generation':{'unresolvedKeys':[source_key]}}),legacy,legacy,json.dumps([{'code':'PROFESSOR_OVERLAP'}])))
# Existing databases already have the academic-calendar migration, so the upgrade
# script reapplies its legacy cleanup statements before the next migration.
academic_sql = (root/'prisma/migrations/20261208020000_academic_calendar/migration.sql').read_text(encoding='utf-8')
cleanup_sql = "\n".join(line for line in academic_sql.splitlines() if line.startswith(("DELETE FROM", 'UPDATE "ScheduleChange"')))
db.executescript(cleanup_sql)
assert db.execute('SELECT COUNT(*) FROM Lesson').fetchone()[0]==len(d['lessons'])
assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
assert not db.execute("SELECT 1 FROM Rule WHERE code LIKE '%PROFESSOR%'").fetchall()
assert not db.execute("SELECT 1 FROM Violation WHERE ruleCode LIKE '%PROFESSOR%'").fetchall()
assert 'PROFESSOR_OVERLAP' not in db.execute('SELECT beforeJson||afterJson||policyJson FROM ScheduleChange WHERE id=?',('legacy',)).fetchone()[0]
db.execute("""
    UPDATE Lesson SET generationUnresolved=1
    WHERE (scheduleId, sourceKey) IN (
        SELECT c.scheduleId, j.value
        FROM ScheduleChange c,
             json_each(CASE WHEN json_valid(c.detail) THEN c.detail ELSE '{}' END, '$.generation.unresolvedKeys') j
        WHERE c.kind='Geração'
    )
""")
assert db.execute('SELECT generationUnresolved FROM Lesson WHERE id=?',(source_id,)).fetchone()[0]==1
assert db.execute('SELECT COUNT(*) FROM Lesson WHERE generationUnresolved=1').fetchone()[0]==1
fold=lambda s: ''.join(c for c in unicodedata.normalize('NFD',s or '') if not unicodedata.category(c).startswith('M')).lower().strip()
candidates=db.execute('''
 SELECT c.name, COUNT(*) AS occurrences
 FROM Course c JOIN Shift s ON s.courseId=c.id JOIN Lesson l ON l.shiftId=s.id
 WHERE l.scheduleId=?
 GROUP BY c.id HAVING COUNT(*)>=10
 ORDER BY occurrences DESC
''',('base',)).fetchall()
assert candidates
name=next((candidate for candidate,_ in candidates if fold(candidate)!=candidate.lower()), candidates[0][0])
assert fold(name)!=name.lower()
assert db.execute('SELECT COUNT(*) FROM Lesson WHERE scheduleId=? AND instr(searchText,?)>0',('base',fold(name))).fetchone()[0]>=10
assert len(db.execute('SELECT id FROM Lesson WHERE scheduleId=? AND instr(searchText,?)>0 ORDER BY startTime LIMIT 10',('base',fold(name))).fetchall())==10
print(f'SQLite: {len(migrations)} migrações; {len(d["lessons"])} aulas preservadas, pesquisa sem acentos, 10 resultados, limpeza da regra antiga e histórico OK.')
cal=(root/'tests/source-calendar.example.json').read_text(encoding="utf-8");db.execute('UPDATE Schedule SET calendarJson=? WHERE id=?',(cal,'base'))
db.execute("UPDATE Lesson SET semester=CASE WHEN substr(startTime,1,10)<='2023-01-31' THEN 1 ELSE 2 END WHERE scheduleId='base'")
# Deliberately corrupt one old classification and verify migration trusts Dia.
expected = db.execute("SELECT CASE WHEN substr(date,1,10)<='2023-01-31' THEN 1 ELSE 0 END FROM Lesson WHERE id=?", (source_id,)).fetchone()[0]
db.execute('UPDATE Lesson SET semester=? WHERE id=?', (2 if expected else 1, source_id))
# Prisma writes DateTime fields as Unix milliseconds. Exercise that storage too.
iso_day = db.execute('SELECT substr(date,1,10) FROM Lesson WHERE id=?', (source_id,)).fetchone()[0]
ms = int(__import__('datetime').datetime.fromisoformat(iso_day+'T00:00:00+00:00').timestamp()*1000)
db.execute('UPDATE Lesson SET date=? WHERE id=?', (ms, source_id))
# Apply the binary-semester migration after deliberately corrupting the legacy value.
db.executescript(migrations[-2].read_text(encoding='utf-8'))
assert db.execute('SELECT firstSemester FROM Lesson WHERE id=?', (source_id,)).fetchone()[0] == expected
assert db.execute('SELECT COUNT(*) FROM Lesson WHERE firstSemester NOT IN (0,1) OR firstSemester IS NULL').fetchone()[0] == 0
# The final migration adds versioned teacher assignment.
db.executescript(migrations[-1].read_text(encoding='utf-8'))
assert 'teacherName' in {row[1] for row in db.execute('PRAGMA table_info("Lesson")')}
assert db.execute('SELECT COUNT(*) FROM Rule WHERE code=?', ('TEACHER_OVERLAP',)).fetchone()[0] == 1
db.execute('UPDATE Lesson SET teacherName=? WHERE scheduleId=? AND shiftId=?', ('Docente de teste', 'base', source_shift))
assert db.execute('SELECT firstSemester FROM Lesson WHERE id=?', (source_id,)).fetchone()[0] == expected
assert db.execute('SELECT COUNT(*) FROM Lesson WHERE firstSemester NOT IN (0,1) OR firstSemester IS NULL').fetchone()[0] == 0
db.execute('INSERT INTO Schedule (id,name,isMain,parentId,updatedAt,calendarJson) VALUES (?,?,?,?,CURRENT_TIMESTAMP,?)',('variant','Alteração',0,'base',cal))
query=(root/'src/infrastructure/persistence/prisma/schedule-commands.ts').read_text(encoding="utf-8").split('await t.$executeRaw',1)[1].split('`',1)[1].split('`',1)[0].replace('${scenario.id}','?').replace('${base.id}','?').replace('${chosen.id}','?')
db.execute(query,('variant','base',source_id))
assert db.execute('SELECT COUNT(*) FROM Lesson WHERE scheduleId=?',('variant',)).fetchone()[0]==len(d['lessons'])-1
assert db.execute('SELECT COUNT(*) FROM Lesson WHERE scheduleId=?',('base',)).fetchone()[0]==len(d['lessons'])
assert db.execute('SELECT COUNT(*) FROM Lesson a JOIN Lesson b ON a.id=b.id WHERE a.scheduleId=? AND b.scheduleId=?',('base','variant')).fetchone()[0]==0
assert db.execute('SELECT COUNT(*) FROM Lesson WHERE scheduleId=? AND (sourceKey IS NULL OR firstSemester IS NULL OR searchText=\'\')',('variant',)).fetchone()[0]==0
original={key:(semester,text,teacher) for key,semester,text,teacher in db.execute('SELECT sourceKey,firstSemester,searchText,teacherName FROM Lesson WHERE scheduleId=?',('base',))}
assert all(original[key]==(semester,text,teacher) for key,semester,text,teacher in db.execute('SELECT sourceKey,firstSemester,searchText,teacherName FROM Lesson WHERE scheduleId=?',('variant',)))
assert db.execute('SELECT teacherName FROM Lesson WHERE scheduleId=? AND sourceKey=?',('variant',copy_key)).fetchone()[0] == 'Docente de teste'
assert not db.execute('PRAGMA foreign_key_check').fetchall()
print('Cópia SQL: 26 002 aulas inalteradas; semestre e pesquisa preservados; original intacto.')
