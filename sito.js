(() => {
  'use strict';
  const el = (s, root=document) => root.querySelector(s);
  const all = (s, root=document) => Array.from(root.querySelectorAll(s));
  const on = (q, f) => all(q).forEach(n => n.addEventListener('click',f));
  const set = (node,key,value) => node.setAttribute(key,String(value));
  const wrapIndex = (index, length) => (index + length) % length;
  const two = n => String(n).padStart(2,'0');
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stay = el('#prenota');
  const year = el('#year');
  year.textContent = new Date().getFullYear();

  // Keep the Italian HTML usable even before the script runs.
  const textPairs = all('[data-en]').map(n=>[n,n.textContent,n.dataset.en]);
  const attrPairs = all('[data-label],[data-alt]').map(n=>{
    const a = n.hasAttribute('data-label') ? 'aria-label':'alt';
    return [n,a,n.getAttribute(a),n.dataset.label || n.dataset.alt];
  });
  const langs = ['it','en'];
  const groups = all('[data-filter]').map(b=>b.dataset.filter);
  const settings = { language:'it', gallery:'all' };
  const t = (it,en) => settings.language==='en' ? en : it;
  let announceTimer;
  function notify(message,ms=2400){
    clearTimeout(announceTimer);
    el('#toast').textContent=message;
    announceTimer=setTimeout(()=>{el('#toast').textContent=''},ms);
  }

  // Local storage is read only for this key. Optional values are null until chosen.
  const storeKey='boho-firenze:preferenze';
  let volatile=false, localOnly=null;
  function expiry(ts){
    const d=new Date(ts), day=d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth()+6);
    if(d.getUTCDate()!==day) d.setUTCDate(0);
    return d.getTime();
  }
  function forget(){
    localOnly=null;
    try{localStorage.removeItem(storeKey)}catch{volatile=true}
  }
  function read(){
    let p=localOnly;
    if(!volatile){
      try{
        const raw=localStorage.getItem(storeKey);
        if(!raw) return null;
        try{p=JSON.parse(raw)}catch{forget();return null}
      }catch{volatile=true}
    }
    if(!p) return null;
    const now=Date.now();
    if(p.v===1 && Number.isSafeInteger(p.saved) && p.saved<=now &&
       p.until===expiry(p.saved) && p.until>now &&
       (p.language===null || langs.includes(p.language)) &&
       (p.gallery===null || groups.includes(p.gallery))) return p;
    forget();
    return null;
  }
  function write(p){
    localOnly=p;
    if(volatile) return;
    try{localStorage.setItem(storeKey,JSON.stringify(p))}
    catch{forget();volatile=true;localOnly=p}
  }
  function remember(key){
    const p=read();
    if(p && p[key]!==null && p[key]!==settings[key]) write({...p,[key]:settings[key]});
  }
  const prefs=read();
  if(prefs?.language) settings.language=prefs.language;
  if(prefs?.gallery) settings.gallery=prefs.gallery;

  // Navigation and focus.
  const header=el('#topbar'), hamburger=el('#hamburger'), nav=el('#nav');
  const media=matchMedia('(max-width:960px)');
  function menu(open){
    set(hamburger,'aria-expanded',open);
    header.classList.toggle('open',open);
    if(open) el('a',nav).focus({preventScroll:true});
  }
  hamburger.onclick=()=>menu(!header.classList.contains('open'));
  on('#topbar a',()=>menu(false));
  document.addEventListener('click',e=>{if(!header.contains(e.target)) menu(false)});
  document.addEventListener('focusin',e=>{if(!header.contains(e.target)) menu(false)});
  if(media.addEventListener) media.addEventListener('change',()=>menu(false));
  else media.addListener(()=>menu(false));
  const navLinks=all('#nav a');
  if('IntersectionObserver' in window){
    const active=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        const link=navLinks.find(a=>a.hash==='#'+entry.target.id || (entry.target===stay && a.hash==='#contatti'));
        if(!link)return;
        if(entry.isIntersecting) set(link,'aria-current','location');
        else link.removeAttribute('aria-current');
      });
    },{rootMargin:'-25% 0px -51% 0px'});
    [el('#casa'),el('#galleria'),el('#quartiere'),stay].forEach(section=>active.observe(section));
  }
  let returnTo=null;
  function openDialog(dialog,trigger){
    if(dialog.open) return;
    returnTo=trigger || document.activeElement;
    dialog.showModal();
    dialog.scrollTop=0;
  }
  function closeDialog(dialog){
    if(!dialog?.open) return;
    dialog.close();
    if(returnTo?.isConnected && returnTo.getClientRects().length) returnTo.focus({preventScroll:true});
    returnTo=null;
  }

  // Photo tour. The same 17 photographs power cards, the cover and the viewer.
  const cards=all('#pictures .photo');
  const photos=new Map(cards.map(b=>[b.dataset.photo,el('img',b)]));
  const keys=Array.from(photos.keys());
  const clone=k=>{const img=photos.get(k).cloneNode();img.loading='eager';img.removeAttribute('data-alt');img.draggable=false;return img};
  const coverSlides=[
    ['stanzadaletto3','Camera matrimoniale','Double bedroom'],
    ['cucina5','Zona giorno','Living area'],
    ['lettosingolo','Seconda camera','Twin bedroom'],
    ['bagno','Bagno','Bathroom'],
    ['cucina22','Il balcone','By the balcony']
  ];
  let slide=0,expanded=false;
  const coverButton=el('.hero-photo'), cover=el('#lead-image');
  const gallery=el('#pictures'), load=el('#load');
  const matching=()=>cards.filter(b=>settings.gallery==='all'||b.dataset.room===settings.gallery);
  const tour=el('#lightbox'), reel=el('#reel'), canvas=el('#canvas');
  let sequence=[], at=0;
  function renderSlide(next,animate=true){
    slide=wrapIndex(next,coverSlides.length);
    const [key,it,en]=coverSlides[slide], img=photos.get(key);
    cover.alt=img.alt;
    if(cover.getAttribute('src')!==img.getAttribute('src')){
      cover.src=img.src;
      if(animate && !reduced()){
        cover.classList.remove('switch');
        void cover.offsetWidth;
        cover.classList.add('switch');
      }
    }
    el('#slide-name').textContent=t(it,en);
    el('#now').textContent=two(slide+1);
    el('.meter i').style.transform='translateX('+(slide*100)+'%)';
  }
  function filterPhotos(){
    const items=matching(), compact=items.length>5 && !expanded;
    all('[data-filter]').forEach(n=>set(n,'aria-pressed',n.dataset.filter===settings.gallery));
    cards.forEach(b=>{b.hidden=!items.includes(b) || (compact && items.indexOf(b)>4)});
    gallery.classList.toggle('preview',compact);
    load.parentElement.hidden=items.length<=5;
    set(load,'aria-expanded',expanded);
    el('span',load).textContent=expanded?t('Mostra meno','Show fewer'):t('Tutte le '+items.length+' foto','View all '+items.length+' photos');
    el('#count').textContent=items.length+t(' fotografie',' photos');
  }
  on('[data-filter]',e=>{
    settings.gallery=e.currentTarget.dataset.filter;
    expanded=false;
    filterPhotos();
    remember('gallery');
  });
  load.onclick=()=>{
    expanded=!expanded;
    filterPhotos();
    if(!expanded){
      el('#galleria').scrollIntoView({block:'start'});
      el('[data-filter][aria-pressed="true"]').focus({preventScroll:true});
    }else{
      matching()[5]?.focus({preventScroll:true});
      const sixth=matching()[5];
      if(sixth && sixth.getBoundingClientRect().top>window.innerHeight*.74) sixth.scrollIntoView({block:'center'});
    }
  };
  function renderPhoto(next){
    at=wrapIndex(next,sequence.length);
    const photo=clone(sequence[at]);
    canvas.replaceChildren(photo);
    el('#image-label').textContent=photo.alt;
    el('#position').textContent=two(at+1)+' / '+two(sequence.length);
    all('button',reel).forEach((b,i)=>{
      if(i===at){
        set(b,'aria-current','true');
        b.tabIndex=0;
        const x=b.offsetLeft-reel.offsetLeft-(reel.clientWidth-b.clientWidth)/2;
        reel.scrollTo({left:Math.max(0,x),behavior:reduced()?'instant':'smooth'});
      }else{b.removeAttribute('aria-current');b.tabIndex=-1}
    });
  }
  function view(key,ids,trigger){
    sequence=ids;
    reel.replaceChildren();
    ids.forEach((id,i)=>{
      const b=document.createElement('button');
      b.type='button';
      set(b,'aria-label',photos.get(id).alt);
      const thumb=clone(id);
      thumb.alt='';
      b.append(thumb);
      b.onclick=()=>renderPhoto(i);
      reel.append(b);
    });
    openDialog(tour,trigger);
    renderPhoto(Math.max(ids.indexOf(key),0));
  }
  function swipe(node,change){
    let x,y;
    node.addEventListener('touchstart',e=>{
      x=null;
      if(e.touches.length===1){x=e.touches[0].clientX;y=e.touches[0].clientY}
    },{passive:true});
    node.addEventListener('touchcancel',()=>{x=null});
    node.addEventListener('touchend',e=>{
      if(x===null || e.touches.length || !e.changedTouches.length) return;
      const dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;
      x=null;
      if(Math.abs(dx)>50 && Math.abs(dx)>Math.abs(dy)*1.45) change(dx<0?1:-1);
    },{passive:true});
  }
  el('#back').onclick=()=>renderSlide(slide-1);
  el('#next').onclick=()=>renderSlide(slide+1);
  coverButton.onclick=()=>view(coverSlides[slide][0],keys,coverButton);
  swipe(coverButton,n=>renderSlide(slide+n));
  cards.forEach(b=>b.onclick=()=>view(b.dataset.photo,matching().map(p=>p.dataset.photo),b));
  all('[data-picture]').forEach(b=>b.onclick=()=>view(b.dataset.picture,keys,b));
  el('#prev').onclick=()=>renderPhoto(at-1);
  el('#forward').onclick=()=>renderPhoto(at+1);
  swipe(canvas,n=>renderPhoto(at+n));
  tour.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    renderPhoto(e.key==='Home'?0:e.key==='End'?sequence.length-1:at+(e.key==='ArrowLeft'?-1:1));
    if(reel.contains(e.target)) reel.children[at].focus({preventScroll:true});
  });
  tour.addEventListener('close',()=>{canvas.replaceChildren();reel.replaceChildren();sequence=[]});
  canvas.onclick=e=>{if(e.target===canvas)closeDialog(tour)};

  // Optional dates. Only explicit outbound clicks transfer search parameters.
  const from=el('#from'), to=el('#to'), people=el('#people'), hint=el('#hint');
  const portals=[el('#airbnb'),el('#booking')];
  const baseLinks=portals.map(a=>a.href);
  const clock=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'});
  const today=()=>{
    const values=Object.fromEntries(clock.formatToParts(new Date()).map(part=>[part.type,part.value]));
    return [values.year,values.month,values.day].join('-');
  };
  const addDay=value=>new Date(Date.parse(value+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  let guests=2;
  function updateSearch(){
    const now=today(), a=from.value, b=to.value;
    from.min=now;
    to.min=addDay(a && a>=now && a.length===10 ? a:now);
    el('#less').disabled=guests<=1;
    el('#more').disabled=guests>=4;
    people.value=guests;
    const missing=(a && !b)||(b && !a);
    const badA=from.validity.badInput || !!a && (a<now || a.length!==10);
    const badB=to.validity.badInput || !!b && (b<to.min || b.length!==10);
    let status='';
    if(badA) status=t('Scegli una data di arrivo valida, da oggi in poi.','Please choose a valid arrival date, today or later.');
    else if(badB) status=t('La partenza deve essere successiva all’arrivo.','Check-out must be after check-in.');
    else if(missing) status=a?t('Seleziona anche la partenza.','Please choose a check-out date.'):t('Seleziona anche l’arrivo.','Please choose a check-in date.');
    const invalid=!!status;
    set(from,'aria-invalid',badA || (!a && !!b));
    set(to,'aria-invalid',badB);
    if(!status && a && b){
      const nights=Math.round((Date.parse(b)-Date.parse(a))/86400000);
      status=nights+t(nights===1?' notte':' notti',nights===1?' night':' nights')+' · '+guests+t(guests===1?' ospite':' ospiti',guests===1?' guest':' guests');
    }else if(!status) status=t('Date flessibili? Apri direttamente un annuncio.','Flexible dates? Go straight to a listing.');
    hint.textContent=status;
    hint.classList.toggle('invalid',invalid);
    portals.forEach((link,i)=>{
      if(invalid){link.removeAttribute('href');set(link,'aria-disabled','true');return}
      link.removeAttribute('aria-disabled');
      const url=new URL(baseLinks[i]);
      if(settings.language==='en'){
        if(i===0)url.hostname='www.airbnb.com';
        else url.pathname=url.pathname.replace('.it.html','.en-gb.html');
      }
      if(a && b){
        const args=i===0?{check_in:a,check_out:b,adults:guests}:{checkin:a,checkout:b,group_adults:guests,no_rooms:1};
        Object.entries(args).forEach(([k,v])=>url.searchParams.set(k,String(v)));
      }else if(guests!==2)url.searchParams.set(i===0?'adults':'group_adults',String(guests));
      link.href=url.href;
    });
  }
  [from,to].forEach(input=>['input','change','focus'].forEach(event=>input.addEventListener(event,updateSearch)));
  el('#less').onclick=()=>{guests=Math.max(1,guests-1);updateSearch()};
  el('#more').onclick=()=>{guests=Math.min(4,guests+1);updateSearch()};
  el('#reset').onclick=()=>{from.value=to.value='';guests=2;updateSearch()};
  portals.forEach(a=>a.addEventListener('click',e=>{updateSearch();if(a.getAttribute('aria-disabled'))e.preventDefault()}));
  on('[data-copy]',async e=>{
    const button=e.currentTarget,text=button.dataset.copy;
    const isPhone=text.startsWith('+');
    try{
      await navigator.clipboard.writeText(text);
      notify(isPhone?t('Numero copiato','Phone number copied'):t('Link copiato','Link copied'));
    }catch{
      window.prompt(t('Copia il testo','Copy this text'),text);
    }
  });

  // Privacy choices and privacy notice stay available from the footer.
  const notice=el('#notice'), options=el('#options'), policy=el('#policy');
  const languageBox=el('#consent-language'), galleryBox=el('#consent-gallery');
  let backToOptions=false;
  function showNotice(){
    notice.hidden=!!read() || options.open || policy.open || tour.open;
    document.documentElement.style.setProperty('--notice', notice.hidden?'0px':notice.offsetHeight+'px');
  }
  function showSettings(trigger){
    const p=read();
    languageBox.checked=p?.language!=null;
    galleryBox.checked=p?.gallery!=null;
    el('#closing').textContent=p?t('Con la X conservi le scelte precedenti.','Closing keeps your previous choices.'):t('Con la X usi solo le funzioni necessarie.','Closing keeps only essential functions.');
    openDialog(options,trigger);
    showNotice();
  }
  function setPreferences(lang,filter){
    const saved=Date.now();
    write({v:1,saved,until:expiry(saved),language:lang?settings.language:null,gallery:filter?settings.gallery:null});
    closeDialog(options);
    showNotice();
    notify(volatile?t('Scelte valide solo in questa pagina. Il browser blocca la memoria.','Storage is unavailable. Choices apply to this page only.'):t('Preferenze salvate','Preferences saved'),volatile?4500:2000);
  }
  function dismiss(dialog){
    if(dialog===options && !read()){setPreferences(false,false);return}
    const previous=returnTo;
    closeDialog(dialog);
    if(dialog===policy && backToOptions){
      backToOptions=false;
      openDialog(options,previous);
    }
    showNotice();
  }
  on('[data-decline]',()=>setPreferences(false,false));
  on('[data-allow]',()=>setPreferences(true,true));
  el('#save').onclick=()=>setPreferences(languageBox.checked,galleryBox.checked);
  on('[data-options]',e=>{
    if(policy.open && backToOptions){dismiss(policy);return}
    const trigger=policy.open?returnTo:e.currentTarget;
    closeDialog(policy);
    showSettings(trigger);
  });
  on('[data-policy]',e=>{
    backToOptions=options.open;
    const trigger=options.open?returnTo:e.currentTarget;
    closeDialog(options);
    openDialog(policy,trigger);
    showNotice();
  });
  on('[data-close]',e=>dismiss(e.currentTarget.closest('dialog')));
  all('dialog').forEach(dialog=>{
    dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss(dialog)});
    dialog.addEventListener('click',e=>{
      if(e.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)dismiss(dialog);
    });
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape' || el('dialog[open]')) return;
    if(header.classList.contains('open')){menu(false);hamburger.focus();return}
    if(!notice.hidden){e.preventDefault();setPreferences(false,false)}
  });
  function renderLanguage(){
    document.documentElement.lang=settings.language;
    document.title=t('Boho Chic Firenze | Appartamento per quattro a San Jacopino','Boho Chic Florence | Apartment for four in San Jacopino');
    textPairs.forEach(([n,it,en])=>{n.textContent=t(it,en)});
    attrPairs.forEach(([n,key,it,en])=>set(n,key,t(it,en)));
    all('[data-lang]').forEach(n=>set(n,'aria-pressed',n.dataset.lang===settings.language));
    all('[data-picture]').forEach(b=>b.replaceChildren(clone(b.dataset.picture)));
    filterPhotos();
    renderSlide(slide,false);
    updateSearch();
  }
  on('[data-lang]',e=>{
    settings.language=e.currentTarget.dataset.lang;
    renderLanguage();
    remember('language');
    showNotice();
  });
  // Re-read consent on history restoration and revocation from another tab.
  window.addEventListener('storage',e=>{if(e.key===storeKey||e.key===null)showNotice()});
  window.addEventListener('pageshow',()=>{showNotice();updateSearch()});
  if('ResizeObserver' in window)new ResizeObserver(()=>{
    document.documentElement.style.setProperty('--notice',notice.offsetHeight+'px');
  }).observe(notice);
  renderLanguage();
  document.body.classList.add('ready');
  showNotice();
  if(['#galleria','#casa','#prenota','#quartiere','#contatti'].includes(location.hash)){
    requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:'instant'}));
  }
})();
