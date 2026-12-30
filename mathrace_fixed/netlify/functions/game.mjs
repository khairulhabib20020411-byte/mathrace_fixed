import { getStore } from '@netlify/blobs';
import { randomBytes, randomUUID } from 'node:crypto';

const store = () => getStore({ name: 'mathrace-rooms-v1', consistency: 'strong' });
const json = (data, status=200) => new Response(JSON.stringify(data), {status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const token = () => randomBytes(18).toString('hex');
const codeGen = () => randomBytes(3).toString('hex').toUpperCase();
const safeName = v => String(v || 'Pemain').trim().slice(0,20) || 'Pemain';
const animal = v => Math.max(0, Math.min(29, Number.isInteger(Number(v)) ? Number(v) : 0));
const levels = {easy:10,medium:25,hard:60};
function question(room){const max=levels[room.level]||10;const a=1+Math.floor(Math.random()*max),b=1+Math.floor(Math.random()*max);const ops=room.mode==='multiply'?['*']:room.mode==='basic'?['+','-']:['+','-','*'];const op=ops[Math.floor(Math.random()*ops.length)];return {text:`${a} ${op==='*'?'×':op} ${b} = ?`,answer:op==='*'?a*b:op==='+'?a+b:a-b};}
function view(r,p){const now=Date.now();if(r.phase==='race'&&now>=r.endsAt)r.phase='end';return {code:r.code,auth:p.auth,me:p.id,host:p.id===r.host,phase:r.phase,players:r.players.map(({auth,...x})=>x),remaining:r.phase==='race'?Math.max(0,Math.ceil((r.endsAt-now)/1000)):0,question:r.phase==='race'?p.question?.text:'',winner:r.winner||null,mode:r.mode,level:r.level};}
async function save(s,r){await s.setJSON(r.code,r);}
export default async (request) => {
 if(request.method!=='POST')return json({error:'Gunakan POST.'},405);
 try {
  const body=await request.json();const act=String(body.action||'');const s=store();let r,p;
  if(act==='create'){
   let code;for(let i=0;i<12;i++){code=codeGen();if(!await s.get(code,{type:'json'}))break;code=null;}if(!code)throw Error('Gagal membuat kode, coba lagi.');
   p={id:randomUUID(),auth:token(),name:safeName(body.name),animal:animal(body.animal),score:0,correct:0};
   r={code,host:p.id,phase:'lobby',players:[p],mode:'mix',level:'easy',winner:null,endsAt:0};await save(s,r);return json(view(r,p));
  }
  const code=String(body.code||'').toUpperCase();if(!/^[A-F0-9]{6}$/.test(code))return json({error:'Kode room harus 6 karakter.'},400);
  r=await s.get(code,{type:'json'});if(!r)return json({error:'Room tidak ditemukan. Periksa kodenya.'},404);
  if(act==='join'){
   if(r.phase!=='lobby')return json({error:'Balapan sudah dimulai.'},409);
   if(r.players.length>=30)return json({error:'Room penuh.'},409);
   p={id:randomUUID(),auth:token(),name:safeName(body.name),animal:animal(body.animal),score:0,correct:0};r.players.push(p);await save(s,r);return json(view(r,p));
  }
  p=r.players.find(x=>x.auth===body.auth);if(!p)return json({error:'Sesi tidak dikenali. Gabung ulang menggunakan kode room.'},403);
  if(act==='state')return json(view(r,p));
  if(act==='rename'){
   if(r.phase!=='lobby')return json({error:'Nama hanya bisa diubah di lobby.'},409);
   p.name=safeName(body.name);p.animal=animal(body.animal);
  }else if(act==='start'){
   if(p.id!==r.host||r.phase!=='lobby')return json({error:'Hanya host dapat memulai.'},403);
   r.mode=['mix','basic','multiply'].includes(body.mode)?body.mode:'mix';r.level=Object.hasOwn(levels,body.level)?body.level:'easy';r.phase='race';r.winner=null;r.endsAt=Date.now()+120000;
   for(const x of r.players){x.score=0;x.correct=0;x.question=question(r);}
  }else if(act==='answer'){
   if(r.phase!=='race'||Date.now()>=r.endsAt){r.phase='end';await save(s,r);return json({...view(r,p),correct:false,expected:null});}
   const expected=p.question.answer;const correct=String(body.value).trim()!==''&&Number(body.value)===expected;
   if(correct){p.score+=10;p.correct++;p.question=question(r);if(p.correct>=10){r.phase='end';r.winner=p.id;}}
   else p.score=Math.max(0,p.score-2);
   await save(s,r);return json({...view(r,p),correct,expected});
  }else if(act==='restart'){
   if(p.id!==r.host||r.phase!=='end')return json({error:'Hanya host dapat mengulang setelah selesai.'},403);
   r.phase='lobby';r.winner=null;r.endsAt=0;for(const x of r.players){x.score=0;x.correct=0;delete x.question;}
  }else return json({error:'Aksi tidak dikenal.'},400);
  await save(s,r);return json(view(r,p));
 }catch(e){console.error(e);return json({error:'Server gagal memproses permintaan. Periksa log Netlify Functions.'},500);}
};
