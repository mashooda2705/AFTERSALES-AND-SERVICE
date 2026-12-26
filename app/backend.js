/* After-Sales app: Supabase sign-in and data layer.
   Gives the app the same db / user / assets / downloads interface it uses on claude.ai. */
(function(){
const C=window.AS_CONFIG||{};
if(!C.url||!C.key||!window.supabase){console.warn('Supabase not configured');return}
const sb=window.supabase.createClient(C.url,C.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
window.SB=sb;
let UID=null,PROF=null,LOGIN=false;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- sign-in screen ---------- */
const css=`#asGate{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:radial-gradient(circle at 15% 20%,#efe3f3 0,transparent 45%),radial-gradient(circle at 85% 80%,#e2f0f4 0,transparent 45%),#f6f1ea;font-family:Inter,system-ui,sans-serif;color:#2c2735}
#asGate .gc{width:min(420px,100%);background:linear-gradient(160deg,#fffdf9,#f4edf1);border:1px solid #e6dde6;border-radius:28px;padding:34px 30px;box-shadow:0 22px 50px rgba(80,60,100,.16),inset 0 1px 0 #fff}
#asGate .gb{display:flex;gap:12px;align-items:center;margin-bottom:22px}#asGate .gb b{display:block;font-size:19px}#asGate .gb span{font-size:13px;color:#6b6475}
#asGate h2{margin:0 0 16px;font-size:21px}
#asGate label{display:block;margin:0 0 12px;font-size:13px;font-weight:600;color:#4a4453}
#asGate input{display:block;width:100%;box-sizing:border-box;margin-top:6px;min-height:46px;border:1px solid #ddd2dd;border-radius:14px;padding:10px 14px;font:inherit;font-size:16px;background:#fffdf9;box-shadow:inset 0 2px 4px rgba(80,60,100,.06)}
#asGate input:focus{outline:2px solid #8f7ad8;outline-offset:1px}
#asGate button.p{width:100%;min-height:48px;border:0;border-radius:24px;background:linear-gradient(135deg,#8a72e0,#6a56c9);color:#fff;font:600 16px Inter,system-ui,sans-serif;box-shadow:0 10px 22px rgba(106,86,201,.3);cursor:pointer;margin-top:6px}
#asGate button.p:disabled{opacity:.6}
#asGate .lk{background:none;border:0;color:#5a49b8;font:600 13.5px Inter,system-ui,sans-serif;cursor:pointer;margin-top:14px;padding:4px}
#asGate .msg{min-height:20px;margin:10px 0 0;font-size:13.5px}#asGate .msg.e{color:#c0392b}#asGate .msg.o{color:#1f7a45}
#asGate .files{font-size:13px;color:#6b6475;margin:4px 0 10px}
.asUser{display:inline-flex;gap:8px;align-items:center;font-size:13px;color:#4a4453}
body.as-viewer :is(${['mrm-entry','claims-entry','claims-upload','jc-upload','approvals','settings'].map(k=>`#nav a[href="#${k}"]`)},#view .rowact,#view [data-jct],#view [data-ced]),
body.as-up :is(${['mrm-entry','jc-upload','approvals','settings'].map(k=>`#nav a[href="#${k}"]`)},#view .rowact,#view [data-jct],#view [data-ced]){display:none!important}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const BUS='<svg width="46" height="30" viewBox="0 0 46 30" aria-hidden="true"><rect x="1" y="3" width="44" height="20" rx="4" fill="#173f50"/><rect x="4" y="6" width="8" height="7" rx="1" fill="#fff"/><rect x="14" y="6" width="8" height="7" rx="1" fill="#fff"/><rect x="24" y="6" width="8" height="7" rx="1" fill="#fff"/><rect x="34" y="6" width="8" height="10" rx="1" fill="#dfeef4"/><circle cx="11" cy="24" r="4" fill="#2c2735"/><circle cx="35" cy="24" r="4" fill="#2c2735"/></svg>';
let gate=null;
function shell(inner){if(!gate){gate=document.createElement('div');gate.id='asGate';gate.setAttribute('role','dialog');gate.setAttribute('aria-modal','true');(document.body||document.documentElement).appendChild(gate)}
  gate.innerHTML=`<div class="gc"><div class="gb">${BUS}<div><b>Bus After-Sales</b><span>Bus Division · Yutong</span></div></div>${inner}</div>`;return gate}
const closeGate=()=>{if(gate){gate.remove();gate=null}};
/* Two shared logins. The passwords live only in Supabase (Authentication > Users); which account opens decides what the database allows. */
const EDIT='edit@mashooda2705.github.io',VIEW='view@mashooda2705.github.io',YUT='yutong@mashooda2705.github.io',WEI='weichai@mashooda2705.github.io';
const order=()=>{const A=[EDIT,VIEW,YUT,WEI],l=localStorage.getItem('asLast');return A.includes(l)?[l,...A.filter(x=>x!==l)]:A};
function loginForm(){return new Promise(res=>{const g=shell(`<h2>Sign in</h2><form id="gF" novalidate><label>Password<input type="password" id="gP" autocomplete="current-password" required></label><button class="p" id="gB">Open</button></form><p class="msg" id="gM" role="alert"></p>`);
  const M=g.querySelector('#gM'),B=g.querySelector('#gB'),P=g.querySelector('#gP');P.focus();
  g.querySelector('#gF').onsubmit=async e=>{e.preventDefault();const password=P.value;if(!password)return;B.disabled=true;M.className='msg';M.textContent='';let err;
    for(const email of order()){const {data,error}=await sb.auth.signInWithPassword({email,password});if(!error){localStorage.setItem('asLast',email);return res(data.session)}err=error;if(!/invalid/i.test(error.message))break}
    B.disabled=false;M.className='msg e';M.textContent=/invalid/i.test(err.message)?'Wrong password.':err.status===429?'Too many tries. Wait a few minutes.':'Could not connect. Try again.';P.select()}})}
const signOut=()=>sb.auth.signOut({scope:'local'}); // local: the account is shared, so other people stay signed in
function stop(title,text,withOut=true){const g=shell(`<h2>${esc(title)}</h2><p>${esc(text)}</p>${withOut?'<button class="p" id="gO">Sign out</button>':''}`);
  const o=g.querySelector('#gO');if(o)o.onclick=async()=>{await signOut();location.reload()};return new Promise(()=>{})}

/* ---------- first data load (head office) ---------- */
async function baseData(){const {data,error}=await sb.from('base_data').select('data').eq('id','main').maybeSingle();if(error)throw error;return data?data.data:null}
function loader(force){return new Promise(res=>{const g=shell(`<h2>${force?'Replace':'Load'} workbook data</h2><p class="files">Choose data.json and the statement PDFs from the initial-data folder.</p><label>Files<input type="file" id="gL" multiple accept=".json,.pdf"></label><button class="p" id="gB">Load</button>${force?'<button class="lk" id="gC">Cancel</button>':''}<p class="msg" id="gM"></p>`);
  const M=g.querySelector('#gM'),B=g.querySelector('#gB');if(force)g.querySelector('#gC').onclick=()=>res(null);
  B.onclick=async()=>{const fs=[...g.querySelector('#gL').files];const js=fs.find(f=>f.name.endsWith('.json'));if(!js){M.className='msg e';M.textContent='data.json is needed.';return}
    B.disabled=true;try{const d=JSON.parse(await js.text());if(!d.mrm||!d.claims)throw new Error('This is not the app data file.');
      let n=0;for(const f of fs.filter(f=>f.name.toLowerCase().endsWith('.pdf'))){M.className='msg';M.textContent='Uploading '+f.name;const {error}=await sb.storage.from('files').upload('invoices/'+(/^JS/i.test(f.name)?'yutong/':'weichai/')+f.name,f,{upsert:true,contentType:'application/pdf'});if(error)throw error;n++}
      const {error}=await sb.from('base_data').upsert({id:'main',data:d});if(error)throw error;M.className='msg o';M.textContent='Loaded: '+d.mrm.length+' MRM rows, '+d.claims.length+' claims, '+n+' statements.';setTimeout(()=>res(d),700)}
    catch(e){B.disabled=false;M.className='msg e';M.textContent=e.message}}})}

/* ---------- start-up ---------- */
const READY=(async()=>{
  if(document.readyState==='loading')await new Promise(r=>document.addEventListener('DOMContentLoaded',r,{once:true}));
  let p;
  /* the app is open until both passwords exist in Supabase (login.sql); from then on it asks for one */
  UID=localStorage.getItem('asUid')||('web-'+Math.random().toString(36).slice(2,10));localStorage.setItem('asUid',UID);
  const L=await sb.rpc('login_on');if(L.error&&L.error.code!=='PGRST202'&&L.status!==404)await stop('Could not connect','Check the internet and reload the page.',false);LOGIN=L.data===true;
  if(!LOGIN)p={id:UID,role:'admin',name:'',active:true};
  else{let {data:{session}}=await sb.auth.getSession();if(!session)session=await loginForm();
    const r=await sb.from('profiles').select('*').eq('id',session.user.id).maybeSingle();p=r.data;
    if(r.error)await stop('Could not connect','Check the internet and reload the page.',false);
    if(!p||!p.active)await stop('Sign in again','The password was changed.')}
  PROF=p;if(p.role==='uploader')UID=p.id;window.AS_MAKE=p.role==='uploader'?p.make:'';document.body.classList.toggle('as-viewer',p.role==='viewer');document.body.classList.toggle('as-up',p.role==='uploader');
  if(p.role==='uploader'&&!['Yutong','Weichai'].includes(p.make))await stop('Not ready yet','Head office has not finished setting up this password.');
  let d=await baseData();
  if(new URLSearchParams(location.search).has('load')&&p.role==='admin'){const nd=await loader(true);if(nd)d=nd}
  if(!d){if(p.role!=='admin')await stop('Not ready yet','Head office has not loaded the data yet.');d=await loader(false)}
  closeGate();if(LOGIN)addUserBar();live();return d})();
READY.catch(e=>{console.warn(e);stop('Could not connect','Check the internet and reload the page.',false)});
sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT')location.reload()});
function addUserBar(){const t=()=>document.querySelector('.tools')||document.querySelector('.row1');const add=()=>{const h=t();if(!h){setTimeout(add,200);return}
  const s=document.createElement('span');s.className='asUser';s.innerHTML=`<span>${PROF.role==='admin'?'Can edit':PROF.role==='uploader'?PROF.make+' claims':'View only'}</span><button class="btn sm" id="asOut">Sign out</button>`;h.appendChild(s);
  s.querySelector('#asOut').onclick=signOut};add();
  const off=()=>{if((PROF.role==='viewer'?/^#(mrm-entry|claims-entry|claims-upload|jc-upload|approvals|settings)$/:PROF.role==='uploader'?/^#(mrm-entry|jc-upload|approvals|settings)$/:/^$/).test(location.hash))location.hash='home'};addEventListener('hashchange',off);off()}

/* ---------- workbook figures come from the database ---------- */
const of=window.fetch.bind(window),json=d=>new Response(JSON.stringify(d),{status:200,headers:{'content-type':'application/json'}});
window.fetch=async(u,o)=>{if(u==='data.json'){const d=await READY;return json(d)}
  if(u==='jobcards.json'){await READY;const {data,error}=await sb.from('base_data').select('data').eq('id','jobcards').maybeSingle();if(error)console.warn(error);const cur=data&&data.data;if(cur&&cur.v>=2)return json(cur); // v 2 names the service advisor
    const r=await of(u,o),d=r.ok?await r.json().catch(()=>null):null;if(!d||(cur&&!(d.v>=2)))return cur?json(cur):r;if(PROF.role==='admin'&&!error)sb.from('base_data').upsert({id:'jobcards',data:d}).then(x=>x.error&&console.warn(x.error));return json(d)}
  return of(u,o)};

/* ---------- db (same calls the app makes on claude.ai) ---------- */
const CACHE={cfg:new Map(),ledger:new Map(),inbox:new Map(),audit:new Map()},LOADED={},L=new Set();let PROFS={};
const fire=()=>setTimeout(()=>L.forEach(f=>{try{f()}catch(e){console.warn(e)}}),0);
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
const split=p=>{const i=p.indexOf('/');return [p.slice(0,i),p.slice(i+1)]};
const perm=e=>Object.assign(new Error(e.message||'Not allowed'),{code:/row-level|permission|violat/i.test(e.message||'')?'invalid_argument':(e.code||'failed')});
async function loadCol(c){if(LOADED[c])return LOADED[c];LOADED[c]=(async()=>{let from=0;for(;;){const {data,error}=await sb.from('docs').select('id,data').eq('col',c).range(from,from+999);if(error)throw error;for(const r of data)CACHE[c].set(r.id,r.data);if(data.length<1000)break;from+=1000}})();return LOADED[c]}
async function loadProfs(){if(!LOGIN)return;const {data}=await sb.from('profiles').select('id,name,email,role,region');PROFS={};for(const p of data||[])PROFS[p.id]=p}
function live(){sb.channel('docs-live').on('postgres_changes',{event:'*',schema:'public',table:'docs'},pl=>{const r=pl.new&&pl.new.col?pl.new:pl.old;if(!r||!CACHE[r.col])return;
  if(pl.eventType==='DELETE')CACHE[r.col].delete(r.id);else CACHE[r.col].set(r.id,pl.new.data);fire()}).subscribe()}
const snap=(c,id)=>{const has=CACHE[c].has(id);let d=has?clone(CACHE[c].get(id)):undefined;
  if(c==='cfg'&&id==='main'){d=d||{};const u={...(d.users||{})};for(const p of Object.values(PROFS))u[p.id]={...(u[p.id]||{}),name:p.name||p.email,region:p.role==='region'?p.region:null};d.users=u;return {id,exists:true,data:()=>clone(d)}}
  return {id,exists:has,data:()=>clone(d)}};
function coll(c,ord,lim){return {
  orderBy(f,dir){return coll(c,{f,dir},lim)},limit(n){return coll(c,ord,n)},doc(id){return docRef(c+'/'+id)},
  async add(d){const id=Date.now().toString(36)+Math.random().toString(36).slice(2,7);await docRef(c+'/'+id).set(d);return docRef(c+'/'+id)},
  onSnapshot(cb,eb){const run=()=>{let docs=[...CACHE[c].keys()].map(id=>snap(c,id));
      if(ord)docs.sort((a,b)=>{const x=a.data()?.[ord.f]??'',y=b.data()?.[ord.f]??'';return (x<y?-1:x>y?1:0)*(ord.dir==='desc'?-1:1)});
      if(lim)docs=docs.slice(0,lim);cb({docs,size:docs.length,empty:!docs.length})};
    loadCol(c).then(()=>{L.add(run);run()}).catch(e=>eb&&eb(e));return ()=>L.delete(run)}}}
function docRef(path){const [c,id]=split(path);return {id,
  async set(d){const {error}=await sb.from('docs').upsert({col:c,id,data:d});if(error)throw perm(error);CACHE[c].set(id,clone(d));fire()},
  async get(){await loadCol(c);return snap(c,id)},
  async delete(){const {error}=await sb.from('docs').delete().eq('col',c).eq('id',id);if(error)throw perm(error);CACHE[c].delete(id);fire()},
  onSnapshot(cb,eb){const run=()=>cb(snap(c,id));Promise.all([loadCol(c),c==='cfg'?loadProfs():null]).then(()=>{L.add(run);run()}).catch(e=>eb&&eb(e));return ()=>L.delete(run)}}}
const db={doc:docRef,collection:c=>coll(c)};

const user={id:async()=>{await READY;return UID},canEdit:async()=>{await READY;return PROF.role==='admin'},
  profiles:async ids=>{if(!Object.keys(PROFS).length)await loadProfs();return Object.fromEntries(ids.map(i=>[i,PROFS[i]?{name:PROFS[i].name||PROFS[i].email}:null]))},
  search:async q=>{await loadProfs();q=String(q||'').toLowerCase();return Object.values(PROFS).filter(p=>(p.name||'').toLowerCase().includes(q)||(p.email||'').toLowerCase().includes(q)).map(p=>({id:p.id,name:p.name||p.email}))}};

const assets={async upload(file,o){const type=(o&&o.type)||file.type||'application/octet-stream';const path='uploads/'+Date.now().toString(36)+'-'+file.name.replace(/[^A-Za-z0-9._-]/g,'_');
  const {error}=await sb.storage.from('files').upload(path,file,{contentType:type});if(error)throw perm(error);return {id:path,contentType:type}}};
const downloads={async save({filename,data}){const b=data instanceof Blob?data:new Blob([data]);const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}};

window.claude={use:async k=>{await READY;if(k==='db')return db;if(k==='user')return user;if(k==='assets'){if(PROF.role!=='admin')throw Object.assign(new Error('not available'),{code:'unavailable'});return assets}if(k==='downloads')return downloads;throw Object.assign(new Error('not available'),{code:'unavailable'})}};

/* ---------- private files open through short-lived links ---------- */
const fpath=h=>h.startsWith('/_blob/')?decodeURIComponent(h.slice(7)):h.startsWith('invoices/')?h:null;
const signed=async p=>{const {data,error}=await sb.storage.from('files').createSignedUrl(p,600);if(error)throw error;return data.signedUrl};
document.addEventListener('click',async e=>{const a=e.target.closest('a[href]');if(!a)return;const p=fpath(a.getAttribute('href'));if(!p)return;e.preventDefault();
  const w=window.open('','_blank');try{const u=await signed(p);if(w)w.location=u;else location.href=u}catch(er){if(w)w.close();alert('The file could not be opened.')}},true);
new MutationObserver(()=>{document.querySelectorAll('img[src^="/_blob/"]:not([data-sg])').forEach(async im=>{im.dataset.sg=1;try{im.src=await signed(decodeURIComponent(im.getAttribute('src').slice(7)))}catch(e){}})}).observe(document.documentElement,{childList:true,subtree:true});
})();
