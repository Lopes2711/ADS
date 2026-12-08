import csv,json,hashlib,datetime,collections,pathlib
root=pathlib.Path(__file__).resolve().parents[1]
def read(name):
 with (root/'data'/name).open(encoding='utf-8-sig',newline='') as f: return list(csv.DictReader(f,delimiter=';'))
def key(*v):return hashlib.sha256(json.dumps(v,ensure_ascii=False).encode()).hexdigest()[:32]
rooms=read('ClassroomsCatalog.csv'); rows=read('HorarioDeExemplo.csv'); catalog={};features={}; courses={};shifts={};lessons=[]; rejected=[];seen=set(); duplicates=[]
for r in rooms:
 name=r['Nome sala']; fs=[k for k,v in list(r.items())[5:] if v.strip().upper()=='X']; catalog[name]=dict(id=key('room',name),name=name,building=r['Edifício'],capacity=int(r['Capacidade Normal']),type='Catálogo',featureNames=fs)
 for f in fs: features[f]=key('feature',f)
for i,r in enumerate(rows,2):
 t=tuple(r.values())
 if t in seen: duplicates.append(i);continue
 seen.add(t)
 try:
  d=datetime.datetime.strptime(r['Dia'],'%d/%m/%Y').date().isoformat(); start=datetime.time.fromisoformat(r['Início']).isoformat();end=datetime.time.fromisoformat(r['Fim']).isoformat()
 except ValueError: rejected.append(dict(line=i,reason='Data/hora desconhecida ou inválida',row=r));continue
 uc=r['Unidade de execução']; code=r['Turno']; cid=key('uc',uc); sid=key('shift',uc,code)
 courses[cid]=dict(id=cid,name=uc,acronym=cid[:16]); shifts.setdefault(sid,dict(id=sid,name=code,courseId=cid,enrolledStudents=int(r['Inscritos no turno'])))
 rn=r['Sala da aula']; lessons.append(dict(id=key('lesson',i),sourceKey=key('lesson',i),date=d+'T00:00:00.000Z',startTime=d+'T'+start+'Z',endTime=d+'T'+end+'Z',shiftId=sid,roomId=catalog.get(rn,{}).get('id'),sourceRoom=rn or None,enrolled=int(r['Inscritos no turno']),requirement=r['Características da sala pedida para a aula'] or None,groups=r['Turma'],degreeSource=r['Curso']))
out=dict(rooms=list(catalog.values()),features=[dict(id=v,name=k) for k,v in features.items()],courses=list(courses.values()),shifts=list(shifts.values()),lessons=lessons,report=dict(sourceRows=len(rows),imported=len(lessons),duplicateLines=duplicates,rejected=rejected,unmatchedRooms=dict(collections.Counter(l['sourceRoom'] for l in lessons if l['sourceRoom'] and not l['roomId'])),professorsProvided=False))
(root/'data'/'prepared.json').write_text(json.dumps(out,ensure_ascii=False),encoding='utf-8'); (root/'docs'/'import-report.json').write_text(json.dumps(out['report'],ensure_ascii=False,indent=2)); print({k:len(out[k]) for k in ['rooms','courses','shifts','lessons']});print({k:v for k,v in out['report'].items() if k!='rejected'})

# Compact lookup used only by the import calendar form (no full lesson payload).
dates=sorted(l['date'][:10] for l in lessons)
(root/'data'/'calendar-targets.json').write_text(json.dumps(dict(courses=sorted({code.strip() for l in lessons for code in (l.get('degreeSource') or '').split(',') if code.strip()}),units=sorted({c['name'] for c in courses.values()}),firstDate=dates[0] if dates else None,lastDate=dates[-1] if dates else None),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
