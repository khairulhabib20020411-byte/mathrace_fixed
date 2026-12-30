import {getStore} from '@netlify/blobs';
import {randomBytes,randomUUID} from 'node:crypto';
const store=()=>getStore({name:'mathrace-rooms-v1',consistency:'strong'});
const send=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const tok=()=>randomBytes(18).toString('hex');
const name=x=>String(x||'Pemain').trim().slice(0,20)||'Pemain';
const animal=x=>Number.isInteger(+x)?Math.max(0,Math.min(29,+x)):0;
function question(r){let m={easy:10,medium:25,hard:60}[r.level]||10,a=1+Math.floor(Math.random()*m),b=1+Math.floor(Math.random()*m),ops=r.mode==='multiply'?['*']:r.mode==='basic'?['+','-']:['+','-','*'],op=ops[Math.floor(Math.random()*ops.length)];return {text:`${a} ${op==='*'?'×':op} ${b} = ?`,answer:op==='*'?a*b:op==='+'?a+b:a-b};}
function view(r,p){if(r.phase==='race'&&Date.now()>=r.endsAt)r.phase='end';return {code:r.code,auth:p.auth,me:p.id,host:p.id===r.host,phase:r.phase,players:r.players.map(({auth,question,...rest})=>rest),remaining:r.phase==='race'?Math.max(0,Math.ceil((r.endsAt-Date.now())/1000)):0,question:r.phase==='race'?p.question?.text:'',winner:r.winner||null,mode:r.mode,level:r.level};}
export default async request=>{
 if(request.method!=='POST')return send({error:'POST diperlukan'},405);
 try{const b=await request.json(),s=store(),act=b.action;let r,p;
 if(act==='create'){
  let code=null;for(let i=0;i<12;i++){const c=randomBytes(3).toString('hex').toUpperCase();if(!await s.get(c,{type:'json'})){code=c;break;}}if(!code)return send({error:'Gagal membuat room'},503);
  p={id:randomUUID(),auth:tok(),name:name(b.name),animal:animal(b.animal),score:0,correct:0};r={code,host:p.id,phase:'lobby',players:[p],mode:'mix',level:'easy',endsAt:0,winner:null};await s.setJSON(code,r);return send(view(r,p));
 }
 const code=String(b.code||'').toUpperCase();if(!/^[A-F0-9]{6}$/.test(code))return send({error:'Kode room tidak valid'},400);
 r=await s.get(code,{type:'json'});if(!r)return send({error:'Room tidak ditemukan'},404);
 if(act==='join'){
  if(r.phase!=='lobby')return send({error:'Game sudah dimulai'},409);if(r.players.length>=30)return send({error:'Room penuh'},409);
  p={id:randomUUID(),auth:tok(),name:name(b.name),animal:animal(b.animal),score:0,correct:0};r.players.push(p);await s.setJSON(code,r);return send(view(r,p));
 }
 p=r.players.find(x=>x.auth===b.auth);if(!p)return send({error:'Sesi berakhir. Silakan gabung kembali.'},403);
 if(act==='state')return send(view(r,p));
 if(act==='leave'){
  r.players=r.players.filter(x=>x.id!==p.id);
  if(!r.players.length){await s.delete(code);return send({left:true});}
  if(r.host===p.id)r.host=r.players[0].id;
  if(r.phase==='race'&&r.players.length<2){r.phase='end';r.winner=r.players[0].id;}
  if(r.winner===p.id)r.winner=null;
  await s.setJSON(code,r);return send({left:true});
 }
 if(act==='rename'){
  if(r.phase!=='lobby')return send({error:'Hanya di lobby'},409);p.name=name(b.name);p.animal=animal(b.animal);
 }else if(act==='start'){
  if(r.host!==p.id||r.phase!=='lobby')return send({error:'Hanya host dapat memulai'},403);
  r.mode=['mix','basic','multiply'].includes(b.mode)?b.mode:'mix';r.level=['easy','medium','hard'].includes(b.level)?b.level:'easy';r.phase='race';r.endsAt=Date.now()+120000;r.winner=null;
  for(const x of r.players){x.score=0;x.correct=0;x.question=question(r);}
 }else if(act==='answer'){
  if(r.phase!=='race'||Date.now()>=r.endsAt){r.phase='end';await s.setJSON(code,r);return send({...view(r,p),correct:false,expected:null});}
  const expected=p.question.answer,correct=String(b.value).trim()!==''&&Number(b.value)===expected;
  if(correct){p.score+=10;p.correct++;p.question=question(r);if(p.correct>=10){r.phase='end';r.winner=p.id;}}
  else p.score=Math.max(0,p.score-2);
  await s.setJSON(code,r);return send({...view(r,p),correct,expected});
 }else if(act==='restart'){
  if(r.host!==p.id||r.phase!=='end')return send({error:'Hanya host dapat mengulang'},403);
  r.phase='lobby';r.endsAt=0;r.winner=null;for(const x of r.players){x.score=0;x.correct=0;delete x.question;}
 }else return send({error:'Aksi tidak dikenal'},400);
 await s.setJSON(code,r);return send(view(r,p));
 }catch(e){console.error(e);return send({error:'Kesalahan server. Periksa Netlify Function logs.'},500);}
};
