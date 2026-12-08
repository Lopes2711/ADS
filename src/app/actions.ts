'use server';
import {prisma} from '@/lib/prisma';
import {change} from '@/lib/project';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
export async function changeAction(f:FormData){
  const schedule=String(f.get('schedule')??''), lesson=String(f.get('lesson')??'');
  let id:string;
  try { id=await change(schedule,lesson,String(f.get('kind')),String(f.get('value')),String(f.get('kind'))==='Desdobramento'?JSON.stringify({day:String(f.get('day')??''),time:String(f.get('time')??''),same:f.get('splitMode')==='same'}):String(f.get('extra')??'')); }
  catch (e) { console.error(e); const message=e instanceof Error&&!e.message.includes('Invalid `')&&e.message.length<180?e.message:'A alteração não pôde ser concluída. Consulte o terminal.'; redirect('/simulacoes?'+new URLSearchParams({schedule,lesson,error:message})); }
  redirect('/simulacoes?schedule='+id+'&impact=1');
}
export async function ruleAction(f:FormData){
  const id=String(f.get('id')); const rule=await prisma.rule.findUniqueOrThrow({where:{id}}); const severity=String(f.get('severity'));
  if(!['ERRO','AVISO'].includes(severity))throw Error('Gravidade inválida');
  let parameters=rule.parameters;
  if(rule.code==='MAX_3H_CONSECUTIVAS'){const n=Number(f.get('minutes'));if(!Number.isInteger(n)||n<1||n>1440)throw Error('Limite inválido');parameters=JSON.stringify({maxDurationMinutes:n});}
  await prisma.rule.update({where:{id},data:{isActive:f.get('active')==='on',severity,parameters}});
  revalidatePath('/regras');
}
export async function generateAction(f:FormData){
 const schedule=String(f.get('schedule')??'');let id:string;
 try{id=await change(schedule,'','Geração',String(f.get('year')??''),String(f.get('mode')),String(f.get('name')??''));}
 catch(e){console.error(e);redirect('/horarios?new=1&'+new URLSearchParams({schedule,error:e instanceof Error&&e.message.length<180?e.message:'Não foi possível gerar a proposta. Consulte o terminal.'}));}
 redirect('/horarios?schedule='+id+'&impact=1');
}
