const API_URL = 'https://script.google.com/macros/s/AKfycbxN_R6qZciLizddQiP3qv5LU4n1bPoAzwrc-uXQXZ0c0XTnnnNQs_wEfCVoGaFGvWe40Q/exec';
const DEVICE_ID_KEY='shulab_device_id', CONFIG_KEY='shulab_config', QUEUE_KEY='shulab_queue';
let config={menus:[],colors:[]}, selectedMenu=null, lang='ja';
const $=id=>document.getElementById(id);
const id=()=>crypto.randomUUID ? crypto.randomUUID() : 's'+Date.now()+Math.random().toString(16).slice(2);
const deviceId=()=>{let v=localStorage.getItem(DEVICE_ID_KEY);if(!v){v=id();localStorage.setItem(DEVICE_ID_KEY,v)}return v};
function t(ja,en){return lang==='ja'?(ja||en):(en||ja)}
function setNet(){ $('net').textContent=navigator.onLine?'ONLINE':'OFFLINE'; $('net').className=navigator.onLine?'online':'offline'; }
function toast(s){const el=$('toast');el.textContent=s;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2200)}
function cacheConfig(){try{localStorage.setItem(CONFIG_KEY,JSON.stringify(config))}catch(e){}}
function readQueue(){try{return JSON.parse(localStorage.getItem(QUEUE_KEY)||'[]')}catch(e){return []}}
function writeQueue(q){localStorage.setItem(QUEUE_KEY,JSON.stringify(q))}
async function apiGet(action,params={}) {
  return new Promise((resolve,reject)=>{
    const cb='cb_'+Math.random().toString(36).slice(2);
    const script=document.createElement('script');
    const timer=setTimeout(()=>{cleanup();reject(new Error('通信タイムアウト'))},12000);
    function cleanup(){clearTimeout(timer);delete window[cb];script.remove()}
    window[cb]=data=>{cleanup();resolve(data)};
    script.onerror=()=>{cleanup();reject(new Error('通信できません'))};
    const q=new URLSearchParams({action,callback:cb,...params});
    script.src=API_URL+'?'+q.toString();document.body.appendChild(script);
  });
}
async function apiPost(body){
  const r=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body)});
  return r.json();
}
async function loadConfig(){
  try{const d=await apiGet('config');if(d.ok){config=d;cacheConfig();renderMenus();await syncQueue();toast('メニューを更新しました')}}
  catch(e){toast('保存済みメニューで動作中')}
}
function renderMenus(){
  const grid=$('menuGrid');grid.innerHTML='';
  config.menus.filter(m=>m.active===true||String(m.active)==='true'||String(m.active)==='1').slice(0,15).forEach(m=>{
    const b=document.createElement('button');b.className='menu-card';
    const img=document.createElement('img');img.src=m.image_url||'balloon-placeholder.svg';img.alt=t(m.name_ja,m.name_en);img.loading='lazy';
    const name=document.createElement('strong');name.textContent=t(m.name_ja,m.name_en);
    b.append(img,name);b.onclick=()=>showColors(m);grid.append(b);
  });
  $('heading').textContent=lang==='ja'?'好きな風船を選んでね！':'Choose your favorite balloon!';
  $('subheading').textContent=lang==='ja'?'写真を押して色を選んでください':'Tap a picture, then choose a color';
  $('colorHeading').textContent=lang==='ja'?'何色にしますか？':'Which color would you like?';
  $('backText').textContent=lang==='ja'?'メニューに戻る':'Back to menu';
}
function showColors(m){
  selectedMenu=m;$('selectedTitle').textContent=t(m.name_ja,m.name_en);
  const grid=$('colorGrid');grid.innerHTML='';
  config.colors.filter(c=>c.active===true||String(c.active)==='true'||String(c.active)==='1').forEach(c=>{
    const b=document.createElement('button');b.className='color-card';
    const sw=document.createElement('span');sw.className='swatch';sw.style.background=c.hex||'#ccc';
    if((c.hex||'').toUpperCase()==='#FFFFFF')sw.style.border='1px solid #bbb';
    const name=document.createElement('strong');name.textContent=t(c.name_ja,c.name_en);
    b.append(sw,name);b.onclick=()=>chooseColor(m,c);grid.append(b);
  });
  $('menuView').hidden=true;$('colorView').hidden=false;
}
function chooseColor(m,c){
  const q=readQueue();q.push({selection_id:id(),timestamp:new Date().toISOString(),menu_id:m.id,menu_ja:m.name_ja,menu_en:m.name_en,color_id:c.id,color_ja:c.name_ja,color_en:c.name_en,device_id:deviceId(),staff_id:''});writeQueue(q);
  toast(lang==='ja'?'選択を記録しました':'Selection recorded');
  $('colorView').hidden=true;$('menuView').hidden=false;
  if(navigator.onLine)syncQueue();
}
async function syncQueue(){
  if(!navigator.onLine)return;
  let q=readQueue();if(!q.length)return;
  const remain=[];
  for(const item of q){try{const r=await apiPost({action:'recordSelection',...item});if(!r.ok)remain.push(item)}catch(e){remain.push(item)}}
  writeQueue(remain);
  if(remain.length===0)toast('選択データを同期しました');
}
$('lang').onclick=()=>{lang=lang==='ja'?'en':'ja';$('lang').textContent=lang==='ja'?'EN':'日本語';renderMenus();if(selectedMenu&&!$('colorView').hidden)showColors(selectedMenu)};
$('back').onclick=()=>{$('colorView').hidden=true;$('menuView').hidden=false;selectedMenu=null};
$('adminLink').onclick=()=>location.href='admin.html';
window.addEventListener('online',()=>{setNet();loadConfig()});window.addEventListener('offline',setNet);
(async()=>{setNet();try{const c=JSON.parse(localStorage.getItem(CONFIG_KEY)||'null');if(c){config=c;renderMenus()}}catch(e){}await loadConfig();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});})();
