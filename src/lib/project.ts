import {prisma} from './prisma';
import {evaluate,suggestions,splitOccurrence,moveOccurrence,generateFullSchedule,partitionGroups,yearFromName,academicYearOf,type LessonData} from './domain';
import {randomUUID} from 'node:crypto';
import type {Prisma} from '@prisma/client';
export const include={shift:{include:{course:true}},room:{include:{features:true}}} as const;
// Avoid hydrating thousands of repeated relation objects through Prisma includes.
export async function snapshot(id:string,t:Prisma.TransactionClient=prisma){
 const lessons=await t.lesson.findMany({where:{scheduleId:id}});
 const [shifts,rooms]=await Promise.all([t.shift.findMany({where:{lessons:{some:{scheduleId:id}}},include:{course:true}}),t.room.findMany({where:{lessons:{some:{scheduleId:id}}},include:{features:true}})]);
 const sm=new Map(shifts.map(x=>[x.id,x])),rm=new Map(rooms.map(x=>[x.id,x]));
 return lessons.map(l=>({...l,shift:sm.get(l.shiftId)!,room:l.roomId?rm.get(l.roomId)??null:null}));
}
export async function change(scheduleId:string,lessonId:string,kind:string,value:string,extra:string,name?:string){
 return prisma.$transaction(async t=>{const base=await t.schedule.findUniqueOrThrow({where:{id:scheduleId}});const original=await snapshot(scheduleId,t);const chosen=kind==='Geração'?original[0]:original.find(l=>l.id===lessonId);if(!chosen)throw Error('Aula não pertence ao cenário');const rules=await t.rule.findMany();const before=evaluate(original,rules);const sourceYear=yearFromName(base.name)??academicYearOf(original.reduce((a,b)=>a.startTime<b.startTime?a:b).startTime);if(kind==='Geração'&&!name?.trim())throw Error('Indique um nome para o horário');const scenario=await t.schedule.create({data:{name:kind==='Geração'?`${name?.trim().slice(0,100)||'Horário'} · ${Number(value)}/${Number(value)+1}`:`${base.name.slice(0,80)} · ${kind} · ${new Date().toISOString().slice(0,19)} · ${sourceYear}/${sourceYear+1}`,parentId:base.id}});
 const copies:Prisma.LessonCreateManyInput[]=original.map(l=>({id:randomUUID(),sourceKey:l.sourceKey??l.id,scheduleId:scenario.id,date:l.date,startTime:l.startTime,endTime:l.endTime,shiftId:l.shiftId,roomId:l.roomId,enrolled:l.enrolled,requirement:l.requirement,groups:l.groups,sourceRoom:l.sourceRoom,degreeSource:l.degreeSource}));
 const index=original.findIndex(l=>l.id===lessonId);const copy=copies[index];let generation:{total:number;unresolved:number;changed:number;unresolvedKeys:string[]}|undefined;
 if(kind==='Geração'){if(!['time','rooms'].includes(extra))throw Error('Modo inválido');const rooms=await t.room.findMany({include:{features:true}});const plan=generateFullSchedule(original,rooms,rules,Number(value),extra==='time',sourceYear);const unresolved=new Set(plan.unresolved);generation={total:plan.total,unresolved:unresolved.size,changed:plan.changes.size,unresolvedKeys:original.filter(l=>unresolved.has(l.id)).map(l=>l.sourceKey??l.id)};plan.lessons.forEach((a,i)=>Object.assign(copies[i],{startTime:a.startTime,endTime:a.endTime,date:new Date(a.startTime.toISOString().slice(0,10)+'T00:00:00Z'),roomId:a.roomId,sourceRoom:a.sourceRoom}));}
 else if(kind==='Sala'){const rooms=await t.room.findMany({include:{features:true}});if(!suggestions(chosen,rooms,original).some(r=>r.id===value))throw Error('Sala não elegível');copy.roomId=value;copy.sourceRoom=null;}
 else if(kind==='Inscritos'){const n=Number(value);if(!Number.isInteger(n)||n<0||n>10000)throw Error('Número de inscritos inválido');copy.enrolled=n;}
 else if(kind==='Horário'){const target=moveOccurrence(chosen,value,extra);Object.assign(copy,target,{date:new Date(value+'T00:00:00Z')});}
 else if(kind==='Desdobramento'){const options=JSON.parse(extra) as {day:string;time:string;same:boolean};const plan=splitOccurrence(chosen,Number(value),options.day,options.time,options.same===true);const token=randomUUID();const [a,b]=await Promise.all(['A','B'].map(s=>t.shift.create({data:{name:chosen.shift.name+'-'+s,courseId:chosen.shift.courseId,parentShiftId:chosen.shiftId,enrolledStudents:s==='A'?plan.first:plan.second,roomTypeReq:chosen.shift.roomTypeReq,type:chosen.shift.type}})));copy.shiftId=a.id;copy.enrolled=plan.first;copy.groups=partitionGroups(chosen.groups,token,'a');const second:Prisma.LessonCreateManyInput={...copy,id:randomUUID(),sourceKey:randomUUID(),shiftId:b.id,enrolled:plan.second,groups:partitionGroups(chosen.groups,token,'b'),date:new Date(plan.startTime.toISOString().slice(0,10)+'T00:00:00Z'),startTime:plan.startTime,endTime:plan.endTime,roomId:null,sourceRoom:null};const catalog=await t.room.findMany({include:{features:true}});const firstLesson={...chosen,enrolled:plan.first,groups:copy.groups??null,shiftId:a.id,shift:{...chosen.shift,parentShiftId:chosen.shiftId}};const secondLesson={...chosen,id:second.id!,shiftId:b.id,shift:{...chosen.shift,parentShiftId:chosen.shiftId},enrolled:plan.second,groups:second.groups??null,startTime:plan.startTime,endTime:plan.endTime,roomId:null,room:null,sourceRoom:null};const room=suggestions(secondLesson,catalog,[...original.filter(l=>l.id!==chosen.id),firstLesson])[0];second.roomId=room?.id??null;copies.push(second);}
 else throw Error('Operação desconhecida');
 if(kind==='Geração'){
  for(let i=0;i<copies.length;i+=500)await t.lesson.createMany({data:copies.slice(i,i+500)});
 }else{
  // Copy unchanged rows entirely inside SQLite. No per-row JS/ORM insertion for ad-hoc changes.
  // Stable sourceKey is used in the audit; new row IDs are deliberately distinct per version.
  await t.$executeRaw`INSERT INTO "Lesson" ("id","date","startTime","endTime","scheduleId","shiftId","roomId","sourceKey","sourceRoom","enrolled","requirement","groups","degreeSource") SELECT lower(hex(randomblob(16))),"date","startTime","endTime",${scenario.id},"shiftId","roomId",COALESCE("sourceKey","id"),"sourceRoom","enrolled","requirement","groups","degreeSource" FROM "Lesson" WHERE "scheduleId"=${base.id} AND "id"<>${chosen.id}`;
  await t.lesson.createMany({data:[copy,...copies.slice(original.length)]});
 }
 const shifts=await t.shift.findMany({where:{lessons:{some:{scheduleId:scenario.id}}},include:{course:true}});const rooms=await t.room.findMany({include:{features:true}});const shiftMap=new Map(shifts.map(x=>[x.id,x]));const roomMap=new Map(rooms.map(x=>[x.id,x]));const newer:LessonData[]=copies.map(c=>({...c,id:c.id!,startTime:new Date(c.startTime instanceof Date?+c.startTime:c.startTime),endTime:new Date(c.endTime instanceof Date?+c.endTime:c.endTime),roomId:c.roomId??null,shift:shiftMap.get(c.shiftId)!,room:c.roomId?roomMap.get(c.roomId)??null:null}));const after=evaluate(newer,rules);
 const summary=(r:ReturnType<typeof evaluate>,ls:LessonData[])=>{const keys=new Map(ls.map(l=>[l.id,l.sourceKey??l.id]));return {...r,findings:r.findings.map(f=>({...f,lessonId:keys.get(f.lessonId)??f.lessonId,relatedLessonId:f.relatedLessonId?keys.get(f.relatedLessonId):undefined}))};};
 const prev=summary(before,original),next=summary(after,newer);
 const key=(f:typeof prev.findings[number])=>[f.code,...[f.lessonId,f.relatedLessonId??''].sort()].join('|');
 const oldKeys=new Set(prev.findings.map(key)),newKeys=new Set(next.findings.map(key));
 // Keep metrics plus the specific incidences resolved/introduced; full audit is available on either version.
 const resolved=prev.findings.filter(f=>!newKeys.has(key(f))),introduced=next.findings.filter(f=>!oldKeys.has(key(f)));
 await t.scheduleChange.create({data:{scheduleId:scenario.id,kind,detail:JSON.stringify({lesson:chosen.sourceKey??chosen.id,value,extra,generation,findingsMode:'delta'}),beforeJson:JSON.stringify({...prev,findings:resolved}),afterJson:JSON.stringify({...next,findings:introduced}),policyJson:JSON.stringify(rules)}});return scenario.id;
 },{timeout:180000});
}
