/* Keep the same destinations and selected specimen across every Explorer surface. */
(function(){
 'use strict';
 const nav=document.querySelector('.bar nav[aria-label="Explorer"]');if(!nav)return;
 const studio=/\/print\.html$/i.test(location.pathname);
 function update(){
  const h=window.AWZF.readHash(),g=window.AWZF.genomes[h.g]?h.g:'g0';
  if(studio)try{sessionStorage.setItem('awzf-studio-composition',location.hash.slice(1));}catch(e){}
  for(const a of nav.querySelectorAll('a')){
   const file=a.getAttribute('href').split('#')[0],p=new URLSearchParams();
   if(file==='print.html')try{const saved=sessionStorage.getItem('awzf-studio-composition');if(saved)for(const [k,v] of new URLSearchParams(saved))p.set(k,v);}catch(e){}
   p.set('g',g);if(h.v&&(file==='index.html'||file==='print.html'))p.set('v',h.v);
   a.href=file+'#'+p.toString();
  }
 }
 nav.addEventListener('click',update,true);window.addEventListener('hashchange',update);update();
})();
