import crypto from 'node:crypto';
import {store,ig} from '../lib/ig.mjs';
import page from '../lib/page.mjs';

const hash=s=>crypto.createHash('sha256').update(String(s)).digest();
const same=(a,b)=>crypto.timingSafeEqual(hash(a),hash(b));
const rules=async()=>(await store().get('rules',{type:'json'}))||[];

const match=(list,text,type,mediaId)=>list.find(r=>r.active&&r.type===type&&
  (!r.mediaId||r.mediaId===mediaId)&&
  (!r.keywords.length||r.keywords.some(k=>(' '+text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ')+' ').includes(' '+k+' '))));

async function deliver(key,r,job){
  const s=store();
  const {modified}=await s.setJSON('seen/'+key,Date.now(),{onlyIfNew:true});
  if(!modified)return;
  let status='sent';
  try{
    const text=r.message+(r.link?'\n'+r.link:'');
    await ig('/me/messages',{recipient:job.commentId?{comment_id:job.commentId}:{id:job.userId},message:{text}});
    if(job.commentId&&r.publicReply)
      await ig('/'+job.commentId+'/replies',{message:r.publicReply}).catch(e=>status='sent, public reply failed: '+e.message);
  }catch(e){status='failed: '+e.message}
  await s.setJSON('log/'+(1e13-Date.now())+'-'+crypto.randomUUID(),{at:Date.now(),user:job.user,rule:r.name,status});
}

async function handle(body){
  const me=await ig('/me?fields=user_id,username'),list=await rules();
  for(const entry of body.entry||[]){
    for(const c of entry.changes||[]){
      const v=c.value;
      if(c.field!=='comments'||!v.from||v.from.id===me.user_id||v.from.username===me.username)continue;
      const r=match(list,v.text||'','comment',v.media?.id);
      if(r)await deliver(r.id+':'+v.media?.id+':'+v.from.id,r,{user:v.from.username,commentId:v.id});
    }
    for(const m of entry.messaging||[]){
      const msg=m.message;
      if(!msg||msg.is_echo||!msg.text||m.sender.id===me.user_id)continue;
      const r=match(list,msg.text,msg.reply_to?.story?'story':'dm');
      if(r)await deliver(msg.mid,r,{user:m.sender.id,userId:m.sender.id});
    }
  }
}

export default async(req,context)=>{
  const url=new URL(req.url),{APP_SECRET,VERIFY_TOKEN,ADMIN_PASSWORD}=process.env;
  if(!APP_SECRET||!VERIFY_TOKEN||!ADMIN_PASSWORD)return new Response('Set environment variables',{status:500});
  if(url.pathname==='/webhook'){
    if(req.method==='GET')return url.searchParams.get('hub.verify_token')===VERIFY_TOKEN
      ?new Response(url.searchParams.get('hub.challenge')):new Response('',{status:403});
    const raw=Buffer.from(await req.arrayBuffer());
    const sig='sha256='+crypto.createHmac('sha256',APP_SECRET).update(raw).digest('hex');
    if(!same(sig,req.headers.get('x-hub-signature-256')))return new Response('',{status:401});
    context.waitUntil(handle(JSON.parse(raw)).catch(console.error));
    return new Response('ok');
  }
  const pass=Buffer.from((req.headers.get('authorization')||'').slice(6),'base64').toString().split(':').slice(1).join(':');
  if(!same(pass,ADMIN_PASSWORD))return new Response('Login required',{status:401,headers:{'WWW-Authenticate':'Basic realm="autodm"'}});
  if(url.pathname==='/'){
    await ig('/me/subscribed_apps?subscribed_fields=comments,messages',{}).catch(console.error);
    return new Response(page,{headers:{'Content-Type':'text/html; charset=utf-8'}});
  }
  if(url.pathname==='/api/state'){
    const s=store(),{blobs}=await s.list({prefix:'log/'});
    const keys=blobs.map(b=>b.key).sort().slice(0,30);
    const log=await Promise.all(keys.map(k=>s.get(k,{type:'json'})));
    const me=await ig('/me?fields=username');
    return Response.json({username:me.username,rules:await rules(),log,queued:0});
  }
  if(url.pathname==='/api/media')return Response.json(await ig('/me/media?fields=id,caption&limit=30'));
  if(url.pathname==='/api/rules'&&req.method==='POST'){
    if(!(req.headers.get('content-type')||'').startsWith('application/json'))return new Response('',{status:415});
    const b=await req.json();let list=await rules();
    if(b.delete)list=list.filter(r=>r.id!==b.delete);
    else if(b.toggle){const r=list.find(r=>r.id===b.toggle);if(r)r.active=!r.active}
    else{
      if(!b.name||!b.message)return new Response('',{status:400});
      list.push({id:crypto.randomUUID(),active:true,name:b.name,type:b.type,mediaId:b.type==='comment'?b.mediaId:'',
        keywords:String(b.keywords||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean),
        message:b.message,link:b.link,publicReply:b.publicReply});
    }
    await store().setJSON('rules',list);
    return Response.json({});
  }
  return new Response('Not found',{status:404});
};
export const config={path:['/','/webhook','/api/*']};
