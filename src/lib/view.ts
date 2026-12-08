import {prisma} from './prisma';
import {include,snapshot} from './project';
import {evaluate,type LessonData} from './domain';
import type {Prisma} from '@prisma/client';
export type Query={schedule?:string;q?:string;day?:string;page?:string;lesson?:string;error?:string};
export type Mode='home'|'horarios'|'regras'|'alocacao'|'mudancas'|'importar'|'gerar';
const cache=new Map<string,Promise<ReturnType<typeof evaluate>>>();
export async function audit(id:string,rules:Awaited<ReturnType<typeof prisma.rule.findMany>>){
 const key=id+JSON.stringify(rules);let result=cache.get(key);
 if(!result){result=snapshot(id).then(ls=>evaluate(ls,rules));cache.set(key,result);if(cache.size>6)cache.delete(cache.keys().next().value!);result.catch(()=>cache.delete(key));}return result;
}
export async function view(mode:Mode,query:Query){
 const schedules=await prisma.schedule.findMany({orderBy:{createdAt:'asc'}});const schedule=schedules.find(s=>s.id===query.schedule)??schedules[0];const sid=schedule?.id??'';
 const list=['horarios','alocacao','mudancas'].includes(mode);const where:Prisma.LessonWhereInput={scheduleId:sid};const q=query.q?.trim().slice(0,160);
 if(q)where.OR=[{shift:{name:{contains:q}}},{shift:{course:{name:{contains:q}}}},{room:{name:{contains:q}}},{groups:{contains:q}},{degreeSource:{contains:q}}];
 if(query.day&&/^\d{4}-\d{2}-\d{2}$/.test(query.day)){const d=new Date(query.day+'T00:00:00Z');if(Number.isFinite(+d))where.startTime={gte:d,lt:new Date(+d+86400000)};}
 const [count,total,rules,rooms,professors,selected,history,roomCount,profCount]=await Promise.all([
 list?prisma.lesson.count({where}):0,prisma.lesson.count({where:{scheduleId:sid}}),mode==='regras'||query.lesson?prisma.rule.findMany({orderBy:{code:'asc'}}):[],mode==='alocacao'&&query.lesson?prisma.room.findMany({include:{features:true}}):[],query.lesson&&(mode==='mudancas'||mode==='horarios')?prisma.professor.findMany({orderBy:{name:'asc'}}):[],query.lesson&&list?prisma.lesson.findFirst({where:{id:query.lesson,scheduleId:sid},include}):null,mode==='mudancas'?prisma.scheduleChange.findMany({where:{scheduleId:sid},orderBy:{createdAt:'desc'},take:1}):[],mode==='home'?prisma.room.count():0,mode==='home'?prisma.professor.count():0]);
 const page=Math.max(1,Math.min(Math.ceil(count/25)||1,Math.floor(Number(query.page)||1)));
 const lessons=list?await prisma.lesson.findMany({where,include,orderBy:[{startTime:'asc'},{id:'asc'}],skip:(page-1)*25,take:25}):[];
 let neighbors:LessonData[]=[];if(selected){const d=new Date(selected.startTime.toISOString().slice(0,10)+'T00:00:00Z');neighbors=await prisma.lesson.findMany({where:{scheduleId:sid,startTime:{lt:new Date(Math.max(+d+86400000,+selected.endTime))},endTime:{gt:d}},include});}
 const evaluation=mode==='regras'&&schedule?await audit(sid,rules):evaluate(neighbors,rules);
 const range=mode==='gerar'?await prisma.lesson.aggregate({where:{scheduleId:sid},_min:{startTime:true},_max:{startTime:true}}):null;
 return {schedule,schedules,sid,count,total,page,lessons,rules,rooms,professors,selected,history,roomCount,profCount,neighbors,evaluation,range};
}
