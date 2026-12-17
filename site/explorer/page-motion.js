/* Shared Explorer loading and navigation motion. Ordinary document navigation stays intact. */
(function(root){
 'use strict';
 const doc=root.document,html=doc.documentElement,KEY='awzf-page-motion',ARRIVAL=KEY+'-arrival',holds=new Map();
 const titles={index:'Explorer',grid:'Grid',loci:'Loci index',print:'Studio',passport:'Passports',music:'Music',radio:'Radio',chart:'Chart',talk:'Talk',agent:'Agent',settings:'Settings',about:'About AWZF',body:'Body',designer:'Designer'};
 function reduced(){try{const p=root.localStorage.getItem('awzf-motion');return p==='off'||p!=='on'&&root.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return !!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;}}
 function destination(href,current,options={}){try{const to=new URL(href,current),from=new URL(current),folder=from.pathname.slice(0,from.pathname.lastIndexOf('/')+1);return !options.modified&&!options.download&&(!options.target||options.target==='_self')&&['http:','https:','file:'].includes(to.protocol)&&to.protocol===from.protocol&&to.origin===from.origin&&((to.pathname.startsWith(folder)&&!/\//.test(to.pathname.slice(folder.length)))||(options.entrance&&to.pathname===new URL('explorer/index.html',new URL('.',from)).pathname))&&/\.html$/i.test(to.pathname)&&!(to.pathname===from.pathname&&to.search===from.search)?to:null;}catch(e){return null;}}
 let seen=false,incoming=null;try{seen=root.sessionStorage.getItem(KEY)==='seen';incoming=JSON.parse(root.sessionStorage.getItem(ARRIVAL)||'null');root.sessionStorage.removeItem(ARRIVAL);}catch(e){}
 if(incoming&&(Date.now()-incoming.at>15000||incoming.to!==root.location.href))incoming=null;
 const first=!seen&&!incoming;
 const entranceArrival=incoming?.effect==='ascii-dissolve';
 if(entranceArrival){html.classList.add('awzf-entrance-arrival');if(incoming.previewMotion)html.classList.add('awzf-entrance-preview');}
 let entranceTransition=null,entranceBusy=false,departureSerial=0,dust=null;
 function position(){const bar=doc.querySelector('.bar'),bottom=Math.max(0,Math.min(root.innerHeight,bar?.getBoundingClientRect().bottom||0));html.style.setProperty('--awzf-header-bottom',bottom+'px');if(bar&&!headerObserver){headerObserver=new ResizeObserver(position);headerObserver.observe(bar);}}
 let domReady=false,loaded=false,done=false,panel=null,scan=null,headerObserver=null,exitTimer=0,navigationTimer=0;
 const native=!!root.PageSwapEvent&&!!root.CSS?.supports('view-transition-name','awzf-header')&&root.location.protocol!=='file:';
 html.classList.toggle('awzf-native-motion',native);html.classList.toggle('awzf-motion-reduced',reduced());
 if(incoming&&!native)html.classList.add('awzf-arriving');
 function label(){return titles[root.location.pathname.split('/').pop().replace(/\.html$/i,'')]||'Explorer';}
 function mount(){if(panel||!doc.body)return;
  panel=doc.createElement('div');panel.id='awzf-loader';panel.className='awzf-loader'+(first?'':' compact');panel.setAttribute('role','status');panel.setAttribute('aria-live','polite');
  panel.innerHTML='<div class="awzf-registration"><span class="awzf-load-kicker">AWZF / GENOME SYSTEM</span><div class="awzf-load-title"></div><div class="awzf-load-strip" aria-hidden="true"></div><div class="awzf-load-track" aria-hidden="true"><i></i></div><div class="awzf-load-bottom"><span class="awzf-load-phase"></span><span>128 LOCI / 64 BASES</span></div></div>';
  panel.querySelector('.awzf-load-title').textContent='Opening '+label();
  for(let t=0;t<16;t++){const group=doc.createElement('span');for(let j=0;j<4;j++){const ink=doc.createElement('i');ink.dataset.base='pending';group.appendChild(ink);}panel.querySelector('.awzf-load-strip').appendChild(group);}
  scan=doc.createElement('div');scan.className='awzf-page-scan';scan.setAttribute('aria-hidden','true');doc.body.append(panel,scan);
  if(entranceArrival&&(!reduced()||incoming.previewMotion)){
   dust=doc.createElement('div');dust.className='awzf-entrance-dust';dust.setAttribute('aria-hidden','true');
   const palette=Array.isArray(incoming.palette)&&incoming.palette.length===4&&incoming.palette.every(c=>/^#[a-f0-9]{6}$/i.test(c))?incoming.palette:['#5b6cff','#26e0c8','#ffb020','#ff3d78'];
   for(let i=0;i<48;i++){const glyph=doc.createElement('i');glyph.textContent='AWZF.:+'[i%7];glyph.style.setProperty('--dust-x',((i*37)%100)+'%');glyph.style.setProperty('--dust-y',((i*23)%100)+'%');glyph.style.setProperty('--dust-delay',(i%6)*18+'ms');glyph.style.setProperty('--dust-ink',palette[i%4]);dust.appendChild(glyph);}
   doc.body.appendChild(dust);
  }
  position();root.addEventListener('resize',position);root.addEventListener('scroll',position,{passive:true});update();
 }
 function update(){if(!panel||done)return;const phase=holds.size?Array.from(holds.values()).at(-1):!domReady?'Reading source':!loaded?'Assembling view':'Ready';panel.querySelector('.awzf-load-phase').textContent=phase;panel.querySelector('.awzf-load-track i').style.transform='scaleX('+((Number(domReady)+Number(loaded)+Number(domReady&&holds.size===0))/3)+')';
  const g=root.AWZF?.genomes[root.AWZF.readHash().g||'g0'];if(g){const inks=panel.querySelectorAll('.awzf-load-strip i');for(let i=0;i<64;i++)inks[i].dataset.base=root.AWZF.BASE[g.g.slice(i*2,i*2+2)];}
  if(domReady&&loaded&&!holds.size)finish();
 }
 function finish(){if(done)return;done=true;clearTimeout(failSafe);html.classList.add('awzf-page-ready');try{root.sessionStorage.setItem(KEY,'seen');}catch(e){}if(panel){panel.setAttribute('aria-live','off');panel.classList.add('complete');exitTimer=setTimeout(()=>{panel?.remove();panel=null;},reduced()?120:240);}if(incoming)html.classList.add('awzf-scan-arrival');setTimeout(()=>html.classList.remove('awzf-arriving','awzf-scan-arrival'),600);if(entranceArrival)setTimeout(()=>{dust?.remove();dust=null;html.classList.remove('awzf-entrance-arrival','awzf-entrance-preview');},850);}
 function hold(key,text='Preparing artwork'){if(done)return ()=>{};holds.set(key,text);update();let released=false;return ()=>{if(released)return;released=true;holds.delete(key);update();};}
 function setEntranceTransition(play,allowMotion=()=>false,metadata=()=>({})){const registered={play,allowMotion,metadata};entranceTransition=registered;return()=>{if(entranceTransition===registered)entranceTransition=null;};}
 root.AWZFPageMotion={hold,destination,reduced,setEntranceTransition};
 const failSafe=setTimeout(finish,6500); // Fail open: a failed asset must never trap the interface.
 if(doc.body)mount();else{const observer=new MutationObserver(()=>{if(doc.body){observer.disconnect();mount();}});observer.observe(html,{childList:true});}
 doc.addEventListener('DOMContentLoaded',()=>{domReady=true;mount();position();update();},{once:true});
 root.addEventListener('load',()=>{loaded=true;update();},{once:true});
 root.addEventListener('pageshow',e=>{if(e.persisted){clearTimeout(navigationTimer);departureSerial++;entranceBusy=false;html.classList.remove('awzf-field-dissolving','awzf-entrance-preview','awzf-entrance-arrival','awzf-departing','awzf-arriving','awzf-scan-leaving','awzf-scan-arrival');finish();}});
 doc.addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(!a||e.defaultPrevented||e.button!==0)return;const to=destination(a.href,root.location.href,{modified:e.ctrlKey||e.metaKey||e.shiftKey||e.altKey,download:a.hasAttribute('download'),target:a.target,entrance:html.dataset.awzfEntrance==='true'});if(!to)return;
  const entrance=html.dataset.awzfEntrance==='true'&&/\/explorer\/index\.html$/i.test(to.pathname);
  const dissolve=entrance&&entranceTransition&&(!reduced()||entranceTransition.allowMotion());
  if(dissolve&&entranceBusy){e.preventDefault();return;}
  let metadata={};if(dissolve)try{metadata=entranceTransition.metadata();}catch(err){}
  try{root.sessionStorage.setItem(ARRIVAL,JSON.stringify({to:to.href,at:Date.now(),...(dissolve?{effect:'ascii-dissolve',palette:metadata.palette,previewMotion:reduced()}: {})}));}catch(err){}
  html.classList.toggle('awzf-motion-reduced',reduced()&&!dissolve);
  if(dissolve){
   e.preventDefault();entranceBusy=true;const serial=++departureSerial;let navigated=false;
   if(reduced())html.classList.add('awzf-entrance-preview');
   const go=()=>{if(navigated||serial!==departureSerial)return;navigated=true;clearTimeout(navigationTimer);root.location.assign(to.href);};
   navigationTimer=setTimeout(go,1000); // A failed renderer cannot trap the visitor.
   Promise.resolve().then(()=>entranceTransition.play()).then(go,go);return;
  }
  html.classList.add('awzf-scan-leaving');if(native||reduced())return;
  e.preventDefault();clearTimeout(navigationTimer);html.classList.add('awzf-departing');navigationTimer=setTimeout(()=>{root.location.assign(to.href);setTimeout(()=>html.classList.remove('awzf-departing'),1800);},110);
 });
 root.addEventListener('pagehide',()=>{clearTimeout(exitTimer);if(done){panel?.remove();panel=null;}});
})(window);
