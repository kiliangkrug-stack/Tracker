'use strict';
/* ---------- Hilfen ---------- */
const $=s=>document.querySelector(s),app=$('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p2=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;
const dt=s=>{const[a,b,c]=s.split('-');return new Date(+a,b-1,+c,12)};
const add=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return iso(d)};
const today=()=>iso(new Date());
const addDay=add;
const df=(s,o)=>dt(s).toLocaleDateString('de-DE',o);
const nf=(v,d=1)=>v.toLocaleString('de-DE',{maximumFractionDigits:d});
const auto=v=>nf(v,v>=100?0:v>=10?1:2);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const num=(s,money)=>{s=String(s).trim().replace(/[€\s]/g,'');if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');else if(money&&/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');return /^\d+(\.\d+)?$|^\.\d+$/.test(s)?+s:NaN};
const hm=m=>`${Math.floor(m/60)}:${p2(Math.round(m%60))}`;
const hmin=t=>{const[a,b]=t.split(':');return a*60+ +b};
const sum=a=>a.reduce((x,y)=>x+y,0);
let tt;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2600)};

/* ---------- Nährstoffe: [Code, Name, Einheit, Faktor zur Datenbank] ---------- */
const GROUPS=[
['Makronährstoffe',[['PROT625','Eiweiß','g'],['CHO','Kohlenhydrate','g'],['FAT','Fett','g'],['FIBT','Ballaststoffe','g'],['WATER','Wasser aus dem Essen','g']]],
['Vitamine',[['VITA','Vitamin A','µg'],['THIA','Vitamin B1 (Thiamin)','mg'],['RIBF','Vitamin B2 (Riboflavin)','mg'],['NIAEQ','Vitamin B3 (Niacin)','mg'],['PANTAC','Vitamin B5 (Pantothensäure)','mg'],['VITB6','Vitamin B6 (Pyridoxin)','mg',.001],['BIOT','Vitamin B7 (Biotin)','µg'],['FOL','Vitamin B9 (Folat)','µg'],['VITB12','Vitamin B12 (Cobalamin)','µg'],['VITC','Vitamin C','mg'],['VITD','Vitamin D','µg'],['VITE','Vitamin E','mg'],['VITK','Vitamin K','µg']]],
['Mineralstoffe',[['CA','Calcium','mg'],['MG','Magnesium','mg'],['K','Kalium','mg'],['NA','Natrium','mg'],['P','Phosphor','mg'],['CLD','Chlorid','mg']]],
['Spurenelemente',[['FE','Eisen','mg'],['ZN','Zink','mg'],['ID','Jod','µg'],['SE','Selen','µg'],['CU','Kupfer','mg',.001],['MN','Mangan','mg',.001],['CR','Chrom','µg'],['MO','Molybdän','µg'],['FD','Fluorid','µg']]],
['Weitere Bestandteile',[['F20:5CN3','Omega-3: EPA','g'],['F22:6CN3','Omega-3: DHA','g'],['FAPUN6','Omega-6-Fettsäuren','g'],['CHOLIN','Cholin','mg'],['AAE9','Essenzielle Aminosäuren','g'],['CARTB','Beta-Carotin','µg'],['CAROTPAXB','Andere Carotinoide','µg'],['POLY','Polyphenole','mg']]]];
const KCAL=['ENERCC','Kalorien','kcal'],NUT=[KCAL,...GROUPS.flatMap(g=>g[1])],NM=Object.fromEntries(NUT.map(n=>[n[0],n]));

/* ---------- Speicher (nur auf diesem Gerät) ---------- */
const KEY='meinjahr';
const fresh=()=>({v:1,settings:{remind:'08:00',backup:null,since:today()},days:{},workouts:[],exercises:[],money:{},books:[],foods:[]});
const isObj=o=>o&&typeof o==='object'&&!Array.isArray(o);
function valid(s){return isObj(s)&&s.v===1&&isObj(s.settings)&&isObj(s.days)&&isObj(s.money)&&['workouts','exercises','books','foods'].every(k=>Array.isArray(s[k]))
 &&Object.entries(s.days).every(([d,x])=>/^\d{4}-\d\d-\d\d$/.test(d)&&isObj(x)&&(!x.food||Array.isArray(x.food))&&(!x.water||Array.isArray(x.water)))
 &&s.workouts.every(w=>isObj(w)&&Array.isArray(w.sets))&&s.books.every(b=>isObj(b)&&isObj(b.log))&&s.foods.every(f=>isObj(f)&&isObj(f.n))&&(s.dishes===undefined||Array.isArray(s.dishes)&&s.dishes.every(d=>isObj(d)&&typeof d.name==='string'&&d.portions>0&&Array.isArray(d.items)&&d.items.every(i=>isObj(i)&&i.g>0)))}
let S,broken=false;
try{const r=localStorage.getItem(KEY);S=r?JSON.parse(r):fresh();if(!valid(S))throw 0}catch{broken=true;S=fresh()}
function save(){if(broken)return toast('Gespeicherte Daten sind nicht lesbar. Bitte zuerst eine Sicherung einspielen.');
 try{localStorage.setItem(KEY,JSON.stringify(S))}catch{toast('Speichern fehlgeschlagen. Bitte Speicherplatz prüfen und Daten sichern.')}}
const day=d=>S.days[d]||{};
const mday=d=>S.days[d]||(S.days[d]={});

/* ---------- Lebensmittel ---------- */
let FOODS=null,FMAP={},CI={};
const norm=s=>s.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss');
async function loadFoods(){try{const j=await(await fetch('foods.json')).json();j.codes.forEach((c,i)=>CI[c]=i+2);j.foods.forEach(f=>FMAP[f[0]]=f);FOODS=j.foods.map(f=>{const n=nice(f[1]);return{c:f[0],name:n,o:f[1],k:norm(n)}})}catch{FOODS=false}
 render(true)}
const own=c=>S.foods.find(f=>f.id===c);
const ename=e=>e.items?e.name:fname(e.c);
const fname=c=>own(c)?.name||(FMAP[c]?nice(FMAP[c][1]):'')||'Unbekanntes Lebensmittel';
function fval(c,code){const o=own(c);if(o)return o.n[code]??null;const r=FMAP[c],i=CI[code];if(!r||i===undefined)return null;const v=r[i];return v===null?null:v*(NM[code][3]||1)}
/* Gerichte: Vorlage in S.dishes. Eingetragen wird eine Kopie der Zutaten, damit spätere Änderungen alte Tage nicht verändern. */
const flat=l=>l.flatMap(e=>Array.isArray(e.items)?e.items:[e]);
const dishes=()=>Array.isArray(S.dishes)?S.dishes:[];
const dish=id=>dishes().find(d=>d.id===id);
const scale=(items,k)=>items.map(i=>({c:i.c,g:Math.round(i.g*k*100)/100}));
const grams=l=>sum(l.map(i=>i.g));
const kcalOf=l=>{const r=nutri(l,'ENERCC');return r.v===null?'–':nf(r.v,0)+(r.inc?'*':'')};
function nutri(entries,code){entries=flat(entries);let v=0,known=0;for(const e of entries){const x=fval(e.c,code);if(x!==null){v+=x*e.g/100;known++}}return{v:known?v:null,inc:known<entries.length}}
/* ---------- Suche ----------
   PINS: Alltagswörter | Einträge, die zuerst erscheinen sollen (genaue Namen aus der Datenbank, getrennt durch ;). */
const PINS=`nudeln,nudel,pasta,spaghetti,spagetti,penne,makkaroni,fusilli,farfalle,tagliatelle,rigatoni,bandnudeln,hartweizennudeln|Teigwaren eifrei, gekocht;Teigwaren eifrei, roh;Vollkornteigwaren eifrei, gekocht;Vollkornteigwaren eifrei, roh;Eierteigwaren gekocht;Eierteigwaren roh
vollkornnudeln,vollkornspaghetti,vollkornpasta|Vollkornteigwaren eifrei, gekocht;Vollkornteigwaren eifrei, roh
eiernudeln|Eierteigwaren gekocht;Eierteigwaren roh
ramen,instantnudeln,mienudeln,asianudeln|Eierteigwaren gekocht;Reisnudeln gekocht;Glasnudeln aus Mungbohnenstärke, gekocht
reis,basmatireis,basmati,jasminreis,langkornreis,weisser reis|Reis poliert, gekocht;Reis poliert, roh;Reis parboiled, poliert, gekocht;Reis unpoliert, gekocht
vollkornreis,naturreis|Reis unpoliert, gekocht;Reis unpoliert, roh
kartoffeln,kartoffel,salzkartoffeln,pellkartoffeln|Kartoffel geschält, gekocht;Kartoffeln mit Schale gekocht;Kartoffel geschält, roh;Pommes frites
haehnchen,haehnchenbrust,huehnchen,huehnchenbrust,haehnchenbrustfilet,huhn,huehnerbrust,chicken|Hähnchen Brustfilet, gebraten ohne Fett (Pfanne);Hähnchen Brustfilet, gegrillt;Hähnchen Brustfilet, gekocht;Hähnchen Brustfilet, roh
pute,putenbrust,truthahn,putenschnitzel,putenfleisch|Pute Brust, ohne Haut, gebraten ohne Fett (Pfanne);Pute Brust, ohne Haut, gegrillt;Pute Brust, ohne Haut, roh;Putenbrust, Kochpökelware, geräuchert
hackfleisch,hack,gehacktes,faschiertes,gemischtes hackfleisch|Rind/Schwein, Hackfleisch gemischt, gebraten ohne Fett (Pfanne);Rind/Schwein, Hackfleisch gemischt, roh;Rind Hackfleisch, gebraten ohne Fett (Pfanne);Rind Hackfleisch, roh;Schwein Hackfleisch, roh
rinderhack,rinderhackfleisch,tatar|Rind Hackfleisch, gebraten ohne Fett (Pfanne);Rind Hackfleisch, gegrillt;Rind Hackfleisch, roh
rindfleisch,steak,rindersteak,rumpsteak,rind|Rind Steak (Rücken) gegrillt;Rind Steak (Rücken) roh;Rind Filetsteak gegrillt;Rind Filetsteak roh;Rindfleisch gekocht
schweinefleisch,schwein,schweinefilet|Schwein Filet/Lende, gegrillt;Schwein Filet/Lende, roh;Schwein Schnitzel (Nuss) roh;Schwein Hackfleisch, roh
schnitzel|Wiener Schnitzel gebraten;Schwein Schnitzel (Nuss) roh;Veganes Schnitzel
speck,bacon|Schwein Frühstücksspeck, Rohpökelware, geräuchert;Schwein Bauchspeck, Rohpökelware, geräuchert
wuerstchen,wiener|Wiener Würstchen;Bratwurst gebraten
wurst,aufschnitt|Lyoner/Lyoner Wurst;Salami;Leberwurst einfach;Mettwurst;Wiener Würstchen;Bratwurst gebraten
garnelen,garnele,shrimps,krabben,scampi|Garnele/Granat/Krabbe, gekocht;Garnele/Granat/Krabbe, roh
fisch|Lachs gegrillt;Alaska-Pollack/Alaska-Seelachs, gegrillt;Thunfisch gegrillt;Hering roh;Fischstäbchen (mit Alaska-Seelachs) gebraten
thunfisch|Thunfisch im eigenen Saft, Konserve, abgetropft;Thunfisch in Öl, Konserve, abgetropft;Thunfisch gegrillt;Thunfisch roh
ei,eier|Hühnerei gekocht;Hühnerei roh;Rührei gebraten;Spiegelei gebraten
quark,magerquark|Speisequark Magerstufe, Magerquark < 10 % Fett i. Tr.
joghurt,naturjoghurt,jogurt|Joghurt mild, mind. 3,5 % Fett
kaese|Gouda 48 % Fett i. Tr.;Emmentaler mind. 45 % Fett i. Tr.;Edamer mind. 45 % Fett i. Tr.;Mozzarella mind. 45 % Fett i. Tr.;Camembert mind. 45 % Fett i. Tr.;Feta mind. 45 % Fett i. Tr.;Parmesan mind. 30 % Fett i. Tr.
frischkaese,philadelphia|Frischkäsezubereitung Natur, mind. 60 % Fett i. Tr.;Körniger Frischkäse < 10 % Fett i. Tr.
huettenkaese,cottage cheese,cottage|Körniger Frischkäse < 10 % Fett i. Tr.;Körniger Frischkäse mind. 20 % Fett i. Tr.
schafskaese,hirtenkaese|Feta mind. 45 % Fett i. Tr.
margarine|Rapsölmargarine Vollfett, angereichert mit Vitaminen
sahne,schlagsahne|Schlagsahne mind. 30 % Fett
schmand|Sauerrahm/Schmand, mind. 20 % Fett
brot|Vollkornbrot;Roggenmischbrot;Weizenmischbrot;Weizenbrot/Weißbrot;Roggenvollkornbrot;Eiweißbrot/Proteinbrot
toast,toastbrot|Weizentoastbrot/Buttertoastbrot;Weizenvollkorntoastbrot
broetchen,semmel,semmeln,schrippe,weckle,wecken|Weizenbrötchen;Vollkornbrötchen;Roggenbrötchen;Weizenmischbrötchen
brezel,breze,brezn,laugenbrezel|Laugengebäck mit Hagelsalz;Laugenbrezel mit Butter
wrap,wraps,tortilla|Weizentortilla
muesli|Müslimischung mit Trockenfrüchten, ungesüßt;Müslimischung mit Trockenfrüchten, gesüßt;Müslimischung mit Schokolade, gesüßt
porridge,haferbrei|Hafer Flocken, gekocht;Hafer Flocken
apfel,aepfel|Apfel roh
bananen|Banane roh
orangen|Orange roh
birne,birnen|Birne roh
erdbeeren|Erdbeere roh
himbeeren|Himbeere roh
blaubeeren,blaubeere,heidelbeeren|Heidelbeere roh
kirschen,kirsche|Süßkirsche roh;Sauerkirsche roh
trauben,weintrauben|Weintraube roh
pflaumen,zwetschgen|Pflaume roh
pfirsiche|Pfirsich roh
mandarinen,clementinen|Mandarine roh
kiwis|Kiwi roh
datteln|Dattel getrocknet;Dattel roh
rosinen,rosine|Rosine/Sultanine (Weinbeere getrocknet)
paprika,paprikaschote|Gemüsepaprika rot, roh;Gemüsepaprika gelb, roh;Gemüsepaprika grün, roh
tomaten,cocktailtomaten,cherrytomaten|Tomate roh
gurken,salatgurke|Gurke roh;Gurke gesäuert (Gewürzgurke) abgetropft
gewuerzgurke,essiggurke,cornichons|Gurke gesäuert (Gewürzgurke) abgetropft
moehren,karotten,karotte,mohrrueben,moehre|Karotte/Möhre, roh;Karotte/Möhre, gekocht
zwiebel,zwiebeln|Speisezwiebel roh;Zwiebeln gebraten
schinken,kochschinken|Schwein Kochschinken, Kochpökelware;Schwarzwälder Schinken, Rohpökelware, geräuchert
salat,gruener salat|Kopfsalat roh;Eisbergsalat roh;Feldsalat/Rapunzel, roh;Rucola roh
mais|Zuckermais Konserve, abgetropft;Zuckermais gekocht
erbsen|Erbse grün, gekocht;Erbse grün, roh
bohnen|Bohne grün, gekocht;Kidneybohne reif, gekocht;Bohnen weiß, in Tomatensoße, Konserve
kidneybohnen|Kidneybohne reif, gekocht;Kidneybohne reif, Konserve, abgetropft
linsen|Linse reif, gekocht;Linse rot, reif, gekocht
kichererbsen|Kichererbse reif, gekocht
champignons,pilze|Champignon roh;Champignon gebraten ohne Fett (Pfanne)
walnuesse|Walnuss
mandeln|Mandel süß
haselnuesse|Haselnuss
erdnuesse|Erdnuss geröstet
cashews,cashew,cashewkerne|Cashewkern;Cashewkern geröstet mit Fett, gesalzen
nuesse,nuss,nussmischung|Walnuss;Mandel süß;Haselnuss;Cashewkern;Erdnuss geröstet;Studentenfutter
nutella,nussnougatcreme,schokoaufstrich|Nuss-Nougat-Creme
marmelade,konfituere|Konfitüre extra
zucker|Zucker weiß (Raffinadezucker/Weißzucker)
schokolade,schoko|Vollmilchschokolade;Bitterschokolade;Schokolade weiß
chips,kartoffelchips|Kartoffelchips/Stapelchips, diverse Sorten;Tortillachips (Nachos)
gummibaerchen,haribo,weingummi|Fruchtgummi (Gummibonbon)
eis,eiscreme|Vanilleeis;Speiseeis Vanille, in Waffeltüte;Speiseeis Frucht, in Waffeltüte
tee|Schwarztee (Getränk);Grüntee (Getränk);Kräutertee (Getränk);Früchtetee (Getränk)
cola,coca cola,pepsi|Colagetränk koffeinhaltig;Colagetränk koffeinhaltig, mit Süßungsmitteln
cola zero,cola light,coke zero|Colagetränk koffeinhaltig, mit Süßungsmitteln
fanta|Orangenlimonade
sprite,limo,limonade|Zitronenlimonade;Orangenlimonade;Limonade mit Süßungsmitteln
apfelschorle|Fruchtsaftschorle Apfel
wasser,sprudel,mineralwasser|Trinkwasser;Natürliches Mineralwasser
bier|Pilsner Bier;Pilsner Bier, alkoholfrei;Weizenbier kristallklar
wein|Rotwein trocken;Weißwein trocken
oel|Olivenöl;Rapsöl/Rüböl;Sonnenblumenöl
bolognese,bolognesesauce|Bologneser Sauce mit Rinderhackfleisch;Eierteigwaren mit Bologneser Sauce
tomatensosse,tomatensauce|Tomatensauce aus frischen Tomaten;Tomatensauce italienische Art
pfannkuchen,pancakes,pancake,eierkuchen|Pfannkuchen/Eierkuchen, ungesüßt, mit Milch 1,5 % Fett, gebraten;Pfannkuchen/Eierkuchen, ungesüßt, mit Milch 3,5 % Fett, gebraten
mehl,weizenmehl|Weizen Mehl, Type 405;Dinkel Mehl, Type 630;Weizen Vollkornmehl
pizza|Pizza Margherita (mit Tomatensauce, Mozzarella);Pizza Salame (mit Tomatensauce, Mozzarella, Salami, Oliven, Peperoni);Pizza quattro formaggi (mit Käse)
mayo,mayonnaise|Mayonnaise (Fertigprodukt)
hafermilch|Haferdrink ungesüßt
sojamilch|Sojadrink ungesüßt
mandelmilch|Mandeldrink ungesüßt
oliven|Oliven grün, gesäuert, abgetropft;Oliven geschwärzt, in Salzlake, abgetropft
lauch,porree|Porree/Lauch, roh;Porree/Lauch, gedünstet
leberkaese,fleischkaese|Leberkäse`.split('\n').flatMap(l=>{const[k,v]=l.split('|');return k.split(',').map(x=>[x,v.split(';')])});
// Alltagswort → Wort in der Datenbank, wenn weiter gesucht wird
const SYN={ei:'huehnerei',eier:'huehnerei',trocken:'roh',ungekocht:'roh',huhn:'haehnchen',huehnchen:'haehnchen',haehnchenbrust:'haehnchen brust',putenbrust:'pute brust',pasta:'nudeln',spaghetti:'nudeln',teigwaren:'nudeln',basmatireis:'reis',naturreis:'vollkornreis',huettenkaese:'koerniger',moehren:'moehre',hafermilch:'haferdrink',sojamilch:'sojadrink',mandelmilch:'mandeldrink',reismilch:'reisdrink',marmelade:'konfituere',sosse:'sauce',schorle:'saftschorle',blaubeeren:'heidelbeere',blaubeere:'heidelbeere'};
// Lesbarere Namen für die Anzeige; die Zuordnung der Einheiten nutzt weiter den Originalnamen
const nice=n=>n.replace(/^Eier-Frischteigwaren/,'Frische Eiernudeln').replace(/^Vollkorn-Eier-Frischteigwaren/,'Frische Vollkorn-Eiernudeln').replace(/^Frischteigwaren eifrei/,'Frische Nudeln ohne Ei').replace(/^((?:Dinkel)?(?:Vollkorn|vollkorn)?)eierteigwaren/i,(m,a)=>a?a+'-Eiernudeln':'Eiernudeln').replace(/^((?:Dinkel)?(?:Vollkorn|vollkorn)?)teigwaren eifrei/i,(m,a)=>(a?a+'nudeln':'Nudeln')+' ohne Ei').replace(/teigwaren/g,'nudeln').replace(/Teigwaren/g,'Nudeln').replace(/^Hafer Flocken/,'Haferflocken').replace(/^((?!Frische)\S*nudeln(?: ohne Ei)?(?:, glutenfrei| glutenfrei)?),? roh$/i,'$1, trocken (roh)').replace(/^Reis unpoliert/,'Vollkornreis').replace(/^Reis poliert/,'Weißer Reis').replace(/Broccoli/g,'Brokkoli').replace(/broccoli/g,'brokkoli');
let PIN=null;
function search(q){q=norm(q.trim()).replace(/bro[ck]+oli/g,'brokkoli').replace(/spagett?i/g,'spaghetti').replace(/yoghurt|jogurt|yogurt/g,'joghurt').replace(/\s+/g,' ');if(q.length<2)return[];
 if(!PIN&&FOODS){const m=new Map(FOODS.map(f=>[f.o,f]));PIN=PINS.map(([k,v])=>[k,v.map(n=>m.get(n)).filter(Boolean)])}
 const T=q.split(/[\s,]+/).filter(Boolean),forms=x=>{const l=[x];if(SYN[x])l.push(SYN[x]);if(x.length>4){const u=x.replace(/nuesse$/,'nuss').replace(/^aepfel$/,'apfel');if(u!==x)l.push(u);const st=x.replace(/(en|n|e|s)$/,'');if(st.length>3)l.push(st)}return l},FT=T.map(forms);
 const hit=(k,l)=>l.some(x=>x.split(' ').every(y=>k.includes(y)));
 const pins=[];for(const lvl of[0,1])for(const[k,v]of PIN||[]){if(lvl===0?k===q:q.length>2&&k!==q&&k.startsWith(q))pins.push(...v)}
 if(!pins.length&&T.length>1)for(const[k,v]of PIN||[]){const i=T.indexOf(k);if(i>=0)pins.push(...v.filter(f=>FT.every((l,j)=>j===i||hit(f.k,l))))}
 const out=[];for(const f of[...S.foods.filter(f=>!f.hidden).map(f=>({c:f.id,name:f.name,k:norm(f.name),own:1})),...(FOODS||[])]){
  if(!FT.every(l=>hit(f.k,l)))continue;const w=f.k.split(/[^a-z0-9]+/),main=f.k.split(/ (?:mit|aus|in|im|auf|und)\b|\(/)[0];let s=f.k.length+(f.own?-500:0),inMain=false;
  for(const l of FT){let best=0;l.forEach((x,i)=>{x=x.split(' ')[0];if(!f.k.includes(x))return;if(/[a-z]/.test(x)&&main.includes(x))inMain=true;best=Math.max(best,(w[0]===x?120:w.includes(x)?70:w[0].startsWith(x)?50:w.some(y=>y.startsWith(x)||y.endsWith(x))?25:1)-(i&&!SYN[l[0]]?8:0))});s-=best}
  if(!inMain)s+=100;if(/ roh\b/.test(f.k))s-=6;if(T[0]==='milch'&&/^(voll)?milch .*pasteurisiert/.test(f.k))s-=250;out.push([s,f])}
 out.sort((a,b)=>a[0]-b[0]);const r=out.map(x=>x[1]);
 return[...new Map([...r.filter(f=>f.own),...pins.slice(0,12),...r].map(f=>[f.c,f])).values()].slice(0,40)}

/* ---------- Einheiten: erste passende Zeile gilt. Muster auf den Namen in norm()-Schreibweise, übliche Gewichte ohne Schale und Kern ---------- */
const UNITS=`^apfel\\b|Stück 150
^birne\\b|Stück 150
^banane\\b(?!.*getrocknet)|Stück 120
^orange\\b|Stück 150
^(mandarine|clementine)\\b|Stück 60
^kiwi\\b|Stück 75
^(pfirsich|nektarine)\\b(?!.*getrocknet)|Stück 120
^aprikose.*getrocknet|Stück 8
^aprikose\\b|Stück 40
^(pflaume|zwetsch\\w*)\\b.*getrocknet|Stück 8
^(pflaume|zwetsch\\w*)\\b|Stück 30
^mango\\b(?!.*getrocknet)|Stück 300
^avocado\\b|Stück 160
^zitrone\\b|Stück 60
^grapefruit\\b|Stück 200
^erdbeere\\b(?!.*getrocknet)|Schale 150;Stück 12
^(heidelbeere|himbeere|brombeere|johannisbeere)\\b(?!.*getrocknet)|Schale 125;Esslöffel 15
^weintraube|Handvoll 100
^dattel\\b|Stück 8
^feige\\b.*getrocknet|Stück 15
^feige\\b|Stück 50
^ananas\\b(?!.*getrocknet)|Scheibe 80
^wassermelone\\b|Scheibe 200
^(cocktail|kirsch)tomate|Stück 15
^tomate\\b(?!.*getrocknet)|Stück 75
^gemuesepaprika\\b|Stück 150
^karotte\\b|Stück 60
^(salat)?gurke\\b|Stück 400;Scheibe 5
^(speise|kuechen|gemuese)?zwiebel\\b(?!.*(getrocknet|geroestet))|Stück 80
^knoblauch\\b(?!.*getrocknet)|Zehe 3
^kartoffeln? (un)?geschaelt|^kartoffeln? mit schale|^kartoffeln? \\(als pell|Stück 80
^batate|Stück 200
^zucchini\\b|Stück 200
^champignon\\b(?!.*getrocknet)|Stück 20
^radieschen\\b|Stück 10
^kohlrabi\\b|Stück 200
^huehnerei eigelb(?!.*(pulver|getrocknet))|Stück 19
^huehnerei eiklar(?!.*(pulver|getrocknet))|Stück 34
^huehnerei\\b(?!.*(pulver|getrocknet))|Stück 55
^\\w*knaecke\\w*|Scheibe 10
^\\w*toast(brot)?\\b|Scheibe 25
^[\\w-]*brot\\b|Scheibe 50
^[\\w-]*broetchen\\b|Stück 60
^\\w*croissant|Stück 60
^\\w*brezel\\b|Stück 85
^mozzarella\\b|Kugel 125
^(emmentaler|gouda|edamer|butterkaese|tilsiter|leerdammer|bergkaese|appenzeller|gruyere|greyerzer|maasdamer|cheddar)\\b|Scheibe 25
^feta\\b|Stück 50
^speisequark|Becher 250;Esslöffel 30
^skyr|Becher 200;Esslöffel 30
^koerniger frischkaese|Becher 200;Esslöffel 30
^\\w*joghurt\\b|Becher 150;Schale 200;Esslöffel 20
^(h-)?(voll|butter)?milch (fettarm|entrahmt|frisch|3,5)|^buttermilch\\b|^kefir\\b|Glas 250;Tasse 150
^(kaffee|tee|espresso)\\b.*getraenk|^\\w*tee \\(getraenk|Tasse 150;Glas 250
^\\w+(drink|saft|nektar|limonade|schorle)\\b|^(cola|mineralwasser|trinkwasser)\\w*\\b|Glas 250;Tasse 150
^bier\\b|^\\w+bier\\b|Flasche 500;Glas 330
^[\\w/]+oel\\b|Esslöffel 10;Teelöffel 4
^(butter|margarine)\\b|Teelöffel 5;Esslöffel 12
^(\\w*honig|\\w*konfituere|\\w*marmelade)\\b|Teelöffel 10;Esslöffel 20
^(zucker|rohrzucker)\\b|Teelöffel 5;Esslöffel 12
^(\\w*nuss|mandel)mus\\b|^erdnussbutter|^nuss-?nougat|Teelöffel 10;Esslöffel 20
^walnuss\\b(?!.*gemahlen)|Handvoll 30;Stück 5
^paranuss\\b(?!.*gemahlen)|Stück 4;Handvoll 30
^(mandel suess|haselnuss|cashewkern|erdnuss|pistazie|macadamia\\w*|pekannuss|pinienkern)\\b(?!.*(creme|krokant))|Handvoll 30;Esslöffel 10
^(sonnenblumenkern|kuerbiskern|leinsamen|chia-samen|sesam)\\b|Esslöffel 10
^weizen keim|Esslöffel 8
^hafer flocken$|Esslöffel 10;Schale 60
^(reis|quinoa|hirse|bulgur|couscous)\\b.*gekocht$|Portion 180;Esslöffel 25
^[\\w-]*teigwaren\\b.*gekocht$|Portion 200
^(linse|kichererbse|kidneybohne|erbse)\\b.*(gekocht|abgetropft)$|Portion 150;Esslöffel 25
^haehnchen brustfilet|^haehnchenbrustfilet gebraten$|^pute brust|Stück 150
^(lachs|makrele|forelle|dorsch/kabeljau|koehler/seelachs|thunfisch|alaska-pollack)\\b(?!.*(konserve|geraeuchert|rogen))|Filet 125
^rind.*steak|Stück 150
^wiener wuerstchen|Stück 50
^bratwurst\\b(?!-)|Stück 125
^salami\\b|Scheibe 8
^frikadelle|Stück 100
^tofu\\b|Block 200
^\\w*schokolade\\b(?!.*(getraenk|gefuellt mit alk))|Stück 5;Tafel 100`.split('\n').map(l=>{const i=l.lastIndexOf('|');return[new RegExp(l.slice(0,i)),l.slice(i+1).split(';').map(x=>{const[n,g]=x.split(' ');return{n,g:+g}})]});
const PLU={Scheibe:'Scheiben',Glas:'Gläser',Tasse:'Tassen',Schale:'Schalen',Zehe:'Zehen',Kugel:'Kugeln',Flasche:'Flaschen',Filet:'Filets',Tafel:'Tafeln',Portion:'Portionen',Block:'Blöcke'};
const GR={n:'Gramm',g:1};
const uq=(n,q)=>nf(q,2)+' '+(q>1&&PLU[n]||n);
function ownUnit(c){const u=isObj(S.settings.units)?S.settings.units[c]:null;return isObj(u)&&typeof u.n==='string'&&u.g>0?{n:u.n,g:+u.g}:null}
// Gerichte und Zubereitungen, bei denen ein Stück- oder Scheibengewicht nicht stimmt
const DISH=/kuchen|torte|knoedel|sauce|suppe|salat|paniert|ueberbacken|blaetterteig|fuellung|hacksteak|krokant|dressing|puree|mus\b.*roh|auflauf|risotto|helene|rohmasse|bolognese|burger|gemuese (roh|ged|gek)|kochschinken|remoulade|spargel|brot mit butter|^kaesebrot|^zedernbrot|brezel mit|nektar.*konserve|hackfleisch|konzentrat/;
function rule(k){const u=UNITS.find(u=>u[0].test(k));if(!u)return[];if(DISH.test(k)&&!/teigwaren|schokolade|nuss-?mus|^\w*nussmus|^mandelmus/.test(k))return[];return/konserve/.test(k)&&['Stück','Filet','Scheibe','Zehe'].includes(u[1][0].n)?[]:u[1]}
function units(c){const o=ownUnit(c),k=norm(FMAP[c]?.[1]||''),l=k?rule(k):[];return[...(o?[o]:[]),...l.filter(u=>u.n!==o?.n),GR]}

/* ---------- Abgeleitete Werte ---------- */
const slept=s=>s&&s.bed&&s.wake?(hmin(s.wake)-hmin(s.bed)+1440)%1440||null:null;
const water=d=>sum(day(d).water||[]);
const wsets=d=>S.workouts.filter(w=>w.date===d).flatMap(w=>w.sets);
const trained=d=>wsets(d).length>0;
function pagesOn(b,d){if(b.log[d]===undefined)return null;const prev=Object.keys(b.log).filter(x=>x<d).sort().pop();return b.log[d]-(prev?b.log[prev]:b.start)}
function pages(d){const a=S.books.map(b=>pagesOn(b,d)).filter(x=>x!==null);return a.length?sum(a):null}
const curPage=b=>{const k=Object.keys(b.log).sort().pop();return k?b.log[k]:b.start};
const monday=d=>add(d,-((dt(d).getDay()+6)%7));
function kw(d){const x=dt(d);x.setDate(x.getDate()+4-(x.getDay()||7));return Math.ceil(((x-new Date(x.getFullYear(),0,1,12))/864e5+1)/7)}

/* ---------- Kennzahlen: agg sum | avg | max ---------- */
const lv=(k,n)=>['schlaf.'+k,{g:'Schlaf',n,agg:'avg',f:v=>nf(v,1)+' von 5',day:d=>day(d).sleep?.[k]??null}];
function metrics(){const UP={};for(const g of gains())UP[g.d]=(UP[g.d]||0)+1;const m=[
['gym.n',{g:'Sport',n:'Trainings',agg:'sum',f:v=>nf(v,0)+'×',day:d=>trained(d)?1:null}],
['gym.up',{g:'Sport',n:'Steigerungen',agg:'sum',f:v=>nf(v,0),day:d=>UP[d]||null}],
['gym.vol',{g:'Sport',n:'Bewegtes Gewicht',agg:'sum',f:v=>nf(v,0)+' kg',day:d=>trained(d)?sum(wsets(d).map(s=>s.w*s.r)):null}],
...S.exercises.map(e=>['ex.'+e.id,{g:'Sport',n:e.name+' (schwerster Satz)',agg:'max',f:v=>nf(v,2)+' kg',day:d=>{const a=wsets(d).filter(s=>s.e===e.id).map(s=>s.w);return a.length?Math.max(...a):null}}]),
['schlaf.h',{g:'Schlaf',n:'Schlafdauer',agg:'avg',f:v=>hm(Math.round(v))+' Std.',day:d=>slept(day(d).sleep)}],
['schlaf.bed',{g:'Schlaf',n:'Einschlafzeit',agg:'avg',free:1,f:v=>hm((Math.round(v)+720)%1440)+' Uhr',day:d=>{const b=day(d).sleep?.bed;return b?(hmin(b)+720)%1440:null}}],
lv('druck','Einschlafdruck'),lv('grueb','Grübeln'),lv('erh','Erholung'),
['geld',{g:'Ausgaben',n:'Ausgaben',agg:'sum',month:1,f:v=>v.toLocaleString('de-DE',{style:'currency',currency:'EUR'})}],
['pille',{g:'Tablette',n:'Tablette genommen',agg:'sum',f:v=>nf(v,0)+(v===1?' Tag':' Tage'),day:d=>day(d).pill?1:null}],
['kre',{g:'Kreatin',n:'Kreatin genommen',agg:'sum',f:v=>nf(v,0)+(v===1?' Tag':' Tage'),day:d=>day(d).kre?1:null}],
['wasser',{g:'Wasser',n:'Getrunkenes Wasser',agg:'sum',avg:1,f:v=>nf(v/1000,2)+' l',day:d=>water(d)||null}],
['lesen',{g:'Lesen',n:'Gelesene Seiten',agg:'sum',avg:1,f:v=>nf(v,1)+' S.',day:pages}],
['buch',{g:'Lesen',n:'Beendete Bücher',agg:'sum',f:v=>nf(v,0),day:d=>S.books.filter(b=>b.done===d).length||null}],
...NUT.map(n=>['n.'+n[0],{g:'Ernährung',n:n[1],agg:'sum',avg:1,nut:1,f:v=>auto(v)+' '+n[2],day:d=>{const f=day(d).food;if(!f?.length)return null;const r=nutri(f,n[0]);inc=inc||r.inc;return r.v}}])];
return new Map(m)}
let inc=false;
function agg(m,vals,mode){vals=vals.filter(v=>v!==null);if(!vals.length)return null;const a=mode==='avg'&&m.avg?'avg':m.agg;return a==='max'?Math.max(...vals):a==='avg'?sum(vals)/vals.length:sum(vals)}

/* ---------- Diagramm ---------- */
let chartPts=[];
function chart(pts,m){chartPts=pts;const W=340,H=190,L=4,R=4,T=14,B=22,vs=pts.map(p=>p.v).filter(v=>v!==null);if(!vs.length)return'<p class="mut">Für diesen Zeitraum gibt es noch keine Einträge.</p>';
 const line=m.agg!=='sum';let hi=Math.max(...vs,0),lo=Math.min(0,...vs);if(m.free){hi=Math.max(...vs)+30;lo=Math.min(...vs)-30}if(hi===lo)hi=lo+1;
 const y=v=>T+(H-T-B)*(1-(v-lo)/(hi-lo)),w=(W-L-R)/pts.length,cx=i=>L+w*(i+.5),bw=Math.min(24,Math.max(2,w-3));let o='';
 for(const v of [lo,(lo+hi)/2,hi])o+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/>`;
 o+=`<text x="${L}" y="${T-4}">${esc(m.f(hi))}</text>`;
 if(line){let d='',on=false;pts.forEach((p,i)=>{if(p.v===null){on=false;return}d+=(on?'L':'M')+cx(i)+' '+y(p.v);on=true});o+=`<path d="${d}" fill="none" stroke="var(--acc)" stroke-width="2" stroke-linejoin="round"/>`;pts.forEach((p,i)=>{if(p.v!==null)o+=`<circle cx="${cx(i)}" cy="${y(p.v)}" r="4" fill="var(--acc)" stroke="var(--card)" stroke-width="1.5"/>`})}
 else pts.forEach((p,i)=>{if(!p.v)return;const a=y(Math.max(p.v,0)),h=Math.max(1,Math.abs(y(p.v)-y(0))),r=Math.min(4,bw/2,h),x=cx(i)-bw/2;o+=p.v>0?`<path fill="var(--acc)" d="M${x} ${a+h}V${a+r}Q${x} ${a} ${x+r} ${a}H${x+bw-r}Q${x+bw} ${a} ${x+bw} ${a+r}V${a+h}Z"/>`:`<rect fill="var(--acc)" x="${x}" y="${a}" width="${bw}" height="${h}"/>`});
 const step=pts.length>12?5:1;pts.forEach((p,i)=>{if(i%step===0)o+=`<text x="${cx(i)}" y="${H-6}" text-anchor="middle">${esc(p.s)}</text>`;o+=`<rect data-a="pt" data-i="${i}" x="${L+w*i}" y="0" width="${w}" height="${H}" fill="transparent"/>`});
 return`<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagramm: ${esc(m.n)}. Alle Werte stehen in der Liste darunter.">${o}</svg><p class="mut" id="read">Tippe ins Diagramm, um einen Wert abzulesen.</p>`}

/* ---------- Tagesbedarf für die Uhr (a = Startwinkel des Viertels) ---------- */
const GOALS=[
{k:'p',c:'PROT625',n:'Eiweiß',d:50,col:'#ee5a48',a:270,x:110,y:101,ic:'<path d="M-17 8C-14-14-9-14-9 0S-4 14-1 0 5-14 6 0 11 12 17-8"/>'},
{k:'c',c:'CHO',n:'Kohlenhydrate',d:260,col:'#e8d33f',a:0,x:190,y:101,ic:'<path d="M-8-1l7 4v8l-7 4-7-4V3zM8-1l7 4v8l-7 4-7-4V3zM0-15l7 4v8L0 1l-7-4v-8zM7-11l6-4"/>'},
{k:'f',c:'FAT',n:'Fett',d:70,col:'#62dc62',a:180,x:110,y:180,ic:'<path fill="currentColor" d="M-6-13c5 7 8 11 8 16a8 8 0 0 1-16 0c0-5 3-9 8-16zM10-14c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8zM10 2c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8z"/>'}];
const goal=g=>{const v=S.settings.goals?.[g.k];return typeof v==='number'&&v>0?v:g.d};
const typing=()=>q.trim().length>=2;
const polar=(a,R)=>{const t=a*Math.PI/180;return(150+R*Math.sin(t)).toFixed(1)+' '+(150-R*Math.cos(t)).toFixed(1)};
const arc=(a,b)=>`M${polar(a,99)}A99 99 0 ${b-a>180?1:0} 1 ${polar(b,99)}`;
function need(tot){const o=GOALS.map(g=>{const t=tot(g.c),v=t.v||0;return{...g,inc:t.inc,r:v/goal(g),t:nf(v,0),gt:nf(goal(g),0)+' g'}}),w=water(cur);
 o.push({n:'Wasser',col:'#6cc4ea',a:90,x:190,y:180,ic:'<path d="M-10-14h20l-3 28H-7zM-9-4c4-3 6 2 9 0s5-2 9 0"/>',r:w/3000,t:nf(w/1000,2),gt:'3 l'});
 return o.map(e=>({...e,ic:e.ic.replace('currentColor',e.col),pc:Math.round(e.r*100)}))}

/* ---------- Tagesbedarf: [Kürzel, Menge in der Einheit aus NUT] ----------
   Vitamine und Mineralstoffe: Verordnung (EU) Nr. 1169/2011, Anhang XIII. Natrium: dort 6 g Salz = 2.400 mg (Obergrenze).
   Ballaststoffe, Cholin, EPA+DHA: EFSA. Omega-6: EFSA, 4 % der Energie bei 2.000 kcal. */
const REF={FIBT:['Ballast',25],VITA:['A',800],THIA:['B1',1.1],RIBF:['B2',1.4],NIAEQ:['B3',16],PANTAC:['B5',6],VITB6:['B6',1.4],BIOT:['B7',50],FOL:['B9',200],VITB12:['B12',2.5],VITC:['C',80],VITD:['D',5],VITE:['E',12],VITK:['K',75],
CA:['Ca',800],MG:['Mg',375],K:['K',2000],P:['P',700],CLD:['Cl',800],NA:['Na',2400],FE:['Fe',14],ZN:['Zn',10],ID:['I',150],SE:['Se',55],CU:['Cu',1],MN:['Mn',2],CR:['Cr',40],MO:['Mo',50],FD:['F',3500],FAPUN6:['Ω-6',9],CHOLIN:['Cholin',400]};
const MAXREF='NA';
const refOf=c=>GOALS.some(g=>g.c===c)?goal(GOALS.find(g=>g.c===c)):REF[c]?.[1];
const PAGES=[{t:'Makros und Wasser'},{t:'Mineralstoffe',col:'#f3a552',c:['CA','MG','K','P','CLD','NA']},{t:'Spurenelemente',col:'#bda2f7',c:['FE','ZN','ID','SE','CU','MN','CR','MO','FD']},{t:'Vitamine',col:'#a5dc5a',c:['VITA','THIA','RIBF','NIAEQ','PANTAC','VITB6','BIOT','FOL','VITB12','VITC','VITD','VITE','VITK']},{t:'Weitere',col:'#5cd6c8',c:['FIBT','EPADHA','FAPUN6','CHOLIN']}];
let wp=0,wsel=null,wseg=[],dq='';
const draft=()=>{const d=S.settings.draft;return isObj(d)&&Array.isArray(d.items)?d:null};
const mkDraft=()=>draft()||(S.settings.draft={name:'',portions:1,items:[]});
function segs(pg,tot){return pg.c.map(c=>{let t,n,u,sh,g;if(c==='EPADHA'){const a=tot('F20:5CN3'),b=tot('F22:6CN3');t={v:a.v===null&&b.v===null?null:((a.v||0)+(b.v||0))*1000,inc:a.inc||b.inc};n='Omega-3 (EPA + DHA)';u='mg';sh='Ω-3';g=250}else{t=tot(c);n=NM[c][1];u=NM[c][2];[sh,g]=REF[c]}
 return{n,u,sh,g,v:t.v,inc:t.inc,max:c===MAXREF,r:t.v===null?null:t.v/g}})}

/* ---------- Vorschläge: [Code, Name, Gramm, Portion, v vegan | e vegetarisch | t Fisch oder Fleisch] ----------
   Bewusst ohne Leber (sehr viel Vitamin A) und Grapefruit (Wechselwirkung mit Medikamenten). */
const SUG=`T410072|Lachs, gegrillt|125|1 Filet|t
T107172|Makrele, gegrillt|125|1 Filet|t
T420172|Forelle, gegrillt|125|1 Filet|t
T105172|Sardinen, gegrillt|100|1 kleine Portion|t
T204172|Kabeljau, gegrillt|125|1 Filet|t
T207172|Seelachs, gegrillt|125|1 Filet|t
T121172|Thunfisch, gegrillt|125|1 Steak|t
T753132|Garnelen, gekocht|100|1 kleine Portion|t
T792132|Miesmuscheln, gekocht|100|1 kleine Portion|t
V416172|Hähnchenbrustfilet, gegrillt|150|1 Filet|t
V486172|Putenbrust, gegrillt|150|1 Schnitzel|t
U216172|Rinderfiletsteak, gegrillt|150|1 Steak|t
E111132|Eier, gekocht|110|2 Stück|e
M713100|Magerquark|250|1 Becher|e
M710100|Skyr|200|1 Schale|e
M711100|Körniger Frischkäse, mager|200|1 Becher|e
M141300|Naturjoghurt|200|1 Schale|e
M130200|Kefir, fettarm|250|1 Glas|e
M111200|Milch, 1,5 % Fett|250|1 Glas|e
M304600|Emmentaler|50|2 Scheiben|e
M402400|Gouda, 30 % Fett i. Tr.|50|2 Scheiben|e
M012200|Feta|50|1 Stück|e
H861000|Tofu|150|1 Portion|v
H730132|Linsen, gekocht|200|1 Teller|v
G770432|Kichererbsen, gekocht|150|1 Portion|v
H742132|Kidneybohnen, gekocht|150|1 Portion|v
G760132|Grüne Erbsen, gekocht|150|1 Portion|v
C133000|Haferflocken|60|1 Schale|v
B101000|Vollkornbrot|100|2 Scheiben|v
C351032|Vollkornreis, gekocht|180|1 Portion|v
C118032|Quinoa, gekocht|180|1 Portion|v
C334032|Hirse, gekocht|180|1 Portion|v
E500032|Vollkornnudeln, gekocht|200|1 Teller|v
K120134|Kartoffeln, gekocht|240|3 Stück|v
K420132|Süßkartoffel, gekocht|200|1 Portion|v
C114000|Weizenkeime|16|2 Esslöffel|v
F503100|Banane|120|1 Stück|v
F110100|Apfel|150|1 Stück|v
F603100|Orange|150|1 Stück|v
F606100|Mandarinen|120|2 Stück|v
F514100|Kiwis|150|2 Stück|v
F301100|Erdbeeren|150|1 Schale|v
F304100|Heidelbeeren|125|1 Schale|v
F302100|Himbeeren|125|1 Schale|v
F516100|Mango|150|1/2 Stück|v
F502100|Avocado|80|1/2 Stück|v
F201400|Getrocknete Aprikosen|32|4 Stück|v
F504400|Datteln|32|4 Stück|v
G312132|Brokkoli, gekocht|200|1 Portion|v
G210132|Spinat, gekocht|150|1 Portion|v
G322132|Grünkohl, gekocht|150|1 Portion|v
G332132|Rosenkohl, gekocht|150|1 Portion|v
G311132|Blumenkohl, gekocht|200|1 Portion|v
G543100|Rote Paprika, roh|150|1 Stück|v
G620100|Karotten, roh|120|2 Stück|v
G561100|Tomaten|150|2 Stück|v
G104100|Feldsalat|60|1 Schale|v
G130100|Rucola|50|1 Schale|v
G613132|Rote Bete, gekocht|150|1 Portion|v
G470152|Lauch, gedünstet|150|1 Portion|v
K701152|Champignons, gedünstet|150|1 Portion|v
K713152|Pfifferlinge, gedünstet|120|1 Portion|v
H120100|Walnüsse|30|1 Handvoll|v
H210100|Mandeln|30|1 Handvoll|v
H130100|Haselnüsse|30|1 Handvoll|v
H170100|Cashewkerne|30|1 Handvoll|v
H110600|Erdnüsse, geröstet|30|1 Handvoll|v
H430100|Sonnenblumenkerne|20|2 Esslöffel|v
H310100|Kürbiskerne|20|2 Esslöffel|v
H410400|Leinsamen, geschrotet|20|2 Esslöffel|v
H480100|Chia-Samen|10|1 Esslöffel|v
H420100|Sesam|10|1 Esslöffel|v
C660000|Haferdrink|250|1 Glas|v
H841100|Sojadrink|250|1 Glas|v`.split('\n').map(l=>{const[c,n,g,p,d]=l.split('|');return{c,n,g:+g,p,d}});
let skip=new Set();
const nosug=()=>Array.isArray(S.settings.nosug)?S.settings.nosug:[];
function suggest(tot){// Fluorid zählt nicht mit: über Lebensmittel kaum zu decken.
 // offene Mengen je Nährstoff, danach nacheinander das Lebensmittel, das am meisten davon deckt
 const add=(c,k,g)=>k==='EPADHA'?((fval(c,'F20:5CN3')||0)+(fval(c,'F22:6CN3')||0))*10*g:(fval(c,k)||0)*g/100;
 const T=[...GOALS.map(g=>({k:g.c,n:g.n,g:goal(g),v:tot(g.c).v||0,w:{p:2.5,c:1,f:.5}[g.k]})),...PAGES.slice(1).flatMap(pg=>segs(pg,tot).map((e,i)=>({k:pg.c[i],n:e.n.replace('Omega-3 (EPA + DHA)','Omega-3').replace(/ \(.*/,'').replace('-Fettsäuren',''),g:e.g,v:e.v||0,w:e.max||pg.c[i]==='FD'?0:pg.c[i]==='FAPUN6'?.5:1})))].filter(t=>t.k!=='SE'&&t.k!=='CHOLIN');
 const miss=T.filter(t=>t.w&&t.v<t.g).sort((a,b)=>a.v/a.g-b.v/b.g),eaten=new Set(flat(day(cur).food||[]).map(f=>f.c)),diet=S.settings.diet,no=nosug(),late=new Set([1,2].flatMap(i=>flat(day(addDay(cur,-i)).food||[]).map(f=>f.c)));
 const pool=SUG.filter(f=>FMAP[f.c]&&!eaten.has(f.c)&&!no.includes(f.c)&&!skip.has(f.c)&&(diet==='v'?f.d==='v':diet==='e'?f.d!=='t':true)),out=[],now=T.map(t=>t.v);
 while(out.length<3){let best=null;for(const f of pool){if(out.some(o=>o.c===f.c))continue;let sc=0;const hit=[];T.forEach((t,i)=>{const a=add(f.c,t.k,f.g);if(t.w){const gain=Math.min(a,Math.max(0,t.g-now[i]))/t.g;sc+=gain*t.w;if(gain>=.05)hit.push({n:t.n,gain:gain*t.w,pc:Math.round(a/t.g*100)})}
   if(t.k==='FAT'||t.k==='CHO'||t.k===MAXREF)sc-=4*(Math.max(0,now[i]+a-t.g)-Math.max(0,now[i]-t.g))/t.g});if(late.has(f.c)&&sc>0)sc*=.6;if(!best||sc>best.sc)best={...f,sc,hit}}
  if(!best||best.sc<.15||!best.hit.length)break;best.hit=best.hit.sort((a,b)=>b.gain-a.gain).slice(0,3);out.push(best);T.forEach((t,i)=>now[i]+=add(best.c,t.k,best.g))}
 return{out,miss,rest:pool.length}}

/* ---------- Bodybuilder ----------
   Steigerung = an einem Tag mehr Gewicht als je zuvor bei dieser Übung oder mehr Wiederholungen mit einem schon benutzten Gewicht.
   Zählt je Übung und Tag einmal. Der erste Tag einer Übung ist der Startwert. Alles wird aus den Sätzen berechnet, nichts extra gespeichert. */
function gains(){const byEx={},out=[];for(const w of [...S.workouts].sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0))for(const s of w.sets){const e=byEx[s.e]||(byEx[s.e]={});(e[w.date]||(e[w.date]=[])).push({...s,type:w.type})}
 for(const id in byEx){const best=new Map();let max=null;for(const d of Object.keys(byEx[id]).sort()){const l=byEx[id][d];if(max!==null){const up=l.filter(s=>s.w>max).sort((a,b)=>b.w-a.w)[0],rep=l.filter(s=>best.has(s.w)&&s.r>best.get(s.w)).sort((a,b)=>b.w-a.w)[0],h=up||rep;if(h)out.push({e:id,d,type:h.type,txt:up?`+${nf(up.w-max,2)} kg`:`+${rep.r-best.get(rep.w)} Wdh. mit ${nf(rep.w,2)} kg`})}
  for(const s of l){max=Math.max(max??0,s.w);best.set(s.w,Math.max(best.get(s.w)||0,s.r))}}}
 return out.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0)}
const RANK=[[0,'Frischling'],[5,'Motiviert'],[15,'In Form'],[35,'Athlet'],[70,'Kraftpaket'],[120,'Maschine']];
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
let grew=false;
let ct;function cheer(h){const c=$('#cheer');c.innerHTML=h;c.classList.add('on');clearTimeout(ct);ct=setTimeout(()=>{c.classList.remove('on');c.innerHTML=''},2600)}
function limb(x1,y1,a,x2,y2,b,m){const dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy),nx=-dy/L,ny=dx/L,f=n=>n.toFixed(1),q=.42,mx=x1+dx*q,my=y1+dy*q,c=2*m-(a+b)/2;
 return`M${f(x1+nx*a)} ${f(y1+ny*a)}Q${f(mx+nx*c)} ${f(my+ny*c)} ${f(x2+nx*b)} ${f(y2+ny*b)}A${f(b)} ${f(b)} 0 0 0 ${f(x2-nx*b)} ${f(y2-ny*b)}Q${f(mx-nx*c)} ${f(my-ny*c)} ${f(x1-nx*a)} ${f(y1-ny*a)}A${f(a)} ${f(a)} 0 0 0 ${f(x1+nx*a)} ${f(y1+ny*a)}Z`}
function builder(nO,nU){const u=1-Math.exp(-nO/28),l=1-Math.exp(-nU/28),L=(a,b,t)=>a+(b-a)*t,sk='#d9976a',sd='#b8754b',sw=L(25,54,u),ww=L(19,27,u),hx=L(10,19,l),hw=Math.max(ww,hx+L(8,13,l)),k=L(.8,1,(u+l)/2),
 ex=sw+L(7,17,u),ey=152,hy=194,pl=L(7,17,u),pw=L(5,9,u),st=calm();
 const leg=`<path d="${limb(hx,200,L(8,16,l),hx+5,248,L(5.5,9,l),L(8.5,19,l))}" fill="${sk}"/><path d="${limb(hx+5,246,L(5.5,9,l),hx+7,290,L(4,5.5,l),L(6.5,13,l))}" fill="${sk}"/><path d="M${hx+4} ${216}q${L(3,8,l)} 12 1 24" fill="none" stroke="${sd}" stroke-width="2" stroke-linecap="round" opacity="${l}"/><path d="M${hx-1} 300v-6a7 7 0 0 1 14-1c6 1 9 3 9 7z" fill="#eef2ff"/><path d="M${hx-1} 300h23" stroke="#7fb0ff" stroke-width="3"/>`;
 const arm=`<path d="${limb(sw,112,L(7,15,u),ex,ey,L(4.5,8,u),L(6.5,17,u))}" fill="${sk}"/><g><path d="${limb(ex,ey,L(4.5,8,u),ex+2,hy,L(3.5,5.5,u),L(5.5,11,u))}" fill="${sk}"/><circle cx="${ex+2}" cy="${hy+2}" r="${L(5.5,7.5,u)}" fill="${sk}"/><path d="M${ex+2-pl-4} ${hy+3}h${2*pl+8}" stroke="#c9cbd6" stroke-width="4" stroke-linecap="round"/><rect x="${ex+2-pl-pw/2}" y="${hy+3-pl}" width="${pw}" height="${2*pl}" rx="2.5" fill="#50545e"/><rect x="${ex+2+pl-pw/2}" y="${hy+3-pl}" width="${pw}" height="${2*pl}" rx="2.5" fill="#50545e"/><path d="M${ex-3} ${hy+1}h10" stroke="${sd}" stroke-width="5" stroke-linecap="round"/>${st?'':`<animateTransform attributeName="transform" type="rotate" values="0 ${ex} ${ey};-148 ${ex} ${ey};-148 ${ex} ${ey};0 ${ex} ${ey};0 ${ex} ${ey}" keyTimes="0;.36;.5;.88;1" calcMode="spline" keySplines=".4 0 .2 1;0 0 1 1;.4 0 .4 1;0 0 1 1" dur="2.8s" repeatCount="indefinite"/>`}</g><circle cx="${sw-1}" cy="110" r="${L(8,18,u)}" fill="${sk}"/><path d="M${sw-L(6,12,u)} ${110+L(6,14,u)}q${L(5,11,u)} ${L(3,6,u)} ${L(10,22,u)} -2" fill="none" stroke="${sd}" stroke-width="2" stroke-linecap="round" opacity="${.25+.7*u}"/>`;
 const two=h=>`<g>${h}</g><g transform="scale(-1 1)">${h}</g>`,abs=[146,157,168].map(y=>`M${-L(6,10,u)} ${y}q${L(3,5,u)} 2.500 ${L(5,8.5,u)} 0M${L(6,10,u)} ${y}q${-L(3,5,u)} 2.500 ${-L(5,8.5,u)} 0`).join('');
 return`<svg class="bb${grew?' grew':''}" viewBox="0 32 300 278" role="img" aria-label="Dein Bodybuilder nach ${nO+nU} Steigerungen"><ellipse cx="150" cy="301" rx="${L(45,82,(u+l)/2)}" ry="6" fill="#000" opacity=".35"/><g transform="translate(150 300) scale(${k.toFixed(3)}) translate(0 -300)">${two(leg)}
 <path d="M${-hw} 180H${hw}L${hx+L(10,21,l)} 222L${L(2,3,l)} 224L0 208L${-L(2,3,l)} 224L${-hx-L(10,21,l)} 222Z" fill="#cf5428"/><path d="M${-hw} 180H${hw}v7H${-hw}z" fill="#b5441f"/>
 <g>${st?'':'<animateTransform attributeName="transform" type="translate" values="0 0;0 -1.500;0 0" dur="2.800s" repeatCount="indefinite"/>'}
 <path d="M${-L(6,10,u)} 74V94L${-sw+4} ${L(104,100,u)}V112H${sw-4}V${L(104,100,u)}L${L(6,10,u)} 94V74Z" fill="${sd}"/>
 <path d="M${-sw} 104Q0 ${L(94,88,u)} ${sw} 104Q${sw+L(-2,3,u)} ${L(135,132,u)} ${ww} 164L${hw} 183H${-hw}L${-ww} 164Q${-sw-L(-2,3,u)} ${L(135,132,u)} ${-sw} 104Z" fill="${sk}"/>
 <g fill="none" stroke="${sd}" stroke-width="2.200" stroke-linecap="round"><path d="M0 106V${L(124,132,u)}M0 ${L(124,132,u)}Q${sw*.45} ${L(127,142,u)} ${sw*.78} ${L(118,122,u)}M0 ${L(124,132,u)}Q${-sw*.45} ${L(127,142,u)} ${-sw*.78} ${L(118,122,u)}" opacity="${.35+.6*u}"/><path d="M0 140V176${abs}" opacity="${Math.max(0,u*1.2-.1).toFixed(2)}"/></g>
 ${two(arm)}
 <path d="M${-L(6,10,u)} 80h${2*L(6,10,u)}v14q${-L(6,10,u)} 6 ${-2*L(6,10,u)} 0z" fill="${sk}"/><circle cy="62" r="19" fill="${sk}"/><circle cx="-19" cy="64" r="4" fill="${sk}"/><circle cx="19" cy="64" r="4" fill="${sk}"/><path d="M-19 58Q-22 38 0 38T19 58Q10 50 0 51T-19 58Z" fill="#3a2418"/><path d="M-19.500 54Q0 46 19.500 54v6Q0 52-19.500 60Z" fill="#cf5428"/>
 <circle cx="-7" cy="65" r="2.200" fill="#25150d"/><circle cx="7" cy="65" r="2.200" fill="#25150d"/><path d="M-6 73q6 5 12 0" fill="none" stroke="#25150d" stroke-width="2" stroke-linecap="round"/></g></g>${grew?'<text class="plus" x="236" y="66" text-anchor="middle" font-size="24" font-weight="700" fill="#66d9a3">+1</text>':''}</svg>`}

/* ---------- Ansichten ---------- */
let route=['home'],cur=today(),seen=today(),wt=null,A={m:'gym.n',p:'woche',d:today(),mode:'sum'},wk=today(),q='',moneyY=new Date().getFullYear();
const IC={sport:'<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>',schlaf:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',geld:'<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M16 15h2"/>',pille:'<rect x="2.5" y="8" width="19" height="8" rx="4"/><path d="M12 8v8"/>',essen:'<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7h-3V7c0-2 1.500-4 3-4z"/>',wasser:'<path d="M12 3s6.500 7 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 10 12 3 12 3z"/>',kreatin:'<path d="M7 3h10v4H7zM6 7h12v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zM9.500 14h5"/>',lesen:'<path d="M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14"/>'};
const NAME={sport:'Sport',schlaf:'Schlaf',geld:'Ausgaben',pille:'Tablette',essen:'Ernährung',wasser:'Wasser',kreatin:'Kreatin',lesen:'Lesen'};
const head=(t,back='home',ex='')=>`<div class="bar"><button class="back" data-a="go" data-r="${back}" aria-label="Zurück">‹ Zurück</button><h1>${esc(t)}</h1>${ex}</div>`;
const dlabel=d=>d===today()?'Heute':d===add(today(),-1)?'Gestern':df(d,{weekday:'short',day:'numeric',month:'long'});
const pager=(l,a,next)=>`<div class="row card" style="padding:4px"><button class="x f0" data-a="${a}" data-n="-1" aria-label="Zurückblättern">‹</button><b style="text-align:center">${esc(l)}</b><button class="x f0" data-a="${a}" data-n="1" aria-label="Weiterblättern" ${next?'':'disabled style="opacity:.3"'}>›</button></div>`;
const dayp=()=>pager(dlabel(cur),'day',cur<today());
const stat=(m)=>`<button class="wide" data-a="stat" data-m="${m}">Auswertung ansehen</button>`;

const V={
home(){const t=today(),x=day(t),ws=monday(t),n=[...Array(7)].filter((_,i)=>trained(add(ws,i))).length,s=slept(x.sleep),k=x.food?.length?nutri(x.food,'ENERCC'):null,mo=S.money[t.slice(0,7)],b=S.books.filter(b=>!b.done).pop(),pg=pages(t);
 const st={sport:[`${n} von 4 diese Woche`,n>=4],schlaf:[s?hm(s)+' Stunden':'Noch offen',!!s],geld:[mo!==undefined?mo.toLocaleString('de-DE',{style:'currency',currency:'EUR'})+' im '+df(t,{month:'long'}):df(t,{month:'long'})+' noch offen',false],pille:[x.pill?'Genommen ✓':'Noch offen',!!x.pill],essen:[k?.v!=null&&FOODS?nf(k.v,0)+' kcal':'0 kcal',false],wasser:[`${nf(water(t)/1000,2)} von 3 Litern`,water(t)>=3000],kreatin:[x.kre?'Genommen ✓':'Noch offen',!!x.kre],lesen:[b?`${b.title}: S. ${curPage(b)}${pg?` (+${pg} heute)`:''}`:'Kein Buch aktiv',false]};
 const last=S.settings.backup||S.settings.since,due=Object.keys(S.days).length&&(dt(t)-dt(last))/864e5>=30;
 return`<div class="bar"><h1>Mein Jahr<div class="mut" style="font-weight:400">${df(t,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div></h1><button data-a="go" data-r="mehr">Einstellungen</button></div>
 ${broken?'<div class="card warn">Die gespeicherten Daten sind nicht lesbar. Spiele unter Einstellungen eine Sicherung ein. Bis dahin wird nichts überschrieben.</div>':''}
 ${due?'<button class="card wide warn" data-a="go" data-r="mehr" style="text-align:left">Deine letzte Sicherung ist über 30 Tage her. Jetzt Daten sichern ›</button>':''}
 <div class="tiles">${Object.keys(NAME).map(r=>`<button class="tile" data-a="open" data-r="${r}"><svg viewBox="0 0 24 24" aria-hidden="true">${IC[r]}</svg><b>${NAME[r]}</b><span class="${st[r][1]?'ok':''}">${esc(st[r][0])}</span></button>`).join('')}</div>
 <div class="row"><button data-a="go" data-r="woche">Wochenrückblick</button><button data-a="go" data-r="stat">Auswertung</button></div>`},

pille(){const p=day(cur).pill;return head('Tablette')+dayp()+`<button class="check" data-a="pill" aria-pressed="${!!p}">${p?`✓ Genommen${/^\d\d:\d\d$/.test(p)?` um ${p} Uhr`:''}`:'Tablette genommen?'}</button><p class="mut">${p?'Noch einmal tippen, um den Haken zu entfernen.':'Antippen, sobald du sie genommen hast.'}</p>
 <div class="card"><h3>Tägliche Erinnerung</h3><label><span>Uhrzeit</span><input type="time" data-c="remind" value="${esc(S.settings.remind)}"></label><button class="p wide" data-a="ics">Kalendertermin erstellen</button>
 <p class="mut">Erstellt einen täglichen Termin mit Alarm. Übernimm ihn danach in deinen Kalender. Nach einer neuen Uhrzeit: alten Termin im Kalender löschen und neu erstellen.</p>
 <details><summary>Es klappt nicht?</summary><p class="mut">Lege in der iPhone-App „Erinnerungen“ eine tägliche Erinnerung „Tablette nehmen“ mit deiner Uhrzeit an. Das wirkt genauso.</p></details></div>`+stat('pille')},

kreatin(){const p=day(cur).kre;return head('Kreatin')+dayp()+`<button class="check" data-a="kre" aria-pressed="${!!p}">${p?'✓ Genommen':'Kreatin genommen?'}</button>`+stat('kre')},

wasser(){const w=water(cur);return head('Wasser')+dayp()+`<div class="card"><div class="big">${nf(w/1000,2)} l</div><div class="mut">${w>=3000?'<span class="ok">✓ Ziel von 3 Litern erreicht</span>':`noch ${nf((3000-w)/1000,2)} l bis 3 Liter`}</div><div class="meter"><i style="width:${Math.min(100,w/30)}%"></i></div><div class="row"><button class="p" data-a="water" data-n="250">+250 ml</button><button class="p" data-a="water" data-n="500">+500 ml</button></div>${w?'<button class="wide" data-a="wundo">Letzten Eintrag rückgängig</button>':''}</div>`+stat('wasser')},

schlaf(){const s=day(cur).sleep||{},sc=(k,n,a,b)=>`<div class="card"><h3>${n}</h3><div class="scale" role="group" aria-label="${n}">${[1,2,3,4,5].map(i=>`<button data-a="scale" data-k="${k}" data-n="${i}" aria-pressed="${s[k]===i}">${i}</button>`).join('')}</div><div class="row mut"><span>1 = ${a}</span><span style="text-align:right">5 = ${b}</span></div></div>`;
 return head('Schlaf')+dayp()+`<p class="mut">Die Nacht zählt zu dem Tag, an dem du aufwachst.</p><div class="card"><div class="row"><label><span>Eingeschlafen</span><input type="time" data-c="bed" value="${esc(s.bed)}"></label><label><span>Aufgewacht</span><input type="time" data-c="wake" value="${esc(s.wake)}"></label></div><div id="dur">${V._dur(s)}</div></div>`
 +sc('druck','Einschlafdruck','kaum müde','sehr müde')+sc('grueb','Grübeln vor dem Schlafen','gar nicht','sehr viel')+sc('erh','Erholung am Tag danach','gar nicht erholt','sehr erholt')+stat('schlaf.h')},
_dur(s){const m=slept(s);return m?`Geschlafen: <b>${hm(m)} Stunden</b>`:'<span class="mut">Die Dauer wird automatisch berechnet.</span>'},

geld(){const now=new Date();let r='';for(let m=11;m>=0;m--){const k=`${moneyY}-${p2(m+1)}`;if(k>today().slice(0,7))continue;const v=S.money[k];r+=`<label class="li"><span class="g" style="color:var(--ink);font-size:16px;margin:0">${df(k+'-01',{month:'long'})}</span><input class="num" style="width:150px;text-align:right" inputmode="decimal" placeholder="0,00 €" data-c="money" data-k="${k}" value="${v!==undefined?v.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2}):''}"></label>`}
 const all=Object.entries(S.money).filter(([k])=>k.startsWith(moneyY+'-')).map(x=>x[1]);
 return head('Ausgaben')+pager(String(moneyY),'moneyY',moneyY<now.getFullYear())+`<div class="card"><div class="mut">Gesamt ${moneyY}</div><div class="big" id="moneysum">${sum(all).toLocaleString('de-DE',{style:'currency',currency:'EUR'})}</div></div><div class="card">${r}</div>`+stat('geld')},

sport(){const last=[...S.workouts].filter(w=>w.sets.length).sort((a,b)=>a.date<b.date?1:-1)[0];if(!wt)wt=S.workouts.find(w=>w.date===cur&&w.sets.length)?.type||(last?.type==='O'?'U':'O');
 const ses=S.workouts.find(w=>w.date===cur&&w.type===wt),ex=S.exercises.filter(e=>e.day===wt&&(!e.hidden||ses?.sets.some(s=>s.e===e.id)));
 return head('Sport')+dayp()+V._builder()+`<div class="seg"><button data-a="wt" data-t="O" aria-pressed="${wt==='O'}">Oberkörper</button><button data-a="wt" data-t="U" aria-pressed="${wt==='U'}">Unterkörper</button></div>`
 +ex.map(e=>{const sets=ses?.sets.filter(s=>s.e===e.id)||[],prev=S.workouts.filter(w=>w.date<cur&&w.sets.some(s=>s.e===e.id)).sort((a,b)=>a.date<b.date?1:-1)[0],ps=prev?.sets.filter(s=>s.e===e.id)||[],hint=ps[sets.length]||sets.at(-1)||ps.at(-1);
 return`<div class="card"><div class="row"><h3>${esc(e.name)}</h3><button class="x f0" data-a="exdel" data-id="${e.id}" aria-label="Übung ${esc(e.name)} entfernen">✕</button></div>${ps.length?`<p class="mut">Letztes Mal (${df(prev.date,{day:'numeric',month:'short'})}): ${ps.map(s=>`${nf(s.w,2)} kg × ${s.r}`).join(', ')}</p>`:''}
 ${sets.map((s,i)=>`<div class="li"><span class="g">Satz ${i+1}</span><b class="num">${nf(s.w,2)} kg × ${s.r}</b><button class="x" data-a="setdel" data-id="${s.id}" aria-label="Satz ${i+1} löschen">✕</button></div>`).join('')}
 <form data-f="set" data-id="${e.id}"><div class="row" style="align-items:end"><label><span>Gewicht (kg)</span><input name="w" inputmode="decimal" autocomplete="off" value="${hint?nf(hint.w,2).replace(/\./g,''):''}"></label><label><span>Wiederh.</span><input name="r" inputmode="numeric" autocomplete="off" value="${hint?hint.r:''}"></label><button class="p f0" style="margin-bottom:10px">+ Satz</button></div></form></div>`}).join('')
 +`<form class="card" data-f="ex"><h3>${ex.length?'Übung hinzufügen':'Lege deine erste Übung an'}</h3><div class="row"><input name="n" maxlength="60" placeholder="${wt==='O'?'z. B. Bankdrücken':'z. B. Kniebeugen'}" aria-label="Name der Übung" autocomplete="off"><button class="p f0">Anlegen</button></div></form>`+stat('gym.n')},

_builder(){const g=gains(),n=g.length,o=g.filter(x=>x.type==='O').length,i=RANK.findLastIndex?RANK.findLastIndex(x=>n>=x[0]):RANK.filter(x=>n>=x[0]).length-1,nx=RANK[i+1],la=g.at(-1),h=builder(o,n-o);
 return`<div class="card bbc">${h}<h3>${RANK[i][1]}</h3><div>${n} ${n===1?'Steigerung':'Steigerungen'}${nx?` <span class="mut">· noch ${nx[0]-n} bis „${nx[1]}“</span>`:''}</div><div class="mut">Oberkörper ${o} · Unterkörper ${n-o}</div>${la?`<div class="mut">Zuletzt: ${esc(S.exercises.find(e=>e.id===la.e)?.name||'Übung')} ${la.txt}</div>`:'<div class="mut">Dein erstes Training einer Übung ist der Startwert. Danach wächst er mit jeder Steigerung: mehr Gewicht oder mehr Wiederholungen.</div>'}</div>`},

essen(){if(FOODS===null)return head('Ernährung')+'<p class="mut">Lebensmittel werden geladen …</p>';
 if(route[1]==='neu')return V._newfood();if(route[1]==='menge'||route[1]==='zutat'&&draft())return V._amount();if(route[1]==='gericht')return V._dish();if(route[1]==='portion')return V._portion();
 const f=day(cur).food||[],tot=c=>nutri(f,c);
 return head('Ernährung')+dayp()+(FOODS===false?'<div class="card warn">Die Lebensmittelliste konnte nicht geladen werden. Öffne die App einmal mit Internet neu.</div>':'')
 +`<input type="search" id="q" placeholder="Lebensmittel suchen" aria-label="Lebensmittel suchen" autocomplete="off" value="${esc(q)}"><div id="res" class="card" style="margin-top:8px" ${typing()?'':'hidden'}>${typing()?V._res():''}</div>
 ${V._watch(tot)}
 <div class="card macro">${[['kcal',nf(tot('ENERCC').v||0,0),tot('ENERCC').inc,'','transparent'],...need(tot).map(x=>[x.k==='c'?'Kohlenh.':x.n,x.t,x.inc,'von '+x.gt,x.col])].map(x=>`<div style="border-top:3px solid ${x[4]}"><b class="num">${x[1]}${x[2]?'*':''}</b><span>${x[0]}</span><span>${x[3]}</span></div>`).join('')}</div>
 ${V._sug(tot)}
 <details class="card" style="padding:4px 16px"><summary>Tagesziele anpassen</summary>${GOALS.map(g=>`<label><span>${g.n} (g)</span><input inputmode="decimal" autocomplete="off" data-c="goal" data-k="${g.k}" value="${nf(goal(g)).replace(/\./g,'')}"></label>`).join('')}<p class="mut">Voreingestellt sind die EU-Referenzwerte für einen durchschnittlichen Erwachsenen (2.000 kcal). Dein Bedarf kann anders sein. Das Wasserziel ist 3 Liter.</p></details>
 <div class="card" id="rec" ${typing()?'hidden':''}>${typing()?'':V._res()}</div>
 <h2>Gegessen</h2><div class="card">${f.map(e=>`<div class="li"><button class="li" style="border:0" data-a="edit" data-id="${e.id}"><span class="g">${esc(ename(e))}<br><span class="mut">${e.u&&e.q>0?esc(uq(e.u,e.q))+' · ':''}${nf(e.g,0)} g</span></span><span class="num">${kcalOf([e])} kcal</span></button><button class="x" data-a="fdel" data-id="${e.id}" aria-label="${esc(ename(e))} löschen">✕</button></div>`).join('')||'<span class="mut">Noch nichts eingetragen.</span>'}${f.filter(e=>!e.items).length>1?'<button class="wide" data-a="dishnew">Daraus ein Gericht machen</button>':''}</div>
 <h2>Alle Nährstoffe</h2><div class="card">${GROUPS.map(g=>`<details><summary>${g[0]}</summary>${g[1].map(n=>{const r=tot(n[0]),g=refOf(n[0]);return`<div class="li"><span class="g">${n[1]}${g?`<br><span class="mut">${n[0]===MAXREF?'höchstens':'Tagesbedarf'} ${auto(g)} ${n[2]}</span>`:''}</span><span class="num ${r.v===null?'mut':''}" style="text-align:right">${r.v===null?'keine Daten':auto(r.v)+' '+n[2]+(r.inc?'*':'')}${g&&r.v!==null?`<br><span class="mut">${Math.round(r.v/g*100)} %</span>`:''}</span></div>`}).join('')}</details>`).join('')}<p class="mut">* Unvollständig: Für mindestens ein Lebensmittel fehlt dieser Wert.</p><p class="mut">Der Tagesbedarf ist ein Richtwert für Erwachsene und kann je nach Alter, Geschlecht und Training abweichen. EPA und DHA: zusammen 250 mg. Für Aminosäuren, Carotinoide und Polyphenole gibt es hier keinen Richtwert.</p></div>`+stat('n.ENERCC')},
_res(){const li=(c,n,o)=>`<button class="li" data-a="pick" data-c="${esc(c)}"><span class="g">${esc(n)}${o?' <span class="mut">(eigenes)</span>':''}</span><span class="mut num">${fval(c,'ENERCC')===null?'–':nf(fval(c,'ENERCC'),0)} kcal/100 g</span></button>`;
 const nw='<button class="wide" data-a="newfood">Eigenes Lebensmittel anlegen</button>',dl=l=>l.map(d=>`<button class="li" data-a="dishpick" data-id="${d.id}"><span class="g">${esc(d.name)} <span class="mut">(Gericht)</span></span><span class="mut num">${kcalOf(scale(d.items,1/d.portions))} kcal/Portion</span></button>`).join('');
 if(q.trim().length<2){const rec=[...new Set(Object.keys(S.days).sort().reverse().slice(0,30).flatMap(d=>[...(S.days[d].food||[])].reverse().map(e=>e.c)))].filter(c=>(FMAP[c]||own(c))&&!own(c)?.hidden).slice(0,6);return`<h3>Meine Gerichte</h3>${dl(dishes())||'<div class="mut">Stell dir einmal zusammen, was du oft isst, und trag es danach auf einmal ein.</div>'}<button class="wide" data-a="dishnew" style="margin-bottom:18px">${draft()&&!draft().id?'Angefangenes Gericht fortsetzen':'Neues Gericht'}</button>`+(rec.length?'<h3>Zuletzt gegessen</h3>'+rec.map(c=>li(c,fname(c),own(c))).join(''):'<div class="mut">Gib mindestens zwei Buchstaben ein.</div>')+nw}
 const r=search(q),t=norm(q.trim()).split(/[\s,]+/),ds=dishes().filter(d=>t.every(x=>norm(d.name).includes(x)));return dl(ds)+(r.length?r.map(f=>li(f.c,f.name,f.own)).join(''):ds.length?'':'<div class="mut">Nichts gefunden. Versuch ein einfacheres Wort oder leg es mit den Werten von der Packung selbst an.</div>')+nw},
_sug(tot){if(!FOODS||cur!==today())return'';const{out,miss}=suggest(tot),no=nosug(),any=(day(cur).food||[]).length,dt=S.settings.diet||'a';
 return`<div class="card" id="sug"><h3>Als Nächstes für dich</h3><div class="mut" style="margin-bottom:10px">${!any?'Heute ist noch alles offen. Damit kommst du am weitesten:':out.length?'Dir fehlt noch am meisten: '+esc(miss.slice(0,3).map(m=>m.n).join(', ')):skip.size?'Keine weiteren Vorschläge.':'Stark! Mit einem einzelnen Lebensmittel lässt sich heute kaum noch etwas verbessern.'}</div>
 ${out.map(f=>`<div class="li"><button class="li" style="border:0" data-a="sugadd" data-c="${f.c}" data-g="${f.g}"><span class="g"><b>${esc(f.n)}</b> <span class="mut" style="white-space:nowrap">${f.p} · ${f.g} g</span><br><span class="mut">${f.hit.map(h=>`<span style="white-space:nowrap"><span class="ok">${h.pc>100?'über 100':'+'+h.pc} %</span> ${esc(h.n)}</span>`).join(' · ')}</span></span></button><button class="x" data-a="sugno" data-c="${f.c}" aria-label="${esc(f.n)} nicht mehr vorschlagen">✕</button></div>`).join('')}
 ${out.length||skip.size?`<button class="wide" data-a="sugmore">${out.length?'Andere Vorschläge':'Von vorn beginnen'}</button>`:''}
 <details><summary>Vorschläge anpassen</summary><label><span>Ernährungsweise</span><select data-c="diet">${[['a','Alles'],['e','Vegetarisch'],['v','Vegan']].map(([k,n])=>`<option value="${k}" ${dt===k?'selected':''}>${n}</option>`).join('')}</select></label><p class="mut">Mit ✕ schlägt dir die App ein Lebensmittel nicht mehr vor, zum Beispiel weil du es nicht magst oder nicht verträgst.</p>${no.map(c=>{const f=SUG.find(x=>x.c===c);return f?`<div class="li"><span class="g">${esc(f.n)}</span><button data-a="sugyes" data-c="${f.c}">Wieder zulassen</button></div>`:''}).join('')}</details></div>`},
_shell(inner,label){const P=polar;return`<svg class="watch" viewBox="0 0 300 300" role="img" aria-label="${esc(label)}">
 <path d="M92 0h116l12 60H80zM80 240h140l-12 60H92z" fill="#b5441f"/><path d="M104 0h92l4 40H100zM100 260h100l-4 40h-92z" fill="#cf5428"/>
 <rect x="268" y="92" width="18" height="26" rx="6" fill="#b5441f"/><rect x="272" y="136" width="18" height="28" rx="6" fill="#4a4d55"/><rect x="268" y="182" width="18" height="26" rx="6" fill="#b5441f"/>
 <circle cx="150" cy="150" r="132" fill="#25272d"/><circle cx="150" cy="150" r="131" fill="none" stroke="#50545e" stroke-width="3"/>
 ${[...Array(24)].map((_,i)=>`<path d="M${P(i*15,121)}L${P(i*15,i%6?125:128)}" stroke="#7a7f8b" stroke-width="${i%6?1.5:3}"/>`).join('')}
 <circle cx="150" cy="150" r="115" fill="#0b0b24" stroke="#000" stroke-width="2"/>${inner}</svg>`},
_ring(a,b,r,col){return`<path d="${arc(a,b)}" fill="none" stroke="${col}" stroke-opacity=".2" stroke-width="18"/>${r>0?`<path d="${arc(a,a+(b-a)*Math.min(1,Math.max(.02,r)))}" fill="none" stroke="${col}" stroke-width="18"/>`:''}`},
_watch(tot){const x=need(tot);wseg=PAGES.map(g=>g.c?segs(g,tot):null);
 const first=V._shell(x.map(e=>`${V._ring(e.a+5,e.a+85,e.r,e.col)}<g transform="translate(${e.x} ${e.y})" fill="none" stroke="${e.col}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${e.ic}</g><text x="${e.x}" y="${e.y+31}" text-anchor="middle" fill="#eef2ff" font-size="15" font-weight="600">${e.pc} %</text>`).join('')+'<path d="M150 38V262M38 150H262" stroke="#c9cbd6" stroke-width="2"/>',x.map(e=>`${e.n}: ${e.pc} Prozent vom Tagesziel`).join(', '));
 const rest=PAGES.slice(1).map((g,k)=>{const p=k+1,l=wseg[p],w=360/l.length;return V._shell(l.map((e,i)=>{const a=i*w,m=polar(a+w/2,l.length>4?76:70).split(' ');return`${V._ring(a+1.5,a+w-1.5,e.r,g.col)}<text x="${m[0]}" y="${+m[1]+5}" text-anchor="middle" fill="${e.r===null?'#8088ad':'#eef2ff'}" font-size="${l.length>4?14:12}" font-weight="600">${e.sh}</text>`}).join('')
  +`<g id="wc${p}" text-anchor="middle">${V._center(p)}</g>`+l.map((e,i)=>`<path data-a="seg" data-p="${p}" data-i="${i}" d="M${polar(i*w,52)}L${polar(i*w,115)}A115 115 0 0 1 ${polar((i+1)*w,115)}L${polar((i+1)*w,52)}A52 52 0 0 0 ${polar(i*w,52)}Z" fill="transparent" style="cursor:pointer"/>`).join(''),g.t+'. '+l.map(e=>`${e.n}: ${e.r===null?'keine Daten':Math.round(e.r*100)+' Prozent'}`).join(', '))});
 return`<div class="wnav"><button class="x" data-a="wgo" data-n="-1" aria-label="Vorige Uhr">‹</button><b id="wt" aria-live="polite">${PAGES[wp].t}</b><button class="x" data-a="wgo" data-n="1" aria-label="Nächste Uhr">›</button></div><div id="wsw">${[first,...rest].map(h=>`<div>${h}</div>`).join('')}</div><div class="dots" aria-hidden="true">${PAGES.map((_,i)=>`<i class="${i===wp?'on':''}"></i>`).join('')}</div>`},
_center(p){const l=wseg[p],T=(y,t,z,o='')=>`<text x="150" y="${y}" font-size="${z}" fill="#eef2ff" ${o}>${esc(t)}</text>`,mut='style="fill:var(--mut)"';if(wsel?.p===p){const e=l[wsel.i],n=e.n.replace(/ \(.*/,''),k=e.n==='Omega-3 (EPA + DHA)'?'EPA + DHA':n;
  return T(133,k,k.length>12?10.5:13,'font-weight="600"')+T(156,e.r===null?'–':Math.round(e.r*100)+' %',21,'font-weight="700"')+T(172,e.r===null?'keine Daten':auto(e.v)+(e.inc?'*':'')+' '+e.u,11)+T(186,(e.max?'max. ':'von ')+auto(e.g)+' '+e.u,11,mut)}
 const y=l.filter(e=>!e.max),d=y.filter(e=>e.r!==null&&e.r>=1).length;return T(151,`${d} von ${y.length}`,20,'font-weight="700"')+T(168,'erreicht',12,mut)},
_dish(){const d=draft()||{name:'',portions:1,items:[]},ea=(day(cur).food||[]).filter(e=>!e.items),k=1/(d.portions||1);
 return head(d.id?'Gericht bearbeiten':'Neues Gericht','essen')+`<div class="card"><label><span>Name</span><input id="dname" maxlength="60" autocomplete="off" placeholder="z. B. Mein Frühstück" value="${esc(d.name)}"></label><label><span>Ergibt wie viele Portionen?</span><input id="dport" inputmode="decimal" autocomplete="off" value="${nf(d.portions||1,2)}"></label></div>
 <h2>Zutaten</h2><div class="card">${d.items.map(i=>`<div class="li"><button class="li" style="border:0" data-a="ingedit" data-id="${i.id}"><span class="g">${esc(fname(i.c))}<br><span class="mut">${i.u&&i.q>0?esc(uq(i.u,i.q))+' · ':''}${nf(i.g)} g</span></span><span class="num">${kcalOf([i])} kcal</span></button><button class="x" data-a="ingdel" data-id="${i.id}" aria-label="${esc(fname(i.c))} entfernen">✕</button></div>`).join('')||'<span class="mut">Noch keine Zutaten. Such sie unten oder übernimm sie aus deinen Einträgen.</span>'}<div id="dsum" class="num" style="font-weight:600;margin-top:10px">${V._dsum(d)}</div></div>
 <input type="search" id="dq" placeholder="Zutat suchen" aria-label="Zutat suchen" autocomplete="off" value="${esc(dq)}"><div id="dres" class="card" style="margin-top:8px" ${dq.trim().length>1?'':'hidden'}>${V._dres()}</div>
 ${ea.length?`<div class="card" style="margin-top:12px"><h3>Aus deinen Einträgen übernehmen</h3><div class="mut">${dlabel(cur)}</div>${ea.map(e=>`<button class="li" data-a="ingtake" data-id="${e.id}"><span class="g">${esc(fname(e.c))} <span class="mut">${nf(e.g)} g</span></span><span class="ok">${d.items.some(i=>i.from===e.id)?'✓ übernommen':'+ dazu'}</span></button>`).join('')}</div>`:''}
 <button class="p wide" data-a="dishsave">Gericht speichern</button><button class="wide" data-a="dishdrop">${d.id?'Änderungen verwerfen':'Verwerfen'}</button>`},
_dsum(d){return d.items.length?`Pro Portion: ${nf(grams(d.items)/(d.portions||1),0)} g · ${kcalOf(scale(d.items,1/(d.portions||1)))} kcal`:''},
_dres(){const r=search(dq);return(r.length?r.map(f=>`<button class="li" data-a="ingpick" data-c="${esc(f.c)}"><span class="g">${esc(f.name)}</span><span class="mut num">${fval(f.c,'ENERCC')===null?'–':nf(fval(f.c,'ENERCC'),0)} kcal/100 g</span></button>`).join(''):'<div class="mut">Nichts gefunden. Versuch ein einfacheres Wort oder leg es mit den Werten von der Packung selbst an.</div>')+'<button class="wide" data-a="ingnew">Eigenes Lebensmittel anlegen</button>'},
_base(){const e=(day(cur).food||[]).find(x=>x.id===route[3]&&x.items),d=dish(route[2]);return e?{name:e.name,items:scale(e.items,1/e.q),q:e.q,e,d}:d?{name:d.name,items:scale(d.items,1/d.portions),q:1,d}:null},
_portion(){const b=V._base();if(!b)return head('Gericht','essen')+'<div class="card mut">Dieses Gericht gibt es nicht mehr.</div>';
 return head('Gericht','essen')+`<form class="card" data-f="portion"><h3>${esc(b.name)}</h3><p class="mut">${dlabel(cur)}</p><div class="row"><button type="button" class="f0" data-a="pstep" data-n="-1" aria-label="Weniger" style="width:52px;font-size:22px">−</button><input name="q" inputmode="decimal" autocomplete="off" aria-label="Portionen" style="text-align:center;font-size:22px" value="${nf(b.q,2)}"><button type="button" class="f0" data-a="pstep" data-n="1" aria-label="Mehr" style="width:52px;font-size:22px">+</button></div><p class="mut" style="text-align:center">Portionen</p><p id="pamt" class="num" aria-live="polite" style="font-weight:600"></p><button class="p wide">${b.e?'Ändern':'Eintragen'}</button></form>
 <div class="card"><h3>Zutaten pro Portion</h3>${b.items.map(i=>`<div class="li"><span class="g">${esc(fname(i.c))}</span><span class="num">${nf(i.g)} g</span></div>`).join('')}</div>${b.d?`<button class="wide" data-a="dishedit" data-id="${b.d.id}">Gericht bearbeiten</button><button class="wide" data-a="dishdel" data-id="${b.d.id}">Gericht löschen</button>`:''}`},
_amount(){const dz=route[1]==='zutat',c=decodeURIComponent(route[2]),e=(dz?draft().items:day(cur).food||[]).find(x=>x.id===route[3]),us=units(c),o=ownUnit(c);let l=us,n=us[0].n,v=us[0]===GR?'':1;
 if(e){if(e.u&&e.q>0){l=us.some(x=>x.n===e.u)?us.map(x=>x.n===e.u?{n:x.n,g:e.g/e.q}:x):[{n:e.u,g:e.g/e.q},...us];n=e.u;v=e.q}else{n='Gramm';v=e.g}}
 else if(/^\d{1,3}$/.test(route[4]||'')){const g=+route[4],h=us.filter(x=>x!==GR&&g/x.g<=6&&Number.isInteger(g/x.g*(g/x.g<2?2:1))).sort((a,b)=>b.g-a.g)[0];n=h?h.n:'Gramm';v=h?g/h.g:g}
 return head('Menge',dz?'essen/gericht':'essen')+`<form class="card" data-f="amt" data-c="${esc(c)}" data-id="${esc(route[3]||'')}"><h3>${esc(fname(c))}</h3><p class="mut">${dz?'Zutat für dein Gericht':dlabel(cur)}</p>
 <div class="row"><button type="button" class="f0" data-a="step" data-n="-1" aria-label="Weniger" style="width:52px;font-size:22px">−</button><input name="g" inputmode="decimal" autocomplete="off" aria-label="Menge" style="text-align:center;font-size:22px" value="${v===''?'':nf(v,2).replace(/\./g,'')}"><button type="button" class="f0" data-a="step" data-n="1" aria-label="Mehr" style="width:52px;font-size:22px">+</button></div>
 <label><span>Einheit</span><select name="u" data-c="unit">${l.map(x=>`<option value="${esc(x.n)}" data-g="${x.g}" ${x.n===n?'selected':''}>${esc(x.n)}${x.n==='Gramm'?'':` (ca. ${nf(x.g)} g)`}</option>`).join('')}</select></label>
 <p id="amt" class="num" aria-live="polite" style="font-weight:600"></p><button class="p wide">${e?'Ändern':dz?'Hinzufügen':'Eintragen'}</button></form>
 <details class="card" style="padding:4px 16px"><summary>${us.length>1?'Gewicht anpassen':'Stück oder Portion festlegen'}</summary><form data-f="unit" data-c="${esc(c)}"><div class="row"><label><span>Einheit</span><input name="n" maxlength="20" autocomplete="off" value="${esc((o||(us[0]===GR?{n:'Stück'}:us[0])).n)}"></label><label><span>wiegt (g)</span><input name="w" inputmode="decimal" autocomplete="off" value="${o?nf(o.g).replace(/\./g,''):us[0]===GR?'':nf(us[0].g)}"></label></div><button class="wide">Merken</button></form>${o?`<button class="wide" data-a="unitdel" data-c="${esc(c)}">Zurücksetzen</button>`:''}<p class="mut">Gilt ab jetzt für dieses Lebensmittel. Bereits Eingetragenes bleibt unverändert.</p></details>
 <div class="card"><h3>Pro 100 g</h3>${[KCAL,...GROUPS[0][1].slice(0,4)].map(n=>`<div class="li"><span class="g">${n[1]}</span><span class="num">${fval(c,n[0])===null?'keine Daten':auto(fval(c,n[0]))+' '+n[2]}</span></div>`).join('')}</div>${own(c)&&!dz?`<button class="wide" data-a="ownedit" data-c="${esc(c)}">Nährwerte bearbeiten</button><button class="wide" data-a="owndel" data-c="${esc(c)}">Aus der Suche entfernen</button>`:''}`},
_newfood(){const o=own(route[2]),i=n=>`<label><span>${n[1]} (${n[2]})</span><input name="${n[0]}" inputmode="decimal" autocomplete="off" value="${o&&o.n[n[0]]!=null?nf(o.n[n[0]],4).replace(/\./g,''):''}"></label>`;
 return head(o?'Bearbeiten':'Eigenes Lebensmittel',route[3]==='g'?'essen/gericht':'essen')+`<form data-f="food" data-id="${esc(o?.id||'')}"><div class="card"><label><span>Name</span><input name="name" maxlength="80" autocomplete="off" value="${esc(o?.name||(route[3]==='g'?dq:q))}"></label><p class="mut">Alle Werte pro 100 g, wie auf der Packung. Was du nicht weißt, lässt du leer.</p>${[KCAL,...GROUPS[0][1].slice(0,4)].map(i).join('')}</div><div class="card">${[['Wasser',[GROUPS[0][1][4]]],...GROUPS.slice(1)].map(g=>`<details><summary>${g[0]}</summary>${g[1].map(i).join('')}</details>`).join('')}</div><button class="p wide">Speichern</button></form>`},

lesen(){const y=today().slice(0,4),done=S.books.filter(b=>b.done).sort((a,b)=>a.done<b.done?1:-1),tot=sum(S.books.flatMap(b=>Object.keys(b.log).filter(d=>d.startsWith(y)).map(d=>pagesOn(b,d))));
 return head('Lesen')+dayp()+`<div class="card row"><div><div class="big">${nf(tot,0)}</div><div class="mut">Seiten ${y}</div></div><div><div class="big">${done.filter(b=>b.done.startsWith(y)).length}</div><div class="mut">Bücher beendet ${y}</div></div></div>`
 +S.books.filter(b=>!b.done).map(b=>{const c=curPage(b),p=pagesOn(b,cur);return`<div class="card"><div class="row"><h3>${esc(b.title)}</h3><button class="x f0" data-a="bdel" data-id="${b.id}" aria-label="${esc(b.title)} löschen">✕</button></div><div class="mut">Seite ${c}${b.pages?` von ${b.pages} (${Math.round(c/b.pages*100)} %)`:''}${p?` · ${dlabel(cur)}: ${p} Seiten`:''}</div>${b.pages?`<div class="meter"><i style="width:${Math.min(100,c/b.pages*100)}%"></i></div>`:''}<form data-f="page" data-id="${b.id}"><div class="row"><input name="p" inputmode="numeric" autocomplete="off" placeholder="Ich bin auf Seite …" aria-label="Aktuelle Seite"><button class="p f0">Speichern</button></div></form><button class="wide" data-a="bdone" data-id="${b.id}">Buch beendet</button></div>`}).join('')
 +`<form class="card" data-f="book"><h3>Buch hinzufügen</h3><label><span>Titel</span><input name="t" maxlength="100" autocomplete="off"></label><div class="row"><label><span>Seiten gesamt</span><input name="n" inputmode="numeric" autocomplete="off"></label><label><span>Start auf Seite</span><input name="s" inputmode="numeric" autocomplete="off" placeholder="0"></label></div><button class="p wide">Hinzufügen</button></form>
 ${done.length?`<h2>Beendet</h2><div class="card">${done.map(b=>`<div class="li"><span class="g">${esc(b.title)}<br><span class="mut">${df(b.done,{day:'numeric',month:'long',year:'numeric'})}</span></span><button data-a="bopen" data-id="${b.id}">Wieder öffnen</button></div>`).join('')}</div>`:''}`+stat('lesen')},

woche(){const a=monday(wk),ds=[...Array(7)].map((_,i)=>add(a,i)).filter(d=>d<=today()),n=ds.length,M=metrics(),av=k=>{const m=M.get(k),v=ds.map(d=>m.day(d)).filter(x=>x!==null);return v.length?m.f(sum(v)/v.length):'–'},ct=f=>ds.filter(f).length;
 const tr=ct(trained),r=[['Trainings',`${tr} von 4`,tr>=4,'gym.n'],['Schlaf im Schnitt',av('schlaf.h'),0,'schlaf.h'],['Einschlafdruck im Schnitt',av('schlaf.druck'),0,'schlaf.druck'],['Grübeln im Schnitt',av('schlaf.grueb'),0,'schlaf.grueb'],['Erholung im Schnitt',av('schlaf.erh'),0,'schlaf.erh'],['Wasserziel erreicht',`${ct(d=>water(d)>=3000)} von ${n} Tagen`,ct(d=>water(d)>=3000)===n,'wasser'],['Tablette genommen',`${ct(d=>day(d).pill)} von ${n} Tagen`,ct(d=>day(d).pill)===n,'pille'],['Kreatin genommen',`${ct(d=>day(d).kre)} von ${n} Tagen`,ct(d=>day(d).kre)===n,'kre'],['Kalorien pro Tag',av('n.ENERCC'),0,'n.ENERCC'],['Eiweiß pro Tag',av('n.PROT625'),0,'n.PROT625'],['Gelesene Seiten',nf(sum(ds.map(d=>pages(d)||0)),0),0,'lesen']];
 return head('Wochenrückblick')+pager(plabel('woche',wk),'wk',add(a,7)<=today())+`<div class="card">${r.map(x=>`<button class="li" data-a="stat" data-m="${x[3]}" data-d="${ds.at(-1)}"><span class="g">${x[0]}</span><b class="num ${x[2]?'ok':''}">${x[1]}${x[2]?' ✓':''}</b></button>`).join('')}</div><p class="mut">Durchschnitte zählen nur Tage mit Eintrag. Ausgaben gibt es nur pro Monat, du findest sie in der Auswertung.</p>`},

stat(){const M=metrics();if(!M.has(A.m))A.m='gym.n';const m=M.get(A.m),gs=[...new Set([...M.values()].map(x=>x.g))];inc=false;
 const sel=`<select data-c="metric" aria-label="Wert auswählen">${gs.map(g=>`<optgroup label="${g}">${[...M].filter(x=>x[1].g===g).map(([k,x])=>`<option value="${k}" ${k===A.m?'selected':''}>${esc(x.n)}</option>`).join('')}</optgroup>`).join('')}</select>`;
 const seg=`<div class="seg" style="margin-top:12px">${[['tag','Tag'],['woche','Woche'],['monat','Monat'],['jahr','Jahr']].map(([k,n])=>`<button data-a="per" data-p="${k}" aria-pressed="${A.p===k}">${n}</button>`).join('')}</div>`;
 const [s,e]=range(A.p,A.d),H=head('Auswertung')+sel+seg+pager(plabel(A.p,A.d),'ap',add(e,1)<=today());
 if(m.month&&(A.p==='tag'||A.p==='woche'))return H+'<div class="card mut">Ausgaben trägst du als Monatssumme ein. Wähle „Monat“ oder „Jahr“.</div>';
 const days=(a,b)=>{const o=[];for(let d=a;d<=b&&d<=today();d=add(d,1))o.push(d);return o},val=(a,b,mode)=>m.month?(S.money[a.slice(0,7)]??null):agg(m,days(a,b).map(d=>m.day(d)),mode);
 let pts=[];const mode=m.avg?A.mode:'sum';
 if(A.p==='jahr')for(let i=1;i<=12;i++){const a=`${s.slice(0,4)}-${p2(i)}-01`,b=range('monat',a)[1];pts.push({s:df(a,{month:'narrow'}),l:df(a,{month:'long'}),v:val(a,b,mode),p:'monat',d:a})}
 else if(A.p!=='tag'&&!m.month)for(let d=s;d<=e;d=add(d,1))pts.push({s:A.p==='woche'?df(d,{weekday:'short'}):String(+d.slice(8)),l:df(d,{weekday:'short',day:'numeric',month:'short'}),v:d<=today()?m.day(d):null,p:'tag',d});
 const raw=m.month?(A.p==='jahr'?pts.map(p=>p.v):[val(s,e)]):days(s,e).map(d=>m.day(d)),have=raw.filter(v=>v!==null),T=agg(m,raw,'sum');
 const lab=m.agg==='avg'?'Durchschnitt':m.agg==='max'?'Höchstwert':'Gesamt',mean=have.length&&m.agg==='sum'&&(m.avg||m.month)&&A.p!=='tag'&&!(m.month&&A.p==='monat')?`<div><div class="big" style="font-size:24px">${m.f(sum(have)/have.length)}</div><div class="mut">Schnitt pro ${m.month?'Monat':'Tag mit Eintrag'}</div></div>`:'';
 return H+`<div class="card row"><div><div class="big" style="font-size:${mean?24:34}px">${T===null?'–':m.f(T)}</div><div class="mut">${lab}</div></div>${mean}</div>`
 +(inc?'<p class="warn mut">Unvollständig: Für einige Lebensmittel fehlt dieser Wert in der Datenbank.</p>':'')
 +(pts.length?`${m.avg&&A.p==='jahr'?`<div class="seg"><button data-a="mode" data-v="sum" aria-pressed="${mode==='sum'}">Summe</button><button data-a="mode" data-v="avg" aria-pressed="${mode==='avg'}">Schnitt pro Tag</button></div>`:''}<div class="card"><h3>${esc(m.n)}</h3>${chart(pts,m)}</div><div class="card">${pts.filter(p=>p.v!==null).map(p=>`<button class="li" data-a="drill" data-p="${p.p}" data-d="${p.d}"><span class="g">${p.l}</span><span class="num">${m.f(p.v)} ›</span></button>`).join('')||'<span class="mut">Noch keine Werte.</span>'}</div>`:'')},

mehr(){const alone=navigator.standalone||matchMedia('(display-mode: standalone)').matches;return head('Einstellungen')+(alone?'':'<div class="card"><h3>Auf den Home-Bildschirm legen</h3><p>Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Trage deine Daten erst danach in der App vom Home-Bildschirm ein: Safari und die App speichern getrennt.</p></div>')
 +`<div class="card"><h3>Daten sichern</h3><p class="mut">Deine Einträge liegen nur auf diesem iPhone. Letzte Sicherung: ${S.settings.backup?df(S.settings.backup,{day:'numeric',month:'long',year:'numeric'}):'noch keine'}.</p><button class="p wide" data-a="backup" ${broken?'disabled':''}>Sicherung als Datei speichern</button><label class="wide"><span>Sicherung einspielen (ersetzt alle aktuellen Einträge)</span><input type="file" accept=".json,application/json" data-c="restore"></label></div>
 <div class="card"><h3>Erinnerung</h3><p class="mut">Die Uhrzeit stellst du bei der Tablette ein.</p><button class="wide" data-a="open" data-r="pille">Zur Tablette</button></div>
 <div class="card"><h3>Quelle der Nährwerte</h3><p class="mut">Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 – Deutsche Nährstoffdatenbank. Karlsruhe. DOI: 10.25826/Data20251217-134202-0. Lizenz: <a style="color:var(--acc)" href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>. Für diese App gekürzt und umgerechnet; Spuren und Werte unter der Nachweisgrenze zählen als 0. Selen, Cholin und Polyphenole sind darin nicht enthalten.</p><h3>Quelle des Tagesbedarfs</h3><p class="mut">Vitamine, Mineralstoffe und Spurenelemente: Referenzmengen der Verordnung (EU) Nr. 1169/2011, Anhang XIII. Ballaststoffe, Omega-3, Omega-6 und Cholin: Europäische Behörde für Lebensmittelsicherheit (EFSA).</p></div>`}
};
function range(p,d){if(p==='tag')return[d,d];if(p==='woche'){const a=monday(d);return[a,add(a,6)]}const y=+d.slice(0,4),m=+d.slice(5,7);return p==='monat'?[d.slice(0,8)+'01',iso(new Date(y,m,0,12))]:[y+'-01-01',y+'-12-31']}
function plabel(p,d){const[a,b]=range(p,d);return p==='tag'?df(d,{weekday:'short',day:'numeric',month:'long',year:'numeric'}):p==='woche'?`KW ${kw(a)} · ${df(a,{day:'numeric',month:'short'})} – ${df(b,{day:'numeric',month:'short'})}`:p==='monat'?df(a,{month:'long',year:'numeric'}):a.slice(0,4)}
function amt(){const f=app.querySelector('form[data-f=amt]');if(!f)return null;const o=f.u.selectedOptions[0],q=num(f.g.value),g=Math.round(q*o.dataset.g*10)/10,k=fval(f.dataset.c,'ENERCC');return{f,q,n:o.value,g,k}}
function showAmt(){const pf=app.querySelector('form[data-f=portion]');if(pf){const b=V._base(),k=num(pf.q.value);$('#pamt').textContent=k>0?`= ${nf(grams(b.items)*k,0)} g · ${kcalOf(scale(b.items,k))} kcal`:' ';return}const a=amt();if(a)$('#amt').textContent=a.g>0?`= ${nf(a.g)} g${a.k===null?'':` · ${nf(a.k*a.g/100,0)} kcal`}`:' '}
function render(keep){const y=scrollY,open=[...app.querySelectorAll('details')].map(d=>d.open);app.innerHTML=V[route[0]]();if(keep){app.querySelectorAll('details').forEach((d,i)=>d.open=!!open[i]);scrollTo(0,y)}else scrollTo(0,0);const w=$('#wsw');if(w)w.scrollLeft=wp*w.clientWidth;showAmt()}
function wshow(){$('#wt').textContent=PAGES[wp].t;app.querySelectorAll('.dots i').forEach((d,i)=>d.classList.toggle('on',i===wp))}
app.addEventListener('scroll',e=>{const t=e.target;if(t.id!=='wsw'||!t.clientWidth)return;const n=Math.round(t.scrollLeft/t.clientWidth);if(n!==wp&&PAGES[n]){wp=n;wshow()}},true);
const go=r=>{location.hash===('#'+r)?sync():location.hash=r};
function sync(){const r=(location.hash.slice(1)||'home').split('/');route=V[r[0]]&&r[0][0]!=='_'?r:['home'];render()}
addEventListener('hashchange',sync);
const re=()=>{save();render(true)};

/* ---------- Dateien ---------- */
async function give(name,type,text,share){const f=new File([text],name,{type});if(share&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return true}catch(e){if(e.name==='AbortError')return false}}
 const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4);return true}
function ics(){const t=S.settings.remind.replace(':',''),n=new Date(),stamp=n.toISOString().replace(/[-:]|\.\d+/g,'');let d=today();if(hmin(S.settings.remind)<=n.getHours()*60+n.getMinutes())d=add(d,1);d=d.replace(/-/g,'');
 return['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mein Jahr//DE','BEGIN:VEVENT',`UID:${uid()}@mein-jahr`,`DTSTAMP:${stamp}`,`DTSTART:${d}T${t}00`,'DURATION:PT5M','RRULE:FREQ=DAILY','SUMMARY:Tablette nehmen','TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Tablette nehmen','TRIGGER:PT0M','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')}

/* ---------- Aktionen ---------- */
const ACT={
go:b=>go(b.r),open:b=>{cur=today();skip.clear();wp=0;wsel=null;wt=null;q='';moneyY=+cur.slice(0,4);go(b.r)},
day:b=>{const n=add(cur,+b.n);if(n<=today()){cur=n;wt=null;render()}},
moneyY:b=>{moneyY+=+b.n;render()},wk:b=>{wk=add(wk,7*b.n);if(wk>today())wk=today();render()},
ap:b=>{const[s,e]=range(A.p,A.d);A.d=+b.n<0?add(s,-1):add(e,1);if(A.d>today())A.d=today();render(true)},
per:b=>{A.p=b.p;render(true)},mode:b=>{A.mode=b.v;render(true)},drill:b=>{A.p=b.p;A.d=b.p==='monat'&&range('monat',b.d)[1]>today()?today():b.d;render()},
stat:b=>{A.m=b.m;A.d=b.d||cur;A.p=b.m==='geld'?'jahr':'woche';go('stat')},
sugadd:b=>go(`essen/menge/${b.c}//${b.g}`),
sugmore:()=>{const l=[...app.querySelectorAll('[data-a=sugadd]')].map(x=>x.dataset.c);if(l.length)l.forEach(c=>skip.add(c));else skip.clear();render(true)},
sugno:b=>{S.settings.nosug=[...new Set([...nosug(),b.c])];re();toast('Wird nicht mehr vorgeschlagen.')},
sugyes:b=>{S.settings.nosug=nosug().filter(c=>c!==b.c);re()},
step:b=>{const a=amt(),d=a.n==='Gramm'?10:1,q=isNaN(a.q)?0:a.q,v=Math.max(d===1?.5:0,+b.n<0&&d===1&&q<=1?.5:q+d*b.n);a.f.g.value=nf(v,2).replace(/\./g,'');showAmt()},
unitdel:b=>{delete S.settings.units[b.c];re()},
dishnew:()=>{if(draft()?.id)delete S.settings.draft;mkDraft();dq='';save();go('essen/gericht')},
dishpick:b=>go('essen/portion/'+b.id),
dishedit:b=>{const d=dish(b.id);S.settings.draft={id:d.id,name:d.name,portions:d.portions,items:d.items.map(i=>({...i,id:uid()}))};dq='';save();go('essen/gericht')},
dishdel:b=>{const d=dish(b.id);if(!confirm(`„${d.name}“ löschen? Bereits Eingetragenes bleibt erhalten.`))return;S.dishes=dishes().filter(x=>x!==d);if(draft()?.id===d.id)delete S.settings.draft;save();go('essen')},
dishdrop:()=>{const d=draft();if(d&&(d.items.length||d.name)&&!confirm('Wirklich verwerfen?'))return;delete S.settings.draft;save();go('essen')},
dishsave:()=>{const d=mkDraft(),p=num($('#dport').value),name=$('#dname').value.trim();if(!name)return toast('Bitte gib dem Gericht einen Namen.');if(!(p>0&&p<=100))return toast('Bitte die Zahl der Portionen prüfen.');if(!d.items.length)return toast('Bitte mindestens eine Zutat hinzufügen.');
 const n={id:d.id||'g'+uid(),name,portions:p,items:d.items.map(({c,g,u,q})=>u?{c,g,u,q}:{c,g})},l=dishes(),i=l.findIndex(x=>x.id===n.id);S.dishes=i<0?[...l,n]:l.map((x,k)=>k===i?n:x);delete S.settings.draft;save();go('essen/portion/'+n.id);toast('Gericht gespeichert.')},
ingpick:b=>go('essen/zutat/'+encodeURIComponent(b.c)),ingnew:()=>go('essen/neu//g'),
ingedit:b=>{const i=mkDraft().items.find(x=>x.id===b.id);go(`essen/zutat/${encodeURIComponent(i.c)}/${i.id}`)},
ingdel:b=>{const d=mkDraft();d.items=d.items.filter(i=>i.id!==b.id);re()},
ingtake:b=>{const d=mkDraft(),e=day(cur).food.find(x=>x.id===b.id),i=d.items.findIndex(x=>x.from===e.id);if(i>=0)d.items.splice(i,1);else d.items.push({c:e.c,g:e.g,...(e.u?{u:e.u,q:e.q}:{}),id:uid(),from:e.id});re()},
pstep:b=>{const f=app.querySelector('form[data-f=portion]').q,q=num(f.value)||0;f.value=nf(Math.max(.5,+b.n<0&&q<=1?.5:q===.5&&+b.n>0?1:q+ +b.n),2);showAmt()},
wgo:b=>{const w=$('#wsw'),n=(wp+ +b.n+PAGES.length)%PAGES.length;w.scrollTo({left:n*w.clientWidth,behavior:'smooth'})},
seg:b=>{const p=+b.p,i=+b.i,o=wsel?.p;wsel=wsel?.p===p&&wsel.i===i?null:{p,i};for(const k of new Set([o,p]))if(k)$('#wc'+k).innerHTML=V._center(k)},
pt:b=>{const p=chartPts[b.i];$('#read').textContent=p.l+': '+(p.v===null?'kein Eintrag':metrics().get(A.m).f(p.v))},
pill:()=>{const x=mday(cur),n=new Date();if(x.pill)delete x.pill;else x.pill=cur===today()?p2(n.getHours())+':'+p2(n.getMinutes()):'ja';re()},
kre:()=>{const x=mday(cur);if(x.kre)delete x.kre;else x.kre=true;re()},
water:b=>{const x=mday(cur);(x.water||(x.water=[])).push(+b.n);re()},wundo:()=>{mday(cur).water?.pop();re()},
scale:b=>{const x=mday(cur),s=x.sleep||(x.sleep={});if(s[b.k]===+b.n)delete s[b.k];else s[b.k]=+b.n;re()},
wt:b=>{wt=b.t;render(true)},
setdel:b=>{S.workouts.forEach(w=>w.sets=w.sets.filter(s=>s.id!==b.id));S.workouts=S.workouts.filter(w=>w.sets.length);re()},
exdel:b=>{const e=S.exercises.find(e=>e.id===b.id);if(!confirm(`„${e.name}“ aus deinem Plan entfernen? Bisherige Sätze bleiben in der Auswertung.`))return;if(S.workouts.some(w=>w.sets.some(s=>s.e===e.id)))e.hidden=true;else S.exercises=S.exercises.filter(x=>x!==e);re()},
pick:b=>go('essen/menge/'+encodeURIComponent(b.c)),edit:b=>{const e=day(cur).food.find(x=>x.id===b.id);go(e.items?`essen/portion/${e.dish}/${e.id}`:`essen/menge/${encodeURIComponent(e.c)}/${e.id}`)},
fdel:b=>{const x=mday(cur);x.food=x.food.filter(e=>e.id!==b.id);re()},newfood:()=>go('essen/neu'),ownedit:b=>go('essen/neu/'+b.c),owndel:b=>{own(b.c).hidden=true;save();go('essen')},
bdel:b=>{const k=S.books.find(x=>x.id===b.id);if(confirm(`„${k.title}“ mit allen gelesenen Seiten löschen?`)){S.books=S.books.filter(x=>x!==k);re()}},
bdone:b=>{const k=S.books.find(x=>x.id===b.id);if(k.pages&&curPage(k)<k.pages&&!Object.keys(k.log).some(d=>d>cur))k.log[cur]=k.pages;k.done=cur;re();toast('Geschafft! Buch beendet.')},
bopen:b=>{delete S.books.find(x=>x.id===b.id).done;re()},
ics:()=>give('tablette.ics','text/calendar',ics(),false),
backup:async()=>{const old=S.settings.backup;S.settings.backup=today();if(await give(`mein-jahr-${today()}.json`,'application/json',JSON.stringify(S),true)){save();toast('Sicherung erstellt.')}else S.settings.backup=old;render(true)}
};
app.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)ACT[b.dataset.a](b.dataset)});
app.addEventListener('input',e=>{showAmt();const id=e.target.id;if(id==='dq'){dq=e.target.value;const t=dq.trim().length>1;$('#dres').hidden=!t;$('#dres').innerHTML=t?V._dres():''}if(id==='dname'){mkDraft().name=e.target.value;save()}if(id==='dport'){const v=num(e.target.value);if(v>0){mkDraft().portions=v;save();$('#dsum').textContent=V._dsum(draft())}}if(e.target.id==='q'){q=e.target.value;const t=typing(),a=$('#res'),b=$('#rec');a.hidden=!t;b.hidden=t;a.innerHTML=t?V._res():'';b.innerHTML=t?'':V._res()}});
app.addEventListener('change',async e=>{const t=e.target,c=t.dataset.c;if(!c)return;
 if(c==='remind'){if(t.value){S.settings.remind=t.value;save()}}
 else if(c==='bed'||c==='wake'){const x=mday(cur),s=x.sleep||(x.sleep={});if(t.value)s[c]=t.value;else delete s[c];save();$('#dur').innerHTML=V._dur(s)}
 else if(c==='goal'){const v=num(t.value);if(!(v>0)){t.value=nf(goal(GOALS.find(g=>g.k===t.dataset.k))).replace(/\./g,'');return toast('Bitte eine Zahl über 0 eingeben.')}(S.settings.goals||(S.settings.goals={}))[t.dataset.k]=v;re()}
 else if(c==='unit')showAmt();
 else if(c==='diet'){S.settings.diet=t.value;skip.clear();re()}
 else if(c==='metric'){A.m=t.value;render(true)}
 else if(c==='money'){const v=num(t.value,true);if(!t.value.trim())delete S.money[t.dataset.k];else if(isNaN(v))return toast('Bitte einen Betrag eingeben, z. B. 1.250,50');else S.money[t.dataset.k]=v;save();if(S.money[t.dataset.k]!==undefined)t.value=v.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});$('#moneysum').textContent=sum(Object.entries(S.money).filter(([k])=>k.startsWith(moneyY+'-')).map(x=>x[1])).toLocaleString('de-DE',{style:'currency',currency:'EUR'})}
 else if(c==='restore'&&t.files[0]){let n;try{n=JSON.parse(await t.files[0].text())}catch{}t.value='';if(!valid(n))return toast('Das ist keine gültige Sicherung.');if(!confirm(`Sicherung mit ${Object.keys(n.days).length} Tagen einspielen? Alle aktuellen Einträge werden ersetzt.`))return;S=n;broken=false;save();go('home');toast('Sicherung eingespielt.')}});
const FORM={
ex(f){const n=f.n.value.trim();if(!n)return toast('Bitte einen Namen eingeben.');const old=S.exercises.find(e=>e.day===wt&&norm(e.name)===norm(n));if(old)delete old.hidden;else S.exercises.push({id:uid(),name:n,day:wt});re()},
set(f,b){const w=f.w.value.trim()?num(f.w.value):0,r=num(f.r.value);if(isNaN(w))return toast('Das Gewicht ist keine gültige Zahl.');if(!Number.isInteger(r)||r<1)return toast('Bitte Wiederholungen eingeben.');let s=S.workouts.find(x=>x.date===cur&&x.type===wt);if(!s)S.workouts.push(s={id:uid(),date:cur,type:wt,sets:[]});const n=gains().length;s.sets.push({id:uid(),e:b.id,w,r});const g=gains();grew=g.length>n;const up=grew&&g.find(x=>x.e===b.id&&x.d===cur),o=g.filter(x=>x.type==='O').length;if(up)cheer(builder(o,g.length-o));grew=false;re();if(up)toast(`Steigerung! ${up.txt}. Dein Bodybuilder wächst.`)},
amt(f,b){const a=amt();if(!(a.g>0))return toast('Bitte eine Menge eingeben.');if(a.g>5000)return toast(`Das wären ${nf(a.g,0)} g. Stimmt die Einheit?`);const dz=route[1]==='zutat',x=dz?null:mday(cur),l=dz?mkDraft().items:x.food||(x.food=[]);let e=l.find(y=>y.id===b.id);if(!e)l.push(e={id:uid(),c:b.c});e.g=a.g;if(a.n==='Gramm'){delete e.u;delete e.q}else{e.u=a.n;e.q=a.q}if(dz){dq='';save();go('essen/gericht');return}q='';save();go('essen');toast('Eingetragen.')},
portion(f){const b=V._base(),k=num(f.q.value);if(!(k>0&&k<=50))return toast('Bitte die Zahl der Portionen prüfen.');const x=mday(cur),l=x.food||(x.food=[]),n={dish:b.e?b.e.dish:b.d.id,name:b.name,items:scale(b.items,k),u:'Portion',q:k};n.g=Math.round(grams(n.items)*10)/10;if(b.e)Object.assign(b.e,n);else l.push({id:uid(),...n});q='';save();go('essen');toast('Eingetragen.')},
unit(f,b){const n=f.n.value.trim(),g=num(f.w.value);if(!n||norm(n)==='gramm')return toast('Bitte eine Einheit nennen, z. B. Stück.');if(!(g>0&&g<=5000))return toast('Bitte das Gewicht in Gramm eingeben.');if(!isObj(S.settings.units))S.settings.units={};S.settings.units[b.c]={n,g};re();toast(`Gemerkt: 1 ${n} = ${nf(g)} g`)},
food(f,b){const name=f.elements.namedItem('name').value.trim(),n={};if(!name)return toast('Bitte einen Namen eingeben.');for(const x of NUT){const s=f.elements.namedItem(x[0]).value.trim();if(!s)continue;const v=num(s);if(isNaN(v))return toast(`${x[1]}: keine gültige Zahl.`);n[x[0]]=v}if(n.ENERCC===undefined)return toast('Bitte mindestens die Kalorien eingeben.');let o=own(b.id);if(o)Object.assign(o,{name,n});else S.foods.push(o={id:'e'+uid(),name,n});save();go((route[3]==='g'?'essen/zutat/':'essen/menge/')+o.id)},
page(f,b){const p=num(f.p.value),k=S.books.find(x=>x.id===b.id);if(!Number.isInteger(p))return toast('Bitte eine Seitenzahl eingeben.');if(k.pages&&p>k.pages)return toast(`Das Buch hat nur ${k.pages} Seiten.`);k.log[cur]=p;re()},
book(f){const t=f.t.value.trim(),n=f.n.value.trim()?num(f.n.value):0,s=f.s.value.trim()?num(f.s.value):0;if(!t)return toast('Bitte einen Titel eingeben.');if(!Number.isInteger(n)||!Number.isInteger(s)||(n&&s>n))return toast('Bitte die Seitenzahlen prüfen.');S.books.push({id:uid(),title:t,pages:n,start:s,log:{}});re()}
};
app.addEventListener('submit',e=>{e.preventDefault();FORM[e.target.dataset.f](e.target,e.target.dataset)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&seen!==today()){seen=cur=A.d=wk=today();wt=null;render()}});
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
sync();loadFoods();
