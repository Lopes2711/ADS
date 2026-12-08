import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
const p=new PrismaClient();
const d=JSON.parse(readFileSync(new URL('../data/prepared.json',import.meta.url),'utf8'));
const rules=[['MAX_3H_CONSECUTIVAS','Duração consecutiva da UC','ERRO'],['PROFESSOR_OVERLAP','Conflito de docentes','ERRO'],['SHIFT_OVERLAP','Conflito de turnos','ERRO'],['GROUP_OVERLAP','Conflito de turmas','ERRO'],['ROOM_OVERLAP','Conflito de salas','ERRO'],['ROOM_CAPACITY','Capacidade','ERRO'],['ROOM_TYPE','Características da sala','ERRO'],['MISSING_ROOM','Sala não atribuída','AVISO'],['INVALID_INTERVAL','Intervalo inválido','ERRO']];
try {
 if(await p.schedule.count()) throw Error('A base já contém horários. Use uma base nova ou faça cópia antes de limpar.');
 await p.$transaction(async t=>{
 await t.roomFeature.createMany({data:d.features});
 for(const {featureNames,...r} of d.rooms) await t.room.create({data:{...r,features:{connect:featureNames.map(name=>({name}))}}});
 await t.course.createMany({data:d.courses});await t.shift.createMany({data:d.shifts});
 const s=await t.schedule.create({data:{name:'Horário histórico 2022/2023',isMain:true}});
 for(let i=0;i<d.lessons.length;i+=100) await t.lesson.createMany({data:d.lessons.slice(i,i+100).map(l=>({...l,date:new Date(l.date),startTime:new Date(l.startTime),endTime:new Date(l.endTime),scheduleId:s.id}))});
 for(const [code,name,severity] of rules) await t.rule.upsert({where:{code},update:{},create:{code,name,description:name,severity,parameters:code==='MAX_3H_CONSECUTIVAS'?'{"maxDurationMinutes":180}':null}});
 },{timeout:180000});console.log('Importação concluída',d.lessons.length);
}finally{await p.$disconnect()}
