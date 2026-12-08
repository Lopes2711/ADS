'use server';
import {prisma} from '@/lib/prisma';
import {change} from '@/lib/project';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
export async function changeAction(f:FormData){
  const schedule=String(f.get('schedule')??''), lesson=String(f.get('lesson')??'');
  let id:string;
  try { id=await change(schedule,lesson,String(f.get('kind')),String(f.get('value')),String(f.get('extra')??'')); }
  catch (e) { console.error(e); const message=e instanceof Error&&!e.message.includes('Invalid `')&&e.message.length<180?e.message:'A alteração não pôde ser concluída. Consulte o terminal.'; redirect('/mudancas?'+new URLSearchParams({schedule,lesson,error:message})); }
  revalidatePath('/','layout'); redirect('/mudancas?schedule='+id);
}
export async function ruleAction(f:FormData){
  const id=String(f.get('id')); const rule=await prisma.rule.findUniqueOrThrow({where:{id}}); const severity=String(f.get('severity'));
  if(!['ERRO','AVISO'].includes(severity))throw Error('Gravidade inválida');
  let parameters=rule.parameters;
  if(rule.code==='MAX_3H_CONSECUTIVAS'){const n=Number(f.get('minutes'));if(!Number.isInteger(n)||n<1||n>1440)throw Error('Limite inválido');parameters=JSON.stringify({maxDurationMinutes:n});}
  await prisma.rule.update({where:{id},data:{isActive:f.get('active')==='on',severity,parameters}});
  revalidatePath('/','layout');
}
export async function professorAction(f:FormData){
  const name=String(f.get('name')??'').trim(),email=String(f.get('email')??'').trim();
  if(!name||!/^\S+@\S+\.\S+$/.test(email))redirect('/mudancas?error='+encodeURIComponent('Nome ou email inválido'));
  if(await prisma.professor.findUnique({where:{email}}))redirect('/mudancas?error='+encodeURIComponent('Este email já está registado'));
  await prisma.professor.create({data:{name,email}});revalidatePath('/mudancas');
}
export async function generateAction(f:FormData){
 const schedule=String(f.get('schedule')??'');let id:string;
 try{id=await change(schedule,'','Geração',String(f.get('day')??''),String(f.get('days'))+':'+String(f.get('mode')));}
 catch(e){console.error(e);redirect('/gerar?'+new URLSearchParams({schedule,error:e instanceof Error&&e.message.length<180?e.message:'Não foi possível gerar a proposta. Consulte o terminal.'}));}
 revalidatePath('/','layout');redirect('/mudancas?schedule='+id);
}
