import {getStore} from '@netlify/blobs';
export const store=()=>getStore({name:'autodm',consistency:'strong'});
const token=async()=>(await store().get('token'))||process.env.IG_TOKEN;
export async function ig(path,body){
  const r=await fetch('https://graph.instagram.com/v27.0'+path,{method:body?'POST':'GET',
    headers:{Authorization:'Bearer '+await token(),'Content-Type':'application/json'},
    body:body&&JSON.stringify(body)});
  const j=await r.json();
  if(!r.ok)throw new Error(j.error?.message||r.status);
  return j;
}
export async function refresh(){
  const r=await fetch('https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token='+await token());
  const j=await r.json();
  if(!j.access_token)throw new Error(j.error?.message||'Token refresh failed');
  await store().set('token',j.access_token);
}
