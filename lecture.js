/* Lecture des tickets sur le téléphone (Tesseract, français) : aucune photo ne sort de l'appareil. */
let ocrWorker=null;
async function ocrText(blob){
  if(!ocrWorker){
    await loadScript('tesseract.min.js');
    const base=new URL('./',location.href).href;
    ocrWorker=Tesseract.createWorker('fra',1,{workerPath:base+'worker.min.js',corePath:base.replace(/\/$/,''),langPath:base.replace(/\/$/,''),gzip:false,workerBlobURL:false,cacheMethod:'none'})
      .catch(e=>{ocrWorker=null;throw e});
  }
  const w=await ocrWorker;
  // image en niveaux de gris contrastés, largeur ramenée vers 1600 px : meilleure lecture (fonctionne aussi sur Safari)
  let bmp;try{bmp=await createImageBitmap(blob)}catch(e){bmp=await new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ko;i.src=URL.createObjectURL(blob)})}
  const k=Math.min(2.5,Math.max(1600/bmp.width,0.3));
  const cv=document.createElement('canvas');cv.width=Math.round(bmp.width*k);cv.height=Math.round(bmp.height*k);
  const cx=cv.getContext('2d');cx.drawImage(bmp,0,0,cv.width,cv.height);
  const im=cx.getImageData(0,0,cv.width,cv.height),d=im.data;
  for(let i=0;i<d.length;i+=4){let g=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];g=(g-128)*1.35+128;g=g<0?0:g>255?255:g;d[i]=d[i+1]=d[i+2]=g}
  cx.putImageData(im,0,0);
  return (await w.recognize(cv)).data.text;
}
function ticketFields(text,today){
  today=today||new Date().toISOString().slice(0,10);
  const strip=t=>t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
  const lines=text.split('\n').map(l=>l.trim()).filter(Boolean);
  const low=strip(text);
  const amounts=l=>[...l.matchAll(/(?<![\d.,\/])(\d{1,4}) ?[.,] ?(\d{2})(?![\d\/]|[.,]\d)/g)].map(m=>+(m[1]+'.'+m[2]));
  let date=null;
  for(const m of text.matchAll(/(?<!\d)([0-3]?\d)[\/.\-]([01]?\d)[\/.\-](20\d\d|\d\d)(?!\d)/g)){
    const y=m[3].length===2?'20'+m[3]:m[3],iso=`${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
    const dd=new Date(iso+'T12:00:00Z');
    if(!isNaN(dd)&&dd.toISOString().slice(0,10)===iso&&iso<=today&&+y>=2020){date=iso;break}
  }
  // total : d'abord les lignes « total / à payer / montant », sinon le plus gros montant
  let ttc=null,sure=false,best=0;
  for(const l of lines){
    const n=strip(l),a=amounts(l);if(!a.length)continue;
    if(/\bh\.?t\b|hors taxe|sous.?total|rendu|monnaie|remise|especes recues/.test(n)||(/\btva\b/.test(n)&&!/ttc/.test(n)))continue;
    const s=/total.*ttc|ttc.*total|a payer|net a payer/.test(n)?4:/\btotal\b|\bttc\b/.test(n)?3:/montant|\bcb\b|carte|\bprix\b/.test(n)?2:0;
    if(s&&s>best){best=s;ttc=a[a.length-1];sure=true}
  }
  if(ttc==null){const all=lines.filter(l=>!/rendu|especes|capital|siret/.test(strip(l))).flatMap(amounts);if(all.length)ttc=Math.max(...all)}
  // TVA : seulement si le montant lu correspond à un taux français
  let tva=null;
  if(ttc){
    const c=lines.filter(l=>/t\.?v\.?a|taxe\b/.test(strip(l))&&!/intra|n[o°] ?tva|sejour/.test(strip(l))).flatMap(amounts);
    for(const r of [20,10,5.5,2.1]){const want=ttc*r/(100+r),hit=c.find(v=>Math.abs(v-want)<0.025);if(hit!=null){tva=hit;break}}
  }
  const lm=text.match(/(\d{1,3}[.,]\d{2,3}) ?(?:l\b|litres?)/i),pm=text.match(/(?<!\d)([0-3][.,]\d{3})(?!\d)/);
  let categorie='autre',libelle='';
  const rules=[['carburant','diesel',/gazole|gasoil|diesel|\bb7\b/],['carburant','essence',/sans plomb|\bsp ?9[58]\b|\be10\b|essence/],['carburant','carburant',/carburant|adblue|\bpompe\b/],
    ['hotel','hotel',/hotel|nuitee|chambre|taxe de sejour|ibis|campanile/],['peage_parking','peage',/peage|autoroute|sanef|aprr|vinci aut/],['peage_parking','parking',/parking|stationnement|indigo|effia/],
    ['transport','train',/sncf|\btgv\b|billet/],['transport','taxi',/taxi|\buber\b|\bvtc\b/],['entretien','lavage',/lavage|nettoyage/],['entretien','entretien',/garage|pneu|revision|vidange/],
    ['repas','repas',/restaurant|brasserie|pizz|boulang|menu|couvert|burger|cafe|friterie|sandwich/]];
  for(const [c,l,re] of rules)if(re.test(low)){categorie=c;libelle=l;break}
  const four=(lines.find(l=>(l.match(/[A-Za-zÀ-ÿ]/g)||[]).length>=4&&!/ticket|facture|bienvenue|duplicata/i.test(l))||'').replace(/[^\wÀ-ÿ' &.\-]/g,'').trim().slice(0,40);
  const questions=[];
  if(ttc!=null&&!sure)questions.push('Je n\'ai pas trouvé la ligne « total » : le montant est-il juste ?');
  if(categorie==='autre')questions.push('Quelle est la catégorie de cette dépense ?');
  return {date,fournisseur:four,libelle,categorie,ttc,tva,ht:tva!=null?Math.round((ttc-tva)*100)/100:null,nuits:null,repas_ht:null,repas_tva:null,
    litres:categorie==='carburant'&&lm?+lm[1].replace(',','.'):null,prix_litre:categorie==='carburant'&&pm?+pm[1].replace(',','.'):null,
    confiance:sure&&date?'moyenne':'basse',remarque:'Lu sur le téléphone : vérifie les montants.',questions,photo_pompe:false};
}
