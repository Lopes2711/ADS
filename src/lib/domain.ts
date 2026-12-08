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
