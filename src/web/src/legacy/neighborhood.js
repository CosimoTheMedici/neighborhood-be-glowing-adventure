
(function(){
'use strict';
var $=function(s){return document.querySelector(s)};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var pad=function(n){return String(n).padStart(2,'0')};
var iso=function(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
var TODAY=iso(new Date());
var MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var MONL=['January','February','March','April','May','June','July','August','September','October','November','December'];
var r2=function(n){return Math.round(n*100)/100};
var fmt=function(n){return r2(n).toLocaleString('en-KE',{maximumFractionDigits:2})};
var kes=function(n){return 'KES '+fmt(n)};
var dlabel=function(s){if(!s)return '';var p=s.split('-');return (+p[2])+' '+MON[+p[1]-1]+' '+p[0]};
var dshort=function(s){var p=s.split('-');return (+p[2])+' '+MON[+p[1]-1]};
var mlabel=function(k){return MON[+k.slice(5)-1]+' '+k.slice(0,4)};
var addDays=function(s,n){var p=s.split('-').map(Number);return iso(new Date(p[0],p[1]-1,p[2]+n))};
var dayDiff=function(a,b){return Math.round((new Date(b+'T00:00:00')-new Date(a+'T00:00:00'))/864e5)};
var uid=function(){return Math.random().toString(36).slice(2,9)};
var sum=function(a,f){return a.reduce(function(t,x){return t+(f?f(x):x)},0)};

var S=null, ASAT=TODAY, tab='overview', calKey=null, selDay=null, modal=null, lateScope='year', confirmKey=null, joinPrefill=null;
var chatByUser={},chatMsgs=[],chatNames={},chatAsked={},chatErr='',chatLive=false;
function getMyId(){
  if(myId)return Promise.resolve(myId);
  if(!userNS)return Promise.resolve(null);
  return Promise.race([userNS.id(),new Promise(function(r){setTimeout(function(){r(null)},6000)})]).then(function(i){if(i)myId=i;return myId},function(){return null});
}
var why='',isAdmin=true,myId=null,userNS=null,dbNS=null,locked='loading',claimsAll=[],myClaim=null,claimNames={},nameAsked={};
var mode='device', dbDoc=null, saveTimer=null, writing=false, dirty=false, downloads=null, toastT=null;
var KEY='neighborhood-initiative-ledger-v1';
function grpName(def){var n='';try{n=(S&&S.settings&&S.settings.name)||(PT&&PT.snap&&PT.snap.group)||''}catch(e){}if(!n){try{n=localStorage.getItem(KEY+'-name')||''}catch(e){}}return n||def||'Group ledger'}
function dashTitle(){var t='';try{t=(S&&S.settings&&S.settings.dashTitle)||''}catch(e){}if(!t){try{t=localStorage.getItem(KEY+'-dash')||''}catch(e){}}return t||'Monthly contributions ledger'}
function grpSlug(){return grpName().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'ledger'}
function paintTitle(){var n=grpName();document.title=n+' · '+dashTitle();try{if(S&&S.settings&&S.settings.name){localStorage.setItem(KEY+'-name',S.settings.name);localStorage.setItem(KEY+'-dash',S.settings.dashTitle||'')}}catch(e){}}


/* ---------- state ---------- */
function defaultSettings(y){return{name:'Neighborhood Initiative',year:y,contribution:500,latePct:10,mtgLate:50,mtgApology:0,agmApology:0,mtgAbsent:100,agmLate:200,agmAbsent:500,dueDay:7,finesDay:8,foundedYear:y,refundPct:70,surplusPct:30,surplusBasis:'proportional',surplusAssets:false,defaultPw:'1234*'}}
function firstSat(y,m){var d=new Date(y,m,1);while(d.getDay()!==6)d.setDate(d.getDate()+1);return iso(d)}
function nthSun(y,m,n){var d=new Date(y,m,1);while(d.getDay()!==0)d.setDate(d.getDate()+1);d.setDate(d.getDate()+7*(n-1));return iso(d)}
function defaultEvents(y,agmDate){
  var ev=[];for(var m=0;m<12;m++)ev.push({id:'mtg-'+y+'-'+pad(m+1),date:nthSun(y,m,3),type:'Meeting',title:'Monthly meeting',note:''});
  ev.push({id:'agm-'+y,date:agmDate||(y+'-12-19'),type:'AGM',title:'Annual General Meeting',note:''});
  return ev;
}
function blank(y){return{sample:false,settings:defaultSettings(y),members:[],payments:[],dueOv:{},events:defaultEvents(y),att:{},expenses:[],bankings:[],income:[],assets:[],fines:[],fineOv:{},log:[],links:{},creds:{},access:{},docs:[],folders:defaultFolders()}}
function defaultFolders(){return[['f-pay','Contributions and receipts'],['f-fine','Fines'],['f-exp','Expenses and invoices'],['f-bank','Banking and deposit slips'],['f-inc','Other income'],['f-asset','Assets bought and sold'],['f-exit','Refunds and exits'],['f-mem','Member records'],['f-meet','Meetings and minutes'],['f-other','Other documents']].map(function(x){return{id:x[0],name:x[1]}})}
function normalize(s){
  var b=blank(s&&s.settings&&s.settings.year||2026);
  s=s||{};
  var o=Object.assign({},b,s);
  o.settings=Object.assign({},b.settings,s.settings||{});
  ['members','payments','events','expenses','bankings','income','assets','fines','log','docs','folders','withdrawals','cashCounts'].forEach(function(k){if(!Array.isArray(o[k]))o[k]=[]});
  if(!o.dueOv||typeof o.dueOv!=='object')o.dueOv={};
  if(!o.folders.length)o.folders=defaultFolders();
  if(!o.att||typeof o.att!=='object')o.att={};
  if(!o.fineOv||typeof o.fineOv!=='object')o.fineOv={};
  if(!o.links||typeof o.links!=='object')o.links={};
  if(!o.recon||typeof o.recon!=='object')o.recon={};
  if(!o.creds||typeof o.creds!=='object')o.creds={};
  if(!o.access||typeof o.access!=='object')o.access={};
  if(!o.settings.defaultPw)o.settings.defaultPw='1234*';
  (function(){var mx=0;o.members.forEach(function(m){var k=/^Mn(\d+)$/i.exec(m.no||'');if(k&&+k[1]>mx)mx=+k[1]});o.members.forEach(function(m){var k=/^Mn(\d+)$/i.exec(m.no||'');if(k)m.no=fmtNo(+k[1]);else if(!m.no){mx++;m.no=fmtNo(mx)}})})();
  (function(){var y=String(o.settings.year);if(!o.events.some(function(e){return(e.type==='Meeting'||e.type==='AGM')&&e.date.slice(0,4)===y})){var have={};o.events.forEach(function(e){have[e.id]=1});defaultEvents(+y).forEach(function(e){if(!have[e.id])o.events.push(e)})}})();
  o.events.forEach(function(e){var mm=/^mtg-(\d{4})-(\d{2})$/.exec(e.id||'');if(mm&&e.type==='Meeting'&&e.date===firstSat(+mm[1],+mm[2]-1))e.date=nthSun(+mm[1],+mm[2]-1,3)});
  return o;
}
function sample(){
  var Y=2026,s=blank(Y);s.sample=true;
  var seed=11;var rnd=function(){seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296};
  var defs=[['Wanjiku Mwangi',500,'2026-01-01',.9],['Otieno Odhiambo',500,'2026-01-01',.8],['Achieng Okello',500,'2026-01-01',.85],['Kamau Njoroge',1000,'2026-01-01',.95],['Fatuma Hassan',500,'2026-01-01',.7],['Mutua Kioko',500,'2026-01-01',.75],['Chebet Rotich',500,'2026-06-06',.9],['Barasa Wekesa',500,'2026-01-01',.5]];
  defs.forEach(function(d,i){
    var m={id:'m'+(i+1),no:'MN'+('00'+(i+1)).slice(-3),name:d[0],phone:'',joinDate:d[2],exitDate:'',rate:d[1]};s.members.push(m);
    var start=m.joinDate>'2026-01-01'?+m.joinDate.slice(5,7):1;
    for(var mo=1;mo<=10;mo++){
      var key=Y+'-'+pad(mo);
      if(mo<start){s.payments.push({id:uid(),memberId:m.id,kind:'contribution',month:key,amount:m.rate,date:m.joinDate,note:'Catch-up on joining'});continue}
      if(mo===start&&start>1){s.payments.push({id:uid(),memberId:m.id,kind:'contribution',month:key,amount:m.rate,date:m.joinDate,note:''});continue}
      var due=m.rate;if(m.id==='m5'&&mo===3){s.dueOv[m.id+'|'+key]=300;due=300}
      var p=rnd(),day=null;
      if(m.id==='m8'&&mo>=8)day=null;
      else if(p<d[3])day=2+Math.floor(rnd()*5);
      else if(p<d[3]+(1-d[3])*.85)day=9+Math.floor(rnd()*13);
      if(m.id==='m3'&&mo===8){day=5;due=300}
      if(day!=null)s.payments.push({id:uid(),memberId:m.id,kind:'contribution',month:key,amount:due,date:key+'-'+pad(day),note:''});
    }
  });
  s.payments.push({id:uid(),memberId:'m2',kind:'fine',month:'',amount:100,date:'2026-05-20',note:''});
  s.payments.push({id:uid(),memberId:'m8',kind:'fine',month:'',amount:50,date:'2026-04-15',note:''});
  s.payments.push({id:uid(),memberId:'m3',kind:'fine',month:'',amount:150,date:'2026-07-18',note:''});
  s.events.push({id:'ev-cl',date:'2026-11-14',type:'Other',title:'Community clean-up day',note:'Meet at the gate, 8:00 am'});
  s.events.push({id:'ev-sec',date:'2026-11-21',type:'Other',title:'Security patrol review',note:''});
  s.events.forEach(function(e){
    if((e.type!=='Meeting')||e.date>'2026-10-31')return;
    s.members.forEach(function(m){
      if(m.joinDate>e.date)return;
      var p=rnd();s.att[e.id+':'+m.id]=p<.8?'P':p<.92?'L':'A';
    });
  });
  var ex=[['2026-01-17','Meeting refreshments','Refreshments for January meeting','',600,'Cash'],['2026-02-14','Welfare','Bereavement support','',1500,'Cash'],['2026-03-21','Security','Gate guard top-up','',1200,'Bank'],['2026-04-11','Cleaning and refuse','Refuse collection','',800,'Cash'],['2026-05-16','Meeting refreshments','Refreshments for May meeting','',700,'Cash'],['2026-06-13','Welfare','Hospital visit support','',1000,'Cash'],['2026-07-18','Admin','Receipt books and stationery','',450,'Cash'],['2026-08-15','Security','Gate guard top-up','',1500,'Bank'],['2026-09-12','Cleaning and refuse','Drain clearing','',900,'Cash'],['2026-10-10','Meeting refreshments','Refreshments for October meeting','',650,'Cash']];
  ex.forEach(function(e){s.expenses.push({id:uid(),date:e[0],category:e[1],desc:e[2],payee:e[3],amount:e[4],from:e[5]})});
  s.members.push({id:'m9',no:'MN009',name:'Njeri Kariuki',phone:'',joinDate:'2026-01-01',exitDate:'2026-08-31',rate:500});
  for(var q=1;q<=8;q++)s.payments.push({id:uid(),memberId:'m9',kind:'contribution',month:Y+'-'+pad(q),amount:500,date:Y+'-'+pad(q)+'-03',note:''});
  s.events.forEach(function(e){if(e.type==='Meeting'&&e.date<='2026-08-31')s.att[e.id+':m9']='P'});
  s.expenses.push({id:uid(),date:'2026-09-05',category:'Refund to member',desc:'Exit refund, Njeri Kariuki',payee:'Njeri Kariuki',amount:3000,from:'Bank'});
  [['2026-03-14','Group activity','Community fun day, food stalls',6500,'Cash'],['2026-06-20','Sale of service','Hall hire to a neighbour',3000,'Bank'],['2026-08-22','Group activity','Harambee for gate repairs',8200,'Cash'],['2026-10-17','Sale of goods','Branded group t-shirts',2400,'Cash']].forEach(function(i){s.income.push({id:uid(),date:i[0],category:i[1],desc:i[2],amount:i[3],received:i[4]})});
  [['Public address system','Equipment','2026-05-09',9500,'Bank','','',0,''],['Plastic chairs (20)','Furniture','2026-07-11',6000,'Bank','','',0,''],['Water tank (second-hand)','Equipment','2026-03-07',4000,'Bank','2026-09-26','Neighbour',4500,'Cash']].forEach(function(a){s.assets.push({id:uid(),name:a[0],category:a[1],buyDate:a[2],cost:a[3],paidFrom:a[4],saleDate:a[5],saleTo:a[6],salePrice:a[7],saleInto:a[8],notes:''})});
  for(var mo=1;mo<=9;mo++){
    var k=Y+'-'+pad(mo);
    var col=sum(s.payments.filter(function(p){return p.date.slice(0,7)===k}),function(p){return p.amount})+sum(s.income.filter(function(i){return i.date.slice(0,7)===k&&i.received==='Cash'}),function(i){return i.amount})+sum(s.assets.filter(function(a){return a.saleDate&&a.saleDate.slice(0,7)===k&&a.saleInto==='Cash'}),function(a){return a.salePrice});
    var ce=sum(s.expenses.filter(function(e){return e.date.slice(0,7)===k&&e.from==='Cash'}),function(e){return e.amount})+sum(s.assets.filter(function(a){return a.buyDate.slice(0,7)===k&&a.paidFrom==='Cash'}),function(a){return a.cost});
    var nm=Y+'-'+pad(mo+1);
    s.bankings.push({id:uid(),date:nm+'-12',amount:col-ce,ref:'DEP-'+pad(mo),bank:'Group account'});
  }
  return s;
}

/* ---------- calculations ---------- */
function monthsList(){
  var st=S.settings;
  return MON.map(function(l,i){var key=st.year+'-'+pad(i+1);return{key:key,i:i,label:l,dueDate:key+'-'+pad(st.dueDay),fineDate:key+'-'+pad(st.finesDay)}});
}
function chargeDate(date){
  var st=S.settings,key=date.slice(0,7),day=+date.slice(8);
  if(st.fineAtMeeting)return date;
  if(day<=st.finesDay)return key+'-'+pad(st.finesDay);
  var y=+key.slice(0,4),m=+key.slice(5)+1;if(m>12){m=1;y++}
  return y+'-'+pad(m)+'-'+pad(st.finesDay);
}
function meetFine(type,code){
  var st=S.settings;
  if(code==='X')return type==='AGM'?(+st.agmApology||0):(+st.mtgApology||0);
  if(type==='AGM')return code==='L'?st.agmLate:st.agmAbsent;
  return code==='L'?st.mtgLate:st.mtgAbsent;
}
function calc(asAt){
  var st=S.settings,MS=monthsList(),asMonth=asAt.slice(0,7);
  var pidx={},finePaid={},finePaidAll=0,contribAll=0,joinPaid={},advIdx={},lastKey=MS[11].key;
  S.payments.forEach(function(p){
    if(p.date>asAt)return;
    if(p.kind==='fine'){finePaid[p.memberId]=(finePaid[p.memberId]||0)+p.amount;if(!p.offset)finePaidAll+=p.amount}
    else if(p.kind==='joining'){joinPaid[p.memberId]=(joinPaid[p.memberId]||0)+p.amount;contribAll+=p.amount}
    else{var k=p.memberId+'|'+p.month;(pidx[k]=pidx[k]||[]).push(p);contribAll+=p.amount;if(p.month>lastKey){var ax=advIdx[p.memberId]=advIdx[p.memberId]||{};ax[p.month]=(ax[p.month]||0)+p.amount}}
  });
  var meets=S.events.filter(function(e){return(e.type==='Meeting'||e.type==='AGM')&&e.date<=asAt}).sort(function(a,b){return a.date<b.date?-1:1});
  var unrecorded=0;
  var rows=S.members.map(function(m){
    var jm=m.joinDate.slice(0,7),em=m.exitDate?m.exitDate.slice(0,7):null;
    var r={m:m,prepaid:0,cells:{},contributed:0,dueToDate:0,arrears:0,upcoming:0,fines:[],finesCharged:0,finesPending:0,cat:{late:0,mL:0,mA:0,aL:0,aA:0,o:0},overdue:[],lateCount:0};
    MS.forEach(function(M){
      var key=m.id+'|'+M.key;
      var pays=pidx[key]||[];
      var paid=sum(pays,function(p){return p.amount});
      var obligated=M.key>=jm&&(!em||M.key<=em);
      var rate=m.rate!=null?m.rate:st.contribution;
      var due=obligated?(S.dueOv[key]!=null?S.dueOv[key]:rate):0;
      var eff=M.dueDate;if(M.key===jm&&m.joinDate>eff)eff=m.joinDate;
      var fineDate=M.fineDate>eff?M.fineDate:addDays(eff,1);
      var paidByDue=sum(pays.filter(function(p){return p.date<=eff}),function(p){return p.amount});
      var status;
      if(!obligated)status=paid>0?'catchup':'na';
      else if(due<=0)status='waived';
      else if(paid>=due)status=paidByDue>=due?'ontime':'late';
      else if(asAt<=eff)status=paid>0?'partial-pending':'pending';
      else status=paid>0?'partial':'unpaid';
      if(status==='catchup')due=paid;
      var lateFlag=obligated&&due>0&&paidByDue<due&&asAt>eff;
      var fkey='late:'+m.id+'|'+M.key;
      var fineAuto=lateFlag?r2(due*st.latePct/100):0;
      var fine=(lateFlag&&S.fineOv[fkey]!=null)?S.fineOv[fkey]:fineAuto;
      var posted=lateFlag&&asAt>=fineDate;
      var overdue=(obligated&&asAt>eff)?Math.max(0,due-paid):0;
      var lastPay=pays.length?pays.map(function(p){return p.date}).sort().pop():null;
      r.cells[M.key]={M:M,due:due,paid:paid,status:status,eff:eff,lateFlag:lateFlag,fine:fine,fineAuto:fineAuto,posted:posted,overdue:overdue,lastPay:lastPay,custom:S.dueOv[key]!=null};
      r.contributed+=paid;if(M.key>asMonth)r.prepaid+=paid;
      if((obligated||status==='catchup')&&M.key<=asMonth)r.dueToDate+=due;
      r.arrears+=overdue;
      if(overdue>0)r.overdue.push(M);
      if(obligated&&M.key<=asMonth&&!lateFlag)r.upcoming+=Math.max(0,due-paid);
      if(lateFlag)r.lateCount++;
      if(fineAuto>0){
        var f={kind:'late',key:fkey,auto:fineAuto,waived:fine===0,date:fineDate,amount:fine,posted:posted,reason:'Late contribution, '+mlabel(M.key)};
        r.fines.push(f);
        if(posted){r.finesCharged+=fine;r.cat.late+=fine}else r.finesPending+=fine;
      }
    });
    r.joining=joinPaid[m.id]||0;r.contributed+=r.joining;
    r.adv=advIdx[m.id]||{};r.advTotal=0;Object.keys(r.adv).forEach(function(k){r.advTotal+=r.adv[k]});r.contributed+=r.advTotal;r.prepaid+=r.advTotal;
    meets.forEach(function(ev){
      if(m.joinDate>ev.date||(m.exitDate&&m.exitDate<ev.date))return;
      var code=S.att[ev.id+':'+m.id];
      if(code!=='L'&&code!=='A'&&code!=='X'){if(!code)unrecorded++;return}
      var auto=meetFine(ev.type,code),fk='att:'+ev.id+':'+m.id,amt=S.fineOv[fk]!=null?S.fineOv[fk]:auto,cd=chargeDate(ev.date),posted=cd<=asAt;
      var kind=(ev.type==='AGM'?'a':'m')+(code==='X'?'A':code);if(code==='X'&&!(amt>0))return;
      r.fines.push({kind:kind,key:fk,auto:auto,waived:amt===0,date:cd,amount:amt,posted:posted,reason:(code==='L'?'Late to ':code==='X'?'Apology for ':'Absent from ')+ev.title+', '+dshort(ev.date)});
      if(posted){r.finesCharged+=amt;r.cat[kind]+=amt}else r.finesPending+=amt;
    });
    S.fines.forEach(function(f){
      if(f.memberId!==m.id)return;
      var posted=f.date<=asAt;
      r.fines.push({kind:'o',manualId:f.id,date:f.date,amount:f.amount,posted:posted,reason:f.reason||'Fine'});
      if(posted){r.finesCharged+=f.amount;r.cat.o+=f.amount}else r.finesPending+=f.amount;
    });
    r.finesPaid=finePaid[m.id]||0;
    r.finesOutstanding=Math.max(0,r2(r.finesCharged-r.finesPaid));
    r.owed=r.arrears+r.finesOutstanding;
    return r;
  });
  var T={prepaid:0,contributed:0,dueToDate:0,arrears:0,upcoming:0,finesCharged:0,finesPending:0,finesPaid:0,finesOutstanding:0,owed:0,cat:{late:0,mL:0,mA:0,aL:0,aA:0,o:0},byMonth:{}};
  MS.forEach(function(M){T.byMonth[M.key]={paid:0,due:0}});
  rows.forEach(function(r){
    ['prepaid','contributed','dueToDate','arrears','upcoming','finesCharged','finesPending','finesPaid','finesOutstanding','owed'].forEach(function(k){T[k]+=r[k]});
    Object.keys(T.cat).forEach(function(k){T.cat[k]+=r.cat[k]});
    MS.forEach(function(M){var c=r.cells[M.key];T.byMonth[M.key].paid+=c.paid;T.byMonth[M.key].due+=c.due});
  });
  /* money */
  var exps=S.expenses.filter(function(e){return e.date<=asAt}),bks=S.bankings.filter(function(b){return b.date<=asAt});
  var incs=incomeList().filter(function(i){return i.date<=asAt});
  var buys=S.assets.filter(function(a){return a.buyDate<=asAt});
  var isBank=function(x){return x==='Bank'};
  var incCash=sum(incs.filter(function(i){return !isBank(i.received)}),function(i){return i.amount});
  var incBank=sum(incs.filter(function(i){return isBank(i.received)}),function(i){return i.amount});
  var opCash=sum(exps.filter(function(e){return !isBank(e.from)}),function(e){return e.amount});
  var opBank=sum(exps.filter(function(e){return isBank(e.from)}),function(e){return e.amount});
  var buyCash=sum(buys.filter(function(a){return !isBank(a.paidFrom)}),function(a){return a.cost});
  var buyBank=sum(buys.filter(function(a){return isBank(a.paidFrom)}),function(a){return a.cost});
  var cashExp=opCash+buyCash,bankExp=opBank+buyBank;
  var banked=sum(bks,function(b){return b.amount});
  var collections=contribAll+finePaidAll+incCash;
  var OP=S.settings.opening||{},opOn=!OP.date||OP.date<=asAt;
  var obCash=opOn?(+OP.cash||0):0,obMpesa=opOn?(+OP.mpesa||0):0,obBank=opOn?(+OP.bank||0):0,obTotal=obCash+obMpesa+obBank;
  var wdl=(S.withdrawals||[]).filter(function(x){return x.date<=asAt}),wd=sum(wdl,function(x){return x.amount});
  var shouldBank=collections-cashExp+obCash+obMpesa;
  var held=S.assets.filter(function(a){return a.buyDate<=asAt&&!(a.saleDate&&a.saleDate<=asAt)});
  var sold=S.assets.filter(function(a){return a.saleDate&&a.saleDate<=asAt});
  var isSale=function(i){return i.category==='Sale of asset'};
  var otherCash=sum(incs.filter(function(i){return !isBank(i.received)&&!isSale(i)}),function(i){return i.amount});
  var saleCash=sum(incs.filter(function(i){return !isBank(i.received)&&isSale(i)}),function(i){return i.amount});
  var otherBank=sum(incs.filter(function(i){return isBank(i.received)&&!isSale(i)}),function(i){return i.amount});
  var saleBank=sum(incs.filter(function(i){return isBank(i.received)&&isSale(i)}),function(i){return i.amount});
  var bank={otherCash:otherCash,saleCash:saleCash,otherBank:otherBank,saleBank:saleBank,opCash:opCash,opBank:opBank,buyCash:buyCash,buyBank:buyBank,
    contrib:contribAll,fines:finePaidAll,other:incCash+incBank,collections:collections,totalIncome:collections+incBank,
    opExp:opCash+opBank,assetBuys:buyCash+buyBank,expenses:cashExp+bankExp,cashExp:cashExp,bankExp:bankExp,
    shouldBank:shouldBank,banked:banked,cashInHand:shouldBank-banked+wd,withdrawn:wd,bankBal:banked+incBank-bankExp+obBank-wd,obCash:obCash,obMpesa:obMpesa,obBank:obBank,obTotal:obTotal,
    heldCost:sum(held,function(a){return a.cost}),heldCount:held.length,soldGain:sum(sold,function(a){return a.salePrice-a.cost}),months:{}};
  bank.netSurplus=bank.totalIncome-bank.expenses;
  bank.totalFunds=bank.cashInHand+bank.bankBal;
  bank.otherOnly=otherCash+otherBank;bank.salesAll=saleCash+saleBank;
  MS.forEach(function(M){bank.months[M.key]={wd:0,collected:0,expenses:0,cashExp:0,banked:0,incomeAll:0,spendAll:0,con:0,fin:0,oc:0}});
  var mo=function(d){return bank.months[d.slice(0,7)]};
  S.payments.forEach(function(p){if(p.date>asAt||p.offset)return;var b=mo(p.date);if(b){b.collected+=p.amount;b.incomeAll+=p.amount;if(p.kind==='fine')b.fin+=p.amount;else b.con+=p.amount}});
  incs.forEach(function(i){var b=mo(i.date);if(b){b.incomeAll+=i.amount;if(!isBank(i.received)){b.collected+=i.amount;b.oc+=i.amount}}});
  exps.forEach(function(e){var b=mo(e.date);if(b){b.expenses+=e.amount;b.spendAll+=e.amount;if(!isBank(e.from))b.cashExp+=e.amount}});
  buys.forEach(function(a){var b=mo(a.buyDate);if(b){b.spendAll+=a.cost;if(!isBank(a.paidFrom))b.cashExp+=a.cost}});
  bks.forEach(function(x){var b=mo(x.date);if(b)b.banked+=x.amount});
  wdl.forEach(function(x){var b=mo(x.date);if(b)b.wd+=x.amount});
  return{MS:MS,rows:rows,T:T,bank:bank,unrecorded:unrecorded,asAt:asAt};
}
function incomeList(){
  var l=S.income.map(function(i){return i});
  S.assets.forEach(function(a){if(a.saleDate)l.push({id:'sale-'+a.id,assetId:a.id,date:a.saleDate,category:'Sale of asset',desc:'Sale of '+a.name+(a.saleTo?' to '+a.saleTo:''),amount:a.salePrice,received:a.saleInto||'Cash'})});
  return l;
}
function joinCalc(date,rate,includeCur,yrs,py,extra){
  var Y=S.settings.year,jm=date.slice(0,7),list=[];
  for(var i=1;i<=12;i++){
    var k=Y+'-'+pad(i);
    if(k>jm)break;
    if(k===jm&&!includeCur)break;
    list.push(k);
  }
  var c=calc(date),act=c.rows.filter(function(r){return !r.m.exitDate||r.m.exitDate>=date});
  var avg=act.length?sum(act,function(r){return r.contributed})/act.length:0;
  yrs=Math.max(0,yrs||0);py=(py==null||isNaN(py))?12*rate:py;extra=Math.max(0,extra||0);
  var cur=r2(list.length*rate),earlier=r2(yrs*py);
  return{months:list,rate:rate,cur:cur,yrs:yrs,py:py,earlier:earlier,extra:r2(extra),total:r2(cur+earlier+extra),avg:r2(avg),members:act.length};
}
function exitCalc(id,date,ded,rp,sp){
  var st=S.settings;rp=(rp==null||isNaN(rp))?st.refundPct:rp;sp=(sp==null||isNaN(sp))?st.surplusPct:sp;
  var c=calc(date),r=c.rows.filter(function(x){return x.m.id===id})[0];
  if(!r)return null;
  var incurred=r.finesCharged+r.finesPending;
  var finesOut=Math.max(0,r2(incurred-r.finesPaid));
  var surplus=c.bank.netSurplus+(st.surplusAssets?c.bank.heldCost:0),pool=Math.max(0,surplus);
  var active=c.rows.filter(function(x){return !x.m.exitDate||x.m.exitDate>=date}).length||1;
  var share=st.surplusBasis==='equal'?pool/active:(c.T.contributed>0?pool*r.contributed/c.T.contributed:0);
  var part1=r2(r.contributed*rp/100),part2=r2(share*sp/100);
  var refund=r2(part1+part2-finesOut-ded);
  return{row:r,contributed:r.contributed,rp:rp,sp:sp,surplus:surplus,pool:pool,share:r2(share),part1:part1,part2:part2,incurred:incurred,finesPaid:r.finesPaid,finesOut:finesOut,ded:ded,refund:refund,arrears:r.arrears,basis:st.surplusBasis,active:active};
}
/* ---------- persistence ---------- */
function localSave(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function localLoad(){try{var t=localStorage.getItem(KEY);if(t)return normalize(JSON.parse(t))}catch(e){}return null}
function setSync(t,cls){var el=$('#sync');if(el){el.textContent=t;el.className='pill '+(cls||'')}}
function syncLabel(){
  if(mode==='none')return['Not saving, no permission','warn'];
  if(dbDoc)return['Shared ledger, synced','ok'];
  return['Saved on this device only',''];
}
function persist(){
  if(!isAdmin)return;
  localSave();
  if(!dbDoc)return;
  dirty=true;clearTimeout(saveTimer);saveTimer=setTimeout(flush,700);setSync('Saving…','');
}
function flush(){
  if(!dbDoc)return;
  if(writing){saveTimer=setTimeout(flush,400);return}
  writing=true;dirty=false;
  dbDoc.set({state:JSON.parse(JSON.stringify(S)),savedAt:Date.now()}).then(function(){
    writing=false;mode='shared';var l=syncLabel();setSync(l[0],l[1]);toast('Saved and synced to everyone');schedulePortal();
  }).catch(function(e){
    writing=false;mode='none';var l=syncLabel();setSync(l[0],l[1]);toast('Could not save to the shared ledger. This account may not have Editor access');
  });
}
function toast(msg){
  var t=$('#toast');t.textContent=msg;t.style.display='block';clearTimeout(toastT);toastT=setTimeout(function(){t.style.display='none'},2600);
}
function commit(msg){persist();render();if(modal)renderModal();if(msg)toast(msg)}
function confirmAct(k){
  if(confirmKey===k){confirmKey=null;return true}
  confirmKey=k;toast('Press again to confirm');setTimeout(function(){if(confirmKey===k)confirmKey=null},4000);return false;
}

/* ---------- calendar items ---------- */
var TYPE_ORDER={Due:0,Fines:1,Meeting:2,AGM:2,Other:3,Income:4,Asset:4,Bank:5,Expense:6,Member:7};
function calItems(key){
  var st=S.settings,out=[];
  S.events.forEach(function(e){if(e.date.slice(0,7)===key)out.push({date:e.date,type:e.type,title:e.title,sub:e.note||'',ref:{k:'event',id:e.id}})});
  if(key.slice(0,4)===String(st.year)){
    out.push({date:key+'-'+pad(st.dueDay),type:'Due',title:'Monthly contributions due',sub:'Standard '+kes(st.contribution)+' per member',ref:{k:'tab',t:'contrib'}});
    out.push({date:key+'-'+pad(st.finesDay),type:'Fines',title:'Fines charged (2nd week)',sub:'Late payment, lateness and absence fines',ref:{k:'tab',t:'fines'}});
  }
  S.bankings.forEach(function(b){if(b.date.slice(0,7)===key)out.push({date:b.date,type:'Bank',title:'Banked '+kes(b.amount),sub:b.bank+(b.ref?' · '+b.ref:''),ref:{k:'tab',t:'banking'}})});
  S.expenses.forEach(function(e){if(e.date.slice(0,7)===key)out.push({date:e.date,type:'Expense',title:e.desc+' · '+kes(e.amount),sub:e.category,ref:{k:'tab',t:'expenses'}})});
  S.income.forEach(function(i){if(i.date.slice(0,7)===key)out.push({date:i.date,type:'Income',title:i.desc+' · '+kes(i.amount),sub:i.category,ref:{k:'tab',t:'income'}})});
  S.assets.forEach(function(a){
    if(a.buyDate.slice(0,7)===key)out.push({date:a.buyDate,type:'Asset',title:'Bought '+a.name+' · '+kes(a.cost),sub:'Asset purchase',ref:{k:'asset',id:a.id}});
    if(a.saleDate&&a.saleDate.slice(0,7)===key)out.push({date:a.saleDate,type:'Income',title:'Sold '+a.name+' · '+kes(a.salePrice),sub:'Sale of asset',ref:{k:'asset',id:a.id}});
  });
  S.members.forEach(function(m){
    if(m.joinDate.slice(0,7)===key&&m.joinDate>(st.year+'-01-01'))out.push({date:m.joinDate,type:'Member',title:m.name+' joins',sub:'',ref:{k:'member',id:m.id}});
    if(m.exitDate&&m.exitDate.slice(0,7)===key)out.push({date:m.exitDate,type:'Member',title:m.name+' leaves',sub:'',ref:{k:'member',id:m.id}});
  });
  return out.sort(function(a,b){return a.date===b.date?(TYPE_ORDER[a.type]-TYPE_ORDER[b.type]):(a.date<b.date?-1:1)});
}

/* ---------- views ---------- */
var STAT_LABEL={ontime:'On time',late:'Paid late',partial:'Part-paid, overdue',unpaid:'Unpaid, overdue',pending:'Due, not yet late','partial-pending':'Part-paid',waived:'Waived',catchup:'Catch-up',na:'Not a member'};
var FINE_LABEL={late:'Late contribution',mL:'Late to meeting',mA:'Absent from meeting',aL:'Late to AGM',aA:'Absent from AGM'};

function tile(l,v,s,cls){return '<div class="tile '+(cls||'')+'"><div class="l">'+l+'</div><div class="v">'+v+'</div>'+(s?'<div class="s">'+s+'</div>':'')+'</div>'}
function mlab(m){return (m.no?m.no+' · ':'')+m.name}
function fmtNo(n){return 'MN'+('000'+n).slice(-3)}
function nextNo(){var mx=0;S.members.forEach(function(m){var k=/^Mn(\d+)$/i.exec(m.no||'');if(k&&+k[1]>mx)mx=+k[1]});return fmtNo(mx+1)}
function memberLink(m){return '<button type="button" class="btn ghost sm" style="border:0;padding:0;font-weight:600;color:var(--ink)" data-act="member" data-id="'+m.id+'">'+(m.no?'<span class="muted small" style="font-weight:500">'+esc(m.no)+'</span> ':'')+esc(m.name)+'</button>'}
function niceMax(v){if(v<=0)return 1000;var p=Math.pow(10,Math.floor(Math.log10(v))),m=v/p;var n=m<=1?1:m<=2?2:m<=2.5?2.5:m<=5?5:10;return n*p}
function chart(c){
  var W=420,H=210,pl=34,pb=24,pt=10,pr=6,ph=H-pb-pt,pw=W-pl-pr;
  var mx=niceMax(Math.max.apply(null,c.MS.map(function(M){var b=c.bank.months[M.key];return Math.max(b.incomeAll,b.spendAll)}).concat([1])));
  var s='<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Monthly income and spending in KES">';
  for(var i=0;i<=4;i++){var y=pt+ph-ph*i/4,v=mx*i/4;s+='<line class="grid" x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y+'" y2="'+y+'"/><text x="'+(pl-4)+'" y="'+(y+3)+'" text-anchor="end">'+(v>=1000?(v/1000)+'k':v)+'</text>'}
  var bw=pw/12;
  c.MS.forEach(function(M,i){
    var b=c.bank.months[M.key],x=pl+i*bw,w=(bw-6)/2;
    var ha=ph*b.incomeAll/mx,hb=ph*b.spendAll/mx;
    s+='<rect class="ba" x="'+(x+3)+'" y="'+(pt+ph-ha)+'" width="'+w+'" height="'+ha+'"><title>'+M.label+' income '+kes(b.incomeAll)+'</title></rect>';
    s+='<rect class="bb" x="'+(x+3+w)+'" y="'+(pt+ph-hb)+'" width="'+w+'" height="'+hb+'"><title>'+M.label+' spending '+kes(b.spendAll)+'</title></rect>';
    s+='<text x="'+(x+bw/2)+'" y="'+(H-8)+'" text-anchor="middle">'+M.label.charAt(0)+'</text>';
  });
  return s+'</svg><div class="legend"><span><b style="color:var(--accent)">■</b> Income (KES)</span><span><b style="color:var(--warn)">■</b> Spending incl. assets (KES)</span></div>';
}
function lateList(c,scope){
  var out=[];
  c.rows.forEach(function(r){c.MS.forEach(function(M){
    var x=r.cells[M.key];if(!x.lateFlag)return;
    if(scope==='month'&&M.key!==c.asAt.slice(0,7))return;
    var days=x.lastPay&&x.paid>=x.due?dayDiff(x.eff,x.lastPay):dayDiff(x.eff,c.asAt);
    out.push({r:r,M:M,x:x,days:days});
  })});
  return out.sort(function(a,b){return a.M.key===b.M.key?b.days-a.days:(a.M.key<b.M.key?1:-1)});
}
function lateTable(c,scope){
  var L=lateList(c,scope);
  if(!L.length)return '<div class="empty">No late payments '+(scope==='month'?'this month':'in '+S.settings.year)+' as at '+dlabel(c.asAt)+'.</div>';
  return '<div class="scroll"><table class="tbl"><thead><tr><th>Member</th><th>Month</th><th class="r">Due</th><th class="r">Paid</th><th>Status</th><th class="r">Days late</th><th class="r">Fine</th></tr></thead><tbody>'+
  L.map(function(o){var cls=o.x.status==='unpaid'?'bad':'warn';return '<tr><td>'+memberLink(o.r.m)+'</td><td>'+o.M.label+'</td><td class="r">'+fmt(o.x.due)+'</td><td class="r">'+fmt(o.x.paid)+'</td><td><span class="chip '+cls+'">'+STAT_LABEL[o.x.status]+'</span></td><td class="r">'+o.days+'</td><td class="r">'+fmt(o.x.fine)+(o.x.posted?'':' <span class="muted small">(pending)</span>')+'</td></tr>'}).join('')+
  '</tbody><tfoot><tr><td colspan="6">Total late-payment fines</td><td class="r">'+fmt(sum(L,function(o){return o.x.fine}))+'</td></tr></tfoot></table></div>';
}
function defaultersTable(c){
  var D=c.rows.filter(function(r){return r.owed>0}).sort(function(a,b){return b.owed-a.owed});
  if(!D.length)return '<div class="empty">No defaulters as at '+dlabel(c.asAt)+'. Every member is up to date.</div>';
  return '<div class="scroll"><table class="tbl"><thead><tr><th>Member</th><th>Overdue months</th><th class="r">Contributions owed</th><th class="r">Fines owed</th><th class="r">Total owed</th><th class="r">Oldest (days)</th></tr></thead><tbody>'+
  D.map(function(r){
    var old=r.overdue.length?dayDiff(r.cells[r.overdue[0].key].eff,c.asAt):0;
    return '<tr><td>'+memberLink(r.m)+'</td><td class="wrapok">'+(r.overdue.length?r.overdue.map(function(M){return '<span class="chip bad">'+M.label+'</span>'}).join(''):'<span class="chip">Fines only</span>')+'</td><td class="r">'+fmt(r.arrears)+'</td><td class="r">'+fmt(r.finesOutstanding)+'</td><td class="r"><b>'+fmt(r.owed)+'</b></td><td class="r">'+(old||'')+'</td></tr>'}).join('')+
  '</tbody><tfoot><tr><td colspan="2">All defaulters ('+D.length+')</td><td class="r">'+fmt(sum(D,function(r){return r.arrears}))+'</td><td class="r">'+fmt(sum(D,function(r){return r.finesOutstanding}))+'</td><td class="r">'+fmt(sum(D,function(r){return r.owed}))+'</td><td></td></tr></tfoot></table></div>';
}
function upcoming(c){
  var out=[],y=+c.asAt.slice(0,4),m=+c.asAt.slice(5,7);
  for(var i=0;i<3;i++){var yy=y,mm=m+i;if(mm>12){mm-=12;yy++}out=out.concat(calItems(yy+'-'+pad(mm)))}
  return out.filter(function(o){return o.date>=c.asAt&&['Expense','Bank','Income','Asset'].indexOf(o.type)<0}).slice(0,7);
}
function agendaRow(o){
  var past=o.date<ASAT?' past':'';
  var t=o.ref.k==='event'?'<button type="button" class="lnk" data-act="ev" data-id="'+o.ref.id+'">'+esc(o.title)+'</button>':
        o.ref.k==='member'?'<button type="button" class="lnk" data-act="member" data-id="'+o.ref.id+'">'+esc(o.title)+'</button>':
        o.ref.k==='asset'?'<button type="button" class="lnk" data-act="asset" data-id="'+o.ref.id+'">'+esc(o.title)+'</button>':
        '<button type="button" class="lnk" data-act="goto" data-t="'+o.ref.t+'">'+esc(o.title)+'</button>';
  return '<div class="ag t-'+o.type+past+'"><div class="dt">'+dshort(o.date)+'</div><div><div class="tp">'+o.type+'</div>'+t+(o.sub?'<div class="muted small">'+esc(o.sub)+'</div>':'')+'</div></div>';
}
function vOverview(c){
  var T=c.T,B=c.bank,MS=c.MS;
  var curM=MS.filter(function(M){return M.key===c.asAt.slice(0,7)})[0]||(c.asAt.slice(0,7)>MS[11].key?MS[11]:MS[0]);
  var cnt={ontime:0,late:0,bad:0,pend:0},n=0;
  c.rows.forEach(function(r){var x=r.cells[curM.key];if(x.status==='na'||x.status==='catchup'||x.status==='waived')return;n++;
    if(x.status==='ontime')cnt.ontime++;else if(x.status==='late')cnt.late++;else if(x.status==='partial'||x.status==='unpaid')cnt.bad++;else cnt.pend++});
  var defs=c.rows.filter(function(r){return r.owed>0}).length,lates=lateList(c,'year').length;
  var pct=B.shouldBank>0?Math.min(100,Math.round(100*B.banked/B.shouldBank)):0;
  var h='';
  h+='<div class="alerts">';
  if(defs)h+='<div class="alert bad">'+defs+' defaulter'+(defs>1?'s':'')+' owing '+kes(sum(c.rows,function(r){return r.owed}))+'</div>';else h+='<div class="alert good">No defaulters</div>';
  if(lates)h+='<div class="alert warn">'+lates+' late payment'+(lates>1?'s':'')+' this year</div>';
  if(B.cashInHand>0.5)h+='<div class="alert warn">'+kes(B.cashInHand)+' collected but not yet banked</div>';
  if(B.cashInHand<-0.5)h+='<div class="alert bad">Banked '+kes(-B.cashInHand)+' more than collections: check the banking records</div>';
  if(c.unrecorded)h+='<div class="alert warn">'+c.unrecorded+' meeting attendance record'+(c.unrecorded>1?'s':'')+' missing</div>';
  h+='</div>';
  h+='<div class="row" style="margin-bottom:12px"><button type="button" class="btn" data-act="fullrep">Dashboard summary report</button><span class="muted small">Everything on one report. Download it as PDF or Word, or share it.</span></div>';
  h+='<section class="blk"><div class="grid tiles">'+
    tile('Total income',kes(B.totalIncome),'Contributions '+fmt(B.contrib)+' · fines '+fmt(B.fines)+' · other '+fmt(B.other))+
    tile('Total spending',kes(B.expenses),'Expenses '+fmt(B.opExp)+' · assets '+fmt(B.assetBuys))+
    tile('Net surplus',kes(B.netSurplus),'Income less spending',B.netSurplus<0?'bad':'good')+
    tile('Assets held',kes(B.heldCost),B.heldCount+' item'+(B.heldCount===1?'':'s')+' at cost')+
    tile('Cash to bank (net)',kes(B.shouldBank),'Cash received less cash paid out')+
    tile('Total banked',kes(B.banked),pct+'% of the cash to bank','good')+
    tile('Cash in hand',kes(B.cashInHand),B.cashInHand>0.5?'Collected but not yet banked':'Nothing waiting to be banked',B.cashInHand>0.5?'warn':'')+
    tile('Bank balance',kes(B.bankBal),'Deposits and bank income, less bank payments',B.bankBal<0?'bad':'')+
    tile('Total funds',kes(B.totalFunds),'Cash in hand plus bank balance','good')+
    tile('Contributions owed',kes(T.arrears),'Overdue as at '+dlabel(c.asAt),T.arrears>0?'bad':'')+
    tile('Paid in advance',kes(T.prepaid),'For months after '+dlabel(c.asAt).replace(/^\d+ /,''))+tile('Unpaid fines',kes(T.finesOutstanding),kes(T.finesPending)+' more to be charged',T.finesOutstanding>0?'warn':'')+
  '</div></section>';
  h+='<section class="blk"><div class="card"><div class="sec-h"><h2 style="margin:0">Where the money is</h2><button type="button" class="btn ghost sm" data-act="goto" data-t="banking">See how it is worked out</button></div><div class="grid tiles"><div><div class="l muted small">Cash in hand</div><b class="num" style="font-size:18px">'+kes(B.cashInHand)+'</b></div><div><div class="l muted small">In the bank</div><b class="num" style="font-size:18px">'+kes(B.bankBal)+'</b></div><div><div class="l muted small">Total funds</div><b class="num" style="font-size:18px">'+kes(B.totalFunds)+'</b></div><div><div class="l muted small">Income less spending</div><b class="num" style="font-size:18px">'+kes(B.netSurplus)+'</b></div></div><div class="bar" style="margin-top:12px" role="img" aria-label="'+pct+' percent of cash to bank has been banked"><i class="g" style="width:'+pct+'%"></i></div><p class="muted small" style="margin-top:6px">'+pct+'% of the cash to bank ('+kes(B.shouldBank)+') has been banked ('+kes(B.banked)+').'+(Math.abs(B.totalFunds-B.netSurplus-B.obTotal)>0.5?' <b style="color:var(--bad)">Funds do not match income less spending. Check the records.</b>':'')+'</p></div></section>';
  h+='<div class="grid two"><section class="blk"><h2>Income and spending by month</h2><div class="card">'+chart(c)+'</div></section>'+
     '<section class="blk"><h2>'+MONL[+curM.key.slice(5)-1]+' contributions</h2><div class="card">'+
       (n?'<div class="bar" role="img" aria-label="Status of '+n+' members"><i class="g" style="width:'+100*cnt.ontime/n+'%"></i><i class="w" style="width:'+100*cnt.late/n+'%"></i><i class="b" style="width:'+100*cnt.bad/n+'%"></i><i class="a" style="width:'+100*cnt.pend/n+'%"></i></div>'+
       '<div class="legend"><span><b style="color:var(--good)">■</b> On time '+cnt.ontime+'</span><span><b style="color:var(--warn)">■</b> Paid late '+cnt.late+'</span><span><b style="color:var(--bad)">■</b> Overdue '+cnt.bad+'</span><span><b style="color:var(--accent)">■</b> Not yet due '+cnt.pend+'</span></div>'+
       '<p class="muted small" style="margin-top:10px">Due by '+dlabel(curM.dueDate)+'. Late fine of '+S.settings.latePct+'% charged on '+dlabel(curM.fineDate)+'.</p>':'<p class="muted">Add members to see this month\'s status.</p>')+
       '<h3 style="margin-top:14px">Coming up</h3>'+(upcoming(c).map(agendaRow).join('')||'<p class="muted">Nothing scheduled.</p>')+
     '</div></section></div>';
  h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">Defaulters</h2><span class="muted small">Members with overdue contributions or unpaid fines</span></div>'+defaultersTable(c)+'</section>';
  h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">Late payments</h2><div class="seg" role="group" aria-label="Scope"><button type="button" class="'+(lateScope==='month'?'on P':'')+'" data-act="scope" data-s="month">This month</button><button type="button" class="'+(lateScope==='year'?'on P':'')+'" data-act="scope" data-s="year">Whole year</button></div></div>'+lateTable(c,lateScope)+'</section>';
  h+='<section class="blk"><h2>Member totals</h2>'+memberTotals(c)+'</section>';
  return h;
}
function memberTotals(c){
  if(!c.rows.length)return '<div class="empty">No members yet. Add them on the Members tab.</div>';
  var T=c.T;
  return '<div class="scroll"><table class="tbl"><thead><tr><th class="sticky">Member</th><th class="r">Contributed</th><th class="r">Due to date</th><th class="r">Contributions owed</th><th class="r">Fines charged</th><th class="r">Fines paid</th><th class="r">Fines owed</th><th class="r">Total owed</th></tr></thead><tbody>'+
  c.rows.map(function(r){return '<tr><td class="sticky">'+memberLink(r.m)+(r.m.exitDate?' <span class="chip">Left</span>':'')+'</td><td class="r">'+fmt(r.contributed)+'</td><td class="r">'+fmt(r.dueToDate)+'</td><td class="r">'+(r.arrears?'<b style="color:var(--bad)">'+fmt(r.arrears)+'</b>':'0')+'</td><td class="r">'+fmt(r.finesCharged)+'</td><td class="r">'+fmt(r.finesPaid)+'</td><td class="r">'+fmt(r.finesOutstanding)+'</td><td class="r"><b>'+fmt(r.owed)+'</b></td></tr>'}).join('')+
  '</tbody><tfoot><tr><td class="sticky">All members</td><td class="r">'+fmt(T.contributed)+'</td><td class="r">'+fmt(T.dueToDate)+'</td><td class="r">'+fmt(T.arrears)+'</td><td class="r">'+fmt(T.finesCharged)+'</td><td class="r">'+fmt(T.finesPaid)+'</td><td class="r">'+fmt(T.finesOutstanding)+'</td><td class="r">'+fmt(T.owed)+'</td></tr></tfoot></table></div>';
}
function cellHtml(r,M){
  var x=r.cells[M.key],s=x.status,cls='c-'+(s==='partial-pending'?'pending':s),inner='';
  if(s==='na')inner='';
  else if(s==='unpaid')inner='0<small>overdue</small>';
  else if(s==='pending')inner='<small>due '+fmt(x.due)+'</small>';
  else if(s==='late')inner=fmt(x.paid)+'<small>late</small>';
  else if(s==='partial')inner=fmt(x.paid)+'<small>short '+fmt(x.due-x.paid)+'</small>';
  else if(s==='partial-pending')inner=fmt(x.paid)+'<small>short '+fmt(x.due-x.paid)+'</small>';
  else if(s==='waived')inner='<small>waived</small>';
  else if(s==='catchup')inner=fmt(x.paid)+'<small>catch-up</small>';
  else inner=fmt(x.paid);
  var ov=x.custom&&s!=='na'?'<i class="ov" title="Custom amount for this month">●</i>':'';
  return '<td class="cell '+cls+'"><button type="button" class="cellbtn" data-act="cell" data-id="'+r.m.id+'" data-mo="'+M.key+'" aria-label="'+esc(r.m.name)+', '+M.label+': '+STAT_LABEL[s]+'">'+inner+ov+'</button></td>';
}
function vContrib(c){
  var T=c.T,MS=c.MS;
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">Monthly contributions, '+S.settings.year+'</h2><span class="muted small">Standard '+kes(S.settings.contribution)+'. Tap any cell to record a payment or change that month\'s amount.</span></div>';
  if(!c.rows.length)return h+'<div class="empty">No members yet. Add the first one on the Members tab.</div></section>';
  h+='<div class="scroll"><table class="tbl"><thead><tr><th class="sticky">Member</th>'+MS.map(function(M){return '<th class="r">'+M.label+'</th>'}).join('')+'<th class="r">Contributed</th><th class="r">Due to date</th><th class="r">Owed</th></tr></thead><tbody>';
  h+=c.rows.map(function(r){return '<tr><td class="sticky">'+memberLink(r.m)+'</td>'+MS.map(function(M){return cellHtml(r,M)}).join('')+'<td class="r"><b>'+fmt(r.contributed)+'</b></td><td class="r">'+fmt(r.dueToDate)+'</td><td class="r">'+(r.arrears?'<b style="color:var(--bad)">'+fmt(r.arrears)+'</b>':'0')+'</td></tr>'}).join('');
  h+='</tbody><tfoot><tr><td class="sticky">Collected</td>'+MS.map(function(M){return '<td class="r">'+fmt(T.byMonth[M.key].paid)+'</td>'}).join('')+'<td class="r">'+fmt(T.contributed)+'</td><td class="r">'+fmt(T.dueToDate)+'</td><td class="r">'+fmt(T.arrears)+'</td></tr>';
  h+='<tr><td class="sticky" style="font-weight:600">Expected</td>'+MS.map(function(M){return '<td class="r" style="font-weight:500;color:var(--muted)">'+fmt(T.byMonth[M.key].due)+'</td>'}).join('')+'<td></td><td></td><td></td></tr></tfoot></table></div>';
  h+='<div class="legend"><span class="chip good">On time</span><span class="chip warn">Late or short</span><span class="chip bad">Overdue</span><span class="chip info">Not yet due</span><span class="chip">Catch-up on joining</span><span>● custom amount for that month</span></div></section>';
  h+='<section class="blk"><h2>Aggregate totals</h2>'+memberTotals(c)+'</section>';
  return h;
}
function vFines(c){
  var T=c.T,MS=c.MS,st=S.settings;
  var next=MS.filter(function(M){return M.fineDate>=c.asAt})[0];
  var h='<section class="blk"><div class="grid tiles">'+
    tile('Fines charged',kes(T.finesCharged),'Posted on or before '+dlabel(c.asAt))+
    tile('Fines paid',kes(T.finesPaid),'Received from members','good')+
    tile('Fines owed',kes(T.finesOutstanding),'Still to collect',T.finesOutstanding>0?'warn':'')+
    tile('Still to be charged',kes(T.finesPending),next?'Next posting '+dlabel(next.fineDate):'')+
  '</div></section>';
  h+='<section class="blk"><h2>Fine rules</h2><div class="card"><div class="grid tiles">'+
    tile('Late contribution',st.latePct+'%','of the month\'s contribution')+tile('Late to meeting','KES '+fmt(st.mtgLate),'')+tile('Absent from meeting','KES '+fmt(st.mtgAbsent),'')+tile('Late to AGM','KES '+fmt(st.agmLate),'')+tile('Absent from AGM','KES '+fmt(st.agmAbsent),'')+
  '</div><p class="muted small" style="margin-top:10px">Contributions are due by the '+st.dueDay+'th. Fines are charged on the '+st.finesDay+'th of each month, the start of the 2nd week. A meeting held after the '+st.finesDay+'th is charged the following month. Change the rates under Members, then Settings.</p></div></section>';
  h+='<section class="blk"><h2>Fines by member</h2>';
  if(!c.rows.length)return h+'<div class="empty">No members yet.</div></section>';
  h+='<div class="scroll"><table class="tbl"><thead><tr><th class="sticky">Member</th><th class="r">Late contribution</th><th class="r">Late to meeting</th><th class="r">Absent from meeting</th><th class="r">Late to AGM</th><th class="r">Absent from AGM</th><th class="r">Other fines</th><th class="r">Charged</th><th class="r">Paid</th><th class="r">Owed</th></tr></thead><tbody>'+
  c.rows.map(function(r){var k=r.cat;return '<tr><td class="sticky">'+memberLink(r.m)+'</td><td class="r">'+fmt(k.late)+'</td><td class="r">'+fmt(k.mL)+'</td><td class="r">'+fmt(k.mA)+'</td><td class="r">'+fmt(k.aL)+'</td><td class="r">'+fmt(k.aA)+'</td><td class="r">'+fmt(k.o)+'</td><td class="r">'+fmt(r.finesCharged)+'</td><td class="r">'+fmt(r.finesPaid)+'</td><td class="r">'+(r.finesOutstanding?'<b style="color:var(--bad)">'+fmt(r.finesOutstanding)+'</b>':'0')+'</td></tr>'}).join('')+
  '</tbody><tfoot><tr><td class="sticky">All members</td><td class="r">'+fmt(T.cat.late)+'</td><td class="r">'+fmt(T.cat.mL)+'</td><td class="r">'+fmt(T.cat.mA)+'</td><td class="r">'+fmt(T.cat.aL)+'</td><td class="r">'+fmt(T.cat.aA)+'</td><td class="r">'+fmt(T.cat.o)+'</td><td class="r">'+fmt(T.finesCharged)+'</td><td class="r">'+fmt(T.finesPaid)+'</td><td class="r">'+fmt(T.finesOutstanding)+'</td></tr></tfoot></table></div>';
  h+='<div class="row" style="margin-top:10px"><button type="button" class="btn ghost" data-act="newfine" data-id="">Add a fine to a member</button></div>';
  h+='<p class="muted small" style="margin-top:8px">Tap a member to see each fine, correct or waive it, add a fine, or record a payment. Attendance is recorded on the Calendar tab by opening a meeting.</p></section>';
  return h;
}
function vCalendar(c){
  var key=calKey,y=+key.slice(0,4),m=+key.slice(5)-1;
  var items=calItems(key),first=new Date(y,m,1),lead=(first.getDay()+6)%7,dim=new Date(y,m+1,0).getDate();
  var byDay={};items.forEach(function(o){(byDay[o.date]=byDay[o.date]||[]).push(o)});
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">Calendar of activities</h2><button type="button" class="btn" data-act="newev" data-date="'+(selDay||key+'-01')+'">Add activity</button></div>';
  h+='<div class="row between" style="margin-bottom:8px"><button type="button" class="btn ghost sm" data-act="calprev" aria-label="Previous month">‹ Prev</button><b style="font-family:var(--f-head);font-size:17px">'+MONL[m]+' '+y+'</b><button type="button" class="btn ghost sm" data-act="calnext" aria-label="Next month">Next ›</button></div>';
  h+='<div class="cal">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(function(d){return '<div class="dow">'+d+'</div>'}).join('');
  for(var i=0;i<lead;i++)h+='<span class="day out"></span>';
  for(var d=1;d<=dim;d++){
    var ds=key+'-'+pad(d),its=byDay[ds]||[];
    var dots=its.slice(0,6).map(function(o){return '<span class="dot t-'+o.type+(o.type==='AGM'?' sq':'')+'"></span>'}).join('');
    h+='<button type="button" class="day'+(ds===TODAY?' today':'')+(ds===selDay?' sel':'')+'" data-act="day" data-date="'+ds+'" aria-label="'+d+' '+MONL[m]+', '+its.length+' activities"><span class="d">'+d+'</span><span class="dots">'+dots+'</span></button>';
  }
  h+='</div><div class="legend"><span><span class="dot t-Meeting" style="display:inline-block"></span> Meeting</span><span><span class="dot sq t-AGM" style="display:inline-block"></span> AGM</span><span><span class="dot t-Due" style="display:inline-block"></span> Contributions due</span><span><span class="dot t-Fines" style="display:inline-block"></span> Fines charged</span><span><span class="dot t-Bank" style="display:inline-block"></span> Banking</span><span><span class="dot t-Income" style="display:inline-block"></span> Income</span><span><span class="dot t-Asset" style="display:inline-block"></span> Asset</span><span><span class="dot t-Expense" style="display:inline-block"></span> Expense</span></div></section>';
  var shown=selDay?items.filter(function(o){return o.date===selDay}):items;
  h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">'+(selDay?dlabel(selDay):MONL[m]+' agenda')+'</h2>'+(selDay?'<button type="button" class="btn ghost sm" data-act="daynone">Show whole month</button>':'')+'</div><div class="card">'+(shown.map(agendaRow).join('')||'<p class="muted">Nothing on this day. Use Add activity to schedule something.</p>')+'</div></section>';
  var all=[];for(var i2=1;i2<=12;i2++)all=all.concat(calItems(S.settings.year+'-'+pad(i2)).filter(function(o){return o.type==='Meeting'||o.type==='AGM'||o.type==='Other'}));
  h+='<details class="fold blk"><summary>All meetings and activities in '+S.settings.year+' ('+all.length+')</summary><div class="card">'+all.map(agendaRow).join('')+'</div></details>';
  return h;
}
function vExpenses(c){
  var B=c.bank,exps=S.expenses.filter(function(e){return e.date<=c.asAt}).sort(function(a,b){return a.date<b.date?1:-1});
  var cats={};exps.forEach(function(e){cats[e.category]=(cats[e.category]||0)+e.amount});
  var cl=Object.keys(cats).sort(function(a,b){return cats[b]-cats[a]}),mx=cl.length?cats[cl[0]]:1;
  var thisM=sum(exps.filter(function(e){return e.date.slice(0,7)===c.asAt.slice(0,7)}),function(e){return e.amount});
  var CATS=['Welfare','Security','Cleaning and refuse','Meeting refreshments','Admin','Community project','Refund to member','Other'];
  var h='<section class="blk"><div class="grid tiles">'+tile('Total expenses',kes(B.opExp),exps.length+' entries. Asset purchases are under Income and assets')+tile('This month',kes(thisM),MONL[+c.asAt.slice(5,7)-1])+tile('Paid from cash',kes(sum(exps.filter(function(e){return e.from!=='Bank'}),function(e){return e.amount})),'Reduces what must be banked')+tile('Paid from bank',kes(sum(exps.filter(function(e){return e.from==='Bank'}),function(e){return e.amount})),'Reduces the bank balance')+'</div></section>';
  h+='<div class="grid two"><section class="blk adm"><h2>Record an expense</h2><div class="card"><form class="f" data-form="expense">'+
    '<label>Date<input id="e-date" name="date" type="date" value="'+c.asAt+'" required></label>'+
    '<label>Category<select id="e-cat" name="category">'+CATS.map(function(x){return '<option>'+x+'</option>'}).join('')+'</select></label>'+
    '<label>Amount (KES)<input id="e-amt" name="amount" type="number" inputmode="decimal" min="1" step="any" required></label>'+
    '<label>Paid from<select id="e-from" name="from"><option>Cash</option><option>Bank</option></select></label>'+
    '<label class="wide">Description<input id="e-desc" name="desc" type="text" required placeholder="What was it for?"></label>'+
    '<label class="wide">Paid to (optional)<input id="e-payee" name="payee" type="text"></label>'+
    '<div class="wide"><button class="btn" type="submit">Add expense</button></div></form></div></section>'+
    '<section class="blk"><h2>Spending by category</h2><div class="card bars">'+(cl.length?cl.map(function(k){return '<div class="hb"><span>'+esc(k)+'</span><span class="track"><i style="width:'+Math.max(2,100*cats[k]/mx)+'%"></i></span><b class="num">'+fmt(cats[k])+'</b></div>'}).join(''):'<p class="muted">No expenses recorded yet.</p>')+'</div></section></div>';
  h+='<section class="blk"><h2>Expense register</h2>'+(exps.length?'<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Paid from</th><th class="r">Amount</th><th></th></tr></thead><tbody>'+exps.map(function(e){return '<tr><td>'+dlabel(e.date)+'</td><td>'+esc(e.category)+'</td><td class="wrapok">'+esc(e.desc)+(e.payee?' <span class="muted small">to '+esc(e.payee)+'</span>':'')+'</td><td>'+esc(e.from||'Cash')+'</td><td class="r">'+fmt(e.amount)+'</td><td><button type="button" class="btn ghost sm" data-act="editrec" data-k="exp" data-id="'+e.id+'">Edit</button> <button type="button" class="btn danger sm" data-act="delexp" data-id="'+e.id+'">'+(confirmKey==='exp'+e.id?'Confirm':'Delete')+'</button></td></tr>'}).join('')+'</tbody><tfoot><tr><td colspan="4">Total</td><td class="r">'+fmt(B.opExp)+'</td><td></td></tr></tfoot></table></div>':'<div class="empty">No expenses recorded yet as at '+dlabel(c.asAt)+'.</div>')+'</section>';
  return h;
}
function vIncome(c){
  var B=c.bank,incs=incomeList().filter(function(i){return i.date<=c.asAt}).sort(function(a,b){return a.date<b.date?1:-1});
  var ICATS=['Group activity','Sale of service','Sale of goods','Donation','Other'],ACATS=['Equipment','Furniture','Tools','Vehicle','Land or building','Other'];
  var cats={};incs.forEach(function(i){cats[i.category]=(cats[i.category]||0)+i.amount});
  var cl=Object.keys(cats).sort(function(a,b){return cats[b]-cats[a]}),mx=cl.length?cats[cl[0]]:1;
  var assets=S.assets.filter(function(a){return a.buyDate<=c.asAt}).sort(function(a,b){return a.buyDate<b.buyDate?1:-1});
  var saleTotal=sum(incs.filter(function(i){return i.category==='Sale of asset'}),function(i){return i.amount});
  var h='<section class="blk"><div class="grid tiles">'+tile('Other income',kes(B.other),incs.length+' entries, incl. asset sales')+tile('Asset sales',kes(saleTotal),(B.soldGain>=0?'Gain ':'Loss ')+fmt(Math.abs(B.soldGain))+' over cost')+tile('Assets held',kes(B.heldCost),B.heldCount+' at cost')+tile('Asset purchases',kes(B.assetBuys),'Total spent on assets')+'</div></section>';
  h+='<div class="grid two"><section class="blk adm"><h2>Record income</h2><div class="card"><form class="f" data-form="income">'+
    '<label>Date<input id="i-date" name="date" type="date" value="'+c.asAt+'" required></label>'+
    '<label>Type<select id="i-cat" name="category">'+ICATS.map(function(x){return '<option>'+x+'</option>'}).join('')+'</select></label>'+
    '<label>Amount (KES)<input id="i-amt" name="amount" type="number" inputmode="decimal" min="1" step="any" required></label>'+
    '<label>Received into<select id="i-rec" name="received"><option>Cash</option><option>Bank</option></select></label>'+
    '<label class="wide">Description<input id="i-desc" name="desc" type="text" required placeholder="e.g. Fun day food stalls, hall hire"></label>'+
    '<div class="wide"><button class="btn" type="submit">Add income</button></div></form><p class="muted small" style="margin-top:8px">Cash income must be banked. Income paid straight into the bank goes to the bank balance.</p></div></section>'+
    '<section class="blk adm"><h2>Buy an asset</h2><div class="card"><form class="f" data-form="assetbuy">'+
    '<label class="wide">Asset<input id="a-name" name="name" type="text" required placeholder="e.g. Public address system"></label>'+
    '<label>Type<select id="a-cat" name="category">'+ACATS.map(function(x){return '<option>'+x+'</option>'}).join('')+'</select></label>'+
    '<label>Date bought<input id="a-date" name="buyDate" type="date" value="'+c.asAt+'" required></label>'+
    '<label>Cost (KES)<input id="a-cost" name="cost" type="number" inputmode="decimal" min="1" step="any" required></label>'+
    '<label>Paid from<select id="a-from" name="paidFrom"><option>Bank</option><option>Cash</option></select></label>'+
    '<div class="wide"><button class="btn" type="submit">Add asset</button></div></form></div></section></div>';
  h+='<div class="grid two"><section class="blk"><h2>Income by type</h2><div class="card bars">'+(cl.length?cl.map(function(k){return '<div class="hb"><span>'+esc(k)+'</span><span class="track"><i style="width:'+Math.max(2,100*cats[k]/mx)+'%"></i></span><b class="num">'+fmt(cats[k])+'</b></div>'}).join(''):'<p class="muted">No other income recorded yet.</p>')+'</div></section><div></div></div>';
  h+='<section class="blk"><h2>Other income register</h2>'+(incs.length?'<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Received into</th><th class="r">Amount</th><th></th></tr></thead><tbody>'+incs.map(function(i){return '<tr><td>'+dlabel(i.date)+'</td><td>'+esc(i.category)+'</td><td class="wrapok">'+esc(i.desc)+'</td><td>'+esc(i.received||'Cash')+'</td><td class="r">'+fmt(i.amount)+'</td><td>'+(i.assetId?'<button type="button" class="btn ghost sm" data-act="asset" data-id="'+i.assetId+'">Open</button>':'<button type="button" class="btn ghost sm" data-act="editrec" data-k="inc" data-id="'+i.id+'">Edit</button> <button type="button" class="btn danger sm" data-act="delinc" data-id="'+i.id+'">'+(confirmKey==='inc'+i.id?'Confirm':'Delete')+'</button>')+'</td></tr>'}).join('')+'</tbody><tfoot><tr><td colspan="4">Total</td><td class="r">'+fmt(sum(incs,function(i){return i.amount}))+'</td><td></td></tr></tfoot></table></div>':'<div class="empty">No other income recorded yet as at '+dlabel(c.asAt)+'.</div>')+'</section>';
  h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">Asset register</h2><span class="muted small">Tap Open to record a sale or edit an asset.</span></div>'+(assets.length?'<div class="scroll"><table class="tbl"><thead><tr><th>Asset</th><th>Bought</th><th class="r">Cost</th><th>Paid from</th><th>Status</th><th class="r">Sold for</th><th class="r">Gain or loss</th><th></th></tr></thead><tbody>'+assets.map(function(a){var sold=a.saleDate&&a.saleDate<=c.asAt;return '<tr><td><b>'+esc(a.name)+'</b><br><span class="muted small">'+esc(a.category)+'</span></td><td>'+dlabel(a.buyDate)+'</td><td class="r">'+fmt(a.cost)+'</td><td>'+esc(a.paidFrom)+'</td><td>'+(sold?'<span class="chip">Sold '+dshort(a.saleDate)+'</span>':'<span class="chip good">Held</span>')+'</td><td class="r">'+(sold?fmt(a.salePrice):'')+'</td><td class="r">'+(sold?'<b style="color:'+(a.salePrice>=a.cost?'var(--good)':'var(--bad)')+'">'+(a.salePrice>=a.cost?'+':'−')+fmt(Math.abs(a.salePrice-a.cost))+'</b>':'')+'</td><td><button type="button" class="btn ghost sm" data-act="asset" data-id="'+a.id+'">Open</button></td></tr>'}).join('')+'</tbody><tfoot><tr><td>Held at cost</td><td></td><td class="r">'+fmt(B.heldCost)+'</td><td colspan="5"></td></tr></tfoot></table></div>':'<div class="empty">No assets yet. Add the first one above.</div>')+'</section>';
  return h;
}
function stmt(title,rows,note){
  return '<div class="card"><h3 style="margin-bottom:6px">'+title+'</h3><div class="scroll" style="border:0"><table class="tbl"><tbody>'+rows.map(function(r){return '<tr class="'+(r[2]||'')+'"><td class="wrapok">'+r[0]+'</td><td class="r">'+r[1]+'</td></tr>'}).join('')+'</tbody></table></div>'+(note?'<p class="muted small" style="margin-top:6px">'+note+'</p>':'')+'</div>';
}
function bankRows(B){
  return {
    cash:[['Cash brought forward',fmt(B.obCash)],['M-Pesa brought forward',fmt(B.obMpesa)],['Contributions, including joining payments',fmt(B.contrib)],['Fines paid',fmt(B.fines)],['Other income received in cash',fmt(B.otherCash)],['Asset sales received in cash',fmt(B.saleCash)],['Total cash received',fmt(B.collections),'tot'],
      ['Less: expenses paid in cash','−'+fmt(B.opCash)],['Less: assets bought with cash','−'+fmt(B.buyCash)],['Cash that should be banked',fmt(B.shouldBank),'tot'],
      ['Less: deposits made to the bank (total banked)','−'+fmt(B.banked)],['Add: cash withdrawn from the bank','+'+fmt(B.withdrawn)],['Cash still in hand, not yet banked',fmt(B.cashInHand),'tot']],
    bank:[['Bank balance brought forward',fmt(B.obBank)],['Cash deposited (total banked)',fmt(B.banked)],['Less: cash withdrawn from the bank','−'+fmt(B.withdrawn)],['Income paid straight into the bank',fmt(B.otherBank+B.saleBank)],['Less: expenses paid from the bank','−'+fmt(B.opBank)],['Less: assets bought from the bank','−'+fmt(B.buyBank)],['Bank balance',fmt(B.bankBal),'tot']]
  };
}

function bankMoves(B,asAt){
  var out=[],OP=S.settings.opening||{};
  if(Math.abs(B.obBank)>0.004)out.push({k:'open',date:OP.date||'0000-00-00',label:'Balance brought forward',amt:B.obBank});
  S.bankings.forEach(function(b){if(b.date<=asAt)out.push({k:'bk'+b.id,date:b.date,label:'Deposit'+(b.bank?' to '+b.bank:'')+(b.ref?' ('+b.ref+')':''),amt:b.amount})});
  (S.withdrawals||[]).forEach(function(w){if(w.date<=asAt)out.push({k:'wd'+w.id,date:w.date,label:'Withdrawal'+(w.note?': '+w.note:'')+(w.ref?' ('+w.ref+')':''),amt:-w.amount})});
  S.expenses.forEach(function(e){if(e.from==='Bank'&&e.date<=asAt)out.push({k:'ex'+e.id,date:e.date,label:'Expense: '+e.desc,amt:-e.amount})});
  S.assets.forEach(function(a){if(a.paidFrom==='Bank'&&a.buyDate<=asAt)out.push({k:'as'+a.id,date:a.buyDate,label:'Bought '+a.name,amt:-a.cost})});
  incomeList().forEach(function(i){if(i.date<=asAt&&i.received==='Bank')out.push({k:'in'+i.id,date:i.date,label:'Income: '+i.desc,amt:i.amount})});
  return out.sort(function(a,b){return a.date===b.date?(a.k<b.k?-1:1):(a.date<b.date?-1:1)});
}
function reconCalc(c){
  var B=c.bank,R=S.recon||{},cl=R.cleared||{},mv=bankMoves(B,c.asAt);
  var has=R.stmtBal!==undefined&&R.stmtBal!==''&&R.stmtBal!==null;
  var sb=has?+R.stmtBal:0,ud=0,up=0,cd=0;
  mv.forEach(function(x){if(cl[x.k])cd+=x.amt;else if(x.amt>0)ud+=x.amt;else up+=-x.amt});
  var adj=r2(sb+ud-up),diff=r2(adj-B.bankBal);
  return{mv:mv,cl:cl,has:has,stmtBal:sb,stmtDate:R.stmtDate||'',unDep:r2(ud),unPay:r2(up),clearedNet:r2(cd),adj:adj,diff:diff,book:B.bankBal};
}
function cashCountRows(){return (S.cashCounts||[]).slice().sort(function(a,b){return a.date<b.date?1:-1}).map(function(x){var sys=calc(x.date).bank.cashInHand;return{x:x,sys:sys,diff:r2(x.counted-sys)}})}
function vBankExtra(c){
  var B=c.bank,asAt=c.asAt,wds=(S.withdrawals||[]).filter(function(w){return w.date<=asAt}).sort(function(a,b){return a.date<b.date?1:-1});
  var h='<section class="blk"><h2>6. Withdrawals from the bank</h2><div class="grid two"><div class="adm card"><form class="f" data-form="withdraw"><p class="muted small wide" style="margin:0">Cash drawn from the bank account. It reduces the bank balance and adds the same amount to cash in hand, so total funds do not change. Money paid out of the bank for an expense is recorded as an expense paid from the Bank.</p>'+
   '<label>Date<input id="w-date" name="date" type="date" value="'+asAt+'" required></label>'+
   '<label>Amount (KES)<input id="w-amt" name="amount" type="number" inputmode="decimal" min="1" step="any" required></label>'+
   '<label>Reference<input id="w-ref" name="ref" type="text" placeholder="Cheque or slip number"></label>'+
   '<label>Purpose<input id="w-note" name="note" type="text" placeholder="e.g. Cash for meeting expenses"></label>'+
   '<div class="wide"><button class="btn" type="submit">Record withdrawal</button></div></form></div>'+
   '<div>'+(wds.length?'<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Purpose</th><th>Ref</th><th class="r">Amount</th><th></th></tr></thead><tbody>'+wds.map(function(w){return '<tr><td>'+dlabel(w.date)+'</td><td>'+esc(w.note||'')+'</td><td>'+esc(w.ref||'')+'</td><td class="r">'+fmt(w.amount)+'</td><td><button type="button" class="btn danger sm adm" data-act="delwd" data-id="'+w.id+'">'+(confirmKey==='wd'+w.id?'Confirm':'Delete')+'</button></td></tr>'}).join('')+'</tbody><tfoot><tr><td colspan="3">Total withdrawn</td><td class="r">'+fmt(B.withdrawn)+'</td><td></td></tr></tfoot></table></div>':'<div class="empty">No withdrawals yet.</div>')+'</div></div></section>';
  var K=reconCalc(c),ok=K.has&&Math.abs(K.diff)<0.5;
  h+='<section class="blk"><h2>7. Reconcile with the bank statement</h2><p class="muted small" style="margin:0 0 8px">Tick each line that appears on the bank statement. Enter the statement closing balance. When the difference is zero, the bank account in this ledger agrees with the bank.</p>'+
   '<div class="grid tiles">'+tile('Ledger bank balance',kes(K.book),'As at '+dlabel(asAt))+tile('Statement balance',K.has?kes(K.stmtBal):'Not entered',K.stmtDate?dlabel(K.stmtDate):'')+tile('Not yet on statement',kes(K.unDep-K.unPay),'Deposits '+kes(K.unDep)+' · payments '+kes(K.unPay))+tile('Difference',K.has?kes(K.diff):'-',K.has?(ok?'Reconciled':'Needs checking'):'Enter the statement balance',K.has?(ok?'good':'bad'):'')+'</div>'+
   '<div class="adm card" style="margin-top:10px"><form class="f" data-form="reconset"><label>Statement date<input id="r-date" name="date" type="date" value="'+esc(K.stmtDate||asAt)+'"></label><label>Statement closing balance (KES)<input id="r-bal" name="bal" type="number" inputmode="decimal" step="any" value="'+(K.has?K.stmtBal:'')+'"></label><div class="wide row"><button class="btn" type="submit">Save statement balance</button><button type="button" class="btn ghost" data-act="reconall">Tick all up to statement date</button><button type="button" class="btn ghost" data-act="reconclear">Untick all</button></div></form></div>'+
   (K.mv.length?'<div class="scroll" style="margin-top:10px"><table class="tbl"><thead><tr><th>On statement</th><th>Date</th><th>Details</th><th class="r">Money in</th><th class="r">Money out</th></tr></thead><tbody>'+K.mv.map(function(x){var on=!!K.cl[x.k];return '<tr'+(on?' style="color:var(--muted)"':'')+'><td><button type="button" role="checkbox" aria-checked="'+on+'" data-act="reconk" data-k="'+esc(x.k)+'" aria-label="On statement: '+esc(x.label)+'" style="width:32px;height:32px;border-radius:6px;border:2px solid '+(on?'var(--good)':'var(--muted)')+';background:'+(on?'var(--good-bg)':'var(--surface)')+';color:var(--good);font-size:18px;font-weight:800;cursor:pointer">'+(on?'✓':'')+'</button></td><td>'+(x.date==='0000-00-00'?'':dlabel(x.date))+'</td><td class="wrapok">'+esc(x.label)+'</td><td class="r">'+(x.amt>0?fmt(x.amt):'')+'</td><td class="r">'+(x.amt<0?fmt(-x.amt):'')+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty">No bank movements yet.</div>')+
   stmt('Reconciliation as at '+dlabel(asAt),[['Bank statement closing balance',K.has?fmt(K.stmtBal):'-'],['Add: deposits not yet on the statement',fmt(K.unDep)],['Less: payments not yet on the statement','−'+fmt(K.unPay)],['Adjusted statement balance',K.has?fmt(K.adj):'-','tot'],['Bank balance in this ledger',fmt(K.book)],['Difference',K.has?fmt(K.diff):'-','tot']],ok?'Reconciled: the ledger agrees with the bank statement.':'A difference means a bank line is missing, wrong or not ticked. Check the unticked lines above.')+'</section>';
  var cc=cashCountRows();
  h+='<section class="blk"><h2>8. Cash count: reconcile the cash in hand</h2><p class="muted small" style="margin:0 0 8px">Count the physical cash and enter it. The ledger shows what the cash should be on that date, and the difference.</p><div class="grid two"><div class="adm card"><form class="f" data-form="cashcount"><label>Date<input id="cc-date" name="date" type="date" value="'+asAt+'" required></label><label>Cash counted (KES)<input id="cc-amt" name="counted" type="number" inputmode="decimal" min="0" step="any" required></label><label class="wide">Note<input id="cc-note" name="note" type="text" placeholder="Counted by"></label><div class="wide"><button class="btn" type="submit">Record cash count</button> <span class="muted small">Cash in hand now: '+kes(B.cashInHand)+'</span></div></form></div><div>'+
   (cc.length?'<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th class="r">Ledger</th><th class="r">Counted</th><th class="r">Difference</th><th></th></tr></thead><tbody>'+cc.map(function(r){return '<tr><td>'+dlabel(r.x.date)+(r.x.note?'<br><span class="muted small">'+esc(r.x.note)+'</span>':'')+'</td><td class="r">'+fmt(r.sys)+'</td><td class="r">'+fmt(r.x.counted)+'</td><td class="r">'+(Math.abs(r.diff)<0.5?'<span class="chip good">Agrees</span>':'<span class="chip '+(r.diff<0?'bad':'warn')+'">'+(r.diff<0?'Short ':'Over ')+fmt(Math.abs(r.diff))+'</span>')+'</td><td><button type="button" class="btn danger sm adm" data-act="delcc" data-id="'+r.x.id+'">'+(confirmKey==='cc'+r.x.id?'Confirm':'Delete')+'</button></td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty">No cash counts yet.</div>')+'</div></div></section>';
  return h;
}
function bankRecReport(c){
  var B=c.bank,K=reconCalc(c),sec=[];
  sec.push({h:'Bank reconciliation',head:['Item','KES'],rows:[['Bank statement closing balance'+(K.stmtDate?' ('+dlabel(K.stmtDate)+')':''),K.has?fmt(K.stmtBal):'Not entered'],['Add: deposits not yet on the statement',fmt(K.unDep)],['Less: payments not yet on the statement',fmt(-K.unPay)],['Adjusted statement balance',K.has?fmt(K.adj):'-'],['Bank balance in the ledger',fmt(K.book)]],foot:['Difference',K.has?fmt(K.diff):'-']});
  sec.push({h:'Bank movements',head:['Date','Details','Money in','Money out','On statement'],rows:K.mv.map(function(x){return[x.date==='0000-00-00'?'':dlabel(x.date),x.label,x.amt>0?fmt(x.amt):'',x.amt<0?fmt(-x.amt):'',K.cl[x.k]?'Yes':'No']}),foot:['Total','',fmt(sum(K.mv.filter(function(x){return x.amt>0}),function(x){return x.amt})),fmt(sum(K.mv.filter(function(x){return x.amt<0}),function(x){return -x.amt})),'']});
  sec.push({h:'Cash and bank summary',head:['Item','KES'],rows:[['Cash in hand',fmt(B.cashInHand)],['Bank balance',fmt(B.bankBal)],['Total funds',fmt(B.totalFunds)],['Total banked (deposits)',fmt(B.banked)],['Total withdrawn from the bank',fmt(B.withdrawn)],['Expenses paid in cash',fmt(B.opCash)],['Expenses paid from the bank',fmt(B.opBank)]]});
  var cc=cashCountRows();
  sec.push({h:'Cash counts',head:['Date','Ledger cash','Counted','Difference','Note'],rows:cc.map(function(r){return[dlabel(r.x.date),fmt(r.sys),fmt(r.x.counted),fmt(r.diff),r.x.note||'']})});
  return{title:'Bank and cash reconciliation',sections:sec};
}
function vBanking(c){
  var B=c.bank,MS=c.MS,T=c.T,R=bankRows(B);
  var bks=S.bankings.filter(function(b){return b.date<=c.asAt}).sort(function(a,b){return a.date<b.date?1:-1});
  var ok=Math.abs(B.totalFunds-B.netSurplus-B.obTotal)<=0.5;
  var h='<section class="blk"><div class="grid tiles">'+tile('Cash in hand',kes(B.cashInHand),B.cashInHand>0.5?'Collected but not yet banked':'Fully banked',B.cashInHand>0.5?'warn':'')+tile('Bank balance',kes(B.bankBal),'What the bank account should hold',B.bankBal<0?'bad':'')+tile('Total funds',kes(B.totalFunds),'Cash in hand plus bank balance','good')+tile('Total banked',kes(B.banked),bks.length+' deposit'+(bks.length===1?'':'s')+' recorded')+'</div></section>';
  h+='<div class="grid two"><section class="blk"><h2>1. How the cash to bank is worked out</h2>'+stmt('Cash book as at '+dlabel(c.asAt),R.cash,'Contributions and fines are treated as received in cash. Other income and asset sales are counted as cash or bank according to where you recorded them.')+'</section>'+
    '<section class="blk"><h2>2. The bank account</h2>'+stmt('Bank account as at '+dlabel(c.asAt),R.bank,'Total banked is the sum of the deposits listed below.')+'<div class="adm"><h2 style="margin-top:18px">Record a deposit</h2><div class="card"><form class="f" data-form="bank">'+
    '<label>Date<input id="b-date" name="date" type="date" value="'+c.asAt+'" required></label>'+
    '<label>Amount (KES)<input id="b-amt" name="amount" type="number" inputmode="decimal" min="1" step="any" required value="'+(B.cashInHand>0?r2(B.cashInHand):'')+'"></label>'+
    '<label>Bank or account<input id="b-bank" name="bank" type="text" value="Group account"></label>'+
    '<label>Reference<input id="b-ref" name="ref" type="text" placeholder="Slip or M-Pesa code"></label>'+
    '<div class="wide"><button class="btn" type="submit">Record banking</button></div></form><p class="muted small" style="margin-top:8px">The amount is pre-filled with the cash still in hand.</p></div></div></section></div>';
  var OPN=S.settings.opening||{};
  h+='<section class="blk adm"><h2>Balances brought forward</h2><div class="card"><form class="f" data-form="opening"><p class="muted small wide" style="margin:0">Use this when moving from the old books. Enter the balances as at the start date. Bank goes straight to the bank balance. Cash and M-Pesa join the cash to be banked, so recording a deposit moves them into the bank.</p>'+
    '<label>As at date<input id="o-date" name="date" type="date" value="'+esc(OPN.date||'')+'"></label>'+
    '<label>Bank balance b/f (KES)<input id="o-bank" name="bank" type="number" inputmode="decimal" min="0" step="any" value="'+(OPN.bank||0)+'"></label>'+
    '<label>Cash balance b/f (KES)<input id="o-cash" name="cash" type="number" inputmode="decimal" min="0" step="any" value="'+(OPN.cash||0)+'"></label>'+
    '<label>M-Pesa balance b/f (KES)<input id="o-mpesa" name="mpesa" type="number" inputmode="decimal" min="0" step="any" value="'+(OPN.mpesa||0)+'"></label>'+
    '<label class="wide">Note<input id="o-note" name="note" type="text" value="'+esc(OPN.note||'')+'" placeholder="e.g. Closing balances from the old ledger"></label>'+
    '<div class="wide"><button class="btn" type="submit">Save balances brought forward</button> <span class="muted small">Total b/f: '+kes(B.obTotal)+'</span></div></form></div></section>';
  h+='<section class="blk"><h2>3. All income and spending</h2><div class="grid two">'+stmt('Income and spending',[['Contributions, including joining payments',fmt(B.contrib)],['Fines paid',fmt(B.fines)],['Other income (activities, services, goods)',fmt(B.otherOnly)],['Asset sales',fmt(B.salesAll)],['Total income',fmt(B.totalIncome),'tot'],['Less: expenses','−'+fmt(B.opExp)],['Less: assets bought','−'+fmt(B.assetBuys)],['Income less spending',fmt(B.netSurplus),'tot']])+
    stmt('Check and amounts still to come',[['Cash in hand',fmt(B.cashInHand)],['Bank balance',fmt(B.bankBal)],['Total funds',fmt(B.totalFunds),'tot'],['Income less spending',fmt(B.netSurplus)],['Add: balances brought forward (cash, M-Pesa, bank)',fmt(B.obTotal)],[ok?'The two agree':'Difference. Check the records',ok?'✓':fmt(B.totalFunds-B.netSurplus-B.obTotal),'tot'],['Contributions still owed by members (not received)',fmt(T.arrears),'sub'],['Fines still owed (not received)',fmt(T.finesOutstanding),'sub'],['Assets held, at cost',fmt(B.heldCost),'sub']],'The two figures agree when every payment, expense, deposit and sale is recorded once.')+'</div></section>';
  var run=0,ft={con:0,fin:0,oc:0,co:0,net:0,bk:0,wd:0};
  h+='<section class="blk"><h2>4. Month by month</h2><div class="scroll"><table class="tbl"><thead><tr><th>Month</th><th class="r">Contributions</th><th class="r">Fines</th><th class="r">Other cash income</th><th class="r">Cash paid out</th><th class="r">Net cash to bank</th><th class="r">Banked</th><th class="r">Withdrawn</th><th class="r">Cash in hand at month end</th></tr></thead><tbody>'+
  MS.map(function(M){var b=B.months[M.key],net=b.collected-b.cashExp;run+=net-b.banked+b.wd;ft.wd+=b.wd;var fut=M.key>c.asAt.slice(0,7);ft.con+=b.con;ft.fin+=b.fin;ft.oc+=b.oc;ft.co+=b.cashExp;ft.net+=net;ft.bk+=b.banked;return '<tr'+(fut?' style="color:var(--muted)"':'')+'><td>'+M.label+'</td><td class="r">'+fmt(b.con)+'</td><td class="r">'+fmt(b.fin)+'</td><td class="r">'+fmt(b.oc)+'</td><td class="r">'+fmt(b.cashExp)+'</td><td class="r">'+fmt(net)+'</td><td class="r">'+fmt(b.banked)+'</td><td class="r">'+fmt(b.wd)+'</td><td class="r">'+(run>0.5?'<b style="color:var(--warn)">'+fmt(run)+'</b>':fmt(run))+'</td></tr>'}).join('')+
  '</tbody><tfoot><tr><td>Total</td><td class="r">'+fmt(ft.con)+'</td><td class="r">'+fmt(ft.fin)+'</td><td class="r">'+fmt(ft.oc)+'</td><td class="r">'+fmt(ft.co)+'</td><td class="r">'+fmt(ft.net)+'</td><td class="r">'+fmt(ft.bk)+'</td><td class="r">'+fmt(ft.wd)+'</td><td class="r">'+fmt(B.cashInHand)+'</td></tr></tfoot></table></div><p class="muted small" style="margin-top:6px">Net cash to bank = contributions + fines + other cash income − cash paid out. Cash in hand carries forward each month until it is banked.</p></section>';
  h+='<section class="blk"><h2>5. Deposits (total banked)</h2>'+(bks.length?'<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Bank</th><th>Ref</th><th class="r">Amount</th><th></th></tr></thead><tbody>'+bks.map(function(b){return '<tr><td>'+dlabel(b.date)+'</td><td>'+esc(b.bank)+'</td><td>'+esc(b.ref)+'</td><td class="r">'+fmt(b.amount)+'</td><td><button type="button" class="btn ghost sm" data-act="editrec" data-k="bk" data-id="'+b.id+'">Edit</button> <button type="button" class="btn danger sm" data-act="delbank" data-id="'+b.id+'">'+(confirmKey==='bk'+b.id?'Confirm':'Delete')+'</button></td></tr>'}).join('')+'</tbody><tfoot><tr><td colspan="3">Total banked</td><td class="r">'+fmt(B.banked)+'</td><td></td></tr></tfoot></table></div>':'<div class="empty">No deposits yet.</div>')+'</section>';
  h+=vBankExtra(c);
  return h;
}
/* ---------- reports ---------- */
var repType='summary',repMem='',repMonth='';
var REPORTS=[['bankrec','Bank and cash reconciliation'],['full','Complete dashboard summary'],['summary','Summary report'],['monthly','Monthly report'],['yearly','Yearly report and summary'],['members','All members: contributions and balances'],['statement','Member statement'],['allstatements','All member statements'],['membership','Members: current, new and exited'],['defaulters','Defaulters and late payments'],['fines','Fines report'],['expenses','Expenses report'],['income','Income and assets report'],['banking','Banking report'],['memberregister','Member register (all members with contacts)'],['prepaid','Prepayments summary and schedule'],['history','Transaction history (as filtered in History)'],['register','Attendance register (selected meeting)'],['attendance','Attendance summary for the year'],['is_month','Income statement (monthly)'],['is_year','Income statement (yearly)'],['balance','Balance sheet']];
var STMTS=[['is_month','Income statement (monthly)'],['is_year','Income statement (yearly)'],['balance','Balance sheet']];
function stmtSections(r,c,pre){
  var MS=c.MS;
  return [
    {h:pre+'Position',head:['Item','KES'],rows:[['Member number',r.m.no||'–'],['Contributed',fmt(r.contributed)],['Due to date',fmt(r.dueToDate)],['Contributions owed',fmt(r.arrears)],['Fines charged',fmt(r.finesCharged)],['Fines paid',fmt(r.finesPaid)],['Fines owed',fmt(r.finesOutstanding)],['Total owed',fmt(r.owed)]]},
    {h:pre+'Month by month',head:['Month','Due','Paid','Status','Late fine'],rows:MS.filter(function(M){return r.cells[M.key].status!=='na'}).map(function(M){var x=r.cells[M.key];return[M.label,fmt(x.due),fmt(x.paid),STAT_LABEL[x.status],x.fine?fmt(x.fine):'']})},
    {h:pre+'Fines',head:['Reason','Date','KES'],rows:r.fines.map(function(f){return[f.reason+(f.waived?' (waived)':''),dlabel(f.date),fmt(f.amount)]})},
    {h:pre+'Payments',head:['Date','For','KES'],rows:S.payments.filter(function(p){return p.memberId===r.m.id&&p.date<=c.asAt}).sort(function(a,b){return a.date<b.date?-1:1}).map(function(p){return[dlabel(p.date),payLabel(p),fmt(p.amount)]})}
  ];
}
function monthFlow(key,asAt){
  var inM=function(d){return d.slice(0,7)===key&&d<=asAt};
  var con=sum(S.payments.filter(function(p){return p.kind!=='fine'&&inM(p.date)}),function(p){return p.amount});
  var fin=sum(S.payments.filter(function(p){return p.kind==='fine'&&!p.offset&&inM(p.date)}),function(p){return p.amount});
  var oth=sum(incomeList().filter(function(i){return inM(i.date)}),function(i){return i.amount});
  var exp=sum(S.expenses.filter(function(e){return inM(e.date)}),function(e){return e.amount});
  var ast=sum(S.assets.filter(function(a){return inM(a.buyDate)}),function(a){return a.cost});
  var bk=sum(S.bankings.filter(function(b){return inM(b.date)}),function(b){return b.amount});
  return{con:con,fin:fin,oth:oth,inc:con+fin+oth,exp:exp,ast:ast,out:exp+ast,net:con+fin+oth-exp-ast,bk:bk};
}
function periodFlow(from,to){
  var inR=function(d){return d>=from&&d<=to};
  var con=sum(S.payments.filter(function(p){return p.kind==='contribution'&&inR(p.date)}),function(p){return p.amount});
  var jn=sum(S.payments.filter(function(p){return p.kind==='joining'&&inR(p.date)}),function(p){return p.amount});
  var fin=sum(S.payments.filter(function(p){return p.kind==='fine'&&!p.offset&&inR(p.date)}),function(p){return p.amount});
  var oc={};S.income.filter(function(i){return inR(i.date)}).forEach(function(i){oc[i.category]=(oc[i.category]||0)+i.amount});
  var other=sum(Object.keys(oc),function(k){return oc[k]});
  var gain=sum(S.assets.filter(function(a){return a.saleDate&&inR(a.saleDate)}),function(a){return a.salePrice-a.cost});
  var ec={},refunds=0;S.expenses.filter(function(e){return inR(e.date)}).forEach(function(e){if(e.category==='Refund to member')refunds+=e.amount;else ec[e.category]=(ec[e.category]||0)+e.amount});
  var exp=sum(Object.keys(ec),function(k){return ec[k]});
  return{con:con,join:jn,fin:fin,oc:oc,other:other,gain:gain,ec:ec,exp:exp,refunds:refunds,income:con+jn+fin+other+gain};
}
function isSections(flows,heads){
  var ok={},ek={};flows.forEach(function(f){Object.keys(f.oc).forEach(function(k){ok[k]=1});Object.keys(f.ec).forEach(function(k){ek[k]=1})});
  var okeys=Object.keys(ok).sort(),ekeys=Object.keys(ek).sort();
  var row=function(label,fn){return[label].concat(flows.map(function(f){return fmt(fn(f))}))};
  var inc=[row('Monthly contributions',function(f){return f.con}),row('Joining contributions',function(f){return f.join}),row('Fines',function(f){return f.fin})].concat(okeys.map(function(k){return row(k,function(f){return f.oc[k]||0})})).concat([row('Gain or loss on sale of assets',function(f){return f.gain})]);
  var exp=ekeys.length?ekeys.map(function(k){return row(k,function(f){return f.ec[k]||0})}):[row('No expenditure recorded',function(){return 0})];
  var hd=['Item'].concat(heads);
  return[
    {h:'Income',head:hd,rows:inc,foot:['Total income'].concat(flows.map(function(f){return fmt(f.income)}))},
    {h:'Expenditure',head:hd,rows:exp,foot:['Total expenditure'].concat(flows.map(function(f){return fmt(f.exp)}))},
    {h:'Result',head:hd,rows:[row('Surplus or deficit before refunds',function(f){return f.income-f.exp}),row('Less: refunds paid to exiting members',function(f){return f.refunds})],foot:['Net surplus or deficit'].concat(flows.map(function(f){return fmt(f.income-f.exp-f.refunds)}))}
  ];
}
var SEPP=[['full',''],['yearly','Yearly']];
function sepList(c){
  var seen={},out=[];
  SEPP.forEach(function(p){var R;try{R=buildReport(p[0],c,'')}catch(e){return}
    (R.sections||[]).forEach(function(sc){var lab=(p[1]?p[1]+': ':'')+sc.h;if(seen[lab])return;seen[lab]=1;out.push(['one:'+p[0]+'|'+sc.h,lab])})});
  return out;
}
function buildReport(type,c,mid){
  if(type==='bankrec')return bankRecReport(c);
  if(String(type).indexOf('one:')===0){var q=String(type).slice(4),ix=q.indexOf('|'),par=q.slice(0,ix),ti=q.slice(ix+1),pp=SEPP.filter(function(x){return x[0]===par})[0];
    var R0=buildReport(par,c,mid),sc=(R0.sections||[]).filter(function(x){return x.h===ti})[0];
    var R1=Object.assign({},R0);R1.title=(pp&&pp[1]?pp[1]+': ':'')+ti;R1.sections=sc?[sc]:[];return R1}
  if(type==='memberregister')return buildMemberRegister(c);
  if(type==='history')return buildHistory();
  if(type==='prepaid')return buildPrepaid(c);
  if(type==='register'||type==='attendance')return buildAttendance(type,c);
  if(type==='is_month'||type==='is_year'||type==='balance')return buildStatement(type,c);
  if(type==='full'){
    var parts=[buildReport0('summary',c,mid),buildReport0('membership',c,mid),buildReport0('yearly',c,mid),buildReport0('defaulters',c,mid),buildReport0('fines',c,mid),buildReport0('banking',c,mid),buildStatement('balance',c)],all=[];
    parts.forEach(function(R,i){R.sections.forEach(function(s,j){if(i===2&&(j===0||s.h==='Membership'))return;if(i===5&&j===2)return;var nh=s.h;if(i===2&&nh==='Month by month')nh='Income and spending by month';if(i===5&&nh==='Month by month')nh='Cash and banking by month';if(i===0&&nh==='Members')nh='Member balances';all.push(Object.assign({},s,{h:nh}))})});
    return{title:'Complete dashboard summary',sections:all};
  }
  if(type==='members'){var RM=buildReport0('members',c,mid),RY=buildReport0('yearly',c,mid);RM.sections.splice(1,0,RY.sections[2]);return RM}
  return buildReport0(type,c,mid);
}
function buildStatement(type,c){
  var Y=S.settings.year,B=c.bank,T=c.T,MS=c.MS,sec=[],title;
  if(type==='is_month'){
    var mk=repMonth&&repMonth.slice(0,4)===String(Y)?repMonth:c.asAt.slice(0,7);
    if(mk.slice(0,4)!==String(Y))mk=Y+'-01';
    var to=function(d){return d>c.asAt?c.asAt:d};
    var fm=periodFlow(mk+'-01',to(mk+'-31')),fy=periodFlow(Y+'-01-01',to(mk+'-31'));
    title='Income statement: '+MONL[+mk.slice(5)-1]+' '+Y;
    sec=isSections([fm,fy],[MONL[+mk.slice(5)-1]+' '+Y,'Year to date']);
  }else if(type==='is_year'){
    title='Income statement: year '+Y;
    var ms=MS.filter(function(M){return M.key<=c.asAt.slice(0,7)}),fl=ms.map(function(M){return periodFlow(M.key+'-01',M.key+'-31'>c.asAt?c.asAt:M.key+'-31')});
    fl.push(periodFlow(Y+'-01-01',c.asAt));
    sec=isSections(fl,ms.map(function(M){return M.label}).concat(['Year']));
    sec.push({h:'Not counted as income (cash basis)',head:['Item','KES'],rows:[['Contributions still owed by members',fmt(T.arrears)],['Fines still owed by members',fmt(T.finesOutstanding)]]});
  }else{
    title='Balance sheet as at '+dlabel(c.asAt);
    var all=periodFlow('0000-01-01',c.asAt),held=S.assets.filter(function(a){return a.buyDate<=c.asAt&&!(a.saleDate&&a.saleDate<=c.asAt)});
    var totalAssets=r2(B.cashInHand+B.bankBal+B.heldCost),funds=r2(all.income-all.exp-all.refunds+B.obTotal),diff=r2(totalAssets-funds);
    sec.push({h:'Assets',head:['Item','KES'],rows:[['Cash in hand',fmt(B.cashInHand)],['Bank balance',fmt(B.bankBal)]].concat(held.map(function(a){return['Asset held: '+a.name+' (at cost)',fmt(a.cost)]})),foot:['Total assets',fmt(totalAssets)]});
    sec.push({h:'Liabilities',head:['Item','KES'],rows:[['Amounts owed by the group (none recorded)','0']],foot:['Total liabilities','0']});
    sec.push({h:'Members\' funds',head:['Item','KES'],rows:[['Contributions received, including joining payments',fmt(all.con+all.join)],['Fines received',fmt(all.fin)],['Other income received',fmt(all.other)],['Gain or loss on sale of assets',fmt(all.gain)],['Less: expenditure',fmt(-all.exp)],['Less: refunds paid to exiting members',fmt(-all.refunds)],['Balances brought forward (cash, M-Pesa, bank)',fmt(B.obTotal)]],foot:['Total members\' funds',fmt(funds)]});
    sec.push({h:'Check',head:['Item','KES'],rows:[['Total assets',fmt(totalAssets)],['Liabilities plus members\' funds',fmt(funds)],[Math.abs(diff)<=0.5?'The balance sheet balances':'Difference. Check the records',Math.abs(diff)<=0.5?'OK':fmt(diff)]]});
    sec.push({h:'Not included (cash basis)',head:['Item','KES'],rows:[['Contributions still owed by members',fmt(T.arrears)],['Fines still owed by members',fmt(T.finesOutstanding)]]});
  }
  return{title:title,sections:sec};
}
function buildReport0(type,c,mid){
  var B=c.bank,T=c.T,MS=c.MS,sec=[],title=(REPORTS.filter(function(x){return x[0]===type})[0]||['',''])[1];
  var memberRows=function(){return{h:'Members',head:['Member','Contributed','Due to date','Contributions owed','Fines charged','Fines paid','Fines owed','Total owed'],
    rows:c.rows.map(function(r){return[mlab(r.m),fmt(r.contributed),fmt(r.dueToDate),fmt(r.arrears),fmt(r.finesCharged),fmt(r.finesPaid),fmt(r.finesOutstanding),fmt(r.owed)]}),
    foot:['All members',fmt(T.contributed),fmt(T.dueToDate),fmt(T.arrears),fmt(T.finesCharged),fmt(T.finesPaid),fmt(T.finesOutstanding),fmt(T.owed)]}};
  if(type==='summary'){
    sec.push({h:'Money position',head:['Item','KES'],rows:[['Contributions received',fmt(B.contrib)],['Fines received',fmt(B.fines)],['Other income and asset sales',fmt(B.other)],['Total income',fmt(B.totalIncome)],['Expenses',fmt(B.opExp)],['Asset purchases',fmt(B.assetBuys)],['Total spending',fmt(B.expenses)],['Net surplus',fmt(B.netSurplus)]]});
    sec.push({h:'Cash and bank',head:['Item','KES'],rows:[['Brought forward: cash',fmt(B.obCash)],['Brought forward: M-Pesa',fmt(B.obMpesa)],['Brought forward: bank',fmt(B.obBank)],['Cash that should be banked',fmt(B.shouldBank)],['Total banked',fmt(B.banked)],['Cash in hand',fmt(B.cashInHand)],['Bank balance',fmt(B.bankBal)],['Total funds',fmt(B.totalFunds)],['Assets held at cost',fmt(B.heldCost)]]});
    sec.push({h:'Owed by members',head:['Item','KES'],rows:[['Contributions overdue',fmt(T.arrears)],['Fines unpaid',fmt(T.finesOutstanding)],['Total owed',fmt(T.owed)]]});
    sec.push(memberRows());
  }else if(type==='members'){
    sec.push(memberRows());
    sec.push({h:'Monthly contributions collected',head:['Month','Collected','Expected'],rows:MS.map(function(M){return[M.label,fmt(T.byMonth[M.key].paid),fmt(T.byMonth[M.key].due)]}),foot:['Total',fmt(T.contributed),fmt(sum(MS,function(M){return T.byMonth[M.key].due}))]});
  }else if(type==='statement'){
    var r=c.rows.filter(function(x){return x.m.id===mid})[0]||c.rows[0];
    if(!r)return{title:title,sections:[{h:'No members yet',head:[],rows:[]}]};
    title='Member statement: '+mlab(r.m);
    sec=stmtSections(r,c,'');
  }else if(type==='allstatements'){
    c.rows.forEach(function(r){sec=sec.concat(stmtSections(r,c,mlab(r.m)+': '))});
    if(!sec.length)sec.push({h:'No members yet',head:[],rows:[]});
  }else if(type==='monthly'){
    var mk=repMonth&&repMonth.slice(0,4)===String(S.settings.year)?repMonth:c.asAt.slice(0,7);
    if(mk.slice(0,4)!==String(S.settings.year))mk=S.settings.year+'-01';
    var fl=monthFlow(mk,c.asAt),inM=function(d){return d.slice(0,7)===mk&&d<=c.asAt};
    title='Monthly report: '+MONL[+mk.slice(5)-1]+' '+mk.slice(0,4);
    sec.push({h:'Key figures',head:['Item','KES'],rows:[['Contributions received',fmt(fl.con)],['Fines received',fmt(fl.fin)],['Other income and asset sales',fmt(fl.oth)],['Total income',fmt(fl.inc)],['Expenses',fmt(fl.exp)],['Asset purchases',fmt(fl.ast)],['Net for the month',fmt(fl.net)],['Banked in the month',fmt(fl.bk)]]});
    var rec=function(r){return sum(S.payments.filter(function(p){return p.memberId===r.m.id&&p.kind!=='fine'&&inM(p.date)}),function(p){return p.amount})};
    sec.push({h:'Contributions by member',head:['Member','Due for month','Paid for month','Status','Late fine','Received in month'],rows:c.rows.filter(function(r){return r.cells[mk].status!=='na'||rec(r)>0}).map(function(r){var x=r.cells[mk];return[r.m.name,fmt(x.due),fmt(x.paid),STAT_LABEL[x.status],x.fine?fmt(x.fine):'',fmt(rec(r))]}),foot:['Total',fmt(c.T.byMonth[mk].due),fmt(c.T.byMonth[mk].paid),'','',fmt(fl.con)]});
    var fr=[];c.rows.forEach(function(r){r.fines.forEach(function(f){if(f.posted&&f.date.slice(0,7)===mk)fr.push([r.m.name,f.reason,fmt(f.amount)])})});
    sec.push({h:'Fines charged',head:['Member','Reason','KES'],rows:fr});
    sec.push({h:'Other income',head:['Date','Type','Description','KES'],rows:incomeList().filter(function(i){return inM(i.date)}).map(function(i){return[dlabel(i.date),i.category,i.desc,fmt(i.amount)]})});
    sec.push({h:'Expenses and asset purchases',head:['Date','Category','Description','KES'],rows:S.expenses.filter(function(e){return inM(e.date)}).map(function(e){return[dlabel(e.date),e.category,e.desc,fmt(e.amount)]}).concat(S.assets.filter(function(a){return inM(a.buyDate)}).map(function(a){return[dlabel(a.buyDate),'Asset purchase',a.name,fmt(a.cost)]}))});
    sec.push({h:'Deposits',head:['Date','Bank','Reference','KES'],rows:S.bankings.filter(function(b){return inM(b.date)}).map(function(b){return[dlabel(b.date),b.bank,b.ref,fmt(b.amount)]})});
  }else if(type==='yearly'){
    title='Yearly report and summary: '+S.settings.year;
    sec.push({h:'Year at a glance',head:['Item','KES'],rows:[['Total income',fmt(B.totalIncome)],['Contributions received',fmt(B.contrib)],['Fines received',fmt(B.fines)],['Other income and asset sales',fmt(B.other)],['Expenses',fmt(B.opExp)],['Asset purchases',fmt(B.assetBuys)],['Net surplus',fmt(B.netSurplus)],['Total banked',fmt(B.banked)],['Bank balance',fmt(B.bankBal)],['Cash in hand',fmt(B.cashInHand)],['Contributions still owed',fmt(T.arrears)],['Fines still owed',fmt(T.finesOutstanding)]]});
    var tot={con:0,fin:0,oth:0,inc:0,exp:0,ast:0,net:0};
    var mr=MS.filter(function(M){return M.key<=c.asAt.slice(0,7)}).map(function(M){var f=monthFlow(M.key,c.asAt);Object.keys(tot).forEach(function(k){tot[k]+=f[k]});return[M.label,fmt(f.con),fmt(f.fin),fmt(f.oth),fmt(f.inc),fmt(f.exp),fmt(f.ast),fmt(f.net)]});
    sec.push({h:'Month by month',head:['Month','Contributions','Fines','Other income','Total income','Expenses','Assets bought','Net'],rows:mr,foot:['Total',fmt(tot.con),fmt(tot.fin),fmt(tot.oth),fmt(tot.inc),fmt(tot.exp),fmt(tot.ast),fmt(tot.net)]});
    sec.push({h:'Contributions by member and month',head:['Member'].concat(MS.map(function(M){return M.label})).concat(['Total']),rows:c.rows.map(function(r){return[r.m.name].concat(MS.map(function(M){var v=r.cells[M.key].paid;return v?fmt(v):''})).concat([fmt(r.contributed)])}),foot:['All members'].concat(MS.map(function(M){return fmt(T.byMonth[M.key].paid)})).concat([fmt(T.contributed)])});
    var cat={};S.expenses.filter(function(e){return e.date<=c.asAt}).forEach(function(e){cat[e.category]=(cat[e.category]||0)+e.amount});
    sec.push({h:'Expenses by category',head:['Category','KES'],rows:Object.keys(cat).sort(function(a,b){return cat[b]-cat[a]}).map(function(k){return[k,fmt(cat[k])]}),foot:['Total',fmt(B.opExp)]});
    var ic={};incomeList().filter(function(i){return i.date<=c.asAt}).forEach(function(i){ic[i.category]=(ic[i.category]||0)+i.amount});
    sec.push({h:'Other income by type',head:['Type','KES'],rows:Object.keys(ic).sort(function(a,b){return ic[b]-ic[a]}).map(function(k){return[k,fmt(ic[k])]}),foot:['Total',fmt(B.other)]});
    var yk=S.settings.year+'-01-01';
    var nj=S.members.filter(function(m){return m.joinDate>yk&&m.joinDate<=c.asAt}).length,lf=S.members.filter(function(m){return m.exitDate&&m.exitDate<=c.asAt}).length,act=S.members.filter(function(m){return m.joinDate<=c.asAt&&(!m.exitDate||m.exitDate>c.asAt)}).length;
    sec.push({h:'Membership',head:['Item','Number'],rows:[['Active members',String(act)],['Joined this year',String(nj)],['Left this year',String(lf)]]});
  }else if(type==='membership'){
    var yk2=S.settings.year+'-01-01',cur=c.rows.filter(function(r){return r.m.joinDate<=c.asAt&&(!r.m.exitDate||r.m.exitDate>c.asAt)}),nw=c.rows.filter(function(r){return r.m.joinDate>yk2&&r.m.joinDate<=c.asAt}),gone=c.rows.filter(function(r){return r.m.exitDate&&r.m.exitDate<=c.asAt});
    var refunded=function(m){return sum(S.expenses.filter(function(e){return e.category==='Refund to member'&&e.payee===m.name&&e.date<=c.asAt}),function(e){return e.amount})};
    sec.push({h:'Count',head:['Item','Number'],rows:[['Current members',String(cur.length)],['New joiners this year',String(nw.length)],['Members who have left',String(gone.length)]]});
    sec.push({h:'Current members',head:['Member','Joined','Monthly amount','Contributed','Total owed'],rows:cur.map(function(r){return[r.m.name,dlabel(r.m.joinDate),fmt(r.m.rate!=null?r.m.rate:S.settings.contribution),fmt(r.contributed),fmt(r.owed)]}),foot:['Total','','',fmt(sum(cur,function(r){return r.contributed})),fmt(sum(cur,function(r){return r.owed}))]});
    sec.push({h:'New joiners',head:['Member','Joined','Contributed so far'],rows:nw.map(function(r){return[r.m.name,dlabel(r.m.joinDate),fmt(r.contributed)]})});
    sec.push({h:'Members who left',head:['Member','Joined','Left','Contributed','Refund paid'],rows:gone.map(function(r){return[r.m.name,dlabel(r.m.joinDate),dlabel(r.m.exitDate),fmt(r.contributed),fmt(refunded(r.m))]}),foot:gone.length?['Total','','',fmt(sum(gone,function(r){return r.contributed})),fmt(sum(gone,function(r){return refunded(r.m)}))]:null});
    sec.push({h:'Refund rule',head:['Item','Setting'],rows:[['Share of own contributions refunded',S.settings.refundPct+'%'],['Share of own surplus share refunded',S.settings.surplusPct+'%'],['Surplus is shared',S.settings.surplusBasis==='equal'?'Equally among members':'By each member\'s contributions'],['Assets held counted in surplus',S.settings.surplusAssets?'Yes, at cost':'No']]});
  }else if(type==='defaulters'){
    var D=c.rows.filter(function(x){return x.owed>0}).sort(function(a,b){return b.owed-a.owed});
    sec.push({h:'Defaulters',head:['Member','Overdue months','Contributions owed','Fines owed','Total owed'],rows:D.map(function(x){return[x.m.name,x.overdue.map(function(M){return M.label}).join(', ')||'Fines only',fmt(x.arrears),fmt(x.finesOutstanding),fmt(x.owed)]}),foot:['All defaulters ('+D.length+')','',fmt(sum(D,function(x){return x.arrears})),fmt(sum(D,function(x){return x.finesOutstanding})),fmt(sum(D,function(x){return x.owed}))]});
    var L=lateList(c,'year');
    sec.push({h:'Late payments',head:['Member','Month','Due','Paid','Status','Days late','Fine'],rows:L.map(function(o){return[o.r.m.name,o.M.label,fmt(o.x.due),fmt(o.x.paid),STAT_LABEL[o.x.status],String(o.days),fmt(o.x.fine)]}),foot:['Total late-payment fines','','','','','',fmt(sum(L,function(o){return o.x.fine}))]});
  }else if(type==='fines'){
    var k=T.cat;
    sec.push({h:'Fines by member',head:['Member','Late contribution','Late to meeting','Absent from meeting','Late to AGM','Absent from AGM','Other','Charged','Paid','Owed'],rows:c.rows.map(function(x){var q=x.cat;return[x.m.name,fmt(q.late),fmt(q.mL),fmt(q.mA),fmt(q.aL),fmt(q.aA),fmt(q.o),fmt(x.finesCharged),fmt(x.finesPaid),fmt(x.finesOutstanding)]}),foot:['All members',fmt(k.late),fmt(k.mL),fmt(k.mA),fmt(k.aL),fmt(k.aA),fmt(k.o),fmt(T.finesCharged),fmt(T.finesPaid),fmt(T.finesOutstanding)]});
  }else if(type==='expenses'){
    var ex=S.expenses.filter(function(e){return e.date<=c.asAt}).sort(function(a,b){return a.date<b.date?-1:1}),cats={};
    ex.forEach(function(e){cats[e.category]=(cats[e.category]||0)+e.amount});
    sec.push({h:'By category',head:['Category','KES'],rows:Object.keys(cats).sort(function(a,b){return cats[b]-cats[a]}).map(function(x){return[x,fmt(cats[x])]}),foot:['Total',fmt(B.opExp)]});
    sec.push({h:'Expense register',head:['Date','Category','Description','Paid from','KES'],rows:ex.map(function(e){return[dlabel(e.date),e.category,e.desc,e.from||'Cash',fmt(e.amount)]})});
  }else if(type==='income'){
    var inc=incomeList().filter(function(i){return i.date<=c.asAt}).sort(function(a,b){return a.date<b.date?-1:1});
    sec.push({h:'Other income',head:['Date','Type','Description','Received into','KES'],rows:inc.map(function(i){return[dlabel(i.date),i.category,i.desc,i.received||'Cash',fmt(i.amount)]}),foot:['Total','','','',fmt(sum(inc,function(i){return i.amount}))]});
    sec.push({h:'Asset register',head:['Asset','Bought','Cost','Status','Sold for','Gain or loss'],rows:S.assets.filter(function(a){return a.buyDate<=c.asAt}).map(function(a){var s=a.saleDate&&a.saleDate<=c.asAt;return[a.name,dlabel(a.buyDate),fmt(a.cost),s?'Sold '+dlabel(a.saleDate):'Held',s?fmt(a.salePrice):'',s?fmt(a.salePrice-a.cost):'']}),foot:['Held at cost','',fmt(B.heldCost),'','','']});
  }else if(type==='banking'){
    var run=0;
    var BR=bankRows(B);
    sec.push({h:'How the cash to bank is worked out',head:['Item','KES'],rows:BR.cash.map(function(r){return[r[0],r[1]]})});
    sec.push({h:'Bank account',head:['Item','KES'],rows:BR.bank.map(function(r){return[r[0],r[1]]})});
    sec.push({h:'Income and spending',head:['Item','KES'],rows:[['Contributions, including joining payments',fmt(B.contrib)],['Fines paid',fmt(B.fines)],['Other income',fmt(B.otherOnly)],['Asset sales',fmt(B.salesAll)],['Total income',fmt(B.totalIncome)],['Expenses',fmt(B.opExp)],['Assets bought',fmt(B.assetBuys)],['Income less spending',fmt(B.netSurplus)],['Total funds (cash in hand + bank)',fmt(B.totalFunds)]]});
    sec.push({h:'Month by month',head:['Month','Contributions','Fines','Other cash income','Cash paid out','Net cash to bank','Banked','Cash in hand at month end'],rows:MS.filter(function(M){return M.key<=c.asAt.slice(0,7)}).map(function(M){var b=B.months[M.key],sb=b.collected-b.cashExp;run+=sb-b.banked;return[M.label,fmt(b.con),fmt(b.fin),fmt(b.oc),fmt(b.cashExp),fmt(sb),fmt(b.banked),fmt(run)]})});
    sec.push({h:'Deposits',head:['Date','Bank','Reference','KES'],rows:S.bankings.filter(function(b){return b.date<=c.asAt}).sort(function(a,b){return a.date<b.date?-1:1}).map(function(b){return[dlabel(b.date),b.bank,b.ref,fmt(b.amount)]}),foot:['Total','','',fmt(B.banked)]});
  }
  return{title:title,sections:sec};
}
function reportText(R,c,limit){
  var L=['*'+S.settings.name+'*','*'+R.title+'*','As at '+dlabel(c.asAt)+' · all amounts in KES',''];
  R.sections.forEach(function(s){
    L.push('*'+s.h+'*');
    if(!s.rows.length)L.push('None');
    s.rows.forEach(function(r){
      if(s.head.length===2)L.push(r[0]+': '+r[1]);
      else L.push('• '+r.map(function(v,i){return v===''||v==null?'':(i===0?v:s.head[i]+' '+v)}).filter(Boolean).join(', '));
    });
    if(s.foot)L.push('Total: '+s.foot.filter(function(v,i){return i>0&&v!==''}).join(' | '));
    L.push('');
  });
  var t=L.join('\n').trim();
  if(limit&&t.length>limit)t=t.slice(0,limit).replace(/\n[^\n]*$/,'')+'\n…(report shortened. Ask the treasurer for the full report)';
  return t;
}
function reportHtml(R,c){
  var tb=function(s){
    if(!s.rows.length)return '<p class="n">None</p>';
    var num=function(v){return /^-?[\d,]+(\.\d+)?$/.test(v)};
    return '<table><thead><tr>'+s.head.map(function(x,i){return '<th'+(i>0?' class="r"':'')+'>'+esc(x)+'</th>'}).join('')+'</tr></thead><tbody>'+s.rows.map(function(r){return '<tr>'+r.map(function(v,i){return '<td'+(i>0&&num(v)?' class="r"':'')+'>'+esc(v)+'</td>'}).join('')+'</tr>'}).join('')+'</tbody>'+(s.foot?'<tfoot><tr>'+s.foot.map(function(v,i){return '<td'+(i>0?' class="r"':'')+'>'+esc(v)+'</td>'}).join('')+'</tr></tfoot>':'')+'</table>';
  };
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(R.title)+' - '+esc(S.settings.name)+'</title><style>body{font:13px/1.45 system-ui,Segoe UI,Arial,sans-serif;color:#14202e;margin:0;padding:24px;max-width:960px;margin-inline:auto}h1{font-size:22px;margin:0}h2{font-size:15px;margin:22px 0 6px}p.s{color:#566578;margin:2px 0 14px}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{border-bottom:1px solid #d3dae6;padding:5px 7px;text-align:left}th{background:#e9eef6;font-size:11px;text-transform:uppercase;letter-spacing:.04em}.r{text-align:right}tfoot td{font-weight:700;border-top:2px solid #14202e}.bar{display:flex;gap:8px;margin:0 0 16px}button{font:inherit;padding:7px 14px;border:1px solid #1d4e89;background:#1d4e89;color:#fff;border-radius:6px;cursor:pointer}.sig{display:flex;gap:40px;margin-top:46px}.sig div{flex:1;border-top:1px solid #14202e;padding-top:4px;font-size:12px}@page{size:A4 '+(R.sections.some(function(s){return s.head.length>6})?'landscape':'portrait')+';margin:12mm}@media print{.bar{display:none}body{padding:0}h2{break-after:avoid}tr{break-inside:avoid}}</style></head><body><div class="bar"><button onclick="window.print()">Print or save as PDF</button></div><h1>'+esc(S.settings.name)+'</h1><p class="s">'+esc(R.title)+' · as at '+dlabel(c.asAt)+' · all amounts in KES</p>'+R.sections.map(function(s){return '<h2>'+esc(s.h)+'</h2>'+tb(s)}).join('')+'<div class="sig">'+(R.sign||['Treasurer','Chairperson','Date']).map(function(t){return '<div>'+esc(t)+'</div>'}).join('')+'</div></body></html>';
}
function reportCsv(R,c){
  var q=function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"'},L=[[q(S.settings.name)],[q(R.title)],[q('As at '+dlabel(c.asAt)+', amounts in KES')],[]];
  R.sections.forEach(function(s){L.push([q(s.h)]);if(s.head.length)L.push(s.head.map(q));s.rows.forEach(function(r){L.push(r.map(q))});if(s.foot)L.push(s.foot.map(q));L.push([])});
  return L.map(function(r){return r.join(',')}).join('\n');
}
var ONES=['','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'],TENS=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function wordsBelow1000(n){var s='';if(n>=100){s+=ONES[Math.floor(n/100)]+' hundred';n%=100;if(n)s+=' and '}if(n>=20){s+=TENS[Math.floor(n/10)];if(n%10)s+='-'+ONES[n%10]}else if(n>0)s+=ONES[n];return s}
function amountWords(a){
  var sh=Math.floor(a+1e-9),ct=Math.round((a-sh)*100),parts=[],n=sh;
  if(n===0)parts.push('zero');
  [[1e9,'billion'],[1e6,'million'],[1e3,'thousand']].forEach(function(u){if(n>=u[0]){parts.push(wordsBelow1000(Math.floor(n/u[0]))+' '+u[1]);n%=u[0]}});
  if(n>0)parts.push(wordsBelow1000(n));
  var t=parts.join(' ').replace(/\s+/g,' ').trim();t=t.charAt(0).toUpperCase()+t.slice(1);
  return t+' Kenya shillings'+(ct?' and '+ct+' cents':'')+' only';
}
function receiptNo(p){return 'R-'+String(p.id).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)}
function buildReceipt(pid){
  var p=S.payments.filter(function(x){return x.id===pid})[0];if(!p)return null;
  var m=mem(p.memberId);if(!m)return null;
  var c=calc(p.date),r=mrow(c,m.id);
  var purpose=p.kind==='fine'?'Payment of fines':p.kind==='joining'?'Joining contribution (earlier years and extra amount)':'Monthly contribution for '+mlabel(p.month);
  var rows=[['Receipt number',receiptNo(p)],['Date',dlabel(p.date)],['Received from',m.name],['Member number',m.no||'–'],['Amount received (KES)',fmt(p.amount)],['Amount in words',amountWords(p.amount)],['Being payment for',purpose]];
  if(p.note)rows.push(['Note',p.note]);
  var sec=[{h:'Receipt',head:['Item','Details'],rows:rows}];
  if(r)sec.push({h:'Account position after this payment',head:['Item','KES'],rows:[['Total contributed to '+dlabel(p.date),fmt(r.contributed)],['Contributions still owed',fmt(r.arrears)],['Fines still owed',fmt(r.finesOutstanding)],['Total still owed',fmt(r.owed)]]});
  return{title:'Receipt '+receiptNo(p)+' '+mlab(m),sections:sec,sign:['Received by (treasurer)','Member signature','Date'],c:c,pay:p,member:m};
}
function modalReceipt(){
  var R=buildReceipt(modal.id);if(!R)return '';
  var c=R.c,txt=reportText(R,c,1700),wa='https://wa.me/?text='+encodeURIComponent(txt),mail='mailto:?subject='+encodeURIComponent(S.settings.name+': receipt '+receiptNo(R.pay))+'&body='+encodeURIComponent(txt.replace(/\*/g,''));
  var h='<div class="hd"><div><p class="eyebrow">Receipt</p><h2 style="margin:0">'+receiptNo(R.pay)+' · '+esc(mlab(R.member))+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>';
  h+=R.sections.map(function(s){return '<h3 style="margin-top:10px">'+esc(s.h)+'</h3><div class="scroll"><table class="tbl"><tbody>'+s.rows.map(function(r){return '<tr><td class="wrapok" style="font-weight:600">'+esc(r[0])+'</td><td class="wrapok r">'+esc(r[1])+'</td></tr>'}).join('')+'</tbody></table></div>'}).join('');
  h+='<div class="row" style="margin-top:14px"><button type="button" class="btn" data-act="rcpthtml" data-id="'+R.pay.id+'">Print</button><button type="button" class="btn ghost" data-act="rcptpdf" data-id="'+R.pay.id+'">PDF</button><button type="button" class="btn ghost" data-act="rcptdocx" data-id="'+R.pay.id+'">Word</button><button type="button" class="btn ghost" data-act="rcptxlsx" data-id="'+R.pay.id+'">Excel</button><a class="btn ghost" href="'+esc(wa)+'" target="_blank" rel="noopener">WhatsApp</a><a class="btn ghost" href="'+esc(mail)+'" target="_blank" rel="noopener">Email</a><button type="button" class="btn ghost" data-act="rcptcopy" data-id="'+R.pay.id+'">Copy text</button></div><p class="muted small" style="margin-top:8px">Print saves a page you open and print with the "Print or save as PDF" button. PDF and Word are ready to print, attach or edit.</p>';
  return h;
}
function reportFile(R,ext){return (R.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'report')+'-'+ASAT+'.'+ext}
function waNum(ph){
  var d=String(ph||'').replace(/[^\d+]/g,'');if(!d)return '';
  if(d.charAt(0)==='+')d=d.slice(1);else if(d.indexOf('00')===0)d=d.slice(2);
  else if(d.charAt(0)==='0')d='254'+d.slice(1);
  else if(/^[17]\d{8}$/.test(d))d='254'+d;
  d=d.replace(/\D/g,'');
  return d.length>=10&&d.length<=15?d:'';
}
function waUrl(ph,txt){var n=waNum(ph);return 'https://wa.me/'+n+'?text='+encodeURIComponent(txt)}
function memberMsg(r,c,kind){
  var nm=S.settings.name,first=String(r.m.name).split(' ')[0]+(r.m.no?' ('+r.m.no+')':''),L=['Hello '+first+',',''];
  if(kind==='remind'){
    L.push('A friendly reminder from *'+nm+'* as at '+dlabel(c.asAt)+':');
    if(r.arrears>0)L.push('• Contributions overdue: KES '+fmt(r.arrears)+(r.overdue.length?' ('+r.overdue.map(function(M){return M.label}).join(', ')+')':''));
    if(r.finesOutstanding>0)L.push('• Fines owed: KES '+fmt(r.finesOutstanding));
    L.push('*Total to pay: KES '+fmt(r.owed)+'*','','Kindly pay as soon as you can. Please ignore this message if you have already paid.');
  }else{
    L.push('Your account with *'+nm+'* as at '+dlabel(c.asAt)+' (KES):','',
      'Total contributed: '+fmt(r.contributed),'Due to date: '+fmt(r.dueToDate),'Contributions owed: '+fmt(r.arrears),
      'Fines charged: '+fmt(r.finesCharged),'Fines paid: '+fmt(r.finesPaid),'Fines owed: '+fmt(r.finesOutstanding),'*Total to pay: '+fmt(r.owed)+'*');
    L.push('','Please tell us if anything looks wrong. Thank you.');
  }
  return L.join('\n');
}
function dataChecks(c){
  var I=[],st=S.settings,asAt=c.asAt;
  function add(sev,title,detail,act,id,label){I.push({sev:sev,title:title,detail:detail,act:act||'',id:id||'',label:label||''})}
  var act=S.members.filter(function(m){return !m.exitDate||m.exitDate>asAt});
  var byId={};S.members.forEach(function(m){byId[m.id]=m});
  // contacts
  var noC=act.filter(function(m){return !waNum(m.phone)&&!m.email&&!m.phone});
  if(noC.length)add('warn',noC.length+' active member'+(noC.length>1?'s have':' has')+' no phone or email','Reminders cannot be sent to: '+noC.map(function(m){return m.name}).join(', ')+'.','goto','members','Open Members');
  act.forEach(function(m){if(m.phone&&!waNum(m.phone))add('warn',m.name+': phone number looks wrong','"'+m.phone+'" is not a valid number. Use a format like 0712 345 678.','member',m.id,'Correct it');
    if(m.email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m.email))add('warn',m.name+': email looks wrong','"'+m.email+'" is not a valid email address.','member',m.id,'Correct it')});
  var seenP={},seenN={};
  S.members.forEach(function(m){var n=waNum(m.phone),k=String(m.name).trim().toLowerCase();
    if(n){if(seenP[n])add('warn','Same phone number on '+seenP[n].name+' and '+m.name,'One number is on two members, so one of them is probably wrong.','member',m.id,'Check '+m.name);else seenP[n]=m}
    if(seenN[k]){if(!m.exitDate&&!seenN[k].exitDate)add('warn','Possible duplicate member: '+m.name,'Two members have the same name. Delete one if it was entered twice.','member',m.id,'Open')}else seenN[k]=m});
  var seenNo={};S.members.forEach(function(m){var k=String(m.no||'').toLowerCase();if(!k)return;if(seenNo[k]&&!m.prevId&&!seenNo[k].prevId&&seenNo[k].id!==m.prevId)add('warn','Member number '+m.no+' is used twice','Used by '+seenNo[k].name+' and '+m.name+'. Give one of them a different number.','member',m.id,'Change number');else if(!seenNo[k])seenNo[k]=m});
  // new joiners
  S.members.forEach(function(m){
    var pays=S.payments.filter(function(p){return p.memberId===m.id});
    if(m.joinDate>asAt)add('info',m.name+' joins on '+dlabel(m.joinDate),'Not counted yet because the joining date is after the "As at" date.','member',m.id,'Open');
    if(m.joinDate<st.foundedYear+'-01-01')add('warn',m.name+': joined before the group started','Joining date '+dlabel(m.joinDate)+' is earlier than the founding year '+st.foundedYear+'.','member',m.id,'Correct it');
    if(m.joinDate>=addDaysISO(TODAY,-60)&&m.joinDate<=asAt){
      if(!pays.length)add('warn','New member '+m.name+' has no payment recorded','Joined '+dlabel(m.joinDate)+'. Record the joining and first contribution.','member',m.id,'Record payment');
      if(!m.phone&&!m.email)add('info','New member '+m.name+' has no contact','Add a phone or email so reminders reach them.','member',m.id,'Add contact');
    }
    if(!(m.rate>=0))add('bad',m.name+': monthly amount missing','Set the monthly contribution for this member.','member',m.id,'Correct it');
  });
  // exited members
  S.members.forEach(function(m){
    if(!m.exitDate)return;var r=c.rows.filter(function(x){return x.m.id===m.id})[0];
    if(m.exitDate<m.joinDate)add('bad',m.name+': exit date is before joining date','Joined '+dlabel(m.joinDate)+', exit '+dlabel(m.exitDate)+'.','member',m.id,'Correct it');
    var late=S.payments.filter(function(p){return p.memberId===m.id&&p.kind==='contribution'&&p.month>m.exitDate.slice(0,7)});
    if(late.length)add('bad',m.name+' has left but contributions are recorded after exit','Exit '+dlabel(m.exitDate)+'. '+late.length+' payment'+(late.length>1?'s are':' is')+' for later months. Either the payment was posted to the wrong member or the exit date is wrong.','member',m.id,'Review');
    if(m.exitDate<=asAt){
      var ref=S.expenses.some(function(e){return e.category==='Refund to member'&&(e.payee===m.name||String(e.desc||'').indexOf(m.name)>=0)});
      if(!ref)add('warn',m.name+' has left but no refund is recorded','Work out the refund under Members, then record it as an expense.','member',m.id,'Work out refund');
      if(r&&r.owed>0)add('warn',m.name+' left owing KES '+fmt(r.owed),'Deduct it from the refund or collect it.','member',m.id,'Open');
    }
  });
  // active members who may have stopped
  c.rows.forEach(function(r){if(!r.m.exitDate&&r.overdue.length>=3)add('warn',r.m.name+' is '+r.overdue.length+' months behind','Overdue: '+r.overdue.map(function(M){return M.label}).join(', ')+'. If they have stopped, record their exit; if not, follow up.','member',r.m.id,'Open')});
  // payments
  var seenPay={};
  S.payments.forEach(function(p){
    var m=byId[p.memberId];
    if(!m){add('bad','A payment of KES '+fmt(p.amount)+' belongs to a member who no longer exists','Dated '+dlabel(p.date)+'. Reassign or delete it from the member list.','goto','contrib','Open Contributions');return}
    if(!(p.amount>0))add('bad',m.name+': payment of KES '+fmt(p.amount)+' on '+dlabel(p.date),'Amounts must be above zero.','member',m.id,'Review');
    if(p.date>TODAY)add('warn',m.name+': payment dated in the future','KES '+fmt(p.amount)+' dated '+dlabel(p.date)+'. Check the date.','member',m.id,'Review');
    if(p.date<m.joinDate&&p.note!=='Catch-up on joining')add('warn',m.name+': payment before joining date','KES '+fmt(p.amount)+' dated '+dlabel(p.date)+', joined '+dlabel(m.joinDate)+'.','member',m.id,'Review');
    var k=[p.memberId,p.kind,p.month,p.amount,p.date].join('|');
    if(seenPay[k])add('warn',m.name+': possible duplicate payment','KES '+fmt(p.amount)+' on '+dlabel(p.date)+' appears twice.','member',m.id,'Review');else seenPay[k]=1;
  });
  S.fines.forEach(function(f){if(!byId[f.memberId])add('bad','A fine of KES '+fmt(f.amount)+' belongs to a member who no longer exists','Dated '+dlabel(f.date)+'.','goto','fines','Open Fines')});
  c.rows.forEach(function(r){var over=0;Object.keys(r.cells).forEach(function(k){var x=r.cells[k];if(x.paid>x.due+0.5&&x.due>0)over+=x.paid-x.due});
    if(over>0.5)add('info',r.m.name+' has paid KES '+fmt(over)+' more than due','Check the amount was posted to the right member and month.','member',r.m.id,'Review')});
  c.rows.forEach(function(r){if(r.finesOutstanding>0&&r.prepaid>0)add('info',r.m.name+' owes fines but has paid ahead','KES '+fmt(r.finesOutstanding)+' fines owed and KES '+fmt(r.prepaid)+' prepaid. Settle the fines from the prepayment in the Collect tab.','goto','collect','Open Collect')});
  if(assetsNS){var nd=S.expenses.filter(function(e){return !docsFor('exp',e.id).length}).length;if(nd)add('info',nd+' expense'+(nd>1?'s have':' has')+' no supporting document','Attach the receipt or invoice for each expense in Documents.','goto','documents','Open Documents')}
  // attendance and calendar
  S.events.filter(function(e){return e.date<=asAt&&e.date>=st.year+'-01-01'}).forEach(function(e){
    var who=S.members.filter(function(m){return m.joinDate<=e.date&&(!m.exitDate||m.exitDate>=e.date)});
    var miss=who.filter(function(m){return !S.att[e.id+':'+m.id]}).length;
    if(miss)add('info',e.title+' on '+dlabel(e.date)+': attendance not marked for '+miss+' member'+(miss>1?'s':''),'Fines for lateness or absence need attendance recorded.','goto','calendar','Open Calendar')});
  if(!S.events.some(function(e){return e.type==='Meeting'&&e.date>=TODAY}))add('warn','No upcoming meeting in the calendar','Reminders need a meeting date. Add the next monthly meeting.','goto','calendar','Open Calendar');
  // money
  var B=c.bank;
  if(B.cashInHand<-0.5)add('bad','Cash in hand is negative (KES '+fmt(B.cashInHand)+')','More has been banked or paid out in cash than was received. Check the bank deposits and cash expenses.','goto','banking','Open Banking');
  if(B.bankBal<-0.5)add('bad','Bank balance is negative (KES '+fmt(B.bankBal)+')','Payments from the bank exceed deposits. Check expenses marked as paid from the bank.','goto','banking','Open Banking');
  if(Math.abs(B.cashInHand+B.bankBal-B.netSurplus-B.obTotal)>1)add('bad','Cash and bank do not agree with income less spending plus balances brought forward','Difference KES '+fmt(B.cashInHand+B.bankBal-B.netSurplus-B.obTotal)+'. See the check line in Banking.','goto','banking','Open Banking');
  S.expenses.forEach(function(e){if(!(e.amount>0))add('bad','An expense on '+dlabel(e.date)+' has no valid amount','"'+(e.desc||e.category)+'".','goto','expenses','Open Expenses')});
  S.bankings.forEach(function(b){if(!(b.amount>0))add('bad','A bank deposit on '+dlabel(b.date)+' has no valid amount','Reference '+(b.ref||'none')+'.','goto','banking','Open Banking');else if(b.date>TODAY)add('warn','A bank deposit is dated in the future','KES '+fmt(b.amount)+' on '+dlabel(b.date)+'.','goto','banking','Open Banking')});
  if(Math.abs(st.refundPct+st.surplusPct-100)>0.01)add('info','Refund percentages do not add to 100','Contribution share '+st.refundPct+'% and surplus share '+st.surplusPct+'%. This is allowed, just confirm it is intended.','goto','members','Open Settings');
  var o={bad:0,warn:1,info:2};I.sort(function(a,b){return o[a.sev]-o[b.sev]});
  return I;
}
var regEv='',regQ='';
function attEvents(){return S.events.filter(function(e){return (e.type==='Meeting'||e.type==='AGM')&&e.date.slice(0,4)===String(S.settings.year)}).sort(function(a,b){return a.date<b.date?-1:1})}
function attMembers(ev){return S.members.filter(function(m){return m.joinDate<=ev.date&&(!m.exitDate||m.exitDate>=ev.date)})}
function attFine(ev,m){var code=S.att[ev.id+':'+m.id];if(code!=='L'&&code!=='A'&&code!=='X')return 0;var k='att:'+ev.id+':'+m.id;return S.fineOv[k]!=null?S.fineOv[k]:meetFine(ev.type,code)}
function attStats(ev){var s={P:0,L:0,A:0,X:0,N:0,fines:0};attMembers(ev).forEach(function(m){var cd=S.att[ev.id+':'+m.id];if(cd==='P'||cd==='L'||cd==='A'||cd==='X')s[cd]++;else s.N++;s.fines+=attFine(ev,m)});return s}
function regCurrent(){
  var L=attEvents();if(!L.length)return null;
  var e=L.filter(function(x){return x.id===regEv})[0];if(e)return e;
  var past=L.filter(function(x){return x.date<=TODAY});e=past.length?past[past.length-1]:L[0];regEv=e.id;return e;
}
var ATL={P:'Present',L:'Late',A:'Absent',X:'Apology'};
function buildAttendance(type,c){
  var st=S.settings,sec=[];
  if(type==='register'){
    var ev=regCurrent();if(!ev)return{title:'Attendance register',sections:[{h:'No meetings in the calendar',head:[],rows:[]}]};
    var ms=attMembers(ev),s=attStats(ev);
    sec.push({h:ev.title+', '+dlabel(ev.date),head:['Item','Details'],rows:[['Type',ev.type],['Fine for lateness','KES '+fmt(meetFine(ev.type,'L'))],['Fine for absence','KES '+fmt(meetFine(ev.type,'A'))],['Fine for apology','KES '+fmt(meetFine(ev.type,'X'))],['Fines charged on',dlabel(chargeDate(ev.date))],['Present',String(s.P)],['Late',String(s.L)],['Absent',String(s.A)],['Apology',String(s.X)],['Not marked',String(s.N)]]});
    sec.push({h:'Register',head:['No. Member','Present','Late','Absent','Apology','Fine (KES)','Signature'],rows:ms.map(function(m,i){var cd=S.att[ev.id+':'+m.id];return[(m.no||(i+1)+'.')+' '+m.name,cd==='P'?'Yes':'',cd==='L'?'Yes':'',cd==='A'?'Yes':'',cd==='X'?'Yes':'',attFine(ev,m)?fmt(attFine(ev,m)):'','']}),foot:['Total ('+ms.length+')',String(s.P),String(s.L),String(s.A),String(s.X),fmt(s.fines),'']});
    return{title:'Attendance register '+ev.title+' '+ev.date,sections:sec,sign:['Chairperson','Secretary','Treasurer']};
  }
  var evs=attEvents().filter(function(e){return e.date<=c.asAt&&e.date>=st.year+'-01-01'});
  sec.push({h:'Meetings held',head:['Meeting','Date','Present','Late','Absent','Apology','Not marked','Fines (KES)'],rows:evs.map(function(e){var s=attStats(e);return[e.title,dlabel(e.date),String(s.P),String(s.L),String(s.A),String(s.X),String(s.N),fmt(s.fines)]})});
  var tot={P:0,L:0,A:0,X:0,N:0,f:0};
  var rows=S.members.map(function(m){var p=0,l=0,a=0,x=0,n=0,f=0;evs.forEach(function(e){if(attMembers(e).indexOf(m)<0)return;var cd=S.att[e.id+':'+m.id];if(cd==='P')p++;else if(cd==='L')l++;else if(cd==='A')a++;else if(cd==='X')x++;else n++;f+=attFine(e,m)});
    tot.P+=p;tot.L+=l;tot.A+=a;tot.X+=x;tot.N+=n;tot.f+=f;return[m.name,String(p),String(l),String(a),String(x),String(n),fmt(f)]});
  sec.push({h:'Attendance by member',head:['Member','Present','Late','Absent','Apology','Not marked','Fines (KES)'],rows:rows,foot:['All members',String(tot.P),String(tot.L),String(tot.A),String(tot.X),String(tot.N),fmt(tot.f)]});
  return{title:'Attendance summary '+st.year,sections:sec};
}
function vRegister(c){
  var L=attEvents(),st=S.settings;
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">Attendance register</h2><button type="button" class="btn ghost" data-act="newev" data-date="'+ASAT+'">Add meeting or AGM</button></div>';
  var ev=regCurrent();
  if(!ev)return h+'<div class="empty">No meetings in the calendar yet. Add a meeting or the AGM to start a register.</div></section>';
  var ms=attMembers(ev),s=attStats(ev);
  h+='<div class="card"><form class="f" onsubmit="return false"><label class="wide">Meeting<select id="reg-ev">'+L.map(function(e){var x=attStats(e);return '<option value="'+e.id+'"'+(e.id===ev.id?' selected':'')+'>'+dlabel(e.date)+' · '+esc(e.title)+(e.type==='AGM'?' (AGM)':'')+(x.N&&e.date<=TODAY?' · '+x.N+' not marked':'')+'</option>'}).join('')+'</select></label></form>';
  h+='<div class="row" style="margin-top:10px"><span class="chip good">'+s.P+' present</span><span class="chip warn">'+s.L+' late</span><span class="chip bad">'+s.A+' absent</span><span class="chip info">'+s.X+' apology</span><span class="chip">'+s.N+' not marked</span><span class="chip info">Fines KES '+fmt(s.fines)+'</span></div>';
  h+='<p class="muted small" style="margin:8px 0">Late KES '+fmt(meetFine(ev.type,'L'))+' · Absent KES '+fmt(meetFine(ev.type,'A'))+' · Apology KES '+fmt(meetFine(ev.type,'X'))+'. Fines are added to each member\'s account automatically and charged on '+dlabel(chargeDate(ev.date))+'. They flow into Fines, the member statements, defaulters and all reports.</p>';
  h+='<div class="row adm" style="margin-bottom:6px"><button type="button" class="btn ghost sm" data-act="allp" data-id="'+ev.id+'">Mark unmarked as present</button><button type="button" class="btn ghost sm" data-act="allabs" data-id="'+ev.id+'">Mark unmarked as absent</button><button type="button" class="btn ghost sm" data-act="clearatt" data-id="'+ev.id+'">Clear all marks</button><button type="button" class="btn ghost sm" data-act="finenow">Fines: '+(st.fineAtMeeting?'charged at the meeting (tap to charge on the '+st.finesDay+'th)':'charged on the '+st.finesDay+'th (tap to charge at the meeting)')+'</button></div>'+(ev.date>c.asAt?'<div class="alert warn" style="margin:6px 0">This meeting is after the "As at" date ('+dlabel(c.asAt)+'), so its fines will not show until the date is moved. Set "As at" to today.</div>':'')+'<label class="lbl" style="margin:6px 0 4px">Find a member<input id="reg-q" type="search" placeholder="Type a name or number" value="'+esc(regQ)+'" autocomplete="off"></label>';
  if(ms.length){
    var tk=function(m,k,code){
      var on=code===k,col=k==='P'?'var(--good)':k==='L'?'var(--warn)':k==='X'?'var(--accent)':'var(--bad)',bg=k==='P'?'var(--good-bg)':k==='L'?'var(--warn-bg)':k==='X'?'var(--accent-soft)':'var(--bad-bg)';
      if(!isAdmin)return '<td class="r">'+(on?'<span class="chip '+(k==='P'?'good':k==='L'?'warn':k==='X'?'info':'bad')+'">✓</span>':'')+'</td>';
      return '<td class="r" style="padding:6px 2px"><button type="button" role="checkbox" aria-checked="'+on+'" data-act="att" data-ev="'+ev.id+'" data-m="'+m.id+'" data-code="'+k+'" aria-label="'+ATL[k]+': '+esc(m.name)+'" style="width:42px;height:42px;border-radius:8px;border:2px solid '+(on?col:'var(--muted)')+';background:'+(on?bg:'var(--surface)')+';color:'+col+';font-size:22px;font-weight:800;line-height:1;cursor:pointer;padding:0">'+(on?'✓':'')+'</button></td>'};
    h+='<p class="muted small" style="margin:6px 0 0">'+(isAdmin?'Tap one box for each member: Present, Late, Absent or Apology. Tap the same box again to clear it. Late and absent fines are added automatically.':'View only. The treasurer or moderator ticks the register.')+'</p>';
    h+='<table class="tbl" style="margin-top:6px;width:100%;table-layout:fixed"><colgroup><col><col style="width:50px"><col style="width:50px"><col style="width:50px"><col style="width:52px"></colgroup><thead><tr><th>Member</th><th class="r" style="padding-left:2px;padding-right:2px;font-size:10px">Present</th><th class="r" style="padding-left:2px;padding-right:2px;font-size:10px">Late</th><th class="r" style="padding-left:2px;padding-right:2px;font-size:10px">Absent</th><th class="r" style="padding-left:2px;padding-right:2px;font-size:10px">Apology</th></tr></thead><tbody>'+ms.filter(function(m){return !regQ||((m.no||'')+' '+m.name).toLowerCase().indexOf(regQ.toLowerCase())>=0}).map(function(m,i){var code=S.att[ev.id+':'+m.id]||'',fn=attFine(ev,m);
      return '<tr><td style="padding-right:4px;overflow-wrap:anywhere"><span class="muted small"><b>'+esc(m.no||(i+1)+'.')+'</b></span><br>'+esc(m.name)+(fn?'<br><span class="muted small">Fine KES '+fmt(fn)+'</span>':'')+'</td>'+tk(m,'P',code)+tk(m,'L',code)+tk(m,'A',code)+tk(m,'X',code)+'</tr>'}).join('')+'</tbody><tfoot><tr><td>Total ('+ms.length+')<br><span class="muted small">Fines KES '+fmt(s.fines)+'</span></td><td class="r">'+s.P+'</td><td class="r">'+s.L+'</td><td class="r">'+s.A+'</td><td class="r">'+s.X+'</td></tr></tfoot></table>';
    var aC=0,aP=0;c.rows.forEach(function(r){r.fines.forEach(function(f){if(f.kind==='mL'||f.kind==='mA'||f.kind==='aL'||f.kind==='aA'){if(f.posted)aC+=f.amount;else aP+=f.amount}})});
    h+='<div class="grid tiles" style="margin-top:12px">'+tile('Fines this meeting',kes(s.fines),'Added to member accounts')+tile('Attendance fines charged',kes(aC),'All meetings to '+dlabel(c.asAt))+tile('Still to be charged',kes(aP),st.fineAtMeeting?'Charged at the meeting':'Charged on the '+st.finesDay+'th')+tile('All fines collected',kes(c.T.finesPaid),kes(c.T.finesOutstanding)+' still owed',c.T.finesOutstanding>0?'warn':'')+'</div>';
  }else h+='<p class="muted">No members were active on this date.</p>';
  h+='<div class="row" style="margin-top:12px"><button type="button" class="btn" data-act="regprint">Print register</button><button type="button" class="btn ghost" data-act="regrep" data-t="register">Register report</button><button type="button" class="btn ghost" data-act="regrep" data-t="attendance">Attendance summary</button></div></div></section>';
  var evs=L.filter(function(e){return e.date<=c.asAt&&e.date>=st.year+'-01-01'});
  if(evs.length){
    h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">Attendance for the year</h2><span class="muted small">P present · L late · A absent · X apology · blank not marked</span></div><div class="card scroll"><table class="tbl"><thead><tr><th class="sticky">Member</th>'+evs.map(function(e){return '<th class="r">'+dshort(e.date)+(e.type==='AGM'?' AGM':'')+'</th>'}).join('')+'<th class="r">P</th><th class="r">L</th><th class="r">A</th><th class="r">X</th><th class="r">Fines</th></tr></thead><tbody>'+S.members.map(function(m){
      var p=0,l=0,a=0,x=0,f=0;
      var cells=evs.map(function(e){if(attMembers(e).indexOf(m)<0)return '<td class="r muted">–</td>';var cd=S.att[e.id+':'+m.id]||'';if(cd==='P')p++;else if(cd==='L')l++;else if(cd==='A')a++;else if(cd==='X')x++;f+=attFine(e,m);
        return '<td class="r">'+(cd?'<span class="chip '+(cd==='P'?'good':cd==='L'?'warn':cd==='X'?'info':'bad')+'">'+cd+'</span>':'')+'</td>'}).join('');
      return '<tr><td class="sticky">'+memberLink(m)+'</td>'+cells+'<td class="r">'+p+'</td><td class="r">'+l+'</td><td class="r">'+a+'</td><td class="r">'+x+'</td><td class="r">'+(f?'<b>'+fmt(f)+'</b>':'0')+'</td></tr>'}).join('')+'</tbody></table></div></section>';
  }
  return h;
}
var colMonth='',colDate='',colDraft={},depDraft=null;
function monthMeeting(key){var e=S.events.filter(function(x){return x.type==='Meeting'&&x.date.slice(0,7)===key}).sort(function(a,b){return a.date<b.date?-1:1})[0];return e?e.date:''}
function MS0(c){return c.MS[11].key}
function allocateDeposit(mid,amount,date){
  var c=calc(date),r=mrow(c,mid);if(!r)return null;
  var steps=[],left=r2(amount);
  if(r.finesOutstanding>0&&left>0){var fa=r2(Math.min(left,r.finesOutstanding));steps.push({t:'fine',amt:fa,label:'Fines owed',full:fa>=r.finesOutstanding-0.005});left=r2(left-fa)}
  c.MS.forEach(function(M){
    var x=r.cells[M.key];if(!x||left<=0||!(x.due>0)||x.status==='catchup'||x.status==='na')return;
    var rem=r2(x.due-x.paid);if(rem<=0)return;
    var a=r2(Math.min(left,rem));steps.push({t:'m',key:M.key,amt:a,full:a>=rem-0.005,label:M.label+' '+M.key.slice(0,4),arrears:x.overdue>0,future:M.key>date.slice(0,7),meet:monthMeeting(M.key)});left=r2(left-a)});
  if(left>0){
    var rate=r.m.rate!=null?r.m.rate:S.settings.contribution,ly=+MS0(c).slice(0,4);
    for(var y=ly+1;y<=2200&&left>0&&rate>0;y++)for(var mo=1;mo<=12&&left>0;mo++){
      var key=y+'-'+pad(mo),due=S.dueOv[mid+'|'+key]!=null?S.dueOv[mid+'|'+key]:rate;if(!(due>0))continue;
      var pd=sum(S.payments.filter(function(q){return q.memberId===mid&&q.kind==='contribution'&&q.month===key}),function(q){return q.amount});
      var rem2=r2(due-pd);if(rem2<=0)continue;
      var a2=r2(Math.min(left,rem2));steps.push({t:'m',key:key,amt:a2,full:a2>=rem2-0.005,label:mlabel(key),arrears:false,future:true,far:true,meet:monthMeeting(key)||nthSun(y,mo-1,3)});left=r2(left-a2)}
  }
  return{steps:steps,left:left,total:r2(amount-left),r:r}
}
function secHtml(s){
  return '<h3 style="margin-top:14px">'+esc(s.h)+'</h3>'+(s.rows.length?'<div class="scroll"><table class="tbl"><thead><tr>'+s.head.map(function(x,i){return '<th'+(i>0?' class="r"':'')+'>'+esc(x)+'</th>'}).join('')+'</tr></thead><tbody>'+s.rows.map(function(r){return '<tr>'+r.map(function(v,i){return '<td'+(i>0&&/^-?[\d,]+(\.\d+)?$/.test(v)?' class="r"':'')+'>'+esc(v)+'</td>'}).join('')+'</tr>'}).join('')+'</tbody>'+(s.foot?'<tfoot><tr>'+s.foot.map(function(v,i){return '<td'+(i>0?' class="r"':'')+'>'+esc(v)+'</td>'}).join('')+'</tr></tfoot>':'')+'</table></div>':'<p class="muted small">None</p>');
}
function buildPrepaid(c){
  var MS=c.MS,am=c.asAt.slice(0,7),sec=[],sum1=[],sched=[],T={p:0};
  function rateOf(m){return m.rate!=null?m.rate:S.settings.contribution}
  function dueFor(r,key){var x=r.cells[key];if(x)return x.due;var o=S.dueOv[r.m.id+'|'+key];return o!=null?o:rateOf(r.m)}
  function paidFor(r,key){var x=r.cells[key];if(x)return x.paid;return r.adv[key]||0}
  c.rows.forEach(function(r){
    if(!(r.prepaid>0))return;
    var cov=[],part=[];
    MS.forEach(function(M){
      if(M.key<=am)return;var x=r.cells[M.key];if(!x||!(x.due>0))return;
      var src=S.payments.filter(function(p){return p.memberId===r.m.id&&p.kind==='contribution'&&p.month===M.key});
      if(x.paid>0){
        var full=x.paid>=x.due-0.005;(full?cov:part).push(mlabel(M.key));
        sched.push([mlab(r.m),M.label+' '+M.key.slice(0,4),monthMeeting(M.key)?dlabel(monthMeeting(M.key)):'',fmt(x.due),fmt(x.paid),full?'Covered':'Part: '+fmt(r2(x.due-x.paid))+' to pay',src.map(function(p){return dshort(p.date)}).join(', ')])}
    });
    var byY={};Object.keys(r.adv).sort().forEach(function(k){(byY[k.slice(0,4)]=byY[k.slice(0,4)]||[]).push(k)});
    Object.keys(byY).sort().forEach(function(y){
      var ks=byY[y],due=0,paid=0,allFull=true,dates={};
      ks.forEach(function(k){var d=dueFor(r,k),pd=r.adv[k];due+=d;paid+=pd;if(pd<d-0.005){allFull=false;part.push(mlabel(k))}else cov.push(mlabel(k));
        S.payments.forEach(function(p){if(p.memberId===r.m.id&&p.kind==='contribution'&&p.month===k)dates[dshort(p.date)]=1})});
      var m1=+ks[0].slice(5),m2=+ks[ks.length-1].slice(5);
      sched.push([mlab(r.m),y+': '+MON[m1-1]+(ks.length>1?' to '+MON[m2-1]:'')+' ('+ks.length+' month'+(ks.length>1?'s':'')+')',dlabel(monthMeeting(ks[0])||nthSun(+y,m1-1,3))+(ks.length>1?' to '+dlabel(monthMeeting(ks[ks.length-1])||nthSun(+y,m2-1,3)):''),fmt(due),fmt(paid),allFull?'Covered':'Part-paid',Object.keys(dates).join(', ')])});
    var next='',cy=+am.slice(0,4),cm=+am.slice(5);
    for(var n=0;n<2400&&!next;n++){cm++;if(cm>12){cm=1;cy++}if(cy>2200)break;var key=cy+'-'+pad(cm),d2=dueFor(r,key);if(d2>0&&paidFor(r,key)<d2-0.005)next=mlabel(key)}
    sum1.push([mlab(r.m),fmt(r.prepaid),String(cov.length),cov.length?cov[0]+(cov.length>1?' to '+cov[cov.length-1]:''):'None',part.join(', ')||'–',next||'None before 2200']);
    T.p+=r.prepaid});
  sec.push({h:'Prepaid by member (months after '+dlabel(c.asAt)+')',head:['Member','Prepaid (KES)','Months fully covered','Covered from–to','Part-paid month','Next month still to pay'],rows:sum1,foot:['Total',fmt(T.p),'','','','']});
  sec.push({h:'Schedule by month and meeting date',head:['Member','Month','Meeting date','Due (KES)','Paid (KES)','Position','Paid on'],rows:sched});
  var bat={},ord=[];S.payments.forEach(function(p){if(p.bid){if(!bat[p.bid]){bat[p.bid]=[];ord.push(p.bid)}bat[p.bid].push(p)}});
  var dep=ord.map(function(b){var ps=bat[b],d=ps[0].date,dm=d.slice(0,7),o={f:0,a:0,c:0,w:0};
    ps.forEach(function(p){if(p.kind==='fine')o.f+=p.amount;else if(p.month<dm)o.a+=p.amount;else if(p.month===dm)o.c+=p.amount;else o.w+=p.amount});
    var ms=ps.filter(function(p){return p.kind==='contribution'}).map(function(p){return p.month}).sort();
    return[dlabel(d),mlab(mem(ps[0].memberId)||{name:'(deleted)'}),fmt(o.f+o.a+o.c+o.w),fmt(o.f),fmt(o.a),fmt(o.c),fmt(o.w),ms.length?mlabel(ms[0])+(ms.length>1?' to '+mlabel(ms[ms.length-1]):''):'–']}).reverse();
  sec.push({h:'Lump-sum deposits and how each was spread',head:['Date','Member','Total (KES)','Fines','Overdue months','Month of deposit','Months ahead','Covers'],rows:dep});
  return{title:'Prepayments summary',sections:sec};
}
function settleFromPrepaid(mid,date){
  var c=calc(date),r=mrow(c,mid);if(!r)return 0;
  var take=r2(Math.min(r.finesOutstanding,r.prepaid));if(!(take>0))return 0;
  var am=date.slice(0,7),left=take;
  var ps=S.payments.filter(function(p){return p.memberId===mid&&p.kind==='contribution'&&p.month>am&&p.date<=date&&!p.offset}).sort(function(a,b){return a.month<b.month?1:a.month>b.month?-1:(a.date<b.date?1:-1)});
  ps.forEach(function(p){if(left<=0)return;var u=r2(Math.min(left,p.amount));p.amount=r2(p.amount-u);left=r2(left-u);p.note=(p.note?p.note+' · ':'')+'KES '+fmt(u)+' used for fines on '+date});
  S.payments=S.payments.filter(function(p){return !(p.kind==='contribution'&&p.amount<=0.004)});
  var used=r2(take-left);
  if(used>0){addPay({memberId:mid,kind:'fine',amount:used,date:date,note:'Settled from prepayment'});logc('KES '+fmt(used)+' of fines settled from prepayment for '+nm(mid))}
  return used;
}
var assetsNS=null,docFolder='',docDraft={k:'',rid:'',folder:'',note:'',date:''},docLink=null,docQ='';
var DOCK=[['','Not linked to a transaction'],['pay','A payment or fine received'],['exp','An expense'],['inc','Other income'],['bank','A bank deposit'],['asset','An asset'],['mem','A member']];
var DOCFOLDER={pay:'f-pay',exp:'f-exp',inc:'f-inc',bank:'f-bank',asset:'f-asset',mem:'f-mem'};
var DOCEXT={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',pdf:'application/pdf',csv:'text/csv',txt:'text/plain',md:'text/markdown',json:'application/json',mp4:'video/mp4',webm:'video/webm'};
function docsFor(k,id){return S.docs.filter(function(d){return d.link&&d.link.k===k&&d.link.id===id})}
function docBtns(k,id){
  if(!k||!id)return '';var n=docsFor(k,id).length;
  return (n?'<button type="button" class="btn ghost sm" data-act="docsfor" data-k="'+k+'" data-id="'+esc(id)+'">Documents ('+n+')</button> ':'')+'<button type="button" class="btn ghost sm adm" data-act="attach" data-k="'+k+'" data-id="'+esc(id)+'">Attach</button>';
}
function linkLabel(l){
  if(!l||!l.k)return '';
  if(l.k==='pay'){var p=S.payments.filter(function(x){return x.id===l.id})[0];return p?nm(p.memberId)+' · '+payLabel(p)+' · KES '+fmt(p.amount)+' · '+dshort(p.date):'(payment deleted)'}
  if(l.k==='exp'){var e=S.expenses.filter(function(x){return x.id===l.id})[0];return e?'Expense · '+(e.category||'')+(e.desc?' · '+e.desc:'')+' · KES '+fmt(e.amount)+' · '+dshort(e.date):'(expense deleted)'}
  if(l.k==='inc'){var i=S.income.filter(function(x){return x.id===l.id})[0];return i?'Income · '+(i.category||'')+(i.desc?' · '+i.desc:'')+' · KES '+fmt(i.amount)+' · '+dshort(i.date):'(income deleted)'}
  if(l.k==='bank'){var b=S.bankings.filter(function(x){return x.id===l.id})[0];return b?'Bank deposit · KES '+fmt(b.amount)+' · '+dshort(b.date)+(b.ref?' · '+b.ref:''):'(deposit deleted)'}
  if(l.k==='asset'){var a=S.assets.filter(function(x){return x.id===l.id})[0];return a?'Asset · '+a.name:'(asset deleted)'}
  if(l.k==='mem'){var m=mem(l.id);return m?'Member · '+mlab(m):'(member deleted)'}
  return '';
}
function linkOptions(k,sel){
  var L=[];
  if(k==='pay')L=S.payments.filter(function(p){return !p.offset}).slice().reverse().slice(0,80).map(function(p){return[p.id,linkLabel({k:'pay',id:p.id})]});
  else if(k==='exp')L=S.expenses.slice().reverse().slice(0,80).map(function(e){return[e.id,linkLabel({k:'exp',id:e.id})]});
  else if(k==='inc')L=S.income.slice().reverse().slice(0,80).map(function(i){return[i.id,linkLabel({k:'inc',id:i.id})]});
  else if(k==='bank')L=S.bankings.slice().reverse().slice(0,80).map(function(b){return[b.id,linkLabel({k:'bank',id:b.id})]});
  else if(k==='asset')L=S.assets.map(function(a){return[a.id,linkLabel({k:'asset',id:a.id})]});
  else if(k==='mem')L=S.members.map(function(m){return[m.id,linkLabel({k:'mem',id:m.id})]});
  if(sel&&!L.some(function(x){return x[0]===sel}))L.unshift([sel,linkLabel({k:k,id:sel})]);
  return L.map(function(x){return '<option value="'+esc(x[0])+'"'+(x[0]===sel?' selected':'')+'>'+esc(x[1])+'</option>'}).join('');
}
function folderName(id){var f=S.folders.filter(function(x){return x.id===id})[0];return f?f.name:'Other documents'}
function fsize(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB'}
function blobDataUrl(b){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(r.result)};r.onerror=rej;r.readAsDataURL(b)})}
function fetchDoc(d){return fetch('/_blob/'+d.aid).then(function(r){if(!r.ok)throw new Error('http');return r.blob()})}
function printSheetHtml(items,title){
  var css='@page{size:A4;margin:14mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:0}.pg{page-break-after:always;padding:4mm 0}.pg:last-child{page-break-after:auto}h1{font-size:15pt;margin:0 0 2mm}p{margin:0 0 1.5mm;font-size:10pt;color:#333}img{display:block;max-width:100%;max-height:230mm;margin:4mm auto 0;border:1px solid #bbb}.note{font-size:9pt;color:#555;margin-top:6mm}';
  var b='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+css+'</style></head><body>';
  items.forEach(function(it){b+='<div class="pg"><h1>'+esc(it.d.name)+'</h1><p>'+esc(S.settings.name)+' · '+esc(folderName(it.d.folder))+' · '+dlabel(it.d.date)+'</p>'+(it.d.link&&it.d.link.k?'<p>For: '+esc(linkLabel(it.d.link))+'</p>':'')+(it.d.note?'<p>Note: '+esc(it.d.note)+'</p>':'')+'<img src="'+it.url+'" alt="'+esc(it.d.name)+'"></div>'});
  return b+'</body></html>';
}
function docPrintSheet(list,fname){
  var imgs=list.filter(function(d){return /^image\//.test(d.type)}),skip=list.length-imgs.length;
  if(!imgs.length)return toast('Only photos can be printed from here. Download a PDF and print it from your device');
  toast('Preparing print sheet…');
  Promise.all(imgs.map(function(d){return fetchDoc(d).then(blobDataUrl).then(function(u){return{d:d,url:u}})})).then(function(items){
    save(fname,printSheetHtml(items,'Supporting documents'));
    if(skip)toast(skip+' file'+(skip>1?'s are':' is')+' not a photo, so not included. Download '+(skip>1?'them':'it')+' separately');
  }).catch(function(){toast('Could not read the files. Try again')});
}
function docRow(d){
  var isImg=/^image\//.test(d.type),u=esc('/_blob/'+encodeURIComponent(d.aid));
  return '<li style="align-items:flex-start;gap:10px"><span style="display:flex;gap:10px;align-items:flex-start;min-width:0">'+
    (isImg?'<a href="'+u+'" target="_blank" rel="noopener"><img src="'+u+'" alt="" width="56" height="56" style="object-fit:cover;border-radius:6px;border:1px solid var(--line)"></a>':'<span class="chip" style="min-width:48px;justify-content:center">'+esc((d.name.split('.').pop()||'FILE').toUpperCase().slice(0,4))+'</span>')+
    '<span style="min-width:0;overflow-wrap:anywhere"><b>'+esc(d.name)+'</b><br><span class="muted small">'+esc(folderName(d.folder))+' · '+dlabel(d.date)+' · '+fsize(d.size||0)+'</span>'+(d.note?'<br><span class="small">'+esc(d.note)+'</span>':'')+(d.link&&d.link.k?'<br><span class="muted small">For: '+esc(linkLabel(d.link))+'</span>':'')+'</span></span>'+
    '<span class="row"><a class="btn ghost sm" href="'+u+'" target="_blank" rel="noopener">Open</a><button type="button" class="btn sm" data-act="docdl" data-id="'+esc(d.id)+'">Download</button>'+(isImg?'<button type="button" class="btn ghost sm" data-act="docprint" data-id="'+esc(d.id)+'">Print copy</button>':'')+'<button type="button" class="btn danger sm adm" data-act="docdel" data-id="'+esc(d.id)+'">'+(confirmKey==='d'+d.id?'Press again':'Delete')+'</button></span></li>';
}
function vDocs(c){
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">Documents</h2><span class="muted small">'+S.docs.length+' file'+(S.docs.length===1?'':'s')+' in '+S.folders.length+' folders</span></div>';
  // upload
  if(isAdmin){
    h+='<div class="card adm">';
    if(!assetsNS)h+='<p class="muted" style="margin:0">Uploading is available to the treasurer or moderator when the dashboard is opened from Claude with Editor access. Documents already uploaded can still be opened.</p>';
    else{
      var dk=docDraft.k||'';
      h+='<h3 style="margin-top:0">Upload a supporting document</h3><form class="f" data-form="docupload">'+
        '<label class="wide">Folder<select id="doc-folder" name="folder"><option value="">Choose automatically</option>'+S.folders.map(function(f){return '<option value="'+f.id+'"'+(docDraft.folder===f.id?' selected':'')+'>'+esc(f.name)+'</option>'}).join('')+'</select></label>'+
        '<label class="wide">This document supports<select id="doc-k" name="k">'+DOCK.map(function(x){return '<option value="'+x[0]+'"'+(x[0]===dk?' selected':'')+'>'+x[1]+'</option>'}).join('')+'</select></label>'+
        (dk?'<label class="wide">Which one<select id="doc-rid" name="rid">'+linkOptions(dk,docDraft.rid)+'</select></label>':'')+
        '<label>Date on the document<input id="doc-date" name="date" type="date" value="'+(docDraft.date||ASAT)+'"></label>'+
        '<label>Note (optional)<input id="doc-note" name="note" type="text" value="'+esc(docDraft.note||'')+'" placeholder="Receipt no., who paid…"></label>'+
        '<label class="wide">File<input type="file" id="doc-file" name="file" accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.csv,.txt,.md,.json,.mp4,.webm,image/*,application/pdf" required></label>'+
        '<div class="wide"><button class="btn" type="submit">Upload</button></div></form>'+
        '<p class="muted small" style="margin:8px 0 0">Photos (take one with your phone), PDF, CSV and text files up to 20 MB. Word and Excel files cannot be stored here: save them as PDF first.</p>';
    }
    h+='</div>';
  }
  h+='</section>';
  // folders or list
  var list=S.docs.slice().sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:0});
  if(docLink){
    var ll=list.filter(function(d){return d.link&&d.link.k===docLink.k&&d.link.id===docLink.id});
    h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">Documents for one transaction</h2><button type="button" class="btn ghost sm" data-act="docback">Back to folders</button></div><div class="card"><p class="muted small" style="margin:0 0 6px">'+esc(linkLabel(docLink))+'</p>'+(ll.length?'<div class="row" style="margin-bottom:8px"><button type="button" class="btn ghost sm" data-act="docprintall">Print all photos shown here</button></div><ul class="list">'+ll.map(docRow).join('')+'</ul>':'<p class="muted" style="margin:0">No documents yet.</p>')+'</div></section>';
    return h;
  }
  if(!docFolder){
    h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">Folders</h2></div><div class="grid tiles">'+S.folders.map(function(f){var n=S.docs.filter(function(d){return d.folder===f.id}).length;return '<button type="button" class="card" style="text-align:left;cursor:pointer" data-act="docfolder" data-id="'+f.id+'"><span class="eyebrow">Folder</span><br><b>'+esc(f.name)+'</b><br><span class="muted small">'+n+' file'+(n===1?'':'s')+'</span></button>'}).join('')+'<button type="button" class="card" style="text-align:left;cursor:pointer" data-act="docfolder" data-id="all"><span class="eyebrow">Everything</span><br><b>All documents</b><br><span class="muted small">'+S.docs.length+' files</span></button></div>';
    h+='<div class="card adm" style="margin-top:12px"><form class="f" data-form="folderadd"><label class="wide">New folder<input name="name" type="text" required maxlength="60" placeholder="e.g. Land documents"></label><div class="wide"><button class="btn ghost" type="submit">Add folder</button></div></form></div></section>';
    return h;
  }
  var q=docQ.trim().toLowerCase(),fl=docFolder==='all'?list:list.filter(function(d){return d.folder===docFolder});
  if(q)fl=fl.filter(function(d){return (d.name+' '+(d.note||'')+' '+linkLabel(d.link)+' '+folderName(d.folder)).toLowerCase().indexOf(q)>=0});
  var fo=S.folders.filter(function(f){return f.id===docFolder})[0];
  h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">'+(docFolder==='all'?'All documents':esc(fo?fo.name:'Folder'))+'</h2><button type="button" class="btn ghost sm" data-act="docback">Back to folders</button></div><div class="card"><label class="wide" style="display:block;margin-bottom:8px">Search<input id="doc-q" type="search" value="'+esc(docQ)+'" placeholder="File name, note or transaction"></label>'+(fl.length?'<div class="row" style="margin-bottom:8px"><button type="button" class="btn ghost sm" data-act="docprintall">Print all photos shown here</button></div><ul class="list">'+fl.map(docRow).join('')+'</ul>':'<p class="muted" style="margin:0">Nothing here yet.</p>')+
    (fo&&!/^f-/.test(fo.id)&&!S.docs.some(function(d){return d.folder===fo.id})?'<div class="row adm" style="margin-top:10px"><button type="button" class="btn danger sm" data-act="folderdel" data-id="'+fo.id+'">'+(confirmKey==='fd'+fo.id?'Press again':'Delete this empty folder')+'</button></div>':'')+'</div></section>';
  return h;
}
function depRows(steps){
  var out=[],g=null;
  steps.forEach(function(s){
    if(!s.far){g=null;out.push(s);return}
    var y=s.key.slice(0,4);
    if(!g||g.y!==y){g={grp:1,y:y,n:0,amt:0,first:s,last:s,part:false};out.push(g)}
    g.n++;g.amt=r2(g.amt+s.amt);g.last=s;if(!s.full)g.part=true;
    g.label=y+': '+MON[+g.first.key.slice(5)-1]+(g.n>1?' to '+MON[+g.last.key.slice(5)-1]:'')+' ('+g.n+' month'+(g.n>1?'s':'')+(g.part?', last one part-paid':'')+')';
    g.meet=dlabel(g.first.meet)+(g.n>1?' to '+dlabel(g.last.meet):'');
  });
  return out;
}
function vCollect(c){
  var st=S.settings,MS=c.MS;
  if(!colMonth||!MS.some(function(M){return M.key===colMonth}))colMonth=(MS.filter(function(M){return M.key===c.asAt.slice(0,7)})[0]||MS[0]).key;
  if(!colDate)colDate=ASAT;
  var h='<section class="blk adm"><div class="sec-h"><h2 style="margin:0">Monthly contributions window</h2><span class="muted small">Record a whole month in one go</span></div><div class="card">';
  h+='<form class="f" data-form="colsave"><label>Month<select id="col-mo" name="month">'+MS.map(function(M){return '<option value="'+M.key+'"'+(M.key===colMonth?' selected':'')+'>'+M.label+' '+st.year+'</option>'}).join('')+'</select></label><label>Date received<input id="col-date" name="date" type="date" value="'+colDate+'" required></label>';
  var rows=c.rows.filter(function(r){var x=r.cells[colMonth];return x&&x.due>0&&x.status!=='na'});
  h+='<div class="wide scroll"><table class="tbl"><thead><tr><th>Member</th><th class="r">Due</th><th class="r">Paid</th><th class="r">Balance</th><th class="r">Received now</th></tr></thead><tbody>'+
    (rows.length?rows.map(function(r){var x=r.cells[colMonth],bal=Math.max(0,r2(x.due-x.paid));
      return '<tr><td>'+esc(mlab(r.m))+(r.prepaid>0?' <span class="chip info">Prepaid '+fmt(r.prepaid)+'</span>':'')+'</td><td class="r">'+fmt(x.due)+'</td><td class="r">'+fmt(x.paid)+'</td><td class="r">'+(bal?'<b>'+fmt(bal)+'</b>':'<span class="chip good">Paid</span>')+'</td><td class="r"><input type="number" inputmode="decimal" min="0" step="any" name="a_'+r.m.id+'" data-col="'+r.m.id+'" data-bal="'+bal+'" value="'+esc(colDraft[r.m.id]||'')+'" style="width:92px;text-align:right" aria-label="Amount received from '+esc(r.m.name)+'"></td></tr>'}).join(''):'<tr><td colspan="5" class="muted">No member owes a contribution for this month.</td></tr>')+'</tbody></table></div>';
  h+='<div class="wide row"><button class="btn" type="submit">Save payments</button><button type="button" class="btn ghost" data-act="colfill">Fill in the balances</button></div></form><p class="muted small" style="margin-top:8px">Leave a row empty to skip it. The date received decides whether a payment is on time. To spread extra money into later months, use the lump-sum box below. Mistakes are corrected under Recent entries.</p></div></section>';
  // prepayment
  var act=S.members.filter(function(m){return !m.exitDate});
  h+='<section class="blk adm"><div class="sec-h"><h2 style="margin:0">Prepayment or lump-sum deposit</h2><span class="muted small">Fines first, then arrears, then forward month by month</span></div><div class="card"><form class="f" data-form="depprev"><label>Member<select id="dp-m" name="member">'+act.map(function(m){return '<option value="'+m.id+'"'+(depDraft&&depDraft.mid===m.id?' selected':'')+'>'+esc(mlab(m))+'</option>'}).join('')+'</select></label><label>Amount received (KES)<input id="dp-a" name="amount" type="number" inputmode="decimal" min="1" step="any" required value="'+(depDraft?depDraft.amount:'')+'"></label><label>Date received<input id="dp-d" name="date" type="date" value="'+(depDraft?depDraft.date:ASAT)+'" required></label><label>Note (optional)<input id="dp-n" name="note" type="text" value="'+esc(depDraft?depDraft.note:'')+'"></label><div class="wide"><button class="btn" type="submit">Show how it will be spread</button></div></form>';
  if(depDraft){
    var A=allocateDeposit(depDraft.mid,depDraft.amount,depDraft.date);
    if(A){
      h+='<h3 style="margin-top:14px">'+esc(nm(depDraft.mid))+': KES '+fmt(depDraft.amount)+'</h3><div class="scroll"><table class="tbl"><thead><tr><th>Goes to</th><th>Meeting</th><th class="r">KES</th></tr></thead><tbody>'+
        (A.steps.length?depRows(A.steps).map(function(s){return s.grp?'<tr><td>'+esc(s.label)+' <span class="chip info">Ahead</span></td><td>'+esc(s.meet)+'</td><td class="r">'+fmt(s.amt)+'</td></tr>':'<tr><td>'+(s.t==='fine'?'<b>Fines owed</b> (netted first)':esc(s.label)+(s.arrears?' <span class="chip bad">Arrears</span>':s.future?' <span class="chip info">Ahead</span>':'')+(s.full?'':' <span class="chip warn">Part</span>'))+'</td><td>'+(s.meet?dshort(s.meet):'')+'</td><td class="r">'+fmt(s.amt)+'</td></tr>'}).join(''):'<tr><td colspan="3" class="muted">Nothing is due to be paid.</td></tr>')+'</tbody><tfoot><tr><td colspan="2">To be recorded</td><td class="r">'+fmt(A.total)+'</td></tr></tfoot></table></div>';
      if(A.left>0)h+='<p class="muted small" style="margin-top:6px"><b>KES '+fmt(A.left)+' is left over.</b> Every month up to the year 2200 is already covered, so this part is not recorded.</p>';
      h+='<div class="row" style="margin-top:10px">'+(A.total>0?'<button type="button" class="btn" data-act="depconfirm">Confirm and record KES '+fmt(A.total)+'</button>':'')+'<button type="button" class="btn ghost" data-act="depcancel">Cancel</button></div>';
    }
  }
  h+='</div></section>';
  // settle fines from prepayments
  var sf=c.rows.filter(function(r){return r.finesOutstanding>0&&r.prepaid>0});
  h+='<section class="blk adm"><div class="sec-h"><h2 style="margin:0">Settle fines from prepayments</h2><span class="muted small">For fines charged after the money was paid ahead</span></div><div class="card">'+(sf.length?'<div class="scroll"><table class="tbl"><thead><tr><th>Member</th><th class="r">Fines owed</th><th class="r">Prepaid</th><th class="r">Will be used</th><th></th></tr></thead><tbody>'+sf.map(function(r){return '<tr><td>'+esc(mlab(r.m))+'</td><td class="r">'+fmt(r.finesOutstanding)+'</td><td class="r">'+fmt(r.prepaid)+'</td><td class="r"><b>'+fmt(Math.min(r.finesOutstanding,r.prepaid))+'</b></td><td><button type="button" class="btn sm" data-act="setfines" data-id="'+r.m.id+'">Settle</button></td></tr>'}).join('')+'</tbody></table></div><div class="row" style="margin-top:8px"><button type="button" class="btn" data-act="setfinesall">Settle all</button></div><p class="muted small" style="margin:8px 0 0">The fine is paid from the member\'s prepaid money, starting with the furthest month, so that month becomes due again. The total cash does not change. Use Correct under Recent entries if you need to undo it.</p>':'<p class="muted" style="margin:0">No member has both fines owed and money paid ahead. Fines that are charged later, such as lateness, absence or late payment, will appear here when they apply to a member who has prepaid.</p>')+'</div></section>';
  // prepaid summary
  var PP=buildPrepaid(c);
  h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">Prepayments summary</h2><span class="muted small">Money paid ahead and where it was spread</span></div><div class="card"><div class="grid tiles">'+tile('Paid in advance',kes(c.T.prepaid),'Months after '+dlabel(c.asAt))+tile('Members paying ahead',String(c.rows.filter(function(r){return r.prepaid>0}).length),'')+tile('Lump-sum deposits',String(PP.sections[2].rows.length),'')+'</div>'+(c.T.prepaid>0||PP.sections[2].rows.length?PP.sections.map(secHtml).join('')+'<div class="row" style="margin-top:10px"><button type="button" class="btn ghost sm" data-act="preprep">Open as a report to print, share or download</button></div>':'<p class="muted" style="margin:10px 0 0">Nobody has paid ahead yet. Use the lump-sum box above to record a prepayment.</p>')+'</div></section>';
  // recent entries and corrections
  var money=S.payments.filter(function(p){return !p.offset}).slice().reverse();
  var batches={},order=[];money.forEach(function(p){if(p.bid){if(!batches[p.bid]){batches[p.bid]=[];order.push(p.bid)}batches[p.bid].push(p)}});
  h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">Recent entries and corrections</h2><span class="muted small">Edit a payment, move it to another member, or delete it</span></div><div class="card">';
  if(order.length){h+='<h3 style="margin-top:0">Lump-sum deposits</h3><ul class="list">'+order.slice(0,8).map(function(b){var ps=batches[b],t=sum(ps,function(p){return p.amount});return '<li><span><b>'+esc(nm(ps[0].memberId))+'</b> · KES '+fmt(t)+'<br><span class="muted small">'+dlabel(ps[0].date)+' · '+ps.length+' entries spread forward'+(ps[0].note&&ps[0].note.indexOf('Lump sum deposit: ')===0?' · '+esc(ps[0].note.slice(18)):'')+'</span></span><span class="row adm"><button type="button" class="btn danger sm" data-act="delbatch" data-id="'+b+'">'+(confirmKey==='b'+b?'Press again to reverse':'Reverse deposit')+'</button></span></li>'}).join('')+'</ul><h3>Single payments</h3>'}
  var singles=money.filter(function(p){return !p.bid}).slice(0,12);
  h+=singles.length?'<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Member</th><th>For</th><th class="r">KES</th><th></th></tr></thead><tbody>'+singles.map(function(p){return '<tr><td>'+dshort(p.date)+'</td><td>'+esc(nm(p.memberId))+'</td><td class="wrapok">'+esc(payLabel(p))+'</td><td class="r">'+fmt(p.amount)+'</td><td><button type="button" class="btn ghost sm adm" data-act="editpay" data-id="'+p.id+'">Correct</button> '+docBtns('pay',p.id)+'</td></tr>'}).join('')+'</tbody></table></div>':'<p class="muted" style="margin:0">No payments yet.</p>';
  h+='</div></section>';
  return h;
}
var histY='all',histM='',histT='',histQ='';
function histRecords(){
  var o=[];
  S.payments.forEach(function(p){var m=mem(p.memberId);
    o.push({k:'pay',rid:p.id,date:p.date,type:p.offset?'Fine settled from refund':p.kind==='fine'?'Fine paid':p.kind==='joining'?'Joining payment':'Contribution',who:m?mlab(m):'(deleted member)',mid:p.memberId,desc:(p.kind==='contribution'?mlabel(p.month):'')+(p.note?(p.kind==='contribution'?' · ':'')+p.note:''),amt:p.amount,dir:p.offset?0:1,pid:p.id})});
  S.expenses.forEach(function(e){o.push({k:'exp',rid:e.id,date:e.date,type:'Expense',who:e.payee||'',mid:'',desc:(e.category||'')+(e.desc?' · '+e.desc:''),amt:e.amount,dir:-1})});
  S.income.forEach(function(i){o.push({k:'inc',rid:i.id,date:i.date,type:'Other income',who:'',mid:'',desc:(i.category||'')+(i.desc?' · '+i.desc:''),amt:i.amount,dir:1})});
  S.assets.forEach(function(a){o.push({k:'asset',rid:a.id,date:a.buyDate,type:'Asset bought',who:'',mid:'',desc:a.name,amt:a.cost,dir:-1});if(a.saleDate&&a.salePrice>0)o.push({k:'asset',rid:a.id,date:a.saleDate,type:'Asset sold',who:a.saleTo||'',mid:'',desc:a.name,amt:a.salePrice,dir:1})});
  S.bankings.forEach(function(b){o.push({k:'bank',rid:b.id,date:b.date,type:'Bank deposit',who:b.bank||'',mid:'',desc:b.ref||'',amt:b.amount,dir:0})});
  return o.filter(function(x){return x.date}).sort(function(a,b){return a.date<b.date?1:a.date>b.date?-1:0});
}
function histFiltered(all){
  var q=histQ.trim().toLowerCase();
  return all.filter(function(x){
    if(histY!=='all'&&x.date.slice(0,4)!==histY)return false;
    if(histM&&x.mid!==histM)return false;
    if(histT&&x.type!==histT)return false;
    if(q&&(x.who+' '+x.desc+' '+x.type).toLowerCase().indexOf(q)<0)return false;
    return true});
}
var HTYPES=['Contribution','Joining payment','Fine paid','Fine settled from refund','Other income','Asset sold','Expense','Asset bought','Bank deposit'];
function histTotals(L){var t={inn:0,out:0,bank:0,n:L.length};L.forEach(function(x){if(x.type==='Bank deposit')t.bank+=x.amt;else if(x.dir>0)t.inn+=x.amt;else if(x.dir<0)t.out+=x.amt});return t}
function buildHistory(){
  var all=histRecords(),L=histFiltered(all),t=histTotals(L);
  var f=[];if(histY!=='all')f.push('Year '+histY);if(histM)f.push(nm(histM));if(histT)f.push(histT);if(histQ.trim())f.push('"'+histQ.trim()+'"');
  var sec=[{h:'Summary',head:['Item','Details'],rows:[['Filter',f.length?f.join(', '):'All records'],['Records',String(t.n)],['Money in (KES)',fmt(t.inn)],['Money out (KES)',fmt(t.out)],['Banked (KES)',fmt(t.bank)]]}];
  sec.push({h:'Records',head:['Date','Member / name','Type','Details','In (KES)','Out (KES)'],rows:L.map(function(x){return[dlabel(x.date),x.who,x.type,x.desc,x.dir>0?fmt(x.amt):x.dir===0?(x.type==='Bank deposit'?'Banked '+fmt(x.amt):fmt(x.amt)):'',x.dir<0?fmt(x.amt):'']}),foot:['Totals','','','',fmt(t.inn),fmt(t.out)]});
  return{title:'Transaction history'+(histY!=='all'?' '+histY:''),sections:sec};
}
function vHistory(c){
  var all=histRecords(),yrs={};all.forEach(function(x){yrs[x.date.slice(0,4)]=1});yrs[String(S.settings.year)]=1;
  var ylist=Object.keys(yrs).sort().reverse();
  if(histY!=='all'&&!yrs[histY])histY='all';
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">History</h2><span class="muted small">Every record ever entered, by year, member and type</span></div><div class="card"><form class="f" onsubmit="return false">'+
    '<label>Year<select id="hist-y"><option value="all"'+(histY==='all'?' selected':'')+'>All years</option>'+ylist.map(function(y){return '<option'+(y===histY?' selected':'')+'>'+y+'</option>'}).join('')+'</select></label>'+
    '<label>Member<select id="hist-m"><option value="">Everyone</option>'+S.members.map(function(m){return '<option value="'+m.id+'"'+(m.id===histM?' selected':'')+'>'+esc(mlab(m))+(m.exitDate?' (left)':'')+'</option>'}).join('')+'</select></label>'+
    '<label>Type<select id="hist-t"><option value="">All types</option>'+HTYPES.map(function(t){return '<option'+(t===histT?' selected':'')+'>'+t+'</option>'}).join('')+'</select></label>'+
    '<label>Search<input id="hist-q" type="search" value="'+esc(histQ)+'" placeholder="Name, note or reference"></label></form></div></section>';
  // year at a glance
  var yrRecs=all.filter(function(x){return histY==='all'||x.date.slice(0,4)===histY}),grp={};
  yrRecs.forEach(function(x){var k=histY==='all'?x.date.slice(0,4):x.date.slice(0,7);var g=grp[k]=grp[k]||{con:0,fin:0,oth:0,sp:0,bk:0};
    if(x.type==='Contribution'||x.type==='Joining payment')g.con+=x.amt;else if(x.type==='Fine paid')g.fin+=x.amt;else if(x.type==='Other income'||x.type==='Asset sold')g.oth+=x.amt;else if(x.type==='Expense'||x.type==='Asset bought')g.sp+=x.amt;else if(x.type==='Bank deposit')g.bk+=x.amt});
  var keys=Object.keys(grp).sort(),G={con:0,fin:0,oth:0,sp:0,bk:0};
  h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">'+(histY==='all'?'Year by year':'Month by month, '+histY)+'</h2></div><div class="card">'+(keys.length?'<div class="scroll"><table class="tbl"><thead><tr><th>'+(histY==='all'?'Year':'Month')+'</th><th class="r">Contributions</th><th class="r">Fines paid</th><th class="r">Other income</th><th class="r">Spent</th><th class="r">Banked</th></tr></thead><tbody>'+keys.map(function(k){var g=grp[k];Object.keys(G).forEach(function(z){G[z]+=g[z]});return '<tr><td>'+(histY==='all'?k:mlabel(k))+'</td><td class="r">'+fmt(g.con)+'</td><td class="r">'+fmt(g.fin)+'</td><td class="r">'+fmt(g.oth)+'</td><td class="r">'+fmt(g.sp)+'</td><td class="r">'+fmt(g.bk)+'</td></tr>'}).join('')+'</tbody><tfoot><tr><td>Total</td><td class="r">'+fmt(G.con)+'</td><td class="r">'+fmt(G.fin)+'</td><td class="r">'+fmt(G.oth)+'</td><td class="r">'+fmt(G.sp)+'</td><td class="r">'+fmt(G.bk)+'</td></tr></tfoot></table></div>':'<p class="muted" style="margin:0">No records for this year.</p>')+'</div></section>';
  // records
  var L=histFiltered(all),t=histTotals(L),cap=150;
  h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">Records</h2><span class="muted small">'+t.n+' found · in KES '+fmt(t.inn)+' · out KES '+fmt(t.out)+'</span></div><div class="card"><div class="row" style="margin-bottom:8px"><button type="button" class="btn ghost sm" data-act="histrep">Open as a report to print, share or download</button></div>';
  h+=L.length?'<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Member / name</th><th>Type</th><th>Details</th><th class="r">KES</th><th></th></tr></thead><tbody>'+L.slice(0,cap).map(function(x){return '<tr><td>'+dshort(x.date)+' <span class="muted small">'+x.date.slice(0,4)+'</span></td><td>'+esc(x.who)+'</td><td>'+esc(x.type)+'</td><td class="wrapok">'+esc(x.desc)+'</td><td class="r"><span style="color:'+(x.dir<0?'var(--bad)':x.dir>0?'var(--good)':'var(--muted)')+'">'+(x.dir<0?'−':'')+fmt(x.amt)+'</span></td><td>'+(x.pid?'<button type="button" class="btn ghost sm adm" data-act="editpay" data-id="'+x.pid+'">Correct</button> ':'')+docBtns(x.k,x.rid)+'</td></tr>'}).join('')+'</tbody></table></div>'+(L.length>cap?'<p class="muted small" style="margin-top:6px">Showing the latest '+cap+' of '+L.length+'. Narrow the filters or open the report to see them all.</p>':''):'<p class="muted" style="margin:0">Nothing matches these filters.</p>';
  h+='</div></section>';
  // change log
  h+='<section class="blk"><div class="sec-h"><h2 style="margin:0">Change log</h2><span class="muted small">Who changed what, latest first</span></div><div class="card">'+(S.log.length?'<ul class="list">'+S.log.slice(0,40).map(function(e){return '<li><span>'+esc(e.m)+'</span><span class="muted small">'+dlabel(e.d)+'</span></li>'}).join('')+'</ul>':'<p class="muted" style="margin:0">No changes logged yet.</p>')+'</div></section>';
  return h;
}
function addDaysISO(d,n){var x=new Date(d+'T00:00:00');x.setDate(x.getDate()+n);return iso(x)}
function chkBanner(c){
  var I=dataChecks(c),a=I.filter(function(x){return x.sev!=='info'}).length;if(!a)return '';
  return '<section class="blk"><div class="card" style="border-color:var(--warn)"><b>'+a+' thing'+(a>1?'s need':' needs')+' checking.</b> Data problems such as missing contacts, members who left but are still active, or doubtful payments. <button type="button" class="btn sm" data-act="goto" data-t="checks">Review</button></div></section>';
}
function vChecks(c){
  var I=dataChecks(c),n={bad:0,warn:0,info:0};I.forEach(function(x){n[x.sev]++});
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">Data checks</h2><span class="muted small">Checked as at '+dlabel(c.asAt)+'. Updates as you fix things.</span></div>';
  h+='<div class="card"><div class="row"><span class="chip bad">'+n.bad+' errors</span><span class="chip warn">'+n.warn+' to check</span><span class="chip">'+n.info+' notes</span></div><p class="muted small" style="margin:8px 0 0">Looks for missing contacts, new members without payments, members who left but still have activity, no refund recorded, duplicates, payments to unknown members, future dates, members far behind, attendance not marked and cash or bank figures that do not agree.</p></div></section>';
  if(!I.length)return h+'<section class="blk"><div class="card"><span class="chip good">All clear</span> No problems found.</div></section>';
  h+='<section class="blk"><div class="card">'+I.map(function(x){
    return '<div style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="row between"><span><span class="chip '+(x.sev==='bad'?'bad':x.sev==='warn'?'warn':'')+'">'+(x.sev==='bad'?'Error':x.sev==='warn'?'Check':'Note')+'</span> <b>'+esc(x.title)+'</b></span>'+
      (x.act==='member'?'<button type="button" class="btn ghost sm" data-act="member" data-id="'+esc(x.id)+'">'+esc(x.label)+'</button>':x.act==='goto'?'<button type="button" class="btn ghost sm" data-act="goto" data-t="'+esc(x.id)+'">'+esc(x.label)+'</button>':'')+'</div><div class="muted small" style="margin-top:3px;overflow-wrap:anywhere">'+esc(x.detail)+'</div></div>'}).join('')+'</div></section>';
  return h;
}
function wkday(d){try{return new Date(d+'T00:00:00').toLocaleDateString('en-KE',{weekday:'long'})}catch(e){return ''}}
function remDates(){
  var y=+TODAY.slice(0,4),m=+TODAY.slice(5,7)-1,rd=nthSun(y,m,2);
  if(rd<TODAY){m++;if(m>11){m=0;y++}rd=nthSun(y,m,2)}
  var ry=+rd.slice(0,4),rm=+rd.slice(5,7)-1,mt=null;
  S.events.forEach(function(e){if(e.type==='Meeting'&&e.date>rd&&(!mt||e.date<mt.date))mt=e});
  return{rem:rd,meet:mt?mt.date:nthSun(ry,rm,3),meetTitle:mt?mt.title:'Monthly meeting',today:rd===TODAY}
}
function remindMsg(r,c,D){
  var st=S.settings,first=String(r.m.name).split(' ')[0]+(r.m.no?' ('+r.m.no+')':''),L=['Hello '+first+',','','Monthly reminder from *'+st.name+'*.','','*Your balance as at '+dlabel(c.asAt)+' (KES)*'];
  L.push('Contributions owed: '+fmt(r.arrears),'Fines owed: '+fmt(r.finesOutstanding),'*Total to pay: '+fmt(r.owed)+'*');
  if(r.owed<=0)L.push('You are up to date. Thank you!');
  L.push('Contributions are due by the '+st.dueDay+'th of each month.','','*Next meeting:* '+wkday(D.meet)+' '+dlabel(D.meet)+'. Please come on time (late KES '+st.mtgLate+', absent KES '+st.mtgAbsent+').');
  return L.join('\n');
}
function remBanner(c){
  var D=remDates();if(!D.today)return '';
  return '<section class="blk"><div class="card" style="border-color:var(--accent)"><b>Reminder day.</b> Today is the 2nd Sunday. Balances and the '+dlabel(D.meet)+' meeting are ready to send. <button type="button" class="btn sm" data-act="tab" data-t="reports">Open reminders</button></div></section>';
}
function vRemind(c){
  var D=remDates(),rows=c.rows.filter(function(r){return !r.m.exitDate}),st=S.settings;
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">Monthly reminders</h2><span class="muted small">Balance and next meeting</span></div><div class="card">';
  h+='<div class="grid two"><div><p class="eyebrow">Next reminder day (2nd Sunday)</p><b>'+wkday(D.rem)+' '+dlabel(D.rem)+'</b>'+(D.today?' <span class="chip warn">Today</span>':'')+'</div><div><p class="eyebrow">Next meeting (3rd Sunday)</p><b>'+wkday(D.meet)+' '+dlabel(D.meet)+'</b></div></div>';
  h+='<p class="muted small" style="margin:8px 0">Each member gets their own balance and the meeting date. The page cannot send messages by itself, so on reminder day open this tab and tap send for each member. You will see a banner on the Overview on that day.</p>';
  if(!rows.length)return h+'<div class="empty">No active members.</div></div></section>';
  var phones=rows.filter(function(r){return waNum(r.m.phone)}).map(function(r){return '+'+waNum(r.m.phone)});
  var emails=rows.filter(function(r){return r.m.email}).map(function(r){return r.m.email});
  var gm=['*'+st.name+'* monthly reminder','','Contributions are due by the '+st.dueDay+'th. Meeting: '+wkday(D.meet)+' '+dlabel(D.meet)+'.','Members owing money as at '+dlabel(c.asAt)+':'];
  var owing=rows.filter(function(r){return r.owed>0});owing.forEach(function(r){gm.push('• '+mlab(r.m)+': KES '+fmt(r.owed))});if(!owing.length)gm.push('None. Thank you all!');
  var gtxt=gm.join('\n'),subj=st.name+': monthly reminder and meeting on '+dlabel(D.meet);
  h+='<div class="row"><a class="btn" href="'+esc('https://wa.me/?text='+encodeURIComponent(gtxt))+'" target="_blank" rel="noopener">Post to the WhatsApp group</a>'+
    (emails.length?'<a class="btn ghost" href="'+esc('mailto:?bcc='+encodeURIComponent(emails.join(','))+'&subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(gtxt.replace(/\*/g,'')))+'" target="_blank" rel="noopener">Email everyone ('+emails.length+')</a>':'')+
    (phones.length?'<a class="btn ghost" href="'+esc('sms:'+phones.join(',')+'?body='+encodeURIComponent(gtxt.replace(/\*/g,'')))+'" target="_blank" rel="noopener">Text everyone ('+phones.length+')</a>':'')+'</div>';
  h+='<div class="scroll" style="margin-top:10px"><table class="tbl"><thead><tr><th>Member</th><th class="r">Owes</th><th>Send</th></tr></thead><tbody>'+rows.map(function(r){
    var t=remindMsg(r,c,D),n=waNum(r.m.phone),btn=[];
    if(n){btn.push('<a class="btn sm" href="'+esc(waUrl(r.m.phone,t))+'" target="_blank" rel="noopener">WhatsApp</a>');btn.push('<a class="btn ghost sm" href="'+esc('sms:+'+n+'?body='+encodeURIComponent(t.replace(/\*/g,'')))+'" target="_blank" rel="noopener">SMS</a>')}
    if(r.m.email)btn.push('<a class="btn ghost sm" href="'+esc('mailto:'+r.m.email+'?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(t.replace(/\*/g,'')))+'" target="_blank" rel="noopener">Email</a>');
    if(!btn.length)btn.push('<button type="button" class="btn ghost sm" data-act="member" data-id="'+r.m.id+'">Add phone or email</button>');
    return '<tr><td><b>'+esc(mlab(r.m))+'</b></td><td class="r">'+(r.owed>0?'<b style="color:var(--bad)">'+fmt(r.owed)+'</b>':fmt(0))+'</td><td><div class="row">'+btn.join('')+'</div></td></tr>'}).join('')+'</tbody></table></div>';
  h+='<p class="muted small" style="margin-top:8px">Meetings are set to the 3rd Sunday of every month in the Calendar. Change a date there and the reminder follows it. "Email everyone" and "Text everyone" send one general message with the list of members owing; use the buttons in each row for a personal balance.</p></div></section>';
  return h;
}
function vWaSend(c){
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">Send on WhatsApp</h2><span class="muted small">Opens WhatsApp with the message ready. You press send.</span></div><div class="card">';
  h+='<h3 style="margin-top:0">To the group or any contact</h3><div class="row">'+
    [['members','Contribution summary'],['defaulters','Defaulters summary'],['full','Full dashboard summary'],['summary','Overall summary']].map(function(x){
      var R=buildReport(x[0],c,repMem),t=reportText(R,c,1700);return '<a class="btn ghost" href="'+esc('https://wa.me/?text='+encodeURIComponent(t))+'" target="_blank" rel="noopener">'+x[1]+'</a>'}).join('')+'</div>';
  h+='<p class="muted small" style="margin:6px 0 0">In WhatsApp, choose the group or contact to send to.</p>';
  h+='<h3 style="margin-top:16px">To each member directly</h3>';
  var rows=c.rows.filter(function(r){return !r.m.exitDate});
  if(!rows.length)return h+'<div class="empty">No active members yet.</div></div></section>';
  h+='<div class="scroll"><table class="tbl"><thead><tr><th>Member</th><th class="r">Owes</th><th>Send</th></tr></thead><tbody>'+rows.map(function(r){
    var ok=!!waNum(r.m.phone);
    return '<tr><td><b>'+esc(mlab(r.m))+'</b><br><span class="muted small">'+(ok?esc(r.m.phone):'No valid phone number')+'</span></td><td class="r">'+(r.owed>0?'<b style="color:var(--bad)">'+fmt(r.owed)+'</b>':fmt(0))+'</td><td>'+
    (ok?'<div class="row"><a class="btn ghost sm" href="'+esc(waUrl(r.m.phone,memberMsg(r,c,'stmt')))+'" target="_blank" rel="noopener">Statement</a>'+(r.owed>0?'<a class="btn sm" href="'+esc(waUrl(r.m.phone,memberMsg(r,c,'remind')))+'" target="_blank" rel="noopener">Reminder</a>':'')+'<a class="btn ghost sm" href="'+esc(waUrl(r.m.phone,reportText(buildReport('statement',c,r.m.id),c,1700)))+'" target="_blank" rel="noopener">Full statement</a></div>'
      :'<button type="button" class="btn ghost sm" data-act="member" data-id="'+r.m.id+'">Add number</button>')+'</td></tr>'}).join('')+'</tbody></table></div>';
  var D=rows.filter(function(r){return r.owed>0&&waNum(r.m.phone)});
  h+='<p class="muted small" style="margin-top:8px">'+(D.length?D.length+' member'+(D.length>1?'s owe':' owes')+' money and can be reminded above. ':'No member with a phone number owes money. ')+'WhatsApp does not allow one tap to message many people, so each member opens separately. Numbers starting 07 or 01 are treated as Kenyan (+254). Add or fix a number from the Members tab.</p></div></section>';
  return h;
}
function vReports(c,list,heading){
  var sepOK=(!list||list===REPORTS);list=list||REPORTS;heading=heading||'Reports';var SEP=sepOK?sepList(c):[];if(!list.some(function(x){return x[0]===repType})&&!SEP.some(function(x){return x[0]===repType}))repType=list[0][0];
  if(!repMem||!mem(repMem))repMem=S.members[0]?S.members[0].id:'';
  var R=buildReport(repType,c,repMem),txt=reportText(R,c,1700);
  var subj=S.settings.name+': '+R.title+' as at '+dlabel(c.asAt);
  var wa='https://wa.me/?text='+encodeURIComponent(txt),mail='mailto:?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(reportText(R,c,1700).replace(/\*/g,''));
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">'+heading+'</h2><span class="muted small">Figures are as at '+dlabel(c.asAt)+'. Change the "As at" date at the top to report on another day.</span></div>';
  h+='<div class="card"><form class="f" onsubmit="return false"><label>Report<select id="rep-type">'+list.map(function(x){return '<option value="'+x[0]+'"'+(x[0]===repType?' selected':'')+'>'+x[1]+'</option>'}).join('')+(SEP.length?'<optgroup label="Separate reports, one topic each">'+SEP.map(function(x){return '<option value="'+esc(x[0])+'"'+(x[0]===repType?' selected':'')+'>'+esc(x[1])+'</option>'}).join('')+'</optgroup>':'')+'</select></label>'+(repType==='statement'?'<label>Member<select id="rep-mem">'+memOpts(repMem)+'</select></label>':'')+((repType==='monthly'||repType==='is_month')?'<label>Month<select id="rep-month">'+c.MS.map(function(M){return '<option value="'+M.key+'"'+((repMonth||c.asAt.slice(0,7))===M.key?' selected':'')+'>'+MONL[M.i]+' '+S.settings.year+'</option>'}).join('')+'</select></label>':'')+'</form>';
  h+='<div class="row" style="margin-top:12px"><button type="button" class="btn" data-act="repview">View report</button><a class="btn ghost" href="'+esc(wa)+'" target="_blank" rel="noopener">Share on WhatsApp</a><a class="btn ghost" href="'+esc(mail)+'" target="_blank" rel="noopener">Email</a><button type="button" class="btn ghost" data-act="repcopy">Copy text</button><button type="button" class="btn ghost" data-act="reppdf">Download PDF</button><button type="button" class="btn ghost" data-act="repdocx">Download Word</button><button type="button" class="btn ghost" data-act="repxlsx">Download Excel</button><button type="button" class="btn ghost" data-act="rephtml">Download for printing</button><button type="button" class="btn ghost" data-act="repcsv">Download CSV</button></div>';
  if(list===STMTS)h+='<p class="muted small" style="margin-top:8px"><b>Basis:</b> cash basis. Income and expenditure are counted when money is received or paid. Amounts members still owe are shown separately and are not counted as income. Refunds to exiting members are shown below the surplus because they return members\' own money. Buying an asset is not an expense, it appears on the balance sheet at cost.</p>';
  h+='<p class="muted small" style="margin-top:8px">WhatsApp opens with the report text ready to send to a person or group. If Email does not open your mail app, use Copy text and paste it into an email. Download PDF, Word or Excel to save a finished file you can print, attach or edit. All three are laid out for A4 printing, and wide reports print sideways. "Download for printing" gives a web page you can also print.</p></div></section>';
  h+='<section class="blk"><div class="card"><h2 style="margin-bottom:2px">'+esc(R.title)+'</h2><p class="muted small" style="margin-bottom:10px">'+esc(S.settings.name)+' · as at '+dlabel(c.asAt)+'</p>'+R.sections.map(function(s){
    return '<h3 style="margin-top:14px">'+esc(s.h)+'</h3>'+(s.rows.length?'<div class="scroll"><table class="tbl"><thead><tr>'+s.head.map(function(x,i){return '<th'+(i>0?' class="r"':'')+'>'+esc(x)+'</th>'}).join('')+'</tr></thead><tbody>'+s.rows.map(function(r){return '<tr>'+r.map(function(v,i){return '<td'+(i>0&&/^-?[\d,]+(\.\d+)?$/.test(v)?' class="r"':'')+'>'+esc(v)+'</td>'}).join('')+'</tr>'}).join('')+'</tbody>'+(s.foot?'<tfoot><tr>'+s.foot.map(function(v,i){return '<td'+(i>0?' class="r"':'')+'>'+esc(v)+'</td>'}).join('')+'</tr></tfoot>':'')+'</table></div>':'<p class="muted small">None</p>');
  }).join('')+'</div></section>';
  h+=vRemind(c)+vWaSend(c);
  return h;
}
function payLabel(p){return p.kind==='fine'?'Fine payment':p.kind==='joining'?'Joining contribution (earlier years and extra)':'Contribution, '+mlabel(p.month)}
function chatTime(t){try{return new Date(t).toLocaleString('en-KE',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}catch(e){return ''}}
function chatHtml(){
  if(!chatMsgs.length)return '<div class="empty">No messages yet. Ask the first question below.</div>';
  return chatMsgs.map(function(m){
    var mine=m.uid===myId,nm0=mine?'You':(chatNames[m.uid]||'Member');
    return '<div style="padding:9px 0;border-bottom:1px solid var(--line)"><div class="row between"><span><b>'+esc(nm0)+'</b>'+(m.adm?' <span class="chip info">Treasurer or moderator</span>':'')+(m.q?(m.done?' <span class="chip good">Answered</span>':' <span class="chip warn">Question</span>'):'')+'</span><span class="muted small">'+chatTime(m.at)+'</span></div><div style="white-space:pre-wrap;overflow-wrap:anywhere;margin-top:3px">'+esc(m.t)+'</div>'+
      ((isAdmin&&m.q&&!m.done)||(isAdmin||mine)?'<div class="row" style="margin-top:6px">'+(isAdmin&&m.q&&!m.done?'<button type="button" class="btn ghost sm" data-act="chatdone" data-uid="'+esc(m.uid)+'" data-id="'+esc(m.id)+'">Mark answered</button>':'')+((isAdmin||mine)?'<button type="button" class="btn danger sm" data-act="chatdel" data-uid="'+esc(m.uid)+'" data-id="'+esc(m.id)+'">Delete</button>':'')+'</div>':'')+'</div>';
  }).join('');
}
function paintChat(){
  var el=$('#chat-list');if(tab!=='chat'||!el)return;
  var near=el.scrollHeight-el.scrollTop-el.clientHeight<80;
  el.innerHTML=chatHtml();if(near)el.scrollTop=el.scrollHeight;
}
function vChat(){
  var can=!!dbNS;
  return '<section class="blk"><div class="sec-h"><h2 style="margin:0">Chat and queries</h2><span class="muted small">Ask the treasurer a question or talk with other members. Everyone who can open this page can read it.</span></div><div class="card">'+(chatErr?'<div class="row between" style="margin-bottom:8px"><span class="chip bad">'+esc(chatErr)+'</span><button type="button" class="btn ghost sm" data-act="chatretry">Try again</button></div>':'')+(dbNS&&!myId?'<p class="muted small" style="margin:0 0 8px">Still checking who you are. If a message does not send, wait a moment and press Send again.</p>':'')+'<div id="chat-list" style="max-height:52vh;overflow-y:auto">'+chatHtml()+'</div>'+
    (can?'<form class="f" data-form="chat" style="margin-top:12px"><label class="wide">Message<textarea id="chat-text" name="text" rows="3" maxlength="600" required placeholder="Type your question or message"></textarea></label><label class="lbl" style="flex-direction:row;align-items:center;gap:8px;font-weight:500;color:var(--ink)"><input id="chat-q" name="q" type="checkbox"> This is a question for the treasurer</label><div><button class="btn" type="submit">Send</button></div></form><p class="muted small" style="margin-top:6px">Messages are limited to 600 characters. Members need Contributor access to post. Viewers can read only.</p>':'<p class="muted small" style="margin-top:12px"><b>Chat is only available on the shared Claude link.</b> Open the dashboard from Claude (not a downloaded or saved copy) and sign in to send and read messages.</p>')+'</div></section>';
}
function startChat(){
  if(!dbNS)return;
  dbNS.collection('chat').onSnapshot(function(snap){
    chatByUser={};chatMsgs=[];
    snap.docs.forEach(function(d){var v=d.data()||{},arr=Array.isArray(v.msgs)?v.msgs:[];chatByUser[d.id]=arr;arr.forEach(function(m){chatMsgs.push(Object.assign({uid:d.id},m))})});
    chatMsgs.sort(function(a,b){return a.at-b.at});
    var need=Object.keys(chatByUser).filter(function(i){return !chatAsked[i]});
    if(need.length&&userNS){need.forEach(function(i){chatAsked[i]=1});userNS.profiles(need).then(function(ps){need.forEach(function(i){chatNames[i]=(ps[i]&&ps[i].name)||''});paintChat()})}
    chatErr='';chatLive=true;paintChat();
  },function(e){chatErr='Chat could not load ('+((e&&e.code)||'error')+')';if(tab==='chat')render()});
}
function vMembers(c){
  var st=S.settings;
  var jp=joinPrefill||{};
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">Members</h2><span class="muted small">'+S.members.filter(function(m){return !m.exitDate}).length+' active</span></div><div class="row" style="margin-bottom:8px"><span class="muted small">Download the member register:</span><button type="button" class="btn ghost sm" data-act="memexp" data-kind="xlsx">Excel</button><button type="button" class="btn ghost sm" data-act="memexp" data-kind="csv">CSV</button><button type="button" class="btn ghost sm" data-act="memexp" data-kind="pdf">PDF</button></div>';
  h+=S.members.length?'<div class="scroll"><table class="tbl"><thead><tr><th>No.</th><th>Name</th><th>Joined</th><th class="r">Monthly amount</th><th>Status</th><th></th></tr></thead><tbody>'+S.members.map(function(m){return '<tr><td><b>'+esc(m.no||'')+'</b></td><td><b>'+esc(m.name)+'</b>'+(m.phone?' <span class="muted small">'+esc(m.phone)+'</span>':'')+'</td><td>'+dlabel(m.joinDate)+'</td><td class="r">'+fmt(m.rate!=null?m.rate:st.contribution)+'</td><td>'+(m.exitDate?'<span class="chip">Left '+dlabel(m.exitDate)+'</span>'+(S.members.some(function(x){return x.prevId===m.id})?' <span class="chip info">Re-admitted</span>':''):'<span class="chip good">Active</span>'+(m.prevId?' <span class="chip info">Re-admission</span>':''))+'</td><td><div class="row"><button type="button" class="btn ghost sm" data-act="member" data-id="'+m.id+'">Open</button>'+(m.exitDate&&!S.members.some(function(x){return x.prevId===m.id})?'<button type="button" class="btn sm adm" data-act="readmit" data-id="'+m.id+'">Re-admit</button>':'')+'</div></td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty">No members yet. Add the first one below.</div>';
  h+='</section>';
  h+='<div class="grid two"><section class="blk adm"><h2>'+(jp.readmit?'Re-admit former member':'New member')+'</h2><p class="muted small" style="margin:0 0 6px">'+(jp.readmit?'Keeps the earlier member number '+esc((mem(jp.readmit)||{}).no||'')+'.':'Next member number: <b>'+nextNo()+'</b>')+'</p><div class="card">'+(jp.readmit?'<p class="muted small" style="margin-bottom:8px">Re-admission follows the same rules as a new member: this year\'s months from the date below, any earlier years and an extra amount. The earlier record and its refund stay as they are. <button type="button" class="btn ghost sm" data-act="readmitcancel">Cancel</button></p>':'')+'<form class="f" data-form="join" id="join-form">'+
    '<label class="wide">Name<input id="j-name" name="name" type="text" required value="'+esc(jp.name||'')+'"></label>'+
    '<label>Phone (optional)<input id="j-phone" name="phone" type="tel" value="'+esc(jp.phone||'')+'"></label>'+
    '<label>Email (optional)<input id="j-email" name="email" type="email" value="'+esc(jp.email||'')+'"></label>'+(jp.readmit?'<input type="hidden" name="prev" value="'+esc(jp.readmit)+'">':'')+
    '<label>Joining date<input id="j-date" name="date" type="date" value="'+(jp.date||ASAT)+'" required></label>'+
    '<label>Monthly amount (KES)<input id="j-rate" name="rate" type="number" inputmode="decimal" min="0" step="any" value="'+st.contribution+'" required></label>'+
    '<label class="wide">How the joining contribution is paid<select id="j-mode" name="mode"><option value="std">Catch-up: this year\'s months plus earlier years</option><option value="lump">One lump sum, not prorated</option></select></label>'+
    '<label class="wide jlump">Lump-sum joining contribution (KES)<input id="j-lump" name="lump" type="number" inputmode="decimal" min="0" step="any" value="0"></label>'+
    '<label class="jstd">Earlier years to count<input id="j-yrs" name="yrs" type="number" min="0" step="1" value="'+Math.max(0,st.year-st.foundedYear)+'"></label>'+
    '<label class="jstd">Amount per earlier year (KES)<input id="j-py" name="py" type="number" min="0" step="any" placeholder="12 × monthly amount"></label>'+
    '<label class="wide jstd">Extra amount the member chooses to add (KES)<input id="j-extra" name="extra" type="number" min="0" step="any" value="0"></label>'+
    '<label class="lbl jstd" style="flex-direction:row;align-items:center;gap:8px;font-weight:500;color:var(--ink)"><input id="j-cur" name="cur" type="checkbox" checked> Include joining month</label>'+
    '<label class="lbl wide jstd" style="flex-direction:row;align-items:center;gap:8px;font-weight:500;color:var(--ink)"><input id="j-rec" name="rec" type="checkbox" checked> Record the catch-up payment now</label>'+
    '<div class="wide"><div id="join-out"></div></div>'+
    '<div class="wide"><button class="btn" type="submit">Add member</button></div></form></div></section>';
  var act=S.members.filter(function(m){return !m.exitDate});
  h+='<section class="blk adm"><h2>Member leaving: refund</h2><div class="card">'+(act.length?'<form class="f" data-form="exit" id="exit-form">'+
    '<label class="wide">Member<select id="x-member" name="member">'+act.map(function(m){return '<option value="'+m.id+'"'+(jp.exitId===m.id?' selected':'')+'>'+esc(m.name)+'</option>'}).join('')+'</select></label>'+
    '<label>Leaving date<input id="x-date" name="date" type="date" value="'+ASAT+'" required></label>'+
    '<label>Refund % of own contributions<input id="x-rp" name="rp" type="number" min="0" max="100" step="any" value="'+st.refundPct+'"></label>'+
    '<label>% of own share of surplus<input id="x-sp" name="sp" type="number" min="0" max="100" step="any" value="'+st.surplusPct+'"></label>'+
    '<label>Other deductions (KES)<input id="x-ded" name="ded" type="number" inputmode="decimal" min="0" step="any" value="0"></label>'+
    '<label>Refund paid from<select id="x-from" name="from"><option>Bank</option><option>Cash</option></select></label>'+
    '<div class="wide"><div id="exit-out"></div></div>'+
    '<div class="wide"><button class="btn" type="submit">Record exit and refund</button></div></form>':'<p class="muted">No active members.</p>')+'</div></section></div>';
  h+='<section class="blk adm"><h2>Settings</h2><div class="card"><form class="f" data-form="settings">'+
    '<label class="wide">Dashboard name<input id="s-dash" name="dashTitle" type="text" maxlength="60" value="'+esc(st.dashTitle||'')+'" placeholder="Monthly contributions ledger"><span class="muted small" style="font-weight:400">The small line above the group name and the browser tab. Leave empty for the standard name.</span></label>'+
    '<label class="wide">Group name<input id="s-name" name="name" type="text" maxlength="80" value="'+esc(st.name)+'"><span class="muted small" style="font-weight:400">Shown in the heading, browser tab, reports, statements, reminders, member sign-in and file names. Any group can use its own name.</span></label>'+
    '<label>Year<input id="s-year" name="year" type="number" min="2000" max="2100" value="'+st.year+'"></label>'+
    '<label>Standard monthly contribution<input id="s-con" name="contribution" type="number" min="0" step="any" value="'+st.contribution+'"></label>'+
    '<label>Group began contributing in (year)<input id="s-fy" name="foundedYear" type="number" min="1990" max="2100" value="'+st.foundedYear+'"></label>'+
    '<label>Due by day of month<input id="s-due" name="dueDay" type="number" min="1" max="27" value="'+st.dueDay+'"></label>'+
    '<label>Fines charged on day<input id="s-fd" name="finesDay" type="number" min="2" max="28" value="'+st.finesDay+'"></label>'+
    '<label>Late contribution fine (%)<input id="s-pct" name="latePct" type="number" min="0" step="any" value="'+st.latePct+'"></label>'+
    '<label>Late to meeting (KES)<input id="s-ml" name="mtgLate" type="number" min="0" step="any" value="'+st.mtgLate+'"></label>'+
    '<label>Absent from meeting (KES)<input id="s-ma" name="mtgAbsent" type="number" min="0" step="any" value="'+st.mtgAbsent+'"></label>'+
    '<label>Apology for meeting (KES)<input name="mtgApology" type="number" min="0" step="any" value="'+(st.mtgApology||0)+'"></label>'+
    '<label>Late to AGM (KES)<input id="s-al" name="agmLate" type="number" min="0" step="any" value="'+st.agmLate+'"></label>'+
    '<label>Absent from AGM (KES)<input id="s-aa" name="agmAbsent" type="number" min="0" step="any" value="'+st.agmAbsent+'"></label>'+
    '<label>Apology for AGM (KES)<input name="agmApology" type="number" min="0" step="any" value="'+(st.agmApology||0)+'"></label>'+
    '<label>Exit refund: % of own contributions<input id="s-rp" name="refundPct" type="number" min="0" max="100" step="any" value="'+st.refundPct+'"></label>'+
    '<label>Exit refund: % of own surplus share<input id="s-sp" name="surplusPct" type="number" min="0" max="100" step="any" value="'+st.surplusPct+'"></label>'+
    '<label>Surplus is shared<select id="s-sb" name="surplusBasis"><option value="proportional"'+(st.surplusBasis==='equal'?'':' selected')+'>By each member\'s contributions</option><option value="equal"'+(st.surplusBasis==='equal'?' selected':'')+'>Equally among members</option></select></label>'+
    '<label>Add assets held to surplus<select id="s-sa" name="surplusAssets"><option value="no"'+(st.surplusAssets?'':' selected')+'>No</option><option value="yes"'+(st.surplusAssets?' selected':'')+'>Yes, at cost</option></select></label>'+
    '<div class="wide"><button class="btn" type="submit">Save settings</button> <span class="muted small">Changes apply to the whole ledger, including past months. To change one member or one month only, use their own monthly amount.</span></div></form></div></section>';
  h+=vAccess(c);
  h+='<section class="blk"><h2>Change log</h2><div class="card">'+(S.log.length?'<ul class="list">'+S.log.slice(0,15).map(function(x){return '<li><span>'+esc(x.m)+'</span><span class="muted small">'+dlabel(x.d)+'</span></li>'}).join('')+'</ul>':'<p class="muted">Corrections and deletions are listed here so everyone can see what changed.</p>')+'</div></section>';
  h+='<section class="blk adm"><h2>Backup and data</h2><div class="card"><div class="row"><button type="button" class="btn ghost" data-act="exportjson">Save backup (JSON)</button><button type="button" class="btn ghost" data-act="exportcsv">Save ledger (CSV)</button><label class="btn ghost" for="importfile" style="cursor:pointer">Restore backup</label><input id="importfile" type="file" accept=".json,application/json" hidden></div>'+
    '<div class="row" style="margin-top:10px"><button type="button" class="btn danger" data-act="clearall">'+(confirmKey==='clear'?'Press again to erase everything':'Erase all records')+'</button>'+(S.sample?'':'<button type="button" class="btn ghost" data-act="loadsample">Load sample data</button>')+'</div></div></section>';
  return h;
}

/* ---------- modal ---------- */
function mem(id){return S.members.filter(function(m){return m.id===id})[0]}
function mrow(c,id){return c.rows.filter(function(r){return r.m.id===id})[0]}
function modalMember(c){
  var r=mrow(c,modal.id),m=r&&r.m;if(!m)return '';
  var MS=c.MS,st=S.settings;
  var pays=S.payments.filter(function(p){return p.memberId===m.id}).sort(function(a,b){return a.date<b.date?1:-1});
  var h='<div class="hd"><div><p class="eyebrow">Member '+esc(m.no||'')+'</p><h2 style="margin:0">'+esc(m.name)+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>';
  h+='<div class="grid tiles" style="margin-bottom:12px">'+tile('Contributed',kes(r.contributed),'to '+dlabel(ASAT))+tile('Contributions owed',kes(r.arrears),'',r.arrears?'bad':'')+tile('Fines charged',kes(r.finesCharged),kes(r.finesPaid)+' paid')+tile('Fines owed',kes(r.finesOutstanding),r.finesPending?kes(r.finesPending)+' to come':'',r.finesOutstanding?'warn':'')+'</div>';
  h+='<h3>Details</h3><form class="f" data-form="memberedit" data-id="'+m.id+'" style="margin-bottom:14px">'+
    '<label>Member number<input id="me-no" name="no" type="text" value="'+esc(m.no||'')+'"></label>'+
    '<label>Name<input id="me-name" name="name" type="text" value="'+esc(m.name)+'" required></label>'+
    '<label>Phone<input id="me-phone" name="phone" type="tel" value="'+esc(m.phone||'')+'"></label>'+
    '<label>Email<input id="me-email" name="email" type="email" value="'+esc(m.email||'')+'"></label>'+
    '<label>Joined<input id="me-join" name="joinDate" type="date" value="'+m.joinDate+'" required></label>'+
    '<label>Monthly amount (KES)<input id="me-rate" name="rate" type="number" min="0" step="any" value="'+(m.rate!=null?m.rate:st.contribution)+'"></label>'+
    '<div class="wide"><button class="btn" type="submit">Save details</button></div></form>';
  var opts=MS.map(function(M){return '<option value="'+M.key+'">'+M.label+'</option>'}).join('');
  var def=MS.filter(function(M){return M.key===ASAT.slice(0,7)})[0];
  h+='<h3>Record a contribution</h3><form class="f" data-form="pay" data-id="'+m.id+'" style="margin-bottom:14px"><label>For month<select id="mp-mo" name="month">'+opts.replace('value="'+(def?def.key:'')+'"','value="'+(def?def.key:'')+'" selected')+'</select></label><label>Amount (KES)<input id="mp-amt" name="amount" type="number" min="1" step="any" required></label><label>Date paid<input id="mp-date" name="date" type="date" value="'+ASAT+'" required></label><div class="wide"><button class="btn" type="submit">Add payment</button></div></form>';
  h+='<h3>Record a fine payment</h3><form class="f" data-form="finepay" data-id="'+m.id+'" style="margin-bottom:14px"><label>Amount (KES)<input id="fp-amt" name="amount" type="number" min="1" step="any" required value="'+(r.finesOutstanding||'')+'"></label><label>Date paid<input id="fp-date" name="date" type="date" value="'+ASAT+'" required></label><div class="wide"><button class="btn" type="submit">Add fine payment</button></div></form>';
  h+='<h3>Fines</h3>'+(r.fines.length?'<ul class="list">'+r.fines.map(function(f){return '<li><span>'+esc(f.reason)+(f.waived?' <span class="chip">Waived</span>':'')+'<br><span class="muted small">'+(f.posted?'Charged ':'To be charged ')+dlabel(f.date)+(f.auto!=null&&f.auto!==f.amount&&!f.waived?' · rule '+fmt(f.auto):'')+'</span></span><span class="row"><b class="num">'+fmt(f.amount)+'</b><button type="button" class="btn ghost sm" data-act="editfine" data-key="'+esc(f.key||'')+'" data-mid="'+esc(f.manualId||'')+'" data-id="'+m.id+'">Edit</button></span></li>'}).join('')+'</ul>':'<p class="muted" style="margin-bottom:10px">No fines.</p>')+'<div class="row" style="margin-top:8px"><button type="button" class="btn ghost sm" data-act="newfine" data-id="'+m.id+'">Add a fine</button></div>';
  h+='<h3 style="margin-top:14px">Payments</h3>'+(pays.length?'<ul class="list">'+pays.map(function(p){return '<li><span>'+(payLabel(p))+(p.offset?' (settled from refund)':'')+'<br><span class="muted small">'+dlabel(p.date)+(p.note?' · '+esc(p.note):'')+'</span></span><span class="row"><b class="num">'+fmt(p.amount)+'</b><button type="button" class="btn ghost sm" data-act="receipt" data-id="'+p.id+'">Receipt</button><button type="button" class="btn ghost sm" data-act="editpay" data-id="'+p.id+'">Edit</button><button type="button" class="btn danger sm" data-act="delpay" data-id="'+p.id+'">'+(confirmKey==='pay'+p.id?'Confirm':'Delete')+'</button></span></li>'}).join('')+'</ul>':'<p class="muted">No payments yet.</p>');
  h+='<div class="row" style="margin-top:16px"><button type="button" class="btn ghost" data-act="memstmt" data-id="'+m.id+'">Download statement</button><button type="button" class="btn ghost" data-act="memstmtcsv" data-id="'+m.id+'">Statement CSV</button><button type="button" class="btn ghost" data-act="memstmtpdf" data-id="'+m.id+'">Statement PDF</button><button type="button" class="btn ghost" data-act="memstmtdocx" data-id="'+m.id+'">Statement Word</button><button type="button" class="btn ghost" data-act="memstmtxlsx" data-id="'+m.id+'">Statement Excel</button>'+(function(){var cx=calc(ASAT),RX=buildReport('statement',cx,m.id),tx=reportText(RX,cx,1700);var rw=cx.rows.filter(function(z){return z.m.id===m.id})[0];return (rw&&waNum(m.phone)?'<a class="btn" href="'+esc(waUrl(m.phone,memberMsg(rw,cx,'stmt')))+'" target="_blank" rel="noopener">WhatsApp this member</a>'+(rw.owed>0?'<a class="btn ghost" href="'+esc(waUrl(m.phone,memberMsg(rw,cx,'remind')))+'" target="_blank" rel="noopener">Send reminder</a>':''):'')+'<a class="btn ghost" href="'+esc('https://wa.me/?text='+encodeURIComponent(tx))+'" target="_blank" rel="noopener">Share statement on WhatsApp</a><a class="btn ghost" href="'+esc('mailto:?subject='+encodeURIComponent(S.settings.name+': statement for '+m.name)+'&body='+encodeURIComponent(tx.replace(/\*/g,'')))+'" target="_blank" rel="noopener">Email statement</a>'})()+'<button type="button" class="btn ghost" data-act="toexit" data-id="'+m.id+'">Calculate refund on leaving</button>'+(m.exitDate&&!S.members.some(function(x){return x.prevId===m.id})?'<button type="button" class="btn" data-act="readmit" data-id="'+m.id+'">Re-admit as new member</button>':'')+(m.exitDate?'<button type="button" class="btn ghost" data-act="reinstate" data-id="'+m.id+'">Reinstate member</button>':'')+'<button type="button" class="btn danger" data-act="delmember" data-id="'+m.id+'">'+(confirmKey==='mem'+m.id?'Press again to delete':'Delete member')+'</button></div>';
  return h;
}
function modalCell(c){
  var r=mrow(c,modal.id),m=r&&r.m;if(!m)return '';
  var x=r.cells[modal.mo],key=m.id+'|'+modal.mo;
  var pays=S.payments.filter(function(p){return p.memberId===m.id&&p.kind==='contribution'&&p.month===modal.mo}).sort(function(a,b){return a.date<b.date?-1:1});
  var rem=Math.max(0,(x.due||m.rate||S.settings.contribution)-x.paid);
  var h='<div class="hd"><div><p class="eyebrow">'+mlabel(modal.mo)+'</p><h2 style="margin:0">'+esc(m.name)+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>';
  h+='<p style="margin-bottom:10px"><span class="chip '+({ontime:'good',late:'warn',partial:'warn',unpaid:'bad'}[x.status]||'info')+'">'+STAT_LABEL[x.status]+'</span> Due by '+dlabel(x.eff)+'.'+(x.lateFlag?' Late fine '+kes(x.fine)+(x.posted?' charged ':' to be charged ')+dshort(x.M.fineDate>x.eff?x.M.fineDate:addDays(x.eff,1))+'.':'')+'</p>';
  h+='<div class="grid tiles" style="margin-bottom:12px">'+tile('Due this month',kes(x.due),x.custom?'Custom amount':'Standard')+tile('Paid',kes(x.paid),'')+tile('Balance',kes(Math.max(0,x.due-x.paid)),'',x.overdue>0?'bad':'')+'</div>';
  h+='<h3>Change this month\'s amount</h3><form class="f" data-form="ovr" data-id="'+m.id+'" data-mo="'+modal.mo+'" style="margin-bottom:14px"><label>Amount due (KES)<input id="mo-due" name="due" type="number" min="0" step="any" value="'+x.due+'"></label><div><button class="btn" type="submit">Save amount</button></div>'+(x.custom?'<div><button type="button" class="btn ghost" data-act="ovrreset" data-id="'+m.id+'" data-mo="'+modal.mo+'">Back to standard</button></div>':'')+'</form>';
  h+='<h3>Record a payment</h3><form class="f" data-form="cellpay" data-id="'+m.id+'" data-mo="'+modal.mo+'" style="margin-bottom:14px"><label>Amount (KES)<input id="cp-amt" name="amount" type="number" min="1" step="any" required value="'+(rem||'')+'"></label><label>Date paid<input id="cp-date" name="date" type="date" value="'+ASAT+'" required></label><div class="wide"><button class="btn" type="submit">Add payment</button></div></form>';
  h+='<h3>Payments this month</h3>'+(pays.length?'<ul class="list">'+pays.map(function(p){return '<li><span>'+dlabel(p.date)+(p.note?'<br><span class="muted small">'+esc(p.note)+'</span>':'')+'</span><span class="row"><b class="num">'+fmt(p.amount)+'</b><button type="button" class="btn ghost sm" data-act="receipt" data-id="'+p.id+'">Receipt</button><button type="button" class="btn ghost sm" data-act="editpay" data-id="'+p.id+'">Edit</button><button type="button" class="btn danger sm" data-act="delpay" data-id="'+p.id+'">'+(confirmKey==='pay'+p.id?'Confirm':'Delete')+'</button></span></li>'}).join('')+'</ul>':'<p class="muted">No payments recorded.</p>');
  return h;
}
function modalEvent(c){
  var ev=modal.id?S.events.filter(function(e){return e.id===modal.id})[0]:null;
  var d=ev||{date:modal.date||ASAT,type:'Other',title:'',note:''};
  var h='<div class="hd"><div><p class="eyebrow">'+(ev?'Activity':'New activity')+'</p><h2 style="margin:0">'+(ev?esc(ev.title):'Add to calendar')+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>';
  h+='<form class="f" data-form="event" data-id="'+(ev?ev.id:'')+'" style="margin-bottom:14px"><label class="wide">Title<input id="ev-title" name="title" type="text" required value="'+esc(d.title)+'"></label><label>Date<input id="ev-date" name="date" type="date" required value="'+d.date+'"></label><label>Type<select id="ev-type" name="type">'+['Meeting','AGM','Other'].map(function(t){return '<option'+(t===d.type?' selected':'')+'>'+t+'</option>'}).join('')+'</select></label><label class="wide">Notes<input id="ev-note" name="note" type="text" value="'+esc(d.note||'')+'"></label><div class="wide row"><button class="btn" type="submit">'+(ev?'Save':'Add activity')+'</button>'+(ev?'<button type="button" class="btn danger" data-act="delev" data-id="'+ev.id+'">'+(confirmKey==='ev'+ev.id?'Press again to delete':'Delete')+'</button>':'')+'</div></form>';
  if(ev&&(ev.type==='Meeting'||ev.type==='AGM')){
    var act=S.members.filter(function(m){return m.joinDate<=ev.date&&(!m.exitDate||m.exitDate>=ev.date)});
    h+='<div class="sec-h"><h3 style="margin:0">Attendance</h3><button type="button" class="btn ghost sm" data-act="allp" data-id="'+ev.id+'">Mark unmarked as present</button></div><p class="muted small" style="margin-bottom:6px">Late '+kes(meetFine(ev.type,'L'))+' · Absent '+kes(meetFine(ev.type,'A'))+'. Charged on '+dlabel(chargeDate(ev.date))+'.</p>';
    h+=act.length?act.map(function(m){var code=S.att[ev.id+':'+m.id]||'';
      return '<div class="att"><span>'+esc(m.name)+'</span><span class="seg" role="group" aria-label="Attendance for '+esc(m.name)+'">'+['P','L','A','X'].map(function(k){return '<button type="button" class="'+(code===k?'on '+k:'')+'" data-act="att" data-ev="'+ev.id+'" data-m="'+m.id+'" data-code="'+k+'" aria-pressed="'+(code===k)+'">'+({P:'Present',L:'Late',A:'Absent',X:'Apology'})[k]+'</button>'}).join('')+'</span></div>'}).join(''):'<p class="muted">No members were active on this date.</p>';
  }
  return h;
}
function modalFile(){
  if(!fileDraft)return '';
  return '<div class="hd"><div><p class="eyebrow">Save this file</p><h2 style="margin:0">'+esc(fileDraft.name)+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div><p class="muted small" style="margin-bottom:8px">Your device did not offer a file save here. Copy the text below and paste it into a new file, a message or an email, and name it <b>'+esc(fileDraft.name)+'</b>.</p><textarea id="file-text" readonly rows="12" style="width:100%;font-family:ui-monospace,monospace;font-size:12px">'+esc(fileDraft.data)+'</textarea><div class="row" style="margin-top:10px"><button type="button" class="btn" data-act="copyfile">Copy all</button></div>';
}
function modalAsset(c){
  var a=S.assets.filter(function(x){return x.id===modal.id})[0];if(!a)return '';
  var sold=!!a.saleDate;
  var h='<div class="hd"><div><p class="eyebrow">Asset</p><h2 style="margin:0">'+esc(a.name)+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>';
  h+='<div class="grid tiles" style="margin-bottom:12px">'+tile('Cost',kes(a.cost),'Bought '+dlabel(a.buyDate)+', paid from '+esc(a.paidFrom))+(sold?tile('Sold for',kes(a.salePrice),dlabel(a.saleDate)+(a.saleTo?' to '+esc(a.saleTo):''))+tile(a.salePrice>=a.cost?'Gain':'Loss',kes(Math.abs(a.salePrice-a.cost)),'',a.salePrice>=a.cost?'good':'bad'):tile('Status','Held','Not sold'))+'</div>';
  if(sold)h+='<div class="row" style="margin-bottom:14px"><button type="button" class="btn ghost" data-act="undosale" data-id="'+a.id+'">Undo sale</button></div>';
  else h+='<h3>Record a sale</h3><form class="f" data-form="assetsale" data-id="'+a.id+'" style="margin-bottom:14px"><label>Date sold<input id="as-date" name="saleDate" type="date" value="'+ASAT+'" required></label><label>Sale price (KES)<input id="as-price" name="salePrice" type="number" min="0" step="any" required></label><label>Sold to<input id="as-to" name="saleTo" type="text"></label><label>Received into<select id="as-into" name="saleInto"><option>Cash</option><option>Bank</option></select></label><div class="wide"><button class="btn" type="submit">Record sale</button></div></form>';
  h+='<h3>Details</h3><form class="f" data-form="assetedit" data-id="'+a.id+'" style="margin-bottom:14px"><label class="wide">Name<input id="ae-name" name="name" type="text" value="'+esc(a.name)+'" required></label><label>Date bought<input id="ae-date" name="buyDate" type="date" value="'+a.buyDate+'" required></label><label>Cost (KES)<input id="ae-cost" name="cost" type="number" min="0" step="any" value="'+a.cost+'" required></label><label>Paid from<select id="ae-from" name="paidFrom"><option'+(a.paidFrom==='Bank'?' selected':'')+'>Bank</option><option'+(a.paidFrom==='Cash'?' selected':'')+'>Cash</option></select></label><div class="wide"><button class="btn" type="submit">Save details</button></div></form>';
  h+='<button type="button" class="btn danger" data-act="delasset" data-id="'+a.id+'">'+(confirmKey==='ast'+a.id?'Press again to delete':'Delete asset')+'</button>';
  return h;
}
var ECATS=['Welfare','Security','Cleaning and refuse','Meeting refreshments','Admin','Community project','Refund to member','Other'],ICATS_ALL=['Group activity','Sale of service','Sale of goods','Donation','Other'];
function opt(list,sel){var l=list.slice();if(sel&&l.indexOf(sel)<0)l.push(sel);return l.map(function(x){return '<option'+(x===sel?' selected':'')+'>'+esc(x)+'</option>'}).join('')}
function memOpts(sel){return S.members.map(function(m){return '<option value="'+m.id+'"'+(m.id===sel?' selected':'')+'>'+esc(mlab(m))+(m.exitDate?' (left)':'')+'</option>'}).join('')}
function logc(msg){S.log.unshift({d:TODAY,t:Date.now(),m:msg});S.log=S.log.slice(0,100)}
function nm(id){var m=mem(id);return m?m.name:'a member'}
function modalPay(c){
  var p=S.payments.filter(function(x){return x.id===modal.id})[0];if(!p)return '';
  var months=c.MS.map(function(M){return M.key});if(p.month&&months.indexOf(p.month)<0)months.push(p.month);
  var isFine=p.kind==='fine';
  var h='<div class="hd"><div><p class="eyebrow">Correct a payment</p><h2 style="margin:0">'+kes(p.amount)+' · '+esc(nm(p.memberId))+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>';
  h+='<p class="muted small" style="margin-bottom:10px">Change the member to move this payment to the right book. Every figure on every tab updates.</p>';
  h+='<form class="f" data-form="payedit" data-id="'+p.id+'"><label class="wide">Member<select id="pe-member" name="member">'+memOpts(p.memberId)+'</select></label>'+
    '<label>Type<select id="pe-kind" name="kind"><option value="contribution"'+(p.kind==='contribution'?' selected':'')+'>Contribution</option><option value="joining"'+(p.kind==='joining'?' selected':'')+'>Joining contribution</option><option value="fine"'+(isFine?' selected':'')+'>Fine payment</option></select></label>'+
    '<label id="pe-mo-wrap"'+(p.kind==='contribution'?'':' hidden')+'>For month<select id="pe-mo" name="month">'+months.map(function(k){return '<option value="'+k+'"'+(k===p.month?' selected':'')+'>'+mlabel(k)+'</option>'}).join('')+'</select></label>'+
    '<label>Amount (KES)<input id="pe-amt" name="amount" type="number" min="1" step="any" value="'+p.amount+'" required></label>'+
    '<label>Date paid<input id="pe-date" name="date" type="date" value="'+p.date+'" required></label>'+
    '<label class="wide">Note<input id="pe-note" name="note" type="text" value="'+esc(p.note||'')+'"></label>'+
    '<div class="wide row"><button class="btn" type="submit">Save correction</button><button type="button" class="btn danger" data-act="delpay" data-id="'+p.id+'">'+(confirmKey==='pay'+p.id?'Press again to delete':'Delete payment')+'</button></div></form>';
  return h;
}
function modalFine(c){
  var h='',m=modal;
  if(m.key){
    var f=null,own=null;c.rows.forEach(function(r){r.fines.forEach(function(x){if(x.key===m.key){f=x;own=r.m}})});
    if(!f)return '';
    h='<div class="hd"><div><p class="eyebrow">Correct a fine</p><h2 style="margin:0">'+esc(own.name)+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>';
    h+='<p style="margin-bottom:6px">'+esc(f.reason)+'</p><p class="muted small" style="margin-bottom:12px">The rules give '+kes(f.auto)+'. Charged on '+dlabel(f.date)+'. If this fine is in the wrong member\'s book, fix the source instead: '+(m.key.indexOf('att:')===0?'correct the attendance on the Calendar tab.':'correct the payment dates on the Contributions tab.')+'</p>';
    h+='<form class="f" data-form="fineov" data-key="'+esc(m.key)+'" data-auto="'+f.auto+'"><label>Amount charged (KES)<input id="fo-amt" name="amount" type="number" min="0" step="any" value="'+f.amount+'" required></label><div class="wide row"><button class="btn" type="submit">Save amount</button><button type="button" class="btn ghost" data-act="finewaive" data-key="'+esc(m.key)+'">Waive (KES 0)</button>'+(S.fineOv[m.key]!=null?'<button type="button" class="btn ghost" data-act="finereset" data-key="'+esc(m.key)+'">Back to rule</button>':'')+'</div></form>';
    return h;
  }
  var fx=m.mid?S.fines.filter(function(x){return x.id===m.mid})[0]:null;
  if(m.mid&&!fx)return '';
  var d=fx||{memberId:m.memberId||(S.members[0]&&S.members[0].id)||'',date:ASAT,amount:'',reason:''};
  h='<div class="hd"><div><p class="eyebrow">'+(fx?'Correct a fine':'Add a fine')+'</p><h2 style="margin:0">'+(fx?esc(nm(fx.memberId)):'Fine for a member')+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>';
  if(!S.members.length)return h+'<p class="muted">Add members first.</p>';
  h+='<form class="f" data-form="finemanual" data-mid="'+(fx?fx.id:'')+'"><label class="wide">Member<select id="fm-member" name="member">'+memOpts(d.memberId)+'</select></label><label>Charge date<input id="fm-date" name="date" type="date" value="'+d.date+'" required></label><label>Amount (KES)<input id="fm-amt" name="amount" type="number" min="1" step="any" value="'+d.amount+'" required></label><label class="wide">Reason<input id="fm-reason" name="reason" type="text" value="'+esc(d.reason)+'" required placeholder="e.g. Disrupting the meeting"></label><div class="wide row"><button class="btn" type="submit">'+(fx?'Save correction':'Add fine')+'</button>'+(fx?'<button type="button" class="btn danger" data-act="delfine" data-id="'+fx.id+'">'+(confirmKey==='fine'+fx.id?'Press again to delete':'Delete fine')+'</button>':'')+'</div></form>';
  return h;
}
function findRec(k,id){var l=k==='exp'?S.expenses:k==='inc'?S.income:S.bankings;return l.filter(function(x){return x.id===id})[0]}
function modalRec(c){
  var k=modal.k,r=findRec(k,modal.id);if(!r)return '';
  var title=k==='exp'?'expense':k==='inc'?'income':'deposit';
  var h='<div class="hd"><div><p class="eyebrow">Correct '+title+'</p><h2 style="margin:0">'+kes(r.amount)+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>';
  h+='<form class="f" data-form="recedit" data-k="'+k+'" data-id="'+r.id+'"><label>Date<input id="re-date" name="date" type="date" value="'+r.date+'" required></label><label>Amount (KES)<input id="re-amt" name="amount" type="number" min="1" step="any" value="'+r.amount+'" required></label>';
  if(k==='exp')h+='<label>Category<select id="re-cat" name="category">'+opt(ECATS,r.category)+'</select></label><label>Paid from<select id="re-from" name="from">'+opt(['Cash','Bank'],r.from||'Cash')+'</select></label><label class="wide">Description<input id="re-desc" name="desc" type="text" value="'+esc(r.desc)+'" required></label><label class="wide">Paid to<input id="re-payee" name="payee" type="text" value="'+esc(r.payee||'')+'"></label>';
  if(k==='inc')h+='<label>Type<select id="re-cat" name="category">'+opt(ICATS_ALL,r.category)+'</select></label><label>Received into<select id="re-rec" name="received">'+opt(['Cash','Bank'],r.received||'Cash')+'</select></label><label class="wide">Description<input id="re-desc" name="desc" type="text" value="'+esc(r.desc)+'" required></label>';
  if(k==='bk')h+='<label>Bank or account<input id="re-bank" name="bank" type="text" value="'+esc(r.bank||'')+'"></label><label>Reference<input id="re-ref" name="ref" type="text" value="'+esc(r.ref||'')+'"></label>';
  h+='<div class="wide row"><button class="btn" type="submit">Save correction</button><button type="button" class="btn danger" data-act="delrec" data-k="'+k+'" data-id="'+r.id+'">'+(confirmKey==='rec'+r.id?'Press again to delete':'Delete')+'</button></div></form>';
  return h;
}
function modalReport(c){
  var R=buildReport(repType,c,repMem);
  var h='<div class="hd"><div><p class="eyebrow">'+esc(S.settings.name)+' · as at '+dlabel(c.asAt)+'</p><h2 style="margin:0">'+esc(R.title)+'</h2></div><button type="button" class="btn ghost sm" data-act="close">Close</button></div>';
  h+=R.sections.map(function(s){return '<h3 style="margin-top:14px">'+esc(s.h)+'</h3>'+(s.rows.length?'<div class="scroll"><table class="tbl"><thead><tr>'+s.head.map(function(x,i){return '<th'+(i>0?' class="r"':'')+'>'+esc(x)+'</th>'}).join('')+'</tr></thead><tbody>'+s.rows.map(function(r){return '<tr>'+r.map(function(v,i){return '<td'+(i>0&&/^-?[\d,]+(\.\d+)?$/.test(v)?' class="r"':'')+'>'+esc(v)+'</td>'}).join('')+'</tr>'}).join('')+'</tbody>'+(s.foot?'<tfoot><tr>'+s.foot.map(function(v,i){return '<td'+(i>0?' class="r"':'')+'>'+esc(v)+'</td>'}).join('')+'</tr></tfoot>':'')+'</table></div>':'<p class="muted small">None</p>')}).join('');
  h+='<div class="row" style="margin-top:14px"><button type="button" class="btn ghost" data-act="reppdf">Download PDF</button><button type="button" class="btn ghost" data-act="repxlsx">Download Excel</button><button type="button" class="btn" data-act="close">Close</button></div>';
  return h;
}
function renderModal(){
  var el=$('#modal'),sh=$('#sheet');
  if(!modal){el.classList.remove('open');document.body.classList.remove('modal-open');return}
  var top=sh.scrollTop,c=calc(ASAT),h='';
  if(modal.t==='report')h=modalReport(c);else if(modal.t==='member')h=modalMember(c);else if(modal.t==='cell')h=modalCell(c);else if(modal.t==='event')h=modalEvent(c);else if(modal.t==='asset')h=modalAsset(c);else if(modal.t==='pay')h=modalPay(c);else if(modal.t==='fine')h=modalFine(c);else if(modal.t==='rec')h=modalRec(c);else if(modal.t==='file')h=modalFile();else if(modal.t==='receipt')h=modalReceipt();
  if(!h){modal=modal.back||null;return renderModal()}
  sh.style.maxWidth=modal.t==='report'?'1040px':'';sh.innerHTML=h;applyRole(sh);el.classList.add('open');document.body.classList.add('modal-open');sh.scrollTop=top;
}
function openModal(m){var fresh=!modal||modal.t!==m.t||modal.id!==m.id||modal.mo!==m.mo||modal.key!==m.key||modal.mid!==m.mid;modal=m;renderModal();if(fresh){$('#sheet').scrollTop=0;$('#sheet').focus()}}
function closeModal(){modal=(modal&&modal.back)||null;confirmKey=null;renderModal()}
function backModal(){modal=(modal&&modal.back)||null}

/* ---------- render ---------- */
/* ---- Charts (inline SVG, themed) ---- */
var CPAL=['var(--c1)','var(--c2)','var(--c3)','var(--c4)','var(--c5)','var(--c6)','var(--c7)'];
function chNum(v){return v>=1e6?(+(v/1e6).toFixed(1))+'M':v>=1000?(+(v/1000).toFixed(1))+'k':String(+(+v).toFixed(1))}
function chLegend(ser){return '<div class="legend">'+ser.map(function(s,i){return '<span><b style="color:'+(s.c||CPAL[i%CPAL.length])+'">■</b> '+esc(s.n)+'</span>'}).join('')+'</div>'}
function chBars(labels,ser,o){
  o=o||{};var W=460,H=220,pl=38,pb=26,pt=10,pr=6,ph=H-pb-pt,pw=W-pl-pr,n=labels.length;
  if(!n)return '<div class="empty">Nothing to show yet.</div>';
  var mx=niceMax(Math.max.apply(null,o.stack?labels.map(function(_,j){return sum(ser,function(s){return s.v[j]||0})}):[].concat.apply([],ser.map(function(s){return s.v})).concat([1])));
  var s='<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(o.label||'Bar chart')+'">';
  for(var i=0;i<=4;i++){var y=pt+ph-ph*i/4;s+='<line class="grid" x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y+'" y2="'+y+'"/><text x="'+(pl-4)+'" y="'+(y+3)+'" text-anchor="end">'+chNum(mx*i/4)+'</text>'}
  var bw=pw/n,k=o.stack?1:ser.length,w=Math.max(2,(bw-6)/k);
  labels.forEach(function(L,j){
    var x=pl+j*bw,acc=0;
    ser.forEach(function(se,si){
      var v=se.v[j]||0,h=ph*v/mx,col=se.c||CPAL[si%CPAL.length],bx=o.stack?x+3:x+3+si*w,by=o.stack?pt+ph-acc-h:pt+ph-h;
      if(o.stack)acc+=h;
      if(v>0)s+='<rect x="'+bx.toFixed(1)+'" y="'+by.toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="1.5" fill="'+col+'"><title>'+esc(L)+' · '+esc(se.n)+': '+(o.count?v:kes(v))+'</title></rect>';
    });
    s+='<text x="'+(x+bw/2).toFixed(1)+'" y="'+(H-9)+'" text-anchor="middle">'+esc(String(L).slice(0,n>8?3:12))+'</text>';
  });
  return s+'</svg>'+(ser.length>1?chLegend(ser):'');
}
function chH(items,o){
  o=o||{};items=items.filter(function(x){return x.v>0.004||o.keepZero});
  if(!items.length)return '<div class="empty">Nothing to show yet.</div>';
  var mx=Math.max.apply(null,items.map(function(x){return x.v}).concat([1]));
  return '<div class="hb" role="list">'+items.map(function(x,i){
    return '<div class="hbr" role="listitem"><div class="hbl" title="'+esc(x.l)+'">'+esc(x.l)+'</div><div class="hbt"><div class="hbf" style="width:'+Math.max(1.5,100*x.v/mx).toFixed(1)+'%;background:'+(x.c||CPAL[(o.mono?0:i)%CPAL.length])+'"></div></div><div class="hbv">'+(o.count?x.v:fmt(x.v))+'</div></div>'}).join('')+'</div>';
}
function chPie(items,o){
  o=o||{};items=items.filter(function(x){return x.v>0.004});
  var tot=sum(items,function(x){return x.v});
  if(!items.length)return '<div class="empty">Nothing to show yet.</div>';
  var cx=70,cy=70,R=64,r=40,a0=-Math.PI/2,s='<svg class="pie" viewBox="0 0 140 140" role="img" aria-label="'+esc(o.label||'Pie chart')+'">';
  var pt=function(a,rr){return (cx+rr*Math.cos(a)).toFixed(2)+' '+(cy+rr*Math.sin(a)).toFixed(2)};
  items.forEach(function(x,i){
    var col=x.c||CPAL[i%CPAL.length],tip='<title>'+esc(x.l)+': '+(o.count?x.v:kes(x.v))+' ('+(100*x.v/tot).toFixed(1)+'%)</title>';
    if(items.length===1){s+='<circle cx="'+cx+'" cy="'+cy+'" r="'+((R+r)/2)+'" fill="none" stroke="'+col+'" stroke-width="'+(R-r)+'">'+tip+'</circle>';return}
    var a1=a0+2*Math.PI*x.v/tot,lg=a1-a0>Math.PI?1:0;
    s+='<path d="M'+pt(a0,R)+' A'+R+' '+R+' 0 '+lg+' 1 '+pt(a1,R)+' L'+pt(a1,r)+' A'+r+' '+r+' 0 '+lg+' 0 '+pt(a0,r)+' Z" fill="'+col+'" stroke="var(--surface)" stroke-width="1.5">'+tip+'</path>';a0=a1;
  });
  s+='<text x="70" y="67" text-anchor="middle" class="pc1">'+(o.count?tot:chNum(tot))+'</text><text x="70" y="80" text-anchor="middle" class="pc2">'+esc(o.centre||'Total')+'</text></svg>';
  return '<div class="pieW">'+s+'<ul class="pleg">'+items.map(function(x,i){return '<li><b style="color:'+(x.c||CPAL[i%CPAL.length])+'">■</b> <span>'+esc(x.l)+'</span><em>'+(o.count?x.v:fmt(x.v))+' · '+(100*x.v/tot).toFixed(0)+'%</em></li>'}).join('')+'</ul></div>';
}
function chCard(t,body,note){return '<section class="blk chc"><h2>'+esc(t)+'</h2><div class="card">'+body+(note?'<p class="muted small" style="margin-top:8px">'+note+'</p>':'')+'</div></section>'}
function chGroup(list,fn,key){var m={};list.forEach(function(x){var k=(x[key]||'Other')+'';m[k]=(m[k]||0)+(+fn(x)||0)});return Object.keys(m).map(function(k){return{l:k,v:r2(m[k])}}).sort(function(a,b){return b.v-a.v})}
function chAtt(c){
  var ev=S.events.filter(function(e){return(e.type==='Meeting'||e.type==='AGM')&&e.date<=c.asAt}).sort(function(a,b){return a.date<b.date?-1:1});
  var act=S.members.filter(function(m){return !m.exitDate||m.exitDate>c.asAt});
  var P=[],L=[],A=[],X=[],lab=[],tp=0,tl=0,ta=0,tx=0;
  ev.forEach(function(e){var p=0,l=0,a=0,x=0;act.forEach(function(m){var k=S.att[e.id+':'+m.id];if(k==='P')p++;else if(k==='L')l++;else if(k==='A')a++;else if(k==='X')x++});
    if(p+l+a+x===0)return;P.push(p);L.push(l);A.push(a);X.push(x);tp+=p;tl+=l;ta+=a;tx+=x;lab.push(MONL[+e.date.slice(5,7)-1].slice(0,3)+(e.type==='AGM'?' AGM':''))});
  return{lab:lab,P:P,L:L,A:A,X:X,tp:tp,tl:tl,ta:ta,tx:tx};
}
function vCharts(c){
  var T=c.T,B=c.bank,as=c.asAt,y=S.settings.year,h='';
  var act=c.rows.filter(function(r){return !r.m.exitDate||r.m.exitDate>as});
  h+='<section class="blk"><h2>Performance charts</h2><p class="muted small">Position as at '+dlabel(as)+' · '+y+'. Hover or tap a bar or slice for the exact amount.</p></section><div class="chg">';
  h+=chCard('Monthly contributions: due vs paid',chBars(c.MS.map(function(M){return M.label}),[{n:'Due',c:'var(--c7)',v:c.MS.map(function(M){return T.byMonth[M.key].due})},{n:'Paid',c:'var(--c1)',v:c.MS.map(function(M){return T.byMonth[M.key].paid})}],{label:'Monthly contributions due and paid'}));
  h+=chCard('Income vs spending by month',chart(c));
  h+=chCard('Collection status',chPie([{l:'Paid towards what is due',v:Math.max(0,T.dueToDate-T.arrears),c:'var(--c3)'},{l:'Arrears',v:T.arrears,c:'var(--c5)'},{l:'Fines outstanding',v:T.finesOutstanding,c:'var(--c2)'}],{centre:'KES',label:'Collection status'}),'Due to date '+kes(T.dueToDate)+' · prepaid '+kes(T.prepaid)+'.');
  h+=chCard('Funds position',chH([{l:'Cash in hand',v:B.cashInHand,c:'var(--c2)'},{l:'Bank balance',v:B.bankBal,c:'var(--c1)'},{l:'Total funds',v:B.totalFunds,c:'var(--c3)'}],{keepZero:1}));
  h+=chCard('Contributed by member',chH(act.slice().sort(function(a,b){return b.contributed-a.contributed}).map(function(r){return{l:mlab(r.m),v:r.contributed}}),{mono:1}));
  h+=chCard('Arrears and fines owed by member',chH(act.filter(function(r){return r.owed>0.004}).sort(function(a,b){return b.owed-a.owed}).map(function(r){return{l:mlab(r.m),v:r.owed,c:'var(--c5)'}})),'Members not shown are fully paid up.');
  var inc=chGroup(incomeList().filter(function(i){return i.date<=as}),function(i){return i.amount},'category');
  h+=chCard('Income by source',chPie([{l:'Member contributions',v:B.contrib},{l:'Fines paid',v:B.fines}].concat(inc),{centre:'KES',label:'Income by source'}));
  var ex=chGroup(S.expenses.filter(function(e){return e.date<=as}),function(e){return e.amount},'category');if(B.assetBuys>0)ex.push({l:'Asset purchases',v:B.assetBuys});
  h+=chCard('Spending by category',chH(ex.sort(function(a,b){return b.v-a.v}),{}));
  var fc=T.cat,FL={late:'Late contribution',mL:'Meeting late',mA:'Meeting absent',aL:'AGM late',aA:'AGM absent',o:'Other fines'};
  h+=chCard('Fines',chBars(['Charged','Paid','Outstanding'],[{n:'KES',c:'var(--c2)',v:[T.finesCharged,T.finesPaid,T.finesOutstanding]}],{label:'Fines charged, paid, outstanding'})+'<div style="margin-top:10px">'+chPie(Object.keys(FL).map(function(k){return{l:FL[k],v:fc[k]}}),{centre:'charged',label:'Fines by reason'})+'</div>');
  var A=chAtt(c);
  h+=chCard('Meeting attendance',(A.lab.length?chBars(A.lab,[{n:'Present',c:'var(--c3)',v:A.P},{n:'Late',c:'var(--c2)',v:A.L},{n:'Absent',c:'var(--c5)',v:A.A},{n:'Apology',c:'var(--c1)',v:A.X}],{stack:1,count:1,label:'Attendance per meeting'}):'<div class="empty">No attendance marked yet.</div>')+'<div style="margin-top:10px">'+chPie([{l:'Present',v:A.tp,c:'var(--c3)'},{l:'Late',v:A.tl,c:'var(--c2)'},{l:'Absent',v:A.ta,c:'var(--c5)'},{l:'Apology',v:A.tx,c:'var(--c1)'}],{count:1,centre:'marks',label:'Attendance overall'})+'</div>');
  return h+'</div>';
}

var TABS=[['overview','Overview'],['charts','Charts'],['contrib','Contributions'],['collect','Collect'],['fines','Fines'],['calendar','Calendar'],['expenses','Expenses'],['income','Income & assets'],['banking','Banking'],['statements','Statements'],['reports','Reports'],['checks','Checks'],['history','History'],['documents','Documents'],['register','Register'],['chat','Chat'],['members','Members']];
function lockHtml(){
  var m={loading:['Loading the ledger…','This takes a moment.'],signin:['Sign in to open the ledger','Open this page while signed in to Claude, and ask the treasurer to share it with you.'],empty:['The ledger is not set up yet','The treasurer will publish the first records. Check back soon.'],error:['The ledger could not be loaded','Check your connection and reload the page.']}[locked];
  return '<div class="empty" style="padding:34px 18px"><h2 style="margin-bottom:6px">'+m[0]+'</h2><p>'+m[1]+'</p></div>';
}
var MUT={delwd:1,delcc:1,reconk:1,reconall:1,reconclear:1,allabs:1,clearatt:1,finenow:1,pwreset:1,pwunlock:1,attach:1,docdel:1,folderdel:1,setfines:1,setfinesall:1,colfill:1,depcancel:1,depconfirm:1,delbatch:1,readmit:1,readmitcancel:1,newev:1,delev:1,allp:1,att:1,delpay:1,delexp:1,delbank:1,delmember:1,ovrreset:1,toexit:1,clearsample:1,exportjson:1,clearall:1,loadsample:1,editpay:1,editfine:1,newfine:1,editrec:1,delrec:1,delfine:1,finewaive:1,finereset:1,reinstate:1,delinc:1,undosale:1,delasset:1,approve:1,reject:1,unlink:1};
function applyRole(root){
  if(isAdmin||!root)return;
  root.querySelectorAll('.seg[aria-label^="Attendance"]').forEach(function(s){var on=s.querySelector('button.on');var t=document.createElement('b');t.textContent=on?on.textContent:'Not marked';s.replaceWith(t)});
  root.querySelectorAll('form[data-form]').forEach(function(f){if(f.dataset.form==='claim'||f.dataset.form==='chat')return;var pv=f.previousElementSibling;if(pv&&pv.tagName==='H3')pv.remove();f.remove()});
  root.querySelectorAll('[data-act]').forEach(function(b){if(MUT[b.dataset.act])b.remove()});
  root.querySelectorAll('.adm').forEach(function(x){x.remove()});
}
document.addEventListener('input',function(e){var t=e.target;if(t&&t.id==='reg-q'){regQ=t.value;var p=t.selectionStart;render();var n=$('#reg-q');if(n){n.focus();try{n.setSelectionRange(p,p)}catch(x){}}}});
function paintFoot(){
  var nm=(S&&S.settings&&S.settings.name)||(PT&&PT.snap&&PT.snap.group)||document.title,f=$('#foot');
  if(!f){f=document.createElement('footer');f.id='foot';f.style.cssText='margin:28px 16px 24px;padding-top:12px;border-top:1px solid var(--line,#ddd);font-size:12px;line-height:1.5;opacity:.7;text-align:center';var m=$('#main');if(!m)return;m.insertAdjacentElement('afterend',f)}
  f.textContent='\u00a9 '+new Date().getFullYear()+' '+nm+'. All rights reserved. This dashboard, its design, formulas and contents may not be copied, reproduced, adapted or shared without written permission from the owner.';
}
function render(){
  try{paintFoot()}catch(e){}
  if(portalMode)return renderPortal();
  paintTitle();
  if(locked||!S){
    $('#head').innerHTML='<header class="top"><div><p class="eyebrow">'+esc(dashTitle())+'</p><h1>'+esc(grpName('Neighborhood Initiative'))+'</h1></div></header>';
    $('#tabs').innerHTML='';$('#main').innerHTML=lockHtml();return;
  }
  var l=syncLabel();
  $('#head').innerHTML='<header class="top"><div><p class="eyebrow">'+esc(dashTitle())+' · '+S.settings.year+' · all amounts in KES</p><h1>'+esc(S.settings.name)+'</h1>'+(isAdmin?'<button type="button" class="btn ghost sm" data-act="rename" style="margin-top:6px">Rename group or dashboard</button>':'')+'</div><div class="asat"><span class="chip '+(isAdmin?'info':'')+'">'+(isAdmin?'Treasurer or moderator':'Member: view and ask')+'</span><label for="asat">As at</label><input id="asat" type="date" value="'+ASAT+'"><button type="button" class="btn ghost sm" data-act="today">Today</button><span class="pill '+l[1]+'" id="sync">'+l[0]+'</span>'+(dbDoc?'<button type="button" class="btn ghost sm" data-act="syncnow">Sync now</button>':'')+'</div></header>'+
    (isAdmin?'':'<div class="banner"><span><b>View only.</b> This account cannot change the ledger, so adding members and other edits are switched off. To get editing, the owner must give you Editor access in the Share menu, then you reload this page. You can still read everything and use the Chat tab. <span class="muted small">(edit/owner/write: '+esc(why)+')</span></span></div>')+
    (S.sample?(isAdmin?'<div class="banner"><span><b>Sample data.</b> The members, payments and expenses shown are examples so you can see how everything works. Replace them with your own. Nothing is saved until you make a change.</span><button type="button" class="btn sm" data-act="clearsample">Start with my own data</button></div>':'<div class="banner"><span><b>Sample data.</b> The treasurer has not entered the real records yet.</span></div>'):'');
  $('#tabs').innerHTML=TABS.map(function(t){return '<button type="button" data-act="tab" data-t="'+t[0]+'"'+(tab===t[0]?' aria-current="page"':'')+'>'+t[1]+'</button>'}).join('');
  var c=calc(ASAT),v={overview:function(c){return remBanner(c)+chkBanner(c)+vOverview(c)},charts:vCharts,checks:vChecks,history:vHistory,documents:vDocs,collect:vCollect,register:vRegister,contrib:vContrib,fines:vFines,calendar:vCalendar,expenses:vExpenses,income:vIncome,banking:vBanking,reports:function(c){return vReports(c,REPORTS,'Reports')},statements:function(c){return vReports(c,STMTS,'Financial statements')},chat:vChat,members:vMembers,mine:vMine}[tab];
  $('#main').innerHTML=v(c);
  applyRole($('#main'));
  if(tab==='members'&&isAdmin){updateJoin();updateExit()}
  if(tab==='chat'){var cl0=$('#chat-list');if(cl0)cl0.scrollTop=cl0.scrollHeight}
  if(isAdmin&&tab==='members')askNames();
}
function askNames(){
  if(!userNS)return;
  var ids=claimsAll.map(function(x){return x.id}).concat(Object.keys(S.links)).filter(function(i){return !nameAsked[i]});
  if(!ids.length)return;
  ids.forEach(function(i){nameAsked[i]=1});
  userNS.profiles(ids).then(function(ps){ids.forEach(function(i){claimNames[i]=(ps[i]&&ps[i].name)||''});if(tab==='members')render()});
}
function whoName(id){return claimNames[id]||'A signed-in member'}
function vMine(c){
  var mid=myId&&S.links[myId],r=mid?mrow(c,mid):null;
  if(!r){
    var taken={};Object.keys(S.links).forEach(function(k){taken[S.links[k]]=1});
    var free=S.members.filter(function(m){return !m.exitDate&&!taken[m.id]});
    var h='<section class="blk"><h2>My account</h2><div class="card">';
    if(!myId)return h+'<p>Your sign-in identity is not available here, so your name cannot be linked.</p></div></section>';
    if(myClaim&&mem(myClaim.memberId))return h+'<p><b>Request sent.</b> You asked to be linked to '+esc(mem(myClaim.memberId).name)+'. The treasurer or an admin will approve it, then your own statement appears here.</p></div></section>';
    h+='<p style="margin-bottom:10px">Link your sign-in to your name on the member list to see your own statement. The treasurer or an admin approves each request.</p>';
    if(!free.length)return h+'<p class="muted">No names are available to link. Ask the treasurer.</p></div></section>';
    h+='<form class="f" data-form="claim"><label class="wide">I am<select id="cl-member" name="member">'+free.map(function(m){return '<option value="'+m.id+'">'+esc(m.name)+'</option>'}).join('')+'</select></label><div class="wide"><button class="btn" type="submit">Request link</button></div></form></div></section>';
    return h;
  }
  var m=r.m;
  var h='<section class="blk"><div class="sec-h"><h2 style="margin:0">'+esc(m.name)+'</h2><span class="muted small">Your statement as at '+dlabel(c.asAt)+'</span></div><div class="grid tiles">'+tile('Contributed',kes(r.contributed),'Due to date '+fmt(r.dueToDate))+tile('Contributions owed',kes(r.arrears),r.arrears?'Overdue':'Up to date',r.arrears?'bad':'good')+tile('Fines charged',kes(r.finesCharged),kes(r.finesPaid)+' paid')+tile('Fines owed',kes(r.finesOutstanding),r.finesPending?kes(r.finesPending)+' still to be charged':'',r.finesOutstanding?'warn':'')+tile('Total owed',kes(r.owed),'',r.owed?'bad':'good')+'</div></section>';
  h+='<section class="blk"><h2>Month by month</h2><div class="scroll"><table class="tbl"><thead><tr><th>Month</th><th class="r">Due</th><th class="r">Paid</th><th>Status</th><th class="r">Late fine</th></tr></thead><tbody>'+c.MS.map(function(M){var x=r.cells[M.key];if(x.status==='na')return '';var cls={ontime:'good',late:'warn',partial:'warn',unpaid:'bad'}[x.status]||'info';return '<tr><td>'+M.label+'</td><td class="r">'+fmt(x.due)+'</td><td class="r">'+fmt(x.paid)+'</td><td><span class="chip '+cls+'">'+STAT_LABEL[x.status]+'</span></td><td class="r">'+(x.fine?fmt(x.fine):'')+'</td></tr>'}).join('')+'</tbody></table></div></section>';
  h+='<div class="grid two"><section class="blk"><h2>My fines</h2><div class="card">'+(r.fines.length?'<ul class="list">'+r.fines.map(function(f){return '<li><span>'+esc(f.reason)+(f.waived?' <span class="chip">Waived</span>':'')+'<br><span class="muted small">'+(f.posted?'Charged ':'To be charged ')+dlabel(f.date)+'</span></span><b class="num">'+fmt(f.amount)+'</b></li>'}).join('')+'</ul>':'<p class="muted">No fines.</p>')+'</div></section>';
  var pays=S.payments.filter(function(p){return p.memberId===m.id&&p.date<=c.asAt}).sort(function(a,b){return a.date<b.date?1:-1});
  h+='<section class="blk"><h2>My payments</h2><div class="card">'+(pays.length?'<ul class="list">'+pays.slice(0,30).map(function(p){return '<li><span>'+(payLabel(p))+'<br><span class="muted small">'+dlabel(p.date)+'</span></span><b class="num">'+fmt(p.amount)+'</b></li>'}).join('')+'</ul>':'<p class="muted">No payments yet.</p>')+'</div></section></div>';
  return h;
}
function updateJoin(){
  var o=$('#join-out');if(!o)return;
  var lump=$('#j-mode')&&$('#j-mode').value==='lump';
  Array.prototype.forEach.call(document.querySelectorAll('.jstd'),function(e){e.style.display=lump?'none':''});
  Array.prototype.forEach.call(document.querySelectorAll('.jlump'),function(e){e.style.display=lump?'':'none'});
  if(lump){var la=Math.max(0,parseFloat($('#j-lump').value)||0);
    o.innerHTML='<div class="res"><div class="muted small">Paid once on joining</div><div class="big">'+kes(la)+'</div><p class="muted small" style="margin-top:6px">The amount is recorded as one deposit and is not spread over months. It is added to the member\'s total contributions and to the cash to bank. Monthly contributions then follow the usual monthly amount.</p></div>';return}
  var date=$('#j-date').value||ASAT,rate=parseFloat($('#j-rate').value)||0,cur=$('#j-cur').checked;
  var pyv=$('#j-py').value,j=joinCalc(date,rate,cur,parseFloat($('#j-yrs').value)||0,pyv===''?null:parseFloat(pyv),parseFloat($('#j-extra').value)||0);
  o.innerHTML='<div class="res"><div class="muted small">A member joining on '+dlabel(date)+' should contribute</div><div class="big">'+kes(j.total)+'</div>'+
    '<table class="small"><tr><td>'+(j.months.length?j.months.length+' month'+(j.months.length>1?'s':'')+' of '+S.settings.year+' ('+mlabel(j.months[0])+(j.months.length>1?' to '+mlabel(j.months[j.months.length-1]):'')+') × '+fmt(rate):'This year ('+S.settings.year+'): no months to pay')+'</td><td>'+fmt(j.cur)+'</td></tr>'+
    '<tr><td>'+j.yrs+' earlier year'+(j.yrs===1?'':'s')+' × '+fmt(j.py)+'</td><td>'+fmt(j.earlier)+'</td></tr><tr><td>Extra amount chosen by the member</td><td>'+fmt(j.extra)+'</td></tr><tr><td><b>Total to pay on joining</b></td><td><b>'+fmt(j.total)+'</b></td></tr></table>'+
    '<p class="muted small" style="margin-top:6px">Existing active members have contributed '+kes(j.avg)+' on average to that date. Earlier years follow the year the group began contributing ('+S.settings.foundedYear+'), set under Settings. You can change every number here for this member.</p></div>';
}
function updateExit(){
  var o=$('#exit-out');if(!o)return;
  var id=$('#x-member').value,date=$('#x-date').value||ASAT,ded=parseFloat($('#x-ded').value)||0,rp=parseFloat($('#x-rp').value),sp=parseFloat($('#x-sp').value);
  var x=exitCalc(id,date,ded,rp,sp);if(!x){o.innerHTML='';return}
  o.innerHTML='<div class="res"><div class="muted small">'+(x.refund>=0?'Refund due to '+esc(x.row.m.name):'Amount '+esc(x.row.m.name)+' still owes')+'</div><div class="big" style="color:'+(x.refund>=0?'var(--good)':'var(--bad)')+'">'+kes(Math.abs(x.refund))+'</div>'+
   '<table class="small"><tr><td>Contributions paid to '+dlabel(date)+'</td><td>'+fmt(x.contributed)+'</td></tr><tr><td>'+x.rp+'% of contributions</td><td>'+fmt(x.part1)+'</td></tr>'+
   '<tr><td>Surplus after all expenses and asset purchases'+(S.settings.surplusAssets?' (assets held added at cost)':'')+'</td><td>'+fmt(x.surplus)+'</td></tr>'+
   '<tr><td>This member\'s share of surplus ('+(x.basis==='equal'?'equal share of '+x.active+' members':'by contributions')+')</td><td>'+fmt(x.share)+'</td></tr><tr><td>'+x.sp+'% of that share</td><td>'+fmt(x.part2)+'</td></tr>'+
   '<tr><td>Less unpaid fines</td><td>−'+fmt(x.finesOut)+'</td></tr>'+(ded?'<tr><td>Less other deductions</td><td>−'+fmt(ded)+'</td></tr>':'')+'<tr><td><b>Refund</b></td><td><b>'+fmt(x.refund)+'</b></td></tr></table>'+(x.surplus<0?'<p class="muted small" style="margin-top:6px">The group is in deficit, so no surplus share is added.</p>':'')+(x.arrears>0?'<p class="muted small" style="margin-top:6px">Unpaid contributions of '+kes(x.arrears)+' are not in the refund because they were never paid.</p>':'')+'<p class="muted small" style="margin-top:6px">Change the percentages here for this refund only, or under Settings for all future refunds.</p></div>';
}
/* ---------- actions ---------- */
function addPay(o){
  var p={id:uid(),memberId:o.memberId,kind:o.kind,month:o.month||'',amount:r2(o.amount),date:o.date,note:o.note||''};
  if(o.offset)p.offset=true;if(o.bid)p.bid=o.bid;S.payments.push(p);
}
function fd(form){var o={};new FormData(form).forEach(function(v,k){o[k]=v});return o}
function num(v){var n=parseFloat(v);return isFinite(n)?n:NaN}
var forms={
  plogin:function(f){var n=parseNo(f.no);if(!n){PT.msg='Type your member number, for example MN001.';render();return}return doClaim(n,f.pw,null)},
  pwchange:function(f){var old=f.cur||PT.pw,err=pwOk(f.np||'',f.np2||'',old);if(err){PT.msg=err;render();return}return doClaim(PT.n,old,f.np)},
  defaultpw:function(f){var v=(f.pw||'').trim();if(v.length<4)return toast('Use at least 4 characters');S.settings.defaultPw=v;logc('Starting password changed');commit('Starting password saved')},
  income:function(f){var a=num(f.amount);if(!(a>0))return toast('Enter an amount');S.income.push({id:uid(),date:f.date,category:f.category,desc:f.desc.trim(),amount:a,received:f.received});commit('Income recorded')},
  assetbuy:function(f){var a=num(f.cost);if(!(a>0))return toast('Enter the cost');S.assets.push({id:uid(),name:f.name.trim(),category:f.category,buyDate:f.buyDate,cost:a,paidFrom:f.paidFrom,saleDate:'',saleTo:'',salePrice:0,saleInto:'',notes:''});commit('Asset added')},
  assetedit:function(f,el){var a=S.assets.filter(function(x){return x.id===el.dataset.id})[0];if(!a)return;var c=num(f.cost);a.name=f.name.trim();a.buyDate=f.buyDate;if(c>=0)a.cost=c;a.paidFrom=f.paidFrom;commit('Asset saved')},
  assetsale:function(f,el){var a=S.assets.filter(function(x){return x.id===el.dataset.id})[0];if(!a)return;var p=num(f.salePrice);if(!(p>=0))return toast('Enter the sale price');if(f.saleDate<a.buyDate)return toast('Sale date is before the purchase date');a.saleDate=f.saleDate;a.salePrice=p;a.saleTo=f.saleTo||'';a.saleInto=f.saleInto;commit('Sale recorded')},
  payedit:function(f,el){
    var p=S.payments.filter(function(x){return x.id===el.dataset.id})[0];if(!p)return;
    var a=num(f.amount);if(!(a>0))return toast('Enter an amount');
    var before=kes(p.amount)+' for '+nm(p.memberId);
    p.memberId=f.member;p.kind=f.kind==='fine'?'fine':f.kind==='joining'?'joining':'contribution';p.month=p.kind==='contribution'?f.month:'';p.amount=r2(a);p.date=f.date;p.note=f.note||'';
    logc('Payment of '+before+' corrected to '+kes(p.amount)+' for '+nm(p.memberId));
    backModal();commit('Payment corrected');
  },
  fineov:function(f,el){
    var a=num(f.amount);if(!(a>=0))return toast('Enter an amount');var k=el.dataset.key,auto=parseFloat(el.dataset.auto);
    if(r2(a)===r2(auto))delete S.fineOv[k];else S.fineOv[k]=r2(a);
    logc('Fine amount changed to '+kes(a)+' ('+k.split(':')[0]+' fine)');
    backModal();commit('Fine updated');
  },
  finemanual:function(f,el){
    var a=num(f.amount);if(!(a>0))return toast('Enter an amount');var id=el.dataset.mid;
    if(id){var x=S.fines.filter(function(y){return y.id===id})[0];if(!x)return;logc('Fine of '+kes(x.amount)+' for '+nm(x.memberId)+' corrected to '+kes(a)+' for '+nm(f.member));x.memberId=f.member;x.date=f.date;x.amount=r2(a);x.reason=f.reason.trim()}
    else{S.fines.push({id:uid(),memberId:f.member,date:f.date,amount:r2(a),reason:f.reason.trim()});logc('Fine of '+kes(a)+' added for '+nm(f.member))}
    backModal();commit(id?'Fine corrected':'Fine added');
  },
  recedit:function(f,el){
    var k=el.dataset.k,r=findRec(k,el.dataset.id);if(!r)return;var a=num(f.amount);if(!(a>0))return toast('Enter an amount');
    var old=kes(r.amount);r.date=f.date;r.amount=r2(a);
    if(k==='exp'){r.category=f.category;r.from=f.from;r.desc=f.desc.trim();r.payee=(f.payee||'').trim()}
    if(k==='inc'){r.category=f.category;r.received=f.received;r.desc=f.desc.trim()}
    if(k==='bk'){r.bank=f.bank||'Bank';r.ref=f.ref||''}
    logc((k==='exp'?'Expense':k==='inc'?'Income':'Deposit')+' of '+old+' corrected to '+kes(r.amount));
    backModal();commit('Correction saved');
  },
  claim:function(f){
    if(!dbNS||!myId)return toast('Sign-in identity is not available');
    if(!mem(f.member))return;
    dbNS.doc('claims/'+myId).set({memberId:f.member,at:Date.now()}).then(function(){toast('Request sent')}).catch(function(){toast('Could not send the request')});
  },
  chat:function(f){
    var t=(f.text||'').trim();if(!t)return;
    if(!dbNS)return toast('Chat works on the shared Claude link only');
    var q=!!f.q,ta=$('#chat-text');
    getMyId().then(function(id){
      if(!id)return toast('Could not tell who you are yet. Wait a moment and send again');
      var prev=(chatByUser[id]||[]).slice();
      prev.push({id:uid(),t:t.slice(0,600),at:Date.now(),q:q,adm:isAdmin});prev=prev.slice(-200);
      if(ta)ta.value='';var cq=$('#chat-q');if(cq)cq.checked=false;
      dbNS.doc('chat/'+id).set({msgs:prev}).then(function(){toast('Sent')}).catch(function(e){if(ta&&!ta.value)ta.value=t;toast('Could not send ('+((e&&e.code)||'error')+'). Posting needs Contributor access')});
    });
  },
  expense:function(f){var a=num(f.amount);if(!(a>0))return toast('Enter an amount');S.expenses.push({id:uid(),date:f.date,category:f.category,desc:f.desc.trim(),payee:(f.payee||'').trim(),amount:a,from:f.from});commit('Expense recorded')},
  withdraw:function(f){var a=num(f.amount);if(!(a>0))return toast('Enter an amount');if(a>calc(f.date).bank.bankBal+0.005)return toast('That is more than the bank balance on that date');(S.withdrawals=S.withdrawals||[]).push({id:uid(),date:f.date,amount:a,ref:f.ref||'',note:f.note||''});commit('Withdrawal recorded')},
  cashcount:function(f){var a=num(f.counted);if(!(a>=0)||f.counted==='')return toast('Enter the cash counted');(S.cashCounts=S.cashCounts||[]).push({id:uid(),date:f.date,counted:a,note:f.note||''});commit('Cash count recorded')},
  reconset:function(f){S.recon=S.recon||{};S.recon.stmtDate=f.date||'';S.recon.stmtBal=f.bal===''?'':num(f.bal);commit('Statement balance saved')},
  bank:function(f){var a=num(f.amount);if(!(a>0))return toast('Enter an amount');S.bankings.push({id:uid(),date:f.date,amount:a,bank:f.bank||'Bank',ref:f.ref||''});commit('Banking recorded')},
  pay:function(f,el){var a=num(f.amount);if(!(a>0))return toast('Enter an amount');addPay({memberId:el.dataset.id,kind:'contribution',month:f.month,amount:a,date:f.date});commit('Payment recorded')},
  docupload:function(f,el){
    var inp=el.querySelector('#doc-file'),file=inp&&inp.files&&inp.files[0];
    if(!file)return toast('Choose a file');
    if(!assetsNS)return toast('Uploading is not available in this view');
    var ext=String(file.name.split('.').pop()).toLowerCase(),type=DOCEXT[ext];
    if(!type)return toast('This file type cannot be stored. Use a photo, PDF, CSV or text file. Save Word or Excel files as PDF first');
    var k=f.k||'',rid=f.rid||'',folder=f.folder||(k?DOCFOLDER[k]:'')||'f-other';
    if(k==='pay'&&rid){var pp=S.payments.filter(function(x){return x.id===rid})[0];if(pp&&pp.kind==='fine'&&!f.folder)folder='f-fine'}
    if(k==='exp'&&rid){var ee=S.expenses.filter(function(x){return x.id===rid})[0];if(ee&&ee.category==='Refund to member'&&!f.folder)folder='f-exit'}
    toast('Uploading '+file.name+'…');
    assetsNS.upload(file,{type:type}).then(function(r){
      S.docs.push({id:uid(),aid:r.id,name:file.name,type:r.contentType||type,size:r.sizeBytes||file.size,folder:folder,date:f.date||ASAT,note:(f.note||'').trim(),link:k&&rid?{k:k,id:rid}:null,by:myId||''});
      docDraft={k:'',rid:'',folder:'',note:'',date:''};
      logc('Document added: '+file.name+' in '+folderName(folder));
      commit('Document uploaded to '+folderName(folder));
    }).catch(function(e){var c=e&&e.code;toast(c==='too_large'?'That file is over 20 MB':c==='quota_or_state'?'Storage is full. Delete documents you no longer need':c==='unsupported_type'?'This file type cannot be stored':'Could not upload ('+(c||'error')+')')});
  },
  folderadd:function(f){var n=(f.name||'').trim();if(!n)return;if(S.folders.some(function(x){return x.name.toLowerCase()===n.toLowerCase()}))return toast('That folder already exists');S.folders.push({id:'f'+uid(),name:n});logc('Folder added: '+n);commit('Folder added')},
  colsave:function(f){
    var n=0,t=0;
    S.members.forEach(function(m){var a=num(f['a_'+m.id]);if(a>0){addPay({memberId:m.id,kind:'contribution',month:f.month,amount:a,date:f.date});n++;t+=a}});
    if(!n)return toast('Enter at least one amount received');
    colDraft={};colDate=f.date;logc(n+' contributions for '+f.month+' recorded, KES '+fmt(t));commit(n+' payment'+(n>1?'s':'')+' recorded, KES '+fmt(t));
  },
  depprev:function(f){var a=num(f.amount);if(!(a>0))return toast('Enter an amount');depDraft={mid:f.member,amount:a,date:f.date,note:(f.note||'').trim()};render()},
  cellpay:function(f,el){var a=num(f.amount);if(!(a>0))return toast('Enter an amount');addPay({memberId:el.dataset.id,kind:'contribution',month:el.dataset.mo,amount:a,date:f.date});commit('Payment recorded')},
  finepay:function(f,el){var a=num(f.amount);if(!(a>0))return toast('Enter an amount');addPay({memberId:el.dataset.id,kind:'fine',amount:a,date:f.date});commit('Fine payment recorded')},
  ovr:function(f,el){var a=num(f.due);if(!(a>=0))return toast('Enter an amount');S.dueOv[el.dataset.id+'|'+el.dataset.mo]=a;commit('Amount updated')},
  memberedit:function(f,el){var m=mem(el.dataset.id);if(!m)return;var nn=(f.no||'').trim();if(nn&&S.members.some(function(x){return x.id!==m.id&&String(x.no).toLowerCase()===nn.toLowerCase()}))return toast('Another member already has the number '+nn);if(nn)m.no=nn;m.name=f.name.trim();m.phone=f.phone||'';m.email=(f.email||'').trim();m.joinDate=f.joinDate;var r=num(f.rate);if(r>=0)m.rate=r;commit('Details saved')},
  event:function(f,el){
    var id=el.dataset.id,ev=id?S.events.filter(function(e){return e.id===id})[0]:null;
    if(ev){ev.title=f.title.trim();ev.date=f.date;ev.type=f.type;ev.note=f.note||'';commit('Activity saved')}
    else{var n={id:'ev-'+uid(),date:f.date,type:f.type,title:f.title.trim(),note:f.note||''};S.events.push(n);calKey=n.date.slice(0,7);commit('Activity added');openModal({t:'event',id:n.id})}
  },
  join:function(f){
    var rate=num(f.rate);if(!(rate>=0))return toast('Enter a monthly amount');
    var m={id:'m'+uid(),name:f.name.trim(),phone:f.phone||'',email:(f.email||'').trim(),joinDate:f.date,exitDate:'',rate:rate};
    if(f.prev){m.prevId=f.prev;var pm=mem(f.prev);m.no=(pm&&pm.no)||nextNo()}else m.no=nextNo();
    S.members.push(m);
    if(f.mode==='lump'){
      var la=r2(num(f.lump)||0);
      if(la>0)addPay({memberId:m.id,kind:'joining',amount:la,date:f.date,note:'Lump-sum joining contribution'});
      joinPrefill=null;if(f.prev)logc(m.name+' re-admitted');commit(m.name+(f.prev?' re-admitted':' added')+(la?' with a lump sum of '+kes(la):''));return;
    }
    var j=joinCalc(f.date,rate,!!f.cur,num(f.yrs)||0,(f.py===''||f.py==null)?null:num(f.py),num(f.extra)||0);
    if(f.rec){
      var jm=f.date.slice(0,7);
      if(rate>0)j.months.forEach(function(k){addPay({memberId:m.id,kind:'contribution',month:k,amount:rate,date:f.date,note:k<jm?'Catch-up on joining':''})});
      var extraAmt=r2(j.earlier+j.extra);
      if(extraAmt>0)addPay({memberId:m.id,kind:'joining',amount:extraAmt,date:f.date,note:j.yrs+' earlier year(s) × '+fmt(j.py)+(j.extra?' + extra '+fmt(j.extra):'')});
    }
    joinPrefill=null;if(f.prev)logc(m.name+' re-admitted');commit(m.name+(f.prev?' re-admitted':' added')+(f.rec&&j.total?' with '+kes(j.total)+' recorded':''));
  },
  exit:function(f){
    var ded=num(f.ded)||0,x=exitCalc(f.member,f.date,ded,num(f.rp),num(f.sp));if(!x)return;
    var m=mem(f.member);
    if(x.finesOut>0)addPay({memberId:m.id,kind:'fine',amount:x.finesOut,date:f.date,note:'Settled from refund',offset:true});
    m.exitDate=f.date;
    if(x.refund>0)S.expenses.push({id:uid(),date:f.date,category:'Refund to member',desc:'Exit refund, '+m.name+' ('+x.rp+'% of contributions + '+x.sp+'% of surplus share)',payee:m.name,amount:x.refund,from:f.from});
    commit(m.name+' marked as left'+(x.refund>0?'. Refund of '+kes(x.refund)+' recorded as an expense':''));
  },
  opening:function(f){
    var v=function(k){var x=num(f[k]);return x>0?r2(x):0};
    S.settings.opening={date:f.date||'',bank:v('bank'),cash:v('cash'),mpesa:v('mpesa'),note:(f.note||'').trim()};
    commit('Balances brought forward saved');
  },
  settings:function(f){
    var st=S.settings,n=function(k){var v=num(f[k]);return v>=0?v:st[k]};
    var due=Math.round(n('dueDay')),fd=Math.round(n('finesDay'));
    if(due<1||due>27||fd<=due||fd>28)return toast('Fines day must come after the due day (max 28)');
    st.name=f.name.trim()||st.name;st.dashTitle=String(f.dashTitle||'').trim();st.year=Math.round(n('year'));st.foundedYear=Math.min(st.year,Math.round(n('foundedYear')));st.contribution=n('contribution');st.dueDay=due;st.finesDay=fd;st.latePct=n('latePct');st.mtgLate=n('mtgLate');st.mtgAbsent=n('mtgAbsent');st.mtgApology=n('mtgApology')||0;st.agmLate=n('agmLate');st.agmAbsent=n('agmAbsent');st.agmApology=n('agmApology')||0;st.refundPct=Math.min(100,n('refundPct'));st.surplusPct=Math.min(100,n('surplusPct'));st.surplusBasis=f.surplusBasis==='equal'?'equal':'proportional';st.surplusAssets=f.surplusAssets==='yes';
    calKey=ASAT.slice(0,7);commit('Settings saved');
  }
};
function csvText(){
  var c=calc(ASAT),q=function(s){return '"'+String(s).replace(/"/g,'""')+'"'};
  var head=['Member'].concat(c.MS.map(function(M){return M.label})).concat(['Contributed','Due to date','Contributions owed','Fines charged','Fines paid','Fines owed','Total owed']);
  var lines=[head.map(q).join(',')];
  c.rows.forEach(function(r){lines.push([q(r.m.name)].concat(c.MS.map(function(M){return r.cells[M.key].paid})).concat([r.contributed,r.dueToDate,r.arrears,r.finesCharged,r.finesPaid,r.finesOutstanding,r.owed]).join(','))});
  var T=c.T;lines.push([q('All members')].concat(c.MS.map(function(M){return T.byMonth[M.key].paid})).concat([T.contributed,T.dueToDate,T.arrears,T.finesCharged,T.finesPaid,T.finesOutstanding,T.owed]).join(','));
  return lines.join('\n');
}
var LIB_PDF='https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',LIB_TBL='https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js',LIB_DOCX='https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js',LIB_XLSX='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
var libP={};
function loadLib(url){
  if(libP[url])return libP[url];
  libP[url]=new Promise(function(res,rej){var s=document.createElement('script');s.src=url;s.onload=res;s.onerror=function(){delete libP[url];rej(new Error('load'))};document.head.appendChild(s)});
  return libP[url];
}
var NUMRE=/^-?(?!0\d)[\d,]+(\.\d+)?$/;
function pdfText(t){return String(t==null?'':t).replace(/−/g,'-').replace(/✓/g,'OK').replace(/…/g,'...').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g,'')}
var MIME={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',csv:'text/csv',html:'text/html',json:'application/json',txt:'text/plain'};
function embedded(){return !!(window.claude&&window.claude.use)}
function deliverLocal(name,data){
  var ext=String(name.split('.').pop()).toLowerCase(),mime=MIME[ext]||'application/octet-stream';
  var blob=data instanceof Blob?data:new Blob([data],{type:mime+(typeof data==='string'?';charset=utf-8':'')});
  var anchor=function(){
    try{var url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(function(){a.remove();URL.revokeObjectURL(url)},5000);toast('Download started: '+name+'. Look in your Downloads folder.')}
    catch(e){if(typeof data==='string'){fileDraft={name:name,data:data};openModal({t:'file',id:name})}else toast('This browser could not save the file. Open the page in Chrome or Safari and try again')}
  };
  var mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  try{
    if(mobile&&navigator.canShare&&typeof File!=='undefined'){
      var f=new File([blob],name,{type:mime});
      if(navigator.canShare({files:[f]})){navigator.share({files:[f],title:name}).then(function(){toast('Choose Save to Files, Drive or WhatsApp to keep it')}).catch(function(e){if(e&&e.name==='AbortError')return;anchor()});return}
    }
  }catch(e){}
  anchor();
}
function saveBinary(name,data){
  if(!downloads){if(embedded())toast('Saving files is not available in this view. Open the dashboard in the Claude app or website');else deliverLocal(name,data);return}
  downloads.save({filename:name,data:data}).then(function(){toast('File saved')}).catch(function(e){if(e&&e.code==='declined')return;toast('Could not save the file')});
}
function reportPdf(R,c){
  return loadLib(LIB_PDF).then(function(){return loadLib(LIB_TBL)}).then(function(){
    var J=window.jspdf.jsPDF,wide=R.sections.some(function(s){return s.head.length>6});
    var doc=new J({orientation:wide?'landscape':'portrait',unit:'pt',format:'a4'});
    var PH=doc.internal.pageSize.getHeight(),y=46;
    doc.setFont('helvetica','bold');doc.setFontSize(17);doc.text(pdfText(S.settings.name),40,y);y+=20;
    doc.setFontSize(12);doc.text(pdfText(R.title),40,y);y+=15;
    doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(90,100,120);doc.text(pdfText('As at '+dlabel(c.asAt)+'. All amounts in KES.'),40,y);doc.setTextColor(20,32,46);y+=8;
    R.sections.forEach(function(s){
      if(y>PH-110){doc.addPage();y=44}
      doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text(pdfText(s.h),40,y+16);doc.setFont('helvetica','normal');
      doc.autoTable({startY:y+22,head:s.head.length?[s.head.map(pdfText)]:undefined,body:s.rows.length?s.rows.map(function(r){return r.map(pdfText)}):[['None']],foot:s.foot?[s.foot.map(pdfText)]:undefined,theme:'grid',margin:{left:40,right:40,bottom:50},
        styles:{fontSize:8,cellPadding:3,lineColor:[211,218,230],lineWidth:.4,textColor:[20,32,46]},headStyles:{fillColor:[29,78,137],textColor:255},footStyles:{fillColor:[233,238,246],textColor:[20,32,46],fontStyle:'bold'},
        didParseCell:function(d){var i=d.column.index;if(i===0)return;if(d.section==='head'){if(s.rows[0]&&NUMRE.test(String(s.rows[0][i])))d.cell.styles.halign='right'}else if(NUMRE.test(String(d.cell.raw)))d.cell.styles.halign='right'}});
      y=doc.lastAutoTable.finalY+8;
    });
    if(y>PH-90){doc.addPage();y=44}
    y+=34;doc.setFontSize(9);var W=doc.internal.pageSize.getWidth(),gw=(W-80-40)/3;
    (R.sign||['Treasurer','Chairperson','Date']).forEach(function(t,i){var x=40+i*(gw+20);doc.line(x,y,x+gw,y);doc.text(t,x,y+12)});
    var n=doc.getNumberOfPages();for(var i=1;i<=n;i++){doc.setPage(i);doc.setFontSize(8);doc.setTextColor(120,130,145);doc.text(pdfText(S.settings.name+' · page '+i+' of '+n).replace(/\xB7/g,'-'),40,PH-24);doc.setTextColor(20,32,46)}
    return doc.output('arraybuffer');
  });
}
function reportDocx(R,c){
  return loadLib(LIB_DOCX).then(function(){
    var d=window.docx,wide=R.sections.some(function(s){return s.head.length>6}),kids=[];
    kids.push(new d.Paragraph({text:S.settings.name,heading:d.HeadingLevel.TITLE}));
    kids.push(new d.Paragraph({text:R.title,heading:d.HeadingLevel.HEADING_1}));
    kids.push(new d.Paragraph({children:[new d.TextRun({text:'As at '+dlabel(c.asAt)+'. All amounts in KES.',italics:true,color:'566578',size:18})]}));
    R.sections.forEach(function(s){
      kids.push(new d.Paragraph({text:s.h,heading:d.HeadingLevel.HEADING_2,spacing:{before:260,after:90}}));
      if(!s.rows.length){kids.push(new d.Paragraph({text:'None'}));return}
      var cell=function(t,i,bold,fill,color){return new d.TableCell({shading:fill?{type:d.ShadingType.CLEAR,fill:fill,color:'auto'}:undefined,margins:{top:50,bottom:50,left:80,right:80},children:[new d.Paragraph({alignment:(i>0&&NUMRE.test(String(t)))?d.AlignmentType.RIGHT:d.AlignmentType.LEFT,children:[new d.TextRun({text:String(t==null?'':t),bold:!!bold,size:18,color:color||'14202E'})]})]})};
      var rows=[];
      if(s.head.length)rows.push(new d.TableRow({tableHeader:true,children:s.head.map(function(t,i){return cell(t,i,true,'1D4E89','FFFFFF')})}));
      s.rows.forEach(function(r){rows.push(new d.TableRow({cantSplit:true,children:r.map(function(t,i){return cell(t,i,false)})}))});
      if(s.foot)rows.push(new d.TableRow({children:s.foot.map(function(t,i){return cell(t,i,true,'E9EEF6')})}));
      kids.push(new d.Table({width:{size:100,type:d.WidthType.PERCENTAGE},rows:rows}));
    });
    kids.push(new d.Paragraph({text:'',spacing:{before:500}}));
    kids.push(new d.Paragraph({children:[new d.TextRun({text:(R.sign||['Treasurer','Chairperson','Date']).map(function(t){return t+': ____________________'}).join('     '),size:18})]}));
    var foot=new d.Footer({children:[new d.Paragraph({alignment:d.AlignmentType.CENTER,children:[new d.TextRun({children:[S.settings.name+'  |  Page ',d.PageNumber.CURRENT,' of ',d.PageNumber.TOTAL_PAGES],size:16,color:'566578'})]})]});
    var doc=new d.Document({creator:S.settings.name,title:R.title,styles:{default:{document:{run:{font:'Calibri',size:20}}}},sections:[{properties:{page:{size:{orientation:wide?d.PageOrientation.LANDSCAPE:d.PageOrientation.PORTRAIT},margin:{top:850,bottom:850,left:850,right:850}}},footers:{default:foot},children:kids}]});
    return d.Packer.toBlob(doc);
  });
}
function reportXlsx(R,c){
  return loadLib(LIB_XLSX).then(function(){
    var wide=R.sections.some(function(s){return s.head.length>6}),wb=new window.ExcelJS.Workbook();
    wb.creator=S.settings.name;wb.created=new Date();
    var buildSheet=function(secs,sname){
    var ws=wb.addWorksheet(sname,{pageSetup:{paperSize:9,orientation:wide?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:.4,right:.4,top:.6,bottom:.6,header:.3,footer:.3},horizontalCentered:false},headerFooter:{oddFooter:'&L'+S.settings.name.replace(/&/g,'&&')+'&CPage &P of &N&RPrinted &D'},views:[{showGridLines:false}]});
    var ncol=Math.max.apply(null,secs.map(function(s){return Math.max(s.head.length,s.rows[0]?s.rows[0].length:0)}).concat([2]));
    var widths=[];for(var i=0;i<ncol;i++)widths.push(i===0?30:13);
    var thin={style:'thin',color:{argb:'FFD3DAE6'}},box={top:thin,left:thin,bottom:thin,right:thin};
    var put=function(vals,o){
      var row=ws.addRow(vals.map(function(v,i){var t=String(v==null?'':v);if(i>0&&NUMRE.test(t))return Number(t.replace(/,/g,''));return t}));
      row.eachCell({includeEmpty:true},function(cell,i){
        var v=cell.value;if(i>1&&typeof v==='number'){cell.numFmt=Math.abs(v-Math.round(v))<1e-9?'#,##0;[Red]-#,##0':'#,##0.00;[Red]-#,##0.00';cell.alignment={horizontal:'right',vertical:'middle'}}else cell.alignment={vertical:'middle',wrapText:i===1&&ncol===2?false:false};
        if(o&&o.box)cell.border=box;
        if(o&&o.fill)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:o.fill}};
        cell.font={name:'Calibri',size:10,bold:!!(o&&o.bold),color:{argb:(o&&o.color)||'FF14202E'}};
        if(typeof v==='string'&&v.length>(widths[i-1]||13))widths[i-1]=Math.min(46,Math.max(widths[i-1]||13,v.length+2));
      });
      return row;
    };
    var t1=ws.addRow([S.settings.name]);t1.font={name:'Calibri',size:16,bold:true};
    var t2=ws.addRow([R.title]);t2.font={name:'Calibri',size:12,bold:true};
    var t3=ws.addRow(['As at '+dlabel(c.asAt)+'. All amounts in KES.']);t3.font={name:'Calibri',size:9,italic:true,color:{argb:'FF566578'}};
    secs.forEach(function(s){
      ws.addRow([]);var hr=ws.addRow([s.h]);hr.font={name:'Calibri',size:11,bold:true,color:{argb:'FF1D4E89'}};
      if(!s.rows.length){put(['None']);return}
      var first=ws.rowCount+1;
      if(s.head.length){var hdr=put(s.head,{box:1,fill:'FF1D4E89',color:'FFFFFFFF',bold:1});hdr.eachCell({includeEmpty:true},function(cell,i){if(i>1)cell.alignment={horizontal:'right',vertical:'middle'}});ws.getRow(first).height=18}
      s.rows.forEach(function(r){put(r,{box:1})});
      if(s.foot)put(s.foot,{box:1,fill:'FFE9EEF6',bold:1});
    });
    ws.addRow([]);ws.addRow([]);
    var sg=ws.addRow((R.sign||['Treasurer','Chairperson','Date']).map(function(t){return t+': ____________'}));sg.font={name:'Calibri',size:10};
    ws.columns=widths.map(function(w){return{width:w}});
    ws.pageSetup.printArea='A1:'+String.fromCharCode(64+Math.min(ncol,26))+ws.rowCount;
    };
    /* one worksheet per section, never merged into a single sheet */
    var used={};
    if(!R.sections.length)buildSheet([],'Report');
    R.sections.forEach(function(s,i){var nm=String(s.h||('Section '+(i+1))).replace(/[\\\/\?\*\[\]:]/g,' ').replace(/\s+/g,' ').trim().slice(0,28)||('Section '+(i+1));var base=nm,k=2;while(used[nm.toLowerCase()]){nm=base.slice(0,26)+' '+k++}used[nm.toLowerCase()]=1;buildSheet([s],nm)});
    return wb.xlsx.writeBuffer();
  });
}
function exportReport(R,c,kind){
  var name=reportFile(R,kind==='pdf'?'pdf':kind==='xlsx'?'xlsx':'docx');
  toast('Preparing '+(kind==='pdf'?'PDF':kind==='xlsx'?'Excel':'Word')+' file…');
  var job=kind==='pdf'?reportPdf(R,c):kind==='xlsx'?reportXlsx(R,c):reportDocx(R,c);
  job.then(function(data){saveBinary(name,data)}).catch(function(){toast('Could not prepare the file. Check your connection and try again')});
}
var fileDraft=null;
function save(name,data){
  var fallback=function(){fileDraft={name:name,data:data};openModal({t:'file',id:name})};
  if(!downloads){if(embedded())fallback();else deliverLocal(name,data);return}
  downloads.save({filename:name,data:data}).then(function(){toast('File saved')}).catch(function(e){if(e&&e.code==='declined')return;fallback()});
}
function shiftMonth(k,n){var y=+k.slice(0,4),m=+k.slice(5)+n;while(m>12){m-=12;y++}while(m<1){m+=12;y--}return y+'-'+pad(m)}

document.addEventListener('click',function(e){
  var t=e.target;
  if(t.id==='modal'){closeModal();return}
  var b=t.closest('[data-act]');if(!b)return;
  var a=b.dataset.act,id=b.dataset.id;
  if(!isAdmin&&MUT[a]){toast('Only the treasurer or a moderator can make changes. Use the Chat tab to ask a question');return}
  switch(a){
    case 'rename':tab='members';selDay=null;render();window.scrollTo(0,0);setTimeout(function(){var e=document.getElementById('s-name');if(e){e.scrollIntoView({block:'center'});e.focus();e.select()}},60);break;
    case 'tab':tab=b.dataset.t;selDay=null;render();window.scrollTo(0,0);break;
    case 'goto':if(modal)closeModal();tab=b.dataset.t;render();window.scrollTo(0,0);break;
    case 'today':ASAT=TODAY;calKey=ASAT.slice(0,7);render();if(modal)renderModal();break;
    case 'scope':lateScope=b.dataset.s;render();break;
    case 'asset':openModal({t:'asset',id:id});break;
    case 'delinc':if(confirmAct('inc'+id)){S.income=S.income.filter(function(p){return p.id!==id});commit('Income deleted')}else render();break;
    case 'undosale':{var a=S.assets.filter(function(x){return x.id===id})[0];if(a){a.saleDate='';a.salePrice=0;a.saleTo='';a.saleInto=''}commit('Sale removed');break}
    case 'delasset':if(confirmAct('ast'+id)){S.assets=S.assets.filter(function(x){return x.id!==id});modal=null;commit('Asset deleted')}else renderModal();break;
    case 'editpay':openModal({t:'pay',id:id,back:modal});break;
    case 'editfine':openModal({t:'fine',key:b.dataset.key||'',mid:b.dataset.mid||'',memberId:id,back:modal});break;
    case 'newfine':openModal({t:'fine',key:'',mid:'',memberId:id||'',back:modal});break;
    case 'editrec':openModal({t:'rec',k:b.dataset.k,id:id,back:modal});break;
    case 'delrec':if(confirmAct('rec'+id)){var kk=b.dataset.k,r0=findRec(kk,id);if(r0)logc((kk==='exp'?'Expense':kk==='inc'?'Income':'Deposit')+' of '+kes(r0.amount)+' deleted');if(kk==='exp')S.expenses=S.expenses.filter(function(x){return x.id!==id});else if(kk==='inc')S.income=S.income.filter(function(x){return x.id!==id});else S.bankings=S.bankings.filter(function(x){return x.id!==id});backModal();commit('Deleted')}else renderModal();break;
    case 'delfine':if(confirmAct('fine'+id)){var fz=S.fines.filter(function(x){return x.id===id})[0];if(fz)logc('Fine of '+kes(fz.amount)+' for '+nm(fz.memberId)+' deleted');S.fines=S.fines.filter(function(x){return x.id!==id});backModal();commit('Fine deleted')}else renderModal();break;
    case 'finewaive':S.fineOv[b.dataset.key]=0;logc('Fine waived ('+b.dataset.key.split(':')[0]+' fine)');backModal();commit('Fine waived');break;
    case 'finereset':delete S.fineOv[b.dataset.key];logc('Fine set back to the rule amount');backModal();commit('Back to the rule amount');break;
    case 'reinstate':{var rm=mem(id);if(rm){rm.exitDate='';logc(rm.name+' reinstated')}commit('Member reinstated. Any refund or settled fines stay in the records: edit or delete them if needed');break}
    case 'approve':{var uidA=b.dataset.uid,cl=claimsAll.filter(function(x){return x.id===uidA})[0];if(cl&&mem(cl.memberId)){S.links[uidA]=cl.memberId;logc(whoName(uidA)+' linked to '+nm(cl.memberId));if(dbNS)dbNS.doc('claims/'+uidA).delete().catch(function(){});commit('Linked')}break}
    case 'reject':if(dbNS)dbNS.doc('claims/'+b.dataset.uid).delete().then(function(){toast('Request removed')}).catch(function(){toast('Could not remove the request')});break;
    case 'unlink':delete S.links[b.dataset.uid];logc('A sign-in was unlinked from a member');commit('Unlinked');break;
    case 'copyfile':{var ta=$('#file-text');var okc=function(){toast('Copied')};if(navigator.clipboard&&navigator.clipboard.writeText&&fileDraft)navigator.clipboard.writeText(fileDraft.data).then(okc,function(){ta.select();toast('Press and hold to copy')});else if(ta){ta.select();toast('Press and hold to copy')}break}
    case 'memstmt':{var cx=calc(ASAT),RX=buildReport('statement',cx,id);save(reportFile(RX,'html'),reportHtml(RX,cx));break}
    case 'memstmtcsv':{var cy=calc(ASAT),RY=buildReport('statement',cy,id);save(reportFile(RY,'csv'),reportCsv(RY,cy));break}
    case 'repview':openModal({t:'report',id:repType});break;
    case 'repcopy':{var cc=calc(ASAT),RR=buildReport(repType,cc,repMem),tx=reportText(RR,cc,0).replace(/\*/g,'');var done=function(){toast('Report copied')};if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(tx).then(done,function(){toast('Could not copy. Use Download instead')});else toast('Could not copy. Use Download instead');break}
    case 'rephtml':{var c2=calc(ASAT),R2=buildReport(repType,c2,repMem);save(reportFile(R2,'html'),reportHtml(R2,c2));break}
    case 'reppdf':case 'repdocx':case 'repxlsx':{var c4=calc(ASAT),R4=buildReport(repType,c4,repMem);exportReport(R4,c4,a==='reppdf'?'pdf':a==='repxlsx'?'xlsx':'docx');break}
    case 'memstmtpdf':case 'memstmtdocx':case 'memstmtxlsx':{var c5=calc(ASAT),R5=buildReport('statement',c5,id);exportReport(R5,c5,a==='memstmtpdf'?'pdf':a==='memstmtxlsx'?'xlsx':'docx');break}
    case 'receipt':openModal({t:'receipt',id:id,back:modal});break;
    case 'rcpthtml':case 'rcptpdf':case 'rcptdocx':case 'rcptxlsx':case 'rcptcopy':{var RR0=buildReceipt(id);if(!RR0)break;
      if(a==='rcpthtml')save(reportFile(RR0,'html'),reportHtml(RR0,RR0.c));
      else if(a==='rcptcopy'){var tx0=reportText(RR0,RR0.c,0).replace(/\*/g,'');if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(tx0).then(function(){toast('Receipt copied')},function(){toast('Could not copy')});else toast('Could not copy')}
      else exportReport(RR0,RR0.c,a==='rcptpdf'?'pdf':a==='rcptxlsx'?'xlsx':'docx');break}
    case 'preprep':repType='prepaid';tab='reports';render();window.scrollTo(0,0);break;
    case 'histrep':repType='history';tab='reports';render();window.scrollTo(0,0);break;
    case 'regrep':repType=b.dataset.t;tab='reports';render();window.scrollTo(0,0);break;
    case 'regprint':{var c3=calc(ASAT),R3=buildReport('register',c3,repMem);save(reportFile(R3,'html'),reportHtml(R3,c3));break}
    case 'fullrep':repType='full';tab='reports';render();window.scrollTo(0,0);break;
    case 'repcsv':{var c3=calc(ASAT),R3=buildReport(repType,c3,repMem);save(reportFile(R3,'csv'),reportCsv(R3,c3));break}
    case 'chatdel':case 'chatdone':{var cu=b.dataset.uid;if(!isAdmin&&cu!==myId)return;var arr=(chatByUser[cu]||[]).slice();
      arr=a==='chatdel'?arr.filter(function(m){return m.id!==id}):arr.map(function(m){return m.id===id?Object.assign({},m,{done:true}):m});
      if(dbNS)dbNS.doc('chat/'+cu).set({msgs:arr}).catch(function(){toast('Could not update the message')});break}
    case 'syncnow':if(dbDoc){if(dirty||writing){flush();toast('Saving your changes…')}else dbDoc.get().then(function(sn){var d=sn.exists&&sn.data();if(d&&d.state){var nx=JSON.stringify(d.state);if(nx!==JSON.stringify(S)){S=normalize(JSON.parse(nx));localSave();render();if(modal)renderModal();toast('Updated with the latest records')}else toast('Already up to date')}else if(!S.sample){persist();toast('Sending this device\'s records to the shared ledger')}else toast('Nothing saved yet. Make a change to start the shared ledger')}).catch(function(){toast('Could not reach the shared ledger')})}break;
    case 'member':openModal({t:'member',id:id});break;
    case 'cell':openModal({t:'cell',id:id,mo:b.dataset.mo});break;
    case 'ev':openModal({t:'event',id:id});break;
    case 'newev':openModal({t:'event',id:null,date:b.dataset.date});break;
    case 'close':closeModal();break;
    case 'calprev':calKey=shiftMonth(calKey,-1);selDay=null;render();break;
    case 'calnext':calKey=shiftMonth(calKey,1);selDay=null;render();break;
    case 'day':selDay=(selDay===b.dataset.date)?null:b.dataset.date;render();break;
    case 'daynone':selDay=null;render();break;
    case 'att':{var k=b.dataset.ev+':'+b.dataset.m;if(S.att[k]===b.dataset.code)delete S.att[k];else S.att[k]=b.dataset.code;commit();break}
    case 'allabs':{var evA=S.events.filter(function(x){return x.id===id})[0],nA=0;S.members.forEach(function(m){if(m.joinDate<=evA.date&&(!m.exitDate||m.exitDate>=evA.date)&&!S.att[evA.id+':'+m.id]){S.att[evA.id+':'+m.id]='A';nA++}});commit(nA+' marked absent');break}
    case 'clearatt':if(confirmAct('ca'+id)){Object.keys(S.att).forEach(function(k){if(k.indexOf(id+':')===0)delete S.att[k]});commit('Register cleared')}break;
    case 'finenow':S.settings.fineAtMeeting=!S.settings.fineAtMeeting;commit(S.settings.fineAtMeeting?'Fines now charged at the meeting':'Fines charged on the fine date');break;
    case 'allp':{var ev=S.events.filter(function(x){return x.id===id})[0];S.members.forEach(function(m){if(m.joinDate<=ev.date&&(!m.exitDate||m.exitDate>=ev.date)&&!S.att[ev.id+':'+m.id])S.att[ev.id+':'+m.id]='P'});commit('Marked present');break}
    case 'delev':if(confirmAct('ev'+id)){S.events=S.events.filter(function(x){return x.id!==id});Object.keys(S.att).forEach(function(k){if(k.indexOf(id+':')===0)delete S.att[k]});modal=null;commit('Activity deleted')}else renderModal();break;
    case 'delpay':if(confirmAct('pay'+id)){var pz=S.payments.filter(function(p){return p.id===id})[0];if(pz)logc('Payment of '+kes(pz.amount)+' for '+nm(pz.memberId)+' deleted');S.payments=S.payments.filter(function(p){return p.id!==id});if(modal&&modal.t==='pay')backModal();commit('Payment deleted')}else renderModal();break;
    case 'delexp':if(confirmAct('exp'+id)){S.expenses=S.expenses.filter(function(p){return p.id!==id});commit('Expense deleted')}else render();break;
    case 'delwd':if(confirmAct('wd'+id)){S.withdrawals=(S.withdrawals||[]).filter(function(p){return p.id!==id});commit('Withdrawal deleted')}else render();break;
    case 'delcc':if(confirmAct('cc'+id)){S.cashCounts=(S.cashCounts||[]).filter(function(p){return p.id!==id});commit('Cash count deleted')}else render();break;
    case 'reconk':{S.recon=S.recon||{};S.recon.cleared=S.recon.cleared||{};var kk=b.dataset.k;if(S.recon.cleared[kk])delete S.recon.cleared[kk];else S.recon.cleared[kk]=true;commit();break}
    case 'reconall':{S.recon=S.recon||{};var dd=S.recon.stmtDate||ASAT;S.recon.cleared=S.recon.cleared||{};bankMoves(calc(ASAT).bank,ASAT).forEach(function(x){if(x.date<=dd)S.recon.cleared[x.k]=true});commit('Ticked everything up to '+dlabel(dd));break}
    case 'reconclear':S.recon=S.recon||{};S.recon.cleared={};commit('All unticked');break;
    case 'delbank':if(confirmAct('bk'+id)){S.bankings=S.bankings.filter(function(p){return p.id!==id});commit('Deposit deleted')}else render();break;
    case 'delmember':if(confirmAct('mem'+id)){S.members=S.members.filter(function(m){return m.id!==id});S.payments=S.payments.filter(function(p){return p.memberId!==id});Object.keys(S.att).forEach(function(k){if(k.slice(-id.length-1)===':'+id)delete S.att[k]});modal=null;commit('Member deleted')}else renderModal();break;
    case 'ovrreset':delete S.dueOv[id+'|'+b.dataset.mo];commit('Back to standard amount');break;
    case 'readmit':{var rm0=mem(id);if(rm0){modal=null;renderModal();joinPrefill={readmit:id,name:rm0.name,phone:rm0.phone||'',email:rm0.email||''};tab='members';render();window.scrollTo(0,0);setTimeout(function(){var el=$('#join-form');if(el)el.scrollIntoView()},30)}break}
    case 'readmitcancel':joinPrefill=null;render();break;
    case 'colfill':document.querySelectorAll('#main input[data-col]').forEach(function(i){var b=num(i.dataset.bal);if(b>0){i.value=b;colDraft[i.dataset.col]=String(b)}});break;
    case 'setfines':{var u1=settleFromPrepaid(id,ASAT);commit(u1>0?'KES '+fmt(u1)+' of fines settled from prepayment':'Nothing to settle');break}
    case 'setfinesall':{var tt1=0,nn1=0;S.members.forEach(function(m){var u=settleFromPrepaid(m.id,ASAT);if(u>0){tt1+=u;nn1++}});commit(nn1?'KES '+fmt(tt1)+' of fines settled for '+nn1+' member'+(nn1>1?'s':''):'Nothing to settle');break}
    case 'chatretry':chatErr='';startChat();toast('Trying again');render();break;
    case 'attach':docDraft={k:b.dataset.k,rid:id,folder:'',note:'',date:''};docLink=null;docFolder='';tab='documents';render();window.scrollTo(0,0);break;
    case 'docsfor':docLink={k:b.dataset.k,id:id};docFolder='';tab='documents';render();window.scrollTo(0,0);break;
    case 'docfolder':docFolder=id;docLink=null;docQ='';render();break;
    case 'docdl':{var d1=S.docs.filter(function(x){return x.id===id})[0];if(!d1)break;toast('Preparing '+d1.name+'…');fetchDoc(d1).then(function(bl){saveBinary(d1.name,bl)}).catch(function(){toast('Could not get the file. Check your connection and try again')});break}
    case 'docprint':{var d2=S.docs.filter(function(x){return x.id===id})[0];if(d2)docPrintSheet([d2],'print-'+d2.name.replace(/\.[^.]+$/,'')+'.html');break}
    case 'docprintall':{var q2=docQ.trim().toLowerCase(),lst=S.docs.slice().sort(function(a,b){return a.date<b.date?1:-1});
      if(docLink)lst=lst.filter(function(d){return d.link&&d.link.k===docLink.k&&d.link.id===docLink.id});else if(docFolder&&docFolder!=='all')lst=lst.filter(function(d){return d.folder===docFolder});
      if(q2)lst=lst.filter(function(d){return (d.name+' '+(d.note||'')+' '+linkLabel(d.link)+' '+folderName(d.folder)).toLowerCase().indexOf(q2)>=0});
      docPrintSheet(lst,'supporting-documents-'+ASAT+'.html');break}
    case 'docback':docFolder='';docLink=null;docQ='';render();break;
    case 'docdel':{if(!confirmAct('d'+id)){render();break}var dd=S.docs.filter(function(x){return x.id===id})[0];if(!dd)break;
      var fin=function(){S.docs=S.docs.filter(function(x){return x.id!==id});logc('Document deleted: '+dd.name);commit('Document deleted')};
      if(assetsNS)assetsNS.delete(dd.aid).then(fin).catch(function(e){toast('Could not delete the file ('+((e&&e.code)||'error')+')')});else fin();break}
    case 'folderdel':{if(!confirmAct('fd'+id)){render();break}S.folders=S.folders.filter(function(x){return x.id!==id});docFolder='';commit('Folder deleted');break}
    case 'depcancel':depDraft=null;render();break;
    case 'depconfirm':{
      if(!depDraft)break;var A=allocateDeposit(depDraft.mid,depDraft.amount,depDraft.date);if(!A||!(A.total>0)){toast('Nothing to record');break}
      var bid=uid(),nt='Lump sum deposit'+(depDraft.note?': '+depDraft.note:'');
      A.steps.forEach(function(s){addPay(s.t==='fine'?{memberId:depDraft.mid,kind:'fine',amount:s.amt,date:depDraft.date,note:nt,bid:bid}:{memberId:depDraft.mid,kind:'contribution',month:s.key,amount:s.amt,date:depDraft.date,note:nt,bid:bid})});
      logc('Lump sum of '+kes(A.total)+' spread forward for '+nm(depDraft.mid));var tt=A.total;depDraft=null;commit('KES '+fmt(tt)+' recorded and spread forward');break}
    case 'delbatch':if(confirmAct('b'+id)){var bs=S.payments.filter(function(p){return p.bid===id});if(bs.length)logc('Lump-sum deposit of '+kes(sum(bs,function(p){return p.amount}))+' for '+nm(bs[0].memberId)+' reversed');S.payments=S.payments.filter(function(p){return p.bid!==id});commit('Deposit reversed')}else render();break;
    case 'toexit':modal=null;renderModal();joinPrefill={exitId:id};tab='members';render();window.scrollTo(0,0);setTimeout(function(){var el=$('#exit-form');if(el)el.scrollIntoView()},30);break;
    case 'clearsample':S=blank(S.settings.year);S.settings=Object.assign(S.settings);commit('Ready for your own data');break;
    case 'exportjson':save(grpSlug()+'-backup.json',JSON.stringify(S,null,1));break;
    case 'exportcsv':save(grpSlug()+'-ledger.csv',csvText());break;
    case 'psignout':try{sessionStorage.removeItem('ni-sess')}catch(e){}PT={st:'login',ts:0,n:null,pw:'',snap:null,msg:'',waitAt:0};render();break;
    case 'pwunlock':{var ac=S.access[id];if(ac){ac.fails=0;commit('Unlocked')}break}
    case 'pwreset':if(confirmAct('pw'+id)){delete S.creds[id];S.access[id]={fails:0};Object.keys(S.links).forEach(function(u){if(S.links[u]===id){delete S.links[u];delete lastPub[u];if(dbNS)dbNS.doc('portal/'+u).delete().catch(function(){})}});logc('Password reset for '+nm(id));commit('Password reset. The member must choose a new one')}else render();break;
    case 'clearall':if(confirmAct('clear')){var y=S.settings.year,st=S.settings;S=blank(y);S.settings=st;commit('All records erased')}else render();break;
    case 'loadsample':S=sample();commit('Sample data loaded');break;
  }
});
document.addEventListener('submit',function(e){
  var el=e.target.closest('form[data-form]');if(!el)return;
  e.preventDefault();
  if(!isAdmin&&el.dataset.form!=='claim'&&el.dataset.form!=='chat'&&el.dataset.form!=='plogin'&&el.dataset.form!=='pwchange'){toast('Only the treasurer or a moderator can make changes. Use the Chat tab to ask a question');return}
  var fn=forms[el.dataset.form];if(!fn)return;
  var o=fd(el);
  if(el.dataset.form==='join'||el.dataset.form==='exit'||el.dataset.form==='settings'||el.dataset.form==='expense'||el.dataset.form==='bank'){}
  fn(o,el);
});
document.addEventListener('input',function(e){
  if(e.target&&e.target.dataset&&e.target.dataset.col)colDraft[e.target.dataset.col]=e.target.value;
  if(e.target&&e.target.id==='col-date')colDate=e.target.value;
  var id=e.target.id||'';
  if(id.indexOf('j-')===0)updateJoin();
  if(id.indexOf('x-')===0)updateExit();
});
document.addEventListener('change',function(e){
  var t=e.target;
  if(t.id==='pl-show'){var pw0=$('#pl-pw');if(pw0)pw0.type=t.checked?'text':'password';return}
  if(t.id==='pe-kind'){var w=$('#pe-mo-wrap');if(w)w.hidden=t.value!=='contribution'}
  if(t.id==='rep-type'){repType=t.value;render()}
  if(t.id==='reg-ev'){regEv=t.value;render()}
  if(t.id==='rep-mem'){repMem=t.value;render()}
  if(t.id==='rep-month'){repMonth=t.value;render()}
  if(t.id==='doc-k'){docDraft.k=t.value;docDraft.rid='';var df=$('#doc-folder'),dn=$('#doc-note'),dt=$('#doc-date');if(df)docDraft.folder=df.value;if(dn)docDraft.note=dn.value;if(dt)docDraft.date=dt.value;render();return}
  if(t.id==='doc-q'){docQ=t.value;render();return}
  if(t.id==='hist-y'){histY=t.value;render();return}
  if(t.id==='hist-m'){histM=t.value;render();return}
  if(t.id==='hist-t'){histT=t.value;render();return}
  if(t.id==='hist-q'){histQ=t.value;render();return}
  if(t.id==='col-mo'){colMonth=t.value;render();return}
  if(t.id==='asat'){if(t.value){ASAT=t.value;calKey=ASAT.slice(0,7);render();if(modal)renderModal()}}
  if(t.id==='importfile'&&t.files&&t.files[0]&&isAdmin){
    var rd=new FileReader();rd.onload=function(){try{var o=JSON.parse(rd.result);if(!o||!Array.isArray(o.members))throw 0;S=normalize(o);commit('Backup restored')}catch(x){toast('That file is not a valid backup')}};rd.readAsText(t.files[0]);t.value='';
  }
  if(t.id&&(t.id.indexOf('j-')===0||t.id.indexOf('x-')===0)){if(t.id.indexOf('j-')===0)updateJoin();else updateExit()}
});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&modal)closeModal()});

/* ---------- boot ---------- */
function startData(){
  dbDoc=dbNS.doc('ledger/main');
  var first=true;
  setTimeout(function(){if(locked==='loading'&&!S&&isAdmin){S=localLoad()||sample();locked=null;render()}},2500);
  setTimeout(function(){if(locked==='loading'){locked=isAdmin?null:'empty';if(isAdmin&&!S)S=localLoad()||sample();render()}},8000);
  dbDoc.onSnapshot(function(snap){
    var pend=snap.metadata&&snap.metadata.hasPendingWrites,d=snap.exists&&snap.data();
    if(pend&&!first)return;
    if(d&&d.state){
      if(dirty||writing)return;
      var next=JSON.stringify(d.state);
      if(S&&!locked&&next===JSON.stringify(S))return;
      S=normalize(JSON.parse(next));locked=null;
    }else{
      if(snap.metadata&&snap.metadata.fromCache)return;
      if(!S||locked){if(isAdmin){S=localLoad()||sample();locked=null}else locked='empty'}
    }
    first=false;render();if(modal)renderModal();drainAccess();schedulePortal();
  },function(){dbDoc=null;if(isAdmin)offline();else{locked='error';render()}});
  setInterval(function(){
    if(!dbDoc||dirty||writing||document.hidden||modal)return;
    dbDoc.get().then(function(sn){var d=sn.exists&&sn.data();if(!d||!d.state||dirty||writing)return;var nx=JSON.stringify(d.state);if(S&&nx!==JSON.stringify(S)){S=normalize(JSON.parse(nx));render()}}).catch(function(){});
  },45000);
}

/* ---------- member sign-in (number + password) ---------- */
var portalMode=false,PT={st:'login',ts:0,n:null,pw:'',snap:null,msg:'',waitAt:0},accessDocs={},lastPub={},inflightC={},portalTimer=null;
function parseNo(x){var d=String(x||'').replace(/\D/g,'');return d?parseInt(d,10):0}
function hashPw(n,pw){
  var enc=new TextEncoder();
  return crypto.subtle.importKey('raw',enc.encode(String(pw)),'PBKDF2',false,['deriveBits']).then(function(k){
    return crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('ni|'+n),iterations:100000,hash:'SHA-256'},k,256)
  }).then(function(b){return Array.prototype.map.call(new Uint8Array(b),function(x){return('0'+x.toString(16)).slice(-2)}).join('')});
}
/* treasurer side */
function nextMeeting(){var e=S.events.filter(function(x){return x.date>=TODAY}).sort(function(p,q){return p.date<q.date?-1:1})[0];return e?{date:e.date,title:e.title||e.type,note:e.note||''}:null}
function buildSnapFrom(c,r){
  return{name:r.m.name,no:r.m.no||'',group:S.settings.name,asAt:c.asAt,year:S.settings.year,
    tiles:{contributed:r.contributed,due:r.dueToDate,arrears:r.arrears,fines:r.finesOutstanding,owed:r.owed},
    meet:nextMeeting(),sections:JSON.parse(JSON.stringify(stmtSections(r,c,'')))};
}
function schedulePortal(){if(!isAdmin||!dbNS)return;clearTimeout(portalTimer);portalTimer=setTimeout(publishPortal,2500)}
function publishPortal(){
  if(!S||!dbNS||!isAdmin)return;
  var c=calc(ASAT);
  Object.keys(S.links||{}).forEach(function(uid){
    var r=mrow(c,S.links[uid]);if(!r||r.m.exitDate)return;
    var snap=buildSnapFrom(c,r),js=JSON.stringify(snap);if(lastPub[uid]===js)return;lastPub[uid]=js;
    dbNS.doc('portal/'+uid).update({snap:snap,at:Date.now()}).catch(function(){lastPub[uid]=''});
  });
}
function startAccess(){
  if(!dbNS)return;
  dbNS.collection('access').onSnapshot(function(snap){snap.docs.forEach(function(d){accessDocs[d.id]=d.data()});drainAccess()},function(){});
}
function drainAccess(){if(!S||!isAdmin||!dbNS)return;Object.keys(accessDocs).forEach(function(uid){processClaim(uid,accessDocs[uid])})}
function processClaim(uid,d){
  if(!S||!d||!d.ts||!d.h)return;
  var key=uid+'|'+d.ts;if(inflightC[key])return;inflightC[key]=1;
  var pdoc=dbNS.doc('portal/'+uid);
  pdoc.get().then(function(p){
    if(p.exists&&((p.data()||{}).ack||0)>=d.ts)return;
    var n=parseNo(d.n),m=S.members.filter(function(x){return parseNo(x.no)===n&&!x.exitDate})[0];
    var out=function(o){o.ack=d.ts;o.at=Date.now();return pdoc.set(o)};
    if(!m)return out({st:'denied',msg:'That member number or password is not right.'});
    var acc=S.access[m.id]=S.access[m.id]||{fails:0};
    if(acc.fails>=5)return out({st:'locked',msg:'Too many wrong attempts. Ask the treasurer to unlock your account.'});
    return hashPw(n,S.settings.defaultPw||'1234*').then(function(dh){
      var cur=S.creds[m.id],expect=cur?cur.h:dh;
      if(d.h!==expect){acc.fails=(acc.fails||0)+1;persist();return out({st:'denied',msg:'That member number or password is not right.'+(acc.fails>=3?' '+Math.max(0,5-acc.fails)+' attempt'+(5-acc.fails===1?'':'s')+' left.':'')})}
      acc.fails=0;
      if(d.k==='change'&&d.nh){
        if(d.nh===dh)return out({st:'mustchange',n:n,msg:'Choose a password different from the starting one.'});
        S.creds[m.id]={h:d.nh,at:Date.now()};logc(m.name+' set a new password');
      }
      if(!S.creds[m.id]){persist();return out({st:'mustchange',n:n,msg:''})}
      S.links[uid]=m.id;persist();
      var c=calc(ASAT),r=mrow(c,m.id);
      return out({st:'ok',n:n,snap:buildSnapFrom(c,r)});
    });
  }).catch(function(){}).then(function(){delete inflightC[key]});
}
function vAccess(c){
  var st=S.settings;
  var linked={};Object.keys(S.links||{}).forEach(function(u){linked[S.links[u]]=(linked[S.links[u]]||0)+1});
  var rows=S.members.filter(function(m){return !m.exitDate});
  return '<section class="blk adm"><h2>Member sign-in</h2><div class="card"><p class="muted small" style="margin:0 0 8px">Members sign in with their member number (for example MN001) and a password. Everyone starts with the starting password below and must choose their own on first sign-in. Members only see their own ledger and statements and cannot change anything. Their sign-ins are confirmed by this dashboard, so it must be open for a new sign-in to go through.</p>'+
    '<form class="f" data-form="defaultpw"><label>Starting password for everyone<input id="dp-pw" name="pw" type="text" value="'+esc(st.defaultPw||'1234*')+'" required></label><div class="wide"><button class="btn" type="submit">Save starting password</button></div></form>'+
    '<div class="scroll" style="margin-top:10px"><table class="tbl"><thead><tr><th>No.</th><th>Member</th><th>Sign-in</th><th></th></tr></thead><tbody>'+rows.map(function(m){
      var a=S.access[m.id]||{},cr=S.creds[m.id],lk=linked[m.id]||0;
      var chip=a.fails>=5?'<span class="chip warn">Locked</span>':lk?'<span class="chip good">Signed in</span>':cr?'<span class="chip">Own password set</span>':'<span class="chip">Starting password</span>';
      return '<tr><td><b>'+esc(fmtNo(m.no))+'</b></td><td>'+esc(m.name)+'</td><td>'+chip+(a.fails&&a.fails<5?'<br><span class="muted small">'+a.fails+' wrong attempt'+(a.fails>1?'s':'')+'</span>':'')+'</td><td><div class="row">'+(a.fails>=5?'<button type="button" class="btn ghost sm" data-act="pwunlock" data-id="'+m.id+'">Unlock</button>':'')+'<button type="button" class="btn ghost sm" data-act="pwreset" data-id="'+m.id+'">'+(confirmKey==='pw'+m.id?'Press again':'Reset password')+'</button></div></td></tr>'}).join('')+'</tbody></table></div><p class="muted small" style="margin-top:6px">Reset password puts the member back on the starting password and signs them out. They then choose a new one.</p></div></section>';
}
/* member side */
function startPortal(){
  try{var sv=JSON.parse(sessionStorage.getItem('ni-sess')||'null');if(sv&&sv.ts){PT.ts=sv.ts;PT.n=sv.n;PT.st='wait';PT.waitAt=Date.now();setTimeout(function(){if(PT.st==='wait'&&Date.now()-PT.waitAt>=7000){PT.st='login';render()}},7500)}}catch(e){}
  getMyId().then(function(id){
    if(!id){PT.msg='Your sign-in could not be read. Reload the page.';PT.st='login';render();return}
    dbNS.doc('portal/'+id).onSnapshot(function(sn){
      var d=sn.exists&&sn.data();if(!d||d.ack!==PT.ts)return;
      PT.st=d.st;PT.msg=d.msg||'';if(d.snap)PT.snap=d.snap;
      if(d.st==='ok'){try{sessionStorage.setItem('ni-sess',JSON.stringify({ts:PT.ts,n:PT.n}))}catch(e){}}
      render();
    },function(){PT.msg='Your statement could not be loaded. Ask the treasurer to check your access.';PT.st='login';render()});
  });
}
function doClaim(n,pw,npw){
  return getMyId().then(function(id){
    if(!id){PT.msg='Your sign-in could not be read. Reload the page and try again.';render();return}
    return Promise.all([hashPw(n,pw),npw?hashPw(n,npw):Promise.resolve(null)]).then(function(h){
      var ts=Date.now(),doc={n:n,h:h[0],ts:ts,k:npw?'change':'login'};if(h[1])doc.nh=h[1];
      return dbNS.doc('access/'+id).set(doc).then(function(){PT.ts=ts;PT.n=n;PT.pw=npw||pw;PT.st='wait';PT.msg='';PT.waitAt=Date.now();try{sessionStorage.setItem('ni-sess',JSON.stringify({ts:ts,n:n}))}catch(e){}render()},function(){PT.msg='Could not send your sign-in. Check your connection and that you have been given access to this page.';PT.st='login';render()});
    });
  });
}
function pwOk(np,np2,old){
  if(np.length<6)return 'Use at least 6 characters. Letters, numbers and symbols are all allowed.';
  if(np!==np2)return 'The two new passwords are not the same.';
  if(np===old)return 'Choose a password different from the current one.';
  return '';
}
function portalHtml(){
  var P=PT,h='';
  if(P.st==='wait'){
    return '<section class="blk"><div class="card" style="text-align:center;padding:26px 14px"><h2 style="margin-top:0">Checking your sign-in…</h2><p class="muted">This is confirmed by the treasurer\'s dashboard, so it can take a moment, and it needs that dashboard to be open.</p><button type="button" class="btn ghost" data-act="psignout">Cancel</button></div></section>';
  }
  if(P.st==='mustchange'){
    return '<section class="blk"><h2>Choose your own password</h2><div class="card"><p class="muted small" style="margin-top:0">You signed in with the starting password. Choose a password only you know. You can use letters, numbers and symbols (at least 6 characters).</p>'+(P.msg?'<div class="alert warn" style="margin-bottom:10px">'+esc(P.msg)+'</div>':'')+
      '<form class="f" data-form="pwchange"><label class="wide">New password<input id="pc-np" name="np" type="password" autocomplete="new-password" required></label><label class="wide">Type it again<input id="pc-np2" name="np2" type="password" autocomplete="new-password" required></label><div class="wide"><button class="btn" type="submit">Save password and continue</button> <button type="button" class="btn ghost" data-act="psignout">Cancel</button></div></form></div></section>';
  }
  if(P.st==='ok'&&P.snap){
    var s=P.snap,t=s.tiles;
    h+='<section class="blk"><div class="sec-h"><div><h2 style="margin:0">'+esc(s.name)+'</h2><span class="muted small">Member '+esc(s.no)+' · as at '+dlabel(s.asAt)+'</span></div><button type="button" class="btn ghost sm" data-act="psignout">Sign out</button></div></section>';
    if(s.meet&&s.meet.date)h+='<div class="card" style="margin-bottom:12px"><div class="eyebrow">Next meeting</div><b style="font-size:18px">'+wkday(s.meet.date)+' '+dlabel(s.meet.date)+'</b><div class="muted small" style="margin-top:4px">'+esc(s.meet.title||'')+'</div>'+(s.meet.note?'<div class="small" style="margin-top:6px">'+esc(s.meet.note)+'</div>':'')+'</div>';
    h+='<section class="blk"><div class="grid tiles">'+tile('Contributed',kes(t.contributed),'To date')+tile('Due to date',kes(t.due),'')+tile('Contributions owed',kes(t.arrears),t.arrears>0?'Please pay':'Up to date',t.arrears>0?'bad':'')+tile('Fines owed',kes(t.fines),'')+tile('Total to pay',kes(t.owed),'',t.owed>0?'bad':'')+'</div></section>';
    h+='<section class="blk"><h2>My statement</h2>'+s.sections.map(secHtml).join('')+'</section>';
    h+='<details class="blk"><summary><b>Change my password</b></summary><div class="card">'+(P.msg?'<div class="alert warn" style="margin-bottom:10px">'+esc(P.msg)+'</div>':'')+'<form class="f" data-form="pwchange"><label class="wide">Current password<input id="pc-cur" name="cur" type="password" autocomplete="current-password" required></label><label class="wide">New password<input id="pc-np" name="np" type="password" autocomplete="new-password" required></label><label class="wide">Type it again<input id="pc-np2" name="np2" type="password" autocomplete="new-password" required></label><div class="wide"><button class="btn" type="submit">Change password</button></div></form></div></details>';
    return h;
  }
  return '<section class="blk"><h2>Member sign-in</h2><div class="card">'+(P.msg?'<div class="alert warn" style="margin-bottom:10px">'+esc(P.msg)+'</div>':'<p class="muted small" style="margin-top:0">Sign in with your member number and password to see your own ledger, contributions and statements. If this is your first time, the treasurer will give you a starting password.</p>')+
    '<form class="f" data-form="plogin"><label class="wide">Member number<input id="pl-no" name="no" type="text" autocomplete="username" placeholder="e.g. MN001" required></label><label class="wide">Password<input id="pl-pw" name="pw" type="password" autocomplete="current-password" required></label><label class="lbl wide" style="flex-direction:row;align-items:center;gap:8px;font-weight:500;color:var(--ink)"><input id="pl-show" type="checkbox" style="width:auto;min-height:0"> Show password</label><div class="wide"><button class="btn" type="submit">Sign in</button></div></form></div></section>';
}
function renderPortal(){
  var nm=(PT.snap&&PT.snap.group)||grpName('Neighborhood Initiative');
  $('#head').innerHTML='<header class="top"><div><p class="eyebrow">Member portal · all amounts in KES</p><h1>'+esc(nm)+'</h1></div><div class="asat"><span class="chip">View only</span></div></header>';
  if(tab!=='chat')tab='portal';
  $('#tabs').innerHTML=[['portal','My ledger'],['chat','Chat']].map(function(t){return '<button type="button" data-act="tab" data-t="'+t[0]+'"'+(tab===t[0]?' aria-current="page"':'')+'>'+t[1]+'</button>'}).join('');
  $('#main').innerHTML=tab==='chat'?vChat():portalHtml();
  if(tab==='chat'){applyRole($('#main'));var cl0=$('#chat-list');if(cl0)cl0.scrollTop=cl0.scrollHeight}
}
/* ---------- boot ---------- */
function boot(){
  calKey=ASAT.slice(0,7);
  render();
  var tries=0;
  (function waitClaude(){
    if(window.claude&&window.claude.use)return go(window.claude);
    if(++tries>20){offline();return}
    setTimeout(waitClaude,150);
  })();
}
function offline(){S=localLoad()||sample();locked=null;render()}
function go(cl){
  var safe=function(p){return p.then(function(x){return x},function(){return null})};
  Promise.all([safe(cl.use('db')),safe(cl.use('downloads')),safe(cl.use('user')),safe(cl.use('assets'))]).then(function(r){
    dbNS=r[0];downloads=r[1];userNS=r[2];assetsNS=r[3];if(tab==='documents')render();
    if(!dbNS){isAdmin=true;offline();return}
    var started=false,begin=function(v){
      if(started)return;started=true;
      isAdmin=!(v[0]===false&&v[1]===false&&v[2]===false);why=v.slice(0,3).join('/');myId=v[3]||null;
      if(!isAdmin){portalMode=true;S=blank(2026);locked=null;startPortal();startChat();render()}else{startData();startChat();startAccess()}
      if(!myId&&userNS){var tr=0,iv=setInterval(function(){tr++;if(myId||tr>12){clearInterval(iv);return}getMyId().then(function(i){if(i&&tab==='chat')render()})},4000)}
    };
    setTimeout(function(){begin([null,null,null,null])},4000);
    if(!userNS){begin([null,null,null,null]);return}
    Promise.all([userNS.canEdit(),userNS.isOwner(),userNS.can('data.write'),userNS.id()]).then(begin,function(){begin([null,null,null,null])});
  });
}
if(typeof window!=='undefined'&&typeof window.__NI_TEST==='undefined'){boot()}
if(typeof window!=='undefined'&&window.__NI_TEST){window.__NI={periodFlow:periodFlow,buildReport:buildReport,setS:function(s){S=s},sample:sample,calc:calc,joinCalc:joinCalc,exitCalc:exitCalc,chargeDate:chargeDate,blank:blank}}
})();
