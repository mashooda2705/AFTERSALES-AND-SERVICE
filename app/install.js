/* "Add to phone" button: shown only where the browser can install the app (Android Chrome, Edge, desktop Chrome) and it isn't installed yet.
   iPhone has no such button: Share > Add to Home Screen. */
(()=>{let ev=null,b=null;
const show=()=>{const t=document.querySelector('.tools');if(!t){setTimeout(show,500);return}if(b)return;b=document.createElement('button');b.className='btn sm';b.id='tIn';b.textContent=matchMedia('(max-width:900px)').matches?'Add to phone':'Install app';
  b.onclick=async()=>{if(!ev)return;ev.prompt();const r=await ev.userChoice;ev=null;b.remove();b=null};t.appendChild(b)};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ev=e;show()});
addEventListener('appinstalled',()=>{if(b){b.remove();b=null}});
})();
