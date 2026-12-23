/* Ortak web/mobil ders notları kataloğu ve yalnızca web'de yönetim arayüzü. */
const BASE=new URL('./',import.meta.url),WORKER='https://eren-unlu-notlar.unlu-eren1972.workers.dev';
const MAX_FILE=8*1024*1024,MAX_BATCH=12*1024*1024;
const COLORS={blue:['col-yuksek','Mavi'],green:['col-yks','Yeşil'],purple:['col-lgs','Mor'],orange:['col-note-orange','Turuncu'],pink:['col-note-pink','Pembe'],teal:['col-note-teal','Turkuaz']};
const validPath=p=>typeof p==='string'&&!p.startsWith('/')&&!p.includes('\\')&&!p.split('/').some(x=>!x||x==='.'||x==='..')&&/\.pdf$/i.test(p);
export function pdfUrl(p){if(!validPath(p))throw Error('PDF yolu geçersiz.');return new URL(p.split('/').map(encodeURIComponent).join('/'),BASE).href}
export function checkCatalog(c){if(!c||c.schema!==1||!Array.isArray(c.categories)||!Array.isArray(c.pdfs)||!c.categories.every(x=>x&&typeof x.id==='string'&&typeof x.title==='string'&&typeof x.shortLabel==='string'&&Object.hasOwn(COLORS,x.color))||!c.pdfs.every(x=>x&&validPath(x.path)&&typeof x.title==='string'&&typeof x.categoryId==='string'))throw Error('Ders notu kataloğu okunamadı.');return c}
export async function getPublicCatalog(){const r=await fetch(new URL('notes-catalog.json',BASE),{cache:'no-store'});if(!r.ok)throw Error('Ders notu listesi yüklenemedi.');return checkCatalog(await r.json())}
const h=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
function button(txt,fn,cls='secondary-btn'){const b=h('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b}
const line=(...children)=>{const n=h('div','nm-line');n.append(...children);return n};
function caption(txt){return h('p','nm-hint',txt)}
function input(name,value,max,required=true){const x=h('input','input-field');x.name=name;x.value=value??'';x.maxLength=max;x.required=required;return x}
function label(txt,control){const l=h('label','nm-field');l.append(h('span','',txt),control);return l}
function select(name,items,value){const x=h('select','select-field');x.name=name;for(const [v,t] of items){const o=h('option','',t);o.value=v;x.append(o)}x.value=value;return x}
function openForm(title,fields,submitText='Kaydet') {return new Promise(resolve=>{const d=h('dialog','nm-dialog');const f=h('form','nm-form');const controls=line(button('Vazgeç',()=>d.close()),h('button','primary-btn',submitText));controls.lastElementChild.type='submit';f.append(h('h2','',title),...fields,controls);d.append(f);document.body.append(d);let result=null;f.addEventListener('submit',e=>{e.preventDefault();result=Object.fromEntries(new FormData(f));d.close()});d.addEventListener('close',()=>{d.remove();resolve(result)},{once:true});d.showModal()})}
function categoryForm(c={}){const desc=h('textarea','textarea-field');desc.name='description';desc.value=c.description??'';desc.maxLength=300;desc.rows=3;return openForm(c.id?'Sütunu düzenle':'Yeni sütun oluştur',[label('Sütun başlığı',input('title',c.title,120)),label('Açıklama',desc),label('Mobil sekme adı',input('shortLabel',c.shortLabel,50)),label('Üst etiket (isteğe bağlı)',input('badge',c.badge,65,false)),label('Renk',select('color',Object.entries(COLORS).map(([k,v])=>[k,v[1]]),c.color||'blue'))],c.id?'Kaydet':'Sütun oluştur')}
function fileForm(p,categories){return openForm('PDF bilgilerini düzenle',[label('Görünen başlık',input('title',p.title,200)),label('Sütun',select('categoryId',categories.filter(x=>!x.archived).map(x=>[x.id,x.title]),p.categoryId)),caption('Sütun değiştirildiğinde PDF bağlantısı aynı kalır.')]);}
async function readBase64(f){return new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(Error('Dosya okunamadı: '+f.name));r.onload=()=>resolve(String(r.result).split(',')[1]);r.readAsDataURL(f)})}
async function api(user,body){const token=await user.getIdToken();const r=await fetch(WORKER+'/manage',{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(data.error||'Not yönetimi sunucusuna ulaşılamadı ('+r.status+').');if(typeof data.revision!=='string')throw Error('Not yönetimi sunucusu geçersiz yanıt verdi.');checkCatalog(data.catalog);return data}
async function uploadBlob(user,f){const magic=new TextDecoder().decode(await f.slice(0,1024).arrayBuffer());if(!magic.includes('%PDF-'))throw Error('PDF biçimi geçersiz: '+f.name);const base64=await readBase64(f);const r=await fetch(WORKER+'/blob',{method:'POST',headers:{Authorization:'Bearer '+await user.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({content:base64,encoding:'base64'})});const data=await r.json().catch(()=>({}));if(!r.ok||!data.sha)throw Error(data.error||'PDF gönderilemedi: '+f.name);return {name:f.name,sha:data.sha,size:f.size}}
function menu(labelText,actions){const details=h('details','nm-menu');const s=h('summary','nm-menu-toggle',labelText);s.setAttribute('aria-label','Yönetim seçenekleri');const items=h('div','nm-menu-items');for(const [title,fn,danger,disabled] of actions){const b=button(title,()=>{details.open=false;void fn()},danger?'nm-danger':'nm-action');b.disabled=!!disabled;items.append(b)}details.append(s,items);return details}
function installNotesCarouselStyles(){
 if(document.getElementById('nm-carousel-style'))return;
 const style=h('style');style.id='nm-carousel-style';style.textContent=`
 #page-notes .nm-carousel-nav[hidden]{display:none!important}
 #page-notes .nm-carousel-nav{display:flex;align-items:center;justify-content:flex-end;gap:9px;margin:-2px 0 12px;min-height:38px}
 #page-notes .nm-carousel-nav .nm-carousel-count{color:var(--muted);font-size:12.5px;font-weight:650;padding-right:5px;font-variant-numeric:tabular-nums}
 #page-notes .nm-carousel-nav button{height:36px;width:38px;display:grid;place-items:center;border-radius:10px;font-size:20px;padding:0;background:var(--card);color:var(--text);border:1px solid var(--border);cursor:pointer;transition:background .15s,color .15s}
 #page-notes .nm-carousel-nav button:not(:disabled):hover{background:var(--mavi);color:#fff;border-color:var(--mavi)}
 #page-notes .nm-carousel-nav button:disabled{opacity:.35;cursor:default}
 /* Exactly the same width as the original three-column grid; extra cards form one horizontal row. */
 #page-notes .grid.nm-carousel{grid-template-columns:none;grid-template-rows:auto;grid-auto-flow:column;grid-auto-columns:minmax(0,calc((100% - 48px) / 3));width:100%;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:thin;scrollbar-color:#94a3b8 transparent;padding-bottom:12px;overscroll-behavior-x:contain}
 #page-notes .grid.nm-carousel>.column{min-width:0;scroll-snap-align:start;align-self:start}
 #page-notes .grid.nm-carousel::-webkit-scrollbar{height:7px}
 #page-notes .grid.nm-carousel::-webkit-scrollbar-thumb{background:#94a3b8;border-radius:10px}
 @media(max-width:1150px){#page-notes .grid.nm-carousel{grid-auto-columns:minmax(0,100%)}#page-notes .nm-carousel-nav{max-width:820px;margin-left:auto;margin-right:auto}}
 @media(prefers-reduced-motion:reduce){#page-notes .grid.nm-carousel{scroll-behavior:auto}}
 `;document.head.append(style);
}
export function mountWebNotes({root,getUser,isAdmin,fallback}){
 const grid=root.querySelector('.notes-stage > .grid');if(!grid)throw Error('Ders notu alanı bulunamadı.');
 installNotesCarouselStyles();
 const tools=h('section','nm-toolbar');tools.hidden=true;grid.before(tools);
 const railNav=h('div','nm-carousel-nav');railNav.hidden=true;railNav.setAttribute('role','group');railNav.setAttribute('aria-label','Ders notu sütunlarında gezin');
 const countLabel=h('span','nm-carousel-count');countLabel.setAttribute('aria-live','polite');
 const prev=button('‹',()=>slide(-1));prev.setAttribute('aria-label','Önceki sütunu göster');prev.title='Önceki sütun';
 const next=button('›',()=>slide(1));next.setAttribute('aria-label','Sonraki sütunu göster');next.title='Sonraki sütun';
 railNav.append(countLabel,prev,next);grid.before(railNav);
 let catalog=null,revision=null,busy=false,owner=null,epoch=0,loaded=false,needsSync=false,status='',statusKind='',revealLast=false;
 const capacity=()=>matchMedia('(max-width: 1150px)').matches?1:3;
 const columnsNow=()=>[...grid.children].filter(n=>n.classList.contains('column'));
 function step(){const a=columnsNow();return a.length?a[0].getBoundingClientRect().width+(parseFloat(getComputedStyle(grid).columnGap)||24):0}
 function updateNav(){const n=columnsNow().length,cap=capacity(),stride=step();const active=!!getUser()&&n>cap&&stride>0;railNav.hidden=!active;if(!active)return;
  const left=Math.max(0,grid.scrollLeft),limit=Math.max(0,grid.scrollWidth-grid.clientWidth);const first=limit-left<3?Math.max(0,n-cap):Math.min(Math.max(0,n-cap),Math.max(0,Math.round(left/stride)));countLabel.textContent=`${first+1}–${Math.min(n,first+cap)} / ${n}`;prev.disabled=left<3;next.disabled=limit-left<3;
 }
 function slide(dir){const stride=step();if(!stride)return;const goal=Math.max(0,Math.min(grid.scrollWidth-grid.clientWidth,(Math.round(grid.scrollLeft/stride)+dir)*stride));grid.scrollTo({left:goal,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
 function layoutRail(preserve=grid.scrollLeft){const n=columnsNow().length;const active=n>capacity();grid.classList.toggle('nm-carousel',active);if(active){grid.tabIndex=0;grid.setAttribute('aria-label','Yatay kaydırılabilir ders notu sütunları');if(revealLast&&grid.clientWidth>0){grid.scrollLeft=grid.scrollWidth-grid.clientWidth;revealLast=false;}else grid.scrollLeft=Math.max(0,Math.min(preserve,grid.scrollWidth-grid.clientWidth));}else{grid.removeAttribute('tabindex');grid.removeAttribute('aria-label');grid.scrollLeft=0;revealLast=false;}updateNav();}
 grid.addEventListener('scroll',updateNav,{passive:true});window.addEventListener('resize',()=>{if(root.classList.contains('active'))layoutRail()},{passive:true});

 const admin=()=>isAdmin(getUser()),ready=()=>admin()&&!!revision&&!busy;
 function setStatus(msg,kind=''){status=msg;statusKind=kind;const p=tools.querySelector('.nm-status');if(p){p.textContent=msg;p.dataset.kind=kind}}
 function toolbar(){tools.hidden=!admin();tools.replaceChildren();if(!admin())return;
  const title=h('div','');title.append(h('strong','','Ders Notları Yönetimi'),caption('Sütunları ve PDF’leri doğrudan buradan yönet.'));
  const add=button('＋ Yeni sütun oluştur',async()=>{if(!ready())return;const uid=getUser()?.uid;const data=await categoryForm();if(data&&uid===getUser()?.uid)await change({op:'create-category',...data})},'primary-btn');add.disabled=!ready();
  const refreshBtn=button('↻ Yenile',()=>refresh());refreshBtn.disabled=busy;
  const syncBtn=button('GitHub ile eşitle',()=>change({op:'sync'}));syncBtn.disabled=!ready();
  const actions=line(add,refreshBtn,syncBtn);const head=h('div','nm-toolbar-head');head.append(title,actions);
  tools.append(head);const p=h('p','nm-status',status);p.setAttribute('role','status');p.dataset.kind=statusKind;tools.append(p);
  if(needsSync&&revision)tools.append(caption('GitHub’da katalog dışı değişiklik bulundu. Öğrencilere yansıtmak için GitHub ile eşitle.'));
  if(catalog&&revision){const archived=catalog.categories.filter(c=>c.archived);if(archived.length){const d=h('details','nm-archived');d.append(h('summary','',`Kaldırılan sütunlar (${archived.length})`));for(const c of archived){const b=button('Geri getir',()=>change({op:'restore-category',id:c.id}));b.disabled=busy;d.append(line(h('span','',c.title),b))}tools.append(d)}}
 }
 function render(){const scroll=grid.scrollLeft;toolbar();if(!catalog){if(!loaded){loaded=true;fallback?.()}layoutRail(scroll);return}loaded=true;const columns=catalog.categories.filter(c=>!c.archived);grid.replaceChildren();if(!columns.length){grid.append(h('p','status','Henüz ders notu sütunu bulunmuyor.'));layoutRail(scroll);return}
  columns.forEach((c,ci)=>{const col=h('section','column '+COLORS[c.color][0]);col.dataset.folder=c.folder||'';const top=h('div','nm-column-head');if(c.badge)top.append(h('span','badge',c.badge));else top.append(h('span'));
   if(admin()&&revision){top.append(menu('⋯',[
    ['Sütunu düzenle',async()=>{if(!ready())return;const uid=getUser()?.uid;const v=await categoryForm(c);if(v&&uid===getUser()?.uid)await change({op:'edit-category',id:c.id,...v})}],
    ['Bir önceye taşı',()=>change({op:'order-category',id:c.id,direction:-1}),false,ci===0],['Bir sonraya taşı',()=>change({op:'order-category',id:c.id,direction:1}),false,ci===columns.length-1],
    ['Sütunu kaldır',()=>{if(ready()&&confirm('“'+c.title+'” sütunu yayından kaldırılacak. PDF dosyaları korunacak ve sütun daha sonra geri getirilebilecek. Onaylıyor musun?'))return change({op:'archive-category',id:c.id})},true]
   ]))}
   col.append(top,h('h2','',c.title),h('p','subtitle',c.description||''));
   if(admin()&&revision){const drop=h('div','nm-drop');const fi=h('input','nm-file');fi.type='file';fi.accept='.pdf,application/pdf';fi.multiple=true;fi.hidden=true;const choose=button('＋ PDF yükle',()=>{if(ready())fi.click()},'secondary-btn');choose.disabled=busy;fi.onchange=()=>{const files=[...fi.files];fi.value='';void upload(c,files)};drop.append(h('span','','PDF’leri sürükle bırak'),choose,fi);drop.addEventListener('dragover',e=>{e.preventDefault();if(ready())drop.classList.add('dragging')});drop.addEventListener('dragleave',()=>drop.classList.remove('dragging'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('dragging');if(ready())void upload(c,[...e.dataTransfer.files])});col.append(drop)}
   const search=h('input','search-box');search.type='search';search.placeholder='Ders notlarında ara...';search.setAttribute('aria-label',c.title+' içinde ara');const list=h('div','item-list');const files=catalog.pdfs.filter(p=>p.categoryId===c.id);
   function draw(){const q=search.value.toLocaleLowerCase('tr').trim();list.replaceChildren();files.forEach((p,i)=>{if(q&&!p.title.toLocaleLowerCase('tr').includes(q))return;const item=h('div','item nm-item');const left=h('div','item-left');const raw=p.title.match(/^(\d{1,3})\s*(.*)$/);const num=String(raw?raw[1]:i+1).padStart(2,'0');left.append(h('span','num',num),h('span','item-title',p.title));const actions=h('div','nm-pdf-actions');const a=h('a','pdf-btn','PDF Aç →');a.href=pdfUrl(p.path);a.target='_blank';a.rel='noopener';actions.append(a);
    if(admin()&&revision)actions.append(menu('⋯',[
     ['Başlık / sütun düzenle',async()=>{if(!ready())return;const uid=getUser()?.uid;const v=await fileForm(p,catalog.categories);if(v&&uid===getUser()?.uid)return change({op:'edit-pdf',path:p.path,...v})}],['Yukarı taşı',()=>change({op:'order-pdf',path:p.path,direction:-1}),false,i===0],['Aşağı taşı',()=>change({op:'order-pdf',path:p.path,direction:1}),false,i===files.length-1],['PDF sil',()=>{if(ready()&&confirm('“'+p.title+'” PDF dosyası yayından ve mevcut GitHub dalından kaldırılacak. Silmek istediğine emin misin?'))return change({op:'delete-pdf',path:p.path})},true]
    ]));item.append(left,actions);list.append(item)});if(!list.children.length)list.append(h('p','status',q?'Aramana uygun PDF bulunamadı.':'Bu sütunda henüz PDF bulunmuyor.'))}
   search.oninput=draw;draw();col.append(search,list);grid.append(col);
  });
  layoutRail(scroll);
 }
 async function refresh(){const nowUser=getUser();const uid=nowUser?.uid||null;const seq=++epoch;if(owner!==uid){owner=uid;revision=null;needsSync=false;status='';statusKind='';catalog=null;grid.querySelectorAll('.nm-drop,.nm-menu').forEach(n=>n.remove());}
  if(busy){toolbar();return}if(!admin()){revision=null;needsSync=false;toolbar()}
  try{const v=await getPublicCatalog();if(seq!==epoch||uid!==(getUser()?.uid||null))return;if(!revision){catalog=v;render()}}catch{if(seq!==epoch)return;if(!catalog){loaded=false;render()}}
  if(!admin()||!nowUser||seq!==epoch)return;
  setStatus('Yönetim bağlantısı kontrol ediliyor…');try{const data=await api(nowUser);if(seq!==epoch||!admin()||uid!==getUser()?.uid)return;catalog=data.catalog;revision=data.revision;needsSync=!!data.needsSync;status=needsSync?'GitHub’da eşitlenmemiş değişiklik var.':'Yönetim hazır.';statusKind='ok';render()}catch(e){if(seq!==epoch||uid!==getUser()?.uid)return;revision=null;status=e.message==='Failed to fetch'?'Not yönetimi bağlantısı henüz açılmadı veya erişilemiyor. Worker kurulumunu kontrol et.':String(e.message||e);statusKind='error';render()}
 }
 async function change(payload,prepare){if(!ready())return;const user=getUser(),rev=revision;busy=true;status='İşlem hazırlanıyor…';statusKind='';render();try{const data=prepare?await prepare(payload):payload;if(!admin()||getUser()?.uid!==user.uid)throw Error('Yönetici oturumu değişti.');setStatus('GitHub’a kaydediliyor…');const r=await api(user,{...data,revision:rev});if(admin()&&getUser()?.uid===user.uid){catalog=r.catalog;revision=r.revision;needsSync=false;if(payload.op==='create-category')revealLast=true;status=r.message+' Öğrenci ekranına yansıması GitHub yayını tamamlanınca gerçekleşir.';statusKind='ok'}}catch(e){if(admin()&&getUser()?.uid===user.uid){status=String(e.message||e)+' Gerekirse Yenile ile son durumu kontrol et.';statusKind='error'}}finally{busy=false;if(getUser()?.uid===user.uid&&admin())render();else void refresh()}}
 async function upload(c,files){if(!ready()||!files.length)return;const total=files.reduce((n,f)=>n+f.size,0);if(files.length>12||files.some(f=>!/\.pdf$/i.test(f.name)||!f.size||f.size>MAX_FILE)||total>MAX_BATCH){setStatus('Yalnızca PDF: dosya başına 8 MB, bir yüklemede 12 dosya ve toplam 12 MB sınırı var.','error');return}if(!confirm(files.length+' PDF, “'+c.title+'” sütununa yüklensin mi? ('+(total/1024/1024).toFixed(1)+' MB)'))return;const user=getUser();return change({op:'upload',id:c.id},async p=>{const encoded=[];for(let i=0;i<files.length;i++){setStatus(`${i+1}/${files.length} PDF GitHub’a aktarılıyor…`);if(!admin()||getUser()?.uid!==user.uid)throw Error('Yönetici oturumu değişti.');encoded.push(await uploadBlob(user,files[i]))}return{...p,files:encoded}})}
 function sessionChanged(){if(!admin()){revision=null;needsSync=false;tools.hidden=true;grid.querySelectorAll('.nm-drop,.nm-menu').forEach(n=>n.remove());}if(root.classList.contains('active')){layoutRail();void refresh()}}
 return{refresh,sessionChanged};
}
