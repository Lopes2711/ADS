export type RoomData={id:string;name:string;capacity:number;type:string;features:{name:string}[]};
export type LessonData={id:string;sourceKey?:string|null;startTime:Date;endTime:Date;shiftId:string;roomId:string|null;professorId:string|null;enrolled?:number|null;requirement?:string|null;groups?:string|null;sourceRoom?:string|null;shift:{name:string;courseId:string;enrolledStudents:number;roomTypeReq:string|null;course:{name:string}};room:RoomData|null};
export type Policy={code:string;isActive:boolean;severity:string;parameters:string|null};
export type Finding={code:string;lessonId:string;relatedLessonId?:string;description:string;severity:string};
const norm=(s:string)=>s.trim().toLocaleLowerCase('pt-PT');
export const need=(l:LessonData)=>l.requirement??l.shift.roomTypeReq;
export const enrolled=(l:LessonData)=>l.enrolled??l.shift.enrolledStudents;
export const noRoom=(l:LessonData)=>norm(need(l)??'')==='não necessita de sala';
export const overlap=(a:LessonData,b:LessonData)=>a.startTime<b.endTime&&b.startTime<a.endTime;
export function compatible(l:LessonData,r:RoomData){const req=norm(need(l)??'');if(!req)return false;const f=r.features.map(x=>norm(x.name));if(req==='sala/anfiteatro aulas')return f.includes('sala de aulas normal')||f.includes('anfiteatro aulas');return f.includes(req)||norm(r.type)===req;}
export function suggestions(l:LessonData,rooms:RoomData[],lessons:LessonData[]){if(noRoom(l)||!need(l)||l.startTime>=l.endTime)return [];const busy=new Set(lessons.filter(x=>x.id!==l.id&&overlap(l,x)).map(x=>x.roomId));return rooms.filter(r=>r.capacity>=enrolled(l)&&compatible(l,r)&&!busy.has(r.id)).sort((a,b)=>a.capacity-b.capacity||a.name.localeCompare(b.name));}
const groups=(l:LessonData)=>(l.groups??'').split(',').map(norm).filter(Boolean);
export function evaluate(lessons:LessonData[],policy:Policy[]){
 const active=new Map(policy.filter(p=>p.isActive).map(p=>[p.code,p]));const findings:Finding[]=[];const applicable=new Map<string,Set<string>>();const affected=new Map<string,Set<string>>();const seen=new Set<string>();
 const mark=(code:string,l:LessonData)=>{if(!active.has(code))return; if(!applicable.has(code))applicable.set(code,new Set());applicable.get(code)!.add(l.id);};
 const add=(code:string,l:LessonData,description:string,b?:LessonData)=>{if(!active.has(code))return;const key=code+':'+l.id+':'+(b?.id??'');if(seen.has(key))return;seen.add(key);findings.push({code,lessonId:l.id,relatedLessonId:b?.id,description,severity:active.get(code)!.severity});if(!affected.has(code))affected.set(code,new Set());affected.get(code)!.add(l.id);if(b)affected.get(code)!.add(b.id);};
 const days=new Map<string,LessonData[]>(),blocks=new Map<string,LessonData[]>();let max=180;try{const n=JSON.parse(active.get('MAX_3H_CONSECUTIVAS')?.parameters??'{}').maxDurationMinutes;if(Number.isInteger(n)&&n>0)max=n;}catch{}
 for(const l of lessons){mark('INVALID_INTERVAL',l);if(l.startTime>=l.endTime){add('INVALID_INTERVAL',l,'Fim não posterior ao início');continue;}
 const day=l.startTime.toISOString().slice(0,10);if(!days.has(day))days.set(day,[]);days.get(day)!.push(l);
 for(const code of ['SHIFT_OVERLAP','MAX_3H_CONSECUTIVAS'])mark(code,l);if(l.professorId)mark('PROFESSOR_OVERLAP',l);if(groups(l).length)mark('GROUP_OVERLAP',l);
 if(l.room)mark('ROOM_OVERLAP',l);if(!noRoom(l)){if(need(l)&&(!l.sourceRoom||l.room)){mark('MISSING_ROOM',l);if(!l.room)add('MISSING_ROOM',l,'Sem sala atribuída');}if(l.room){mark('ROOM_CAPACITY',l);mark('ROOM_OVERLAP',l);if(enrolled(l)>l.room.capacity)add('ROOM_CAPACITY',l,`${enrolled(l)} inscritos / ${l.room.capacity} lugares`);if(need(l)&&norm(need(l)??'')!=='lab ista'){mark('ROOM_TYPE',l);if(!compatible(l,l.room))add('ROOM_TYPE',l,`Requisito não confirmado no catálogo: ${need(l)}`);}}}
 for(const g of (groups(l).length?groups(l):['shift:'+l.shiftId])){const k=day+'|'+l.shift.courseId+'|'+g;if(!blocks.has(k))blocks.set(k,[]);blocks.get(k)!.push(l);}
 }
 for(const day of days.values()){day.sort((a,b)=>+a.startTime-+b.startTime);for(let i=0;i<day.length;i++){const a=day[i];for(let j=i+1;j<day.length&&day[j].startTime<a.endTime;j++){const b=day[j];if(!overlap(a,b))continue;if(a.roomId&&a.roomId===b.roomId)add('ROOM_OVERLAP',a,'Sala ocupada simultaneamente',b);if(a.professorId&&a.professorId===b.professorId)add('PROFESSOR_OVERLAP',a,'Docente em duas aulas simultâneas',b);if(a.shiftId===b.shiftId)add('SHIFT_OVERLAP',a,'Turno em duas aulas simultâneas',b);if(groups(a).some(g=>groups(b).includes(g)))add('GROUP_OVERLAP',a,'Turma em duas aulas simultâneas',b);}}}
 for(const block of blocks.values()){block.sort((a,b)=>+a.startTime-+b.startTime);let run:LessonData[]=[];let start=0,end=0;const flush=()=>{if((end-start)/60000>max)for(const l of run)add('MAX_3H_CONSECUTIVAS',l,`Bloco da UC de ${(end-start)/60000} min; limite ${max} min`);};for(const l of block){if(!run.length||+l.startTime>end){flush();run=[l];start=+l.startTime;end=+l.endTime;}else{run.push(l);end=Math.max(end,+l.endTime);}}flush();}
 const metrics=[...active.keys()].map(code=>{const evaluated=applicable.get(code)?.size??0;const violations=affected.get(code)?.size??0;return {code,evaluated,violations,unknownOrNotApplicable:lessons.length-evaluated,rate:evaluated?100*violations/evaluated:null};});
 return {findings,metrics,total:lessons.length};
}

/** Produz um plano por ocorrência, sem mutar o turno nem as aulas de origem. */
export function planSplit(lessons:LessonData[],shiftId:string,first:number,offsetDays:number){
  const target=lessons.filter(l=>l.shiftId===shiftId);
  if(!target.length||!Number.isInteger(first)||first<1||target.some(l=>first>=enrolled(l))||!Number.isInteger(offsetDays)||offsetDays<1||offsetDays>7)throw Error('Divisão ou deslocamento inválido');
  const offset=offsetDays*86400000;
  return target.map(l=>({lessonId:l.id,first,second:enrolled(l)-first,secondStart:new Date(+l.startTime+offset),secondEnd:new Date(+l.endTime+offset)}));
}

/** Deterministic bounded planning; preserve all occurrences, including unresolved ones. */
export function generatePlan(lessons:LessonData[],rooms:RoomData[],policy:Policy[],day:string,days:number,move:boolean){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isInteger(days)||days<1||days>7)throw Error('Intervalo inválido (1 a 7 dias)');
 const start=+new Date(day+'T00:00:00Z');if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==day)throw Error('Data inválida');
 const end=start+days*86400000;const target=lessons.filter(l=>+l.startTime>=start&&+l.startTime<end);if(!target.length)throw Error('Não existem aulas neste intervalo');
 const bucket=new Map<string,LessonData[]>();for(const l of lessons){const d=l.startTime.toISOString().slice(0,10);if(!bucket.has(d))bucket.set(d,[]);bucket.get(d)!.push(l);}
 const eligible=new Map(target.map(l=>[l.id,rooms.filter(r=>r.capacity>=enrolled(l)&&compatible(l,r)).sort((a,b)=>a.capacity-b.capacity||a.name.localeCompare(b.name))]));
 const sorted=[...target].sort((a,b)=>(eligible.get(a.id)!.length-eligible.get(b.id)!.length)||enrolled(b)-enrolled(a)||+a.startTime-+b.startTime||a.id.localeCompare(b.id));
 const checks=policy.filter(p=>['MAX_3H_CONSECUTIVAS','GROUP_OVERLAP','SHIFT_OVERLAP','PROFESSOR_OVERLAP'].includes(p.code));const durationPolicy=checks.filter(p=>p.code==='MAX_3H_CONSECUTIVAS');
 const changes=new Map<string,LessonData>();const unresolved:string[]=[];
 for(const l of sorted){const d=l.startTime.toISOString().slice(0,10);const daily=bucket.get(d)!;const others=daily.filter(x=>x.id!==l.id);const duration=+l.endTime-+l.startTime;const midnight=+new Date(d+'T00:00:00Z');let chosen:LessonData|undefined;
 const times=[+l.startTime];if(move&&duration>0)for(let t=midnight+8*3600000;t+duration<=midnight+22*3600000;t+=30*60000)if(t!==+l.startTime)times.push(t);
 const relevant=others.filter(x=>x.shiftId===l.shiftId||groups(x).some(g=>groups(l).includes(g))||(!!l.professorId&&x.professorId===l.professorId));
 if(duration>0&&(!noRoom(l)?eligible.get(l.id)!.length>0:true))for(const t of times){if(t+duration>midnight+86400000)continue;const candidate={...l,startTime:new Date(t),endTime:new Date(t+duration)};
 if(move&&relevant.some(x=>overlap(candidate,x)))continue;
 if(move&&durationPolicy.some(p=>p.isActive)&&evaluate([...relevant.filter(x=>x.shift.courseId===l.shift.courseId),candidate],durationPolicy).findings.some(f=>f.lessonId===l.id))continue;
 const busy=new Set(others.filter(x=>overlap(candidate,x)).map(x=>x.roomId));const room=noRoom(l)?null:eligible.get(l.id)!.find(r=>!busy.has(r.id));if(!noRoom(l)&&!room)continue;
 chosen={...candidate,room:room??null,roomId:room?.id??null,sourceRoom:null};break;}
 if(chosen){changes.set(l.id,chosen);daily[daily.findIndex(x=>x.id===l.id)]=chosen;}else unresolved.push(l.id);
 }
 return {changes,unresolved,total:target.length};
}
