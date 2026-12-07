'use strict';
/* مواعيدي — حجز المواعيد. البيانات على جهاز المستخدم. */
var STORE_KEY='mawaidi.v1';
var TRIAL_LIMIT=20;
var ACTIVATION_SECRET='MAWAIDI-2026';
var DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
var state=loadState();
var currentTab='home';
var pick={date:'',time:'',serviceId:''};
var daySel='';

function defaultState(){
  var hours={};
  for(var i=0;i<7;i++){hours[i]={open:i!==5,from:'10:00',to:'18:00'};}
  return {settings:{shopName:'نشاطي',owner:'',phone:'',license:'',createdAt:today(),step:30,hours:hours},services:[],bookings:[]};
}
function loadState(){
  try{
    var r=localStorage.getItem(STORE_KEY); if(!r)return defaultState();
    var s=JSON.parse(r), d=defaultState();
    s.settings=Object.assign(d.settings,s.settings||{});
    s.settings.hours=Object.assign(d.settings.hours,s.settings.hours||{});
    s.services=s.services||[]; s.bookings=s.bookings||[];
    return s;
  }catch(e){return defaultState();}
}
function save(){try{localStorage.setItem(STORE_KEY,JSON.stringify(state));}catch(e){toast('مش قادر أحفظ على الجهاز');}}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
function today(){var d=new Date();return ymd(d);}
function ymd(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function addDays(s,n){var d=new Date(s+'T00:00:00');d.setDate(d.getDate()+n);return ymd(d);}
function dayName(s){return DAYS[new Date(s+'T00:00:00').getDay()];}
function niceDate(s){
  var d=new Date(s+'T00:00:00'), t=today();
  if(s===t)return 'النهاردة';
  if(s===addDays(t,1))return 'بكره';
  return dayName(s)+' '+d.getDate()+'/'+(d.getMonth()+1);
}
function toMin(t){var p=String(t||'0:0').split(':');return (Number(p[0])||0)*60+(Number(p[1])||0);}
function fmt(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
function money(n){return (Number(n)||0).toLocaleString('en-US',{maximumFractionDigits:2})+' ج.م';}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function el(id){return document.getElementById(id);}
function toast(m){var t=el('toast');t.textContent=m;t.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(function(){t.hidden=true;},2600);}
function openModal(title,body,onMount){
  var r=el('modalRoot');
  r.innerHTML='<div class="modal-bg" data-close="1"><div class="modal" role="dialog" aria-modal="true"><div class="row between"><h3>'+esc(title)+'</h3><button class="close" type="button" data-close="1" aria-label="إغلاق">✕</button></div><div class="modal-body">'+body+'</div></div></div>';
  r.querySelectorAll('[data-close="1"]').forEach(function(b){b.addEventListener('click',function(e){if(e.target===b)closeModal();});});
  if(onMount)onMount(r.querySelector('.modal'));
}
function closeModal(){el('modalRoot').innerHTML='';}

/* الترخيص */
function hashStr(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function norm(s){return String(s||'').trim().replace(/\s+/g,' ').toLowerCase();}
function expectedCode(){var raw=hashStr(norm(state.settings.shopName)+'|'+ACTIVATION_SECRET).toString(36).toUpperCase();return (raw+'000000').slice(0,6);}
function isLicensed(){return !!state.settings.license&&state.settings.license.trim().toUpperCase()===expectedCode();}
function trialLeft(){return Math.max(0,TRIAL_LIMIT-state.bookings.length);}
function canCreate(){return isLicensed()||trialLeft()>0;}
function refreshBadge(){
  var b=el('trialBadge');
  if(isLicensed()){b.hidden=false;b.className='badge';b.textContent='نسخة كاملة ✓';}
  else{b.hidden=false;b.className='badge locked';b.textContent='تجريبي: باقي '+trialLeft()+' حجز';}
}

/* أدوات */
function serviceById(id){return state.services.find(function(s){return s.id===id;});}
function activeBookings(d){return state.bookings.filter(function(b){return b.date===d&&b.status!=='cancel';});}
function slotsFor(date,serviceId){
  var h=state.settings.hours[new Date(date+'T00:00:00').getDay()];
  if(!h||!h.open)return [];
  var svc=serviceById(serviceId);
  var step=Number(svc&&svc.duration)||Number(state.settings.step)||30;
  var from=toMin(h.from),to=toMin(h.to),out=[];
  var taken=activeBookings(date).map(function(b){return {s:toMin(b.time),e:toMin(b.time)+(Number(b.dur)||step)};});
  for(var t=from;t+step<=to;t+=step){
    var clash=taken.some(function(x){return t<x.e&&(t+step)>x.s;});
    out.push({time:fmt(t),free:!clash});
  }
  return out;
}
function nextFree(date,serviceId){
  var s=slotsFor(date,serviceId).filter(function(x){return x.free;});
  return s.length?s[0].time:'';
}

/* التنقل */
var TABS={home:renderHome,new:renderNew,days:renderDays,services:renderServices,settings:renderSettings};
function go(t){
  currentTab=t;
  document.querySelectorAll('#tabbar button').forEach(function(b){b.classList.toggle('on',b.getAttribute('data-tab')===t);});
  window.scrollTo(0,0);
  (TABS[t]||renderHome)();
  refreshBadge();
}

/* الرئيسية */
function renderHome(){
  var t=today(), todays=activeBookings(t), up=state.bookings.filter(function(b){return b.date>t&&b.status==='booked';});
  var weekEnd=addDays(t,7), week=state.bookings.filter(function(b){return b.date>=t&&b.date<weekEnd&&b.status!=='cancel';});
  el('view').innerHTML=
    '<h2>أهلاً</h2><p class="hint">حجوزاتك ومواعيدك في مكان واحد، على جهازك.</p>'+
    '<div class="grid3">'+
      '<div class="stat"><span class="k">حجوزات النهاردة</span><b>'+todays.length+'</b></div>'+
      '<div class="stat"><span class="k">جاي بعد كده</span><b>'+up.length+'</b></div>'+
      '<div class="stat"><span class="k">الأسبوع ده</span><b>'+week.length+'</b></div>'+
    '</div>'+
    '<div class="row wrap" style="margin:12px 0">'+
      '<button class="btn" type="button" onclick="startBooking()">➕ حجز جديد</button>'+
      '<button class="btn ghost" type="button" onclick="go(\'days\')">📅 كل المواعيد</button>'+
    '</div>'+
    '<div class="sec-title"><h3>النهاردة — '+dayName(t)+'</h3><span class="small-muted">'+todays.length+' حجز</span></div>'+
    (todays.length?todays.sort(function(a,b){return a.time<b.time?-1:1;}).map(bkRow).join(''):'<div class="empty">مفيش حجوزات النهاردة.</div>')+
    (state.services.length?'':'<div class="card" style="margin-top:14px"><h3 style="margin-top:0">ابدأ بإضافة خدماتك</h3><p class="hint">ضيف الخدمات ومدتها وسعرها، وبعدها الحجز هيبقى أسهل.</p><button class="btn wide" type="button" onclick="go(\'services\')">الخدمات</button></div>');
}
function statusPill(b){
  if(b.status==='done')return '<span class="pill ok">تم</span>';
  if(b.status==='noshow')return '<span class="pill bad">مجاش</span>';
  if(b.status==='cancel')return '<span class="pill bad">ملغي</span>';
  return '<span class="pill warn">محجوز</span>';
}
function bkRow(b){
  return '<div class="bk '+(b.status==='done'?'done':'')+' '+(b.status==='cancel'?'cancel':'')+'" onclick="openBooking(\''+b.id+'\')">'+
    '<div class="time">'+esc(b.time)+'</div>'+
    '<div class="who"><div class="n">'+esc(b.customerName)+'</div><div class="s">'+esc(b.serviceName||'')+' · '+(Number(b.dur)||0)+' د</div></div>'+
    statusPill(b)+
  '</div>';
}

/* حجز جديد */
function startBooking(serviceId){
  pick={date:today(),time:'',serviceId:serviceId||(state.services[0]&&state.services[0].id)||''};
  go('new');
}
function renderNew(){
  if(!state.services.length){
    el('view').innerHTML='<h2>حجز جديد</h2><div class="card"><p>محتاج تضيف خدمة الأول (اسمها ومدتها).</p><button class="btn wide" type="button" onclick="go(\'services\')">ضيف خدمة</button></div>';
    return;
  }
  if(!pick.date)pick.date=today();
  if(!pick.serviceId)pick.serviceId=state.services[0].id;
  var svc=serviceById(pick.serviceId);
  var slots=slotsFor(pick.date,pick.serviceId);
  var closed=!state.settings.hours[new Date(pick.date+'T00:00:00').getDay()].open;
  var days='';
  for(var i=0;i<14;i++){
    var d=addDays(today(),i);
    days+='<button class="day-btn '+(d===pick.date?'on':'')+'" type="button" data-day="'+d+'">'+niceDate(d)+'<small>'+dayName(d)+'</small></button>';
  }
  el('view').innerHTML=
   '<h2>حجز جديد</h2><p class="hint">اختار الخدمة واليوم والوقت، واكتب اسم العميل.</p>'+
   '<div class="card"><label class="field"><span>الخدمة</span><select id="bkService">'+
     state.services.map(function(s){return '<option value="'+s.id+'"'+(s.id===pick.serviceId?' selected':'')+'>'+esc(s.name)+' — '+(Number(s.duration)||30)+' د'+(s.price?' · '+money(s.price):'')+'</option>';}).join('')+
   '</select></label></div>'+
   '<div class="day-strip">'+days+'</div>'+
   '<div class="card"><div class="sec-title" style="margin-top:0"><h3>المواعيد المتاحة — '+niceDate(pick.date)+'</h3><span class="small-muted">'+(svc?(Number(svc.duration)||30)+' د':'' )+'</span></div>'+
     (closed?'<div class="empty">النشاط مقفول يوم '+dayName(pick.date)+'. اختار يوم تاني.</div>':
       (slots.length?'<div class="slot-grid">'+slots.map(function(s){return '<button class="slot '+(s.free?(s.time===pick.time?'on':''):'off')+'" type="button" data-slot="'+s.time+'" '+(s.free?'':'disabled')+'>'+s.time+'</button>';}).join('')+'</div>':'<div class="empty">مفيش مواعيد في اليوم ده — راجع مواعيد العمل.</div>'))+
   '</div>'+
   '<div class="card">'+
     '<label class="field"><span>اسم العميل</span><input id="bkName" placeholder="اسم العميل"></label>'+
     '<label class="field"><span>التليفون</span><input id="bkPhone" inputmode="tel" placeholder="01xxxxxxxxx"></label>'+
     '<label class="field"><span>ملاحظات</span><input id="bkNote" placeholder="اختياري"></label>'+
     '<div class="total-row big"><span>الوقت المختار</span><b id="pickedTime">'+(pick.time||'—')+'</b></div>'+
     '<button class="btn wide" type="button" id="bkSave" style="margin-top:12px">تأكيد الحجز</button>'+
   '</div>';
  el('bkService').addEventListener('change',function(){pick.serviceId=this.value;pick.time='';renderNew();});
  document.querySelectorAll('[data-day]').forEach(function(b){b.addEventListener('click',function(){pick.date=b.getAttribute('data-day');pick.time='';renderNew();});});
  document.querySelectorAll('[data-slot]').forEach(function(b){b.addEventListener('click',function(){pick.time=b.getAttribute('data-slot');renderNew();});});
  el('bkSave').addEventListener('click',saveBooking);
}
function saveBooking(){
  if(!canCreate()){openModal('النسخة التجريبية خلصت','<p>النسخة التجريبية بتسمح بـ'+TRIAL_LIMIT+' حجز. فعّل النسخة الكاملة من الإعدادات.</p><button class="btn wide" type="button" onclick="closeModal();go(\'settings\')">الإعدادات والتفعيل</button>');return;}
  var name=(el('bkName').value||'').trim(), phone=(el('bkPhone').value||'').trim(), note=(el('bkNote').value||'').trim();
  var svc=serviceById(pick.serviceId);
  if(!svc){toast('اختار الخدمة');return;}
  if(!pick.time){toast('اختار وقت من المتاح');return;}
  if(!name){toast('اكتب اسم العميل');return;}
  var dur=Number(svc.duration)||Number(state.settings.step)||30;
  var clash=activeBookings(pick.date).some(function(b){return b.time===pick.time;});
  if(clash){toast('الوقت ده اتحجز من حد تاني');renderNew();return;}
  var b={id:uid(),date:pick.date,time:pick.time,dur:dur,serviceId:svc.id,serviceName:svc.name,price:Number(svc.price)||0,customerName:name,phone:phone,note:note,status:'booked',createdAt:new Date().toISOString()};
  state.bookings.push(b);save();refreshBadge();
  pick={date:pick.date,time:'',serviceId:pick.serviceId};
  openModal('تم الحجز',
    '<p><b>'+esc(b.customerName)+'</b> — '+esc(b.serviceName)+'</p><p>'+niceDate(b.date)+' الساعة <b>'+b.time+'</b></p>'+
    '<div class="row wrap" style="margin-top:12px">'+
      '<button class="btn" type="button" onclick="closeModal();waBooking(\''+b.id+'\')">📱 رسالة تأكيد واتساب</button>'+
      '<button class="btn ghost" type="button" onclick="closeModal();go(\'days\')">المواعيد</button>'+
      '<button class="btn ghost" type="button" onclick="closeModal();startBooking(\''+b.serviceId+'\')">حجز تاني</button>'+
    '</div>');
  renderNew();
}

/* المواعيد */
function renderDays(){
  if(!daySel||daySel<today())daySel=today();
  var days='',list=state.bookings.filter(function(b){return b.date===daySel;}).sort(function(a,b){return a.time<b.time?-1:1;});
  for(var i=0;i<14;i++){
    var d=addDays(today(),i),n=activeBookings(d).length;
    days+='<button class="day-btn '+(d===daySel?'on':'')+'" type="button" data-day="'+d+'">'+niceDate(d)+'<small>'+dayName(d)+(n?' · '+n:'')+'</small></button>';
  }
  el('view').innerHTML=
   '<h2>المواعيد</h2><p class="hint">اختار اليوم وشوف حجوزاته.</p>'+
   '<div class="day-strip">'+days+'</div>'+
   '<div class="sec-title"><h3>'+niceDate(daySel)+' — '+dayName(daySel)+'</h3><span class="small-muted">'+list.length+' حجز</span></div>'+
   (list.length?list.map(bkRow).join(''):'<div class="empty">مفيش حجوزات في اليوم ده.</div>')+
   '<button class="btn wide" type="button" style="margin-top:12px" onclick="pick.date=\''+daySel+'\';go(\'new\')">➕ حجز في اليوم ده</button>';
  document.querySelectorAll('[data-day]').forEach(function(b){b.addEventListener('click',function(){daySel=b.getAttribute('data-day');renderDays();});});
}
function openBooking(id){
  var b=state.bookings.find(function(x){return x.id===id;}); if(!b)return;
  var msg=confirmText(b);
  openModal('حجز '+b.time,
    '<p><b>'+esc(b.customerName)+'</b>'+(b.phone?' · '+esc(b.phone):'')+'</p>'+
    '<p>'+esc(b.serviceName)+' · '+(Number(b.dur)||0)+' د · '+money(b.price)+'</p>'+
    '<p>'+niceDate(b.date)+' الساعة <b>'+b.time+'</b> '+statusPill(b)+'</p>'+
    (b.note?'<p class="hint">ملاحظة: '+esc(b.note)+'</p>':'')+
    '<div class="row wrap" style="margin-top:14px">'+
      '<button class="btn" type="button" onclick="setStatus(\''+b.id+'\',\'done\')">✓ تم</button>'+
      '<button class="btn ghost" type="button" onclick="setStatus(\''+b.id+'\',\'noshow\')">مجاش</button>'+
      '<button class="btn ghost" type="button" onclick="setStatus(\''+b.id+'\',\'booked\')">رجّعه محجوز</button>'+
      '<button class="btn danger" type="button" onclick="setStatus(\''+b.id+'\',\'cancel\')">إلغاء</button>'+
    '</div>'+
    '<div class="row wrap" style="margin-top:10px">'+
      '<button class="btn ghost" type="button" onclick="waBooking(\''+b.id+'\')">📱 واتساب</button>'+
      '<button class="btn ghost" type="button" onclick="copyMsg(\''+b.id+'\')">نسخ الرسالة</button>'+
      '<button class="btn ghost" type="button" onclick="delBooking(\''+b.id+'\')">حذف</button>'+
    '</div>');
}
function setStatus(id,st){
  var b=state.bookings.find(function(x){return x.id===id;}); if(!b)return;
  b.status=st; save(); closeModal(); toast('تم التحديث'); go(currentTab);
}
function delBooking(id){
  if(!confirm('حذف الحجز نهائيًا؟'))return;
  state.bookings=state.bookings.filter(function(x){return x.id!==id;}); save(); closeModal(); toast('تم الحذف'); go(currentTab);
}
function confirmText(b){
  var shop=state.settings.shopName||'';
  return 'أهلاً '+b.customerName+'، تم تأكيد حجزك في '+shop+' يوم '+niceDate(b.date)+' الساعة '+b.time+' ('+b.serviceName+'). لو محتاج تغيّر الموعد كلمنا.';
}
function waBooking(id){
  var b=state.bookings.find(function(x){return x.id===id;}); if(!b)return;
  var phone=String(b.phone||'').replace(/[^0-9]/g,'');
  if(phone.indexOf('0')===0)phone='20'+phone.slice(1);
  var url='https://wa.me/'+phone+'?text='+encodeURIComponent(confirmText(b));
  window.open(url,'_blank');
}
function copyMsg(id){
  var b=state.bookings.find(function(x){return x.id===id;}); if(!b)return;
  var t=confirmText(b);
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(function(){toast('تم نسخ الرسالة');},function(){toast('انسخها يدوي');});}
  else{toast(t);}
}

/* الخدمات */
function renderServices(){
  el('view').innerHTML=
   '<h2>الخدمات</h2><p class="hint">كل خدمة ليها مدة وسعر، والمدة هي اللي بتحدد المواعيد المتاحة.</p>'+
   (state.services.length?state.services.map(function(s){
     return '<div class="bk" onclick="openServiceForm(\''+s.id+'\')"><div class="who"><div class="n">'+esc(s.name)+'</div><div class="s">'+(Number(s.duration)||30)+' دقيقة'+(s.price?' · '+money(s.price):'')+'</div></div><span class="pill warn">تعديل</span></div>';
   }).join(''):'<div class="empty">مفيش خدمات لسه.</div>')+
   '<button class="btn wide" type="button" style="margin-top:12px" onclick="openServiceForm()">➕ خدمة جديدة</button>';
}
function openServiceForm(id){
  var s=id?serviceById(id):{name:'',duration:30,price:''};
  openModal(id?'تعديل خدمة':'خدمة جديدة',
    '<label class="field"><span>اسم الخدمة</span><input id="svName" value="'+esc(s.name)+'" placeholder="مثال: قص شعر"></label>'+
    '<div class="grid"><label class="field"><span>المدة (دقيقة)</span><input id="svDur" type="number" inputmode="numeric" value="'+(Number(s.duration)||30)+'"></label>'+
    '<label class="field"><span>السعر</span><input id="svPrice" type="number" inputmode="decimal" value="'+(s.price||'')+'"></label></div>'+
    '<button class="btn wide" type="button" id="svSave">حفظ</button>'+
    (id?'<button class="btn danger wide" type="button" id="svDel" style="margin-top:8px">حذف الخدمة</button>':''),
    function(){
      el('svSave').addEventListener('click',function(){
        var name=(el('svName').value||'').trim(); if(!name){toast('اكتب اسم الخدمة');return;}
        var obj={name:name,duration:Number(el('svDur').value)||30,price:Number(el('svPrice').value)||0};
        if(id){var t=serviceById(id);t.name=obj.name;t.duration=obj.duration;t.price=obj.price;}
        else{obj.id=uid();state.services.push(obj);}
        save();closeModal();renderServices();toast('تم الحفظ');
      });
      var d=el('svDel');
      if(d)d.addEventListener('click',function(){
        if(!confirm('حذف الخدمة؟ الحجوزات القديمة هتفضل زي ما هي.'))return;
        state.services=state.services.filter(function(x){return x.id!==id;});save();closeModal();renderServices();toast('تم الحذف');
      });
    });
}

/* الإعدادات */
function renderSettings(){
  var s=state.settings, lic=isLicensed(), hours='';
  for(var i=0;i<7;i++){
    var h=s.hours[i];
    hours+='<div class="hours-row"><label class="chk"><input type="checkbox" data-hopen="'+i+'" '+(h.open?'checked':'')+'><span>'+DAYS[i]+'</span></label>'+
      '<input type="time" data-hfrom="'+i+'" value="'+h.from+'" '+(h.open?'':'disabled')+'>'+
      '<input type="time" data-hto="'+i+'" value="'+h.to+'" '+(h.open?'':'disabled')+'></div>';
  }
  el('view').innerHTML=
   '<h2>الإعدادات</h2>'+
   '<div class="card"><label class="field"><span>اسم النشاط</span><input id="sShop" value="'+esc(s.shopName)+'"></label>'+
   '<label class="field"><span>اسمك</span><input id="sOwner" value="'+esc(s.owner)+'"></label>'+
   '<label class="field"><span>تليفون النشاط</span><input id="sPhone" inputmode="tel" value="'+esc(s.phone)+'"></label>'+
   '<label class="field"><span>مدة الموعد الافتراضية (دقيقة)</span><input id="sStep" type="number" inputmode="numeric" value="'+(Number(s.step)||30)+'"></label>'+
   '<button class="btn wide" type="button" id="sSave">حفظ</button></div>'+
   '<div class="card"><h3 style="margin-top:0">مواعيد العمل</h3><p class="hint">المواعيد المتاحة بتتحسب من هنا.</p>'+hours+'<button class="btn wide" type="button" id="hSave" style="margin-top:10px">حفظ المواعيد</button></div>'+
   '<div class="card '+(lic?'':'licence-box')+'"><h3 style="margin-top:0">النسخة</h3>'+
     (lic?'<p>النسخة الكاملة مفعّلة ✓</p>':'<p>انت على النسخة التجريبية. باقي <b>'+trialLeft()+'</b> حجز من '+TRIAL_LIMIT+'.</p><label class="field"><span>كود التفعيل</span><input id="sLicense"></label><button class="btn gold wide" type="button" id="sActivate">تفعيل النسخة الكاملة</button><p class="hint" style="margin-top:10px">الكود مربوط باسم النشاط.</p>')+
   '</div>'+
   '<div class="card"><h3 style="margin-top:0">نسخة احتياطية</h3><p class="hint">البيانات على الجهاز ده بس.</p><div class="row wrap"><button class="btn" type="button" onclick="exportBackup()">⬇️ تنزيل نسخة</button><button class="btn ghost" type="button" onclick="document.getElementById(\'impFile\').click()">⬆️ استرجاع</button></div><input id="impFile" type="file" accept="application/json,.json" hidden></div>'+
   '<div class="card"><h3 style="margin-top:0">حاجات تانية</h3><p class="hint">'+state.services.length+' خدمة · '+state.bookings.length+' حجز</p><button class="btn danger wide" type="button" onclick="wipeAll()">مسح كل البيانات</button></div>'+
   '<p class="hint" style="text-align:center">مواعيدي — نسخة ١.٠</p>';
  el('sSave').addEventListener('click',function(){
    s.shopName=el('sShop').value.trim()||'نشاطي';s.owner=el('sOwner').value.trim();s.phone=el('sPhone').value.trim();s.step=Number(el('sStep').value)||30;
    save();el('shopName').textContent=s.shopName;refreshBadge();toast('تم الحفظ');
  });
  el('hSave').addEventListener('click',function(){
    for(var i=0;i<7;i++){
      s.hours[i]={open:document.querySelector('[data-hopen="'+i+'"]').checked,from:document.querySelector('[data-hfrom="'+i+'"]').value||'10:00',to:document.querySelector('[data-hto="'+i+'"]').value||'18:00'};
    }
    save();renderSettings();toast('تم حفظ المواعيد');
  });
  var a=el('sActivate');
  if(a)a.addEventListener('click',function(){var code=(el('sLicense').value||'').trim().toUpperCase();if(code===expectedCode()){s.license=code;save();refreshBadge();renderSettings();toast('تم التفعيل');}else{toast('الكود مش صح');}});
  el('impFile').addEventListener('change',function(e){
    var f=e.target.files[0];if(!f)return;var r=new FileReader();
    r.onload=function(){try{var d=JSON.parse(r.result);if(!d.bookings||!d.services)throw 0;if(!confirm('هيتم استبدال البيانات الحالية. تمام؟'))return;state=Object.assign(defaultState(),d);save();el('shopName').textContent=state.settings.shopName;go('home');toast('تم الاسترجاع');}catch(err){toast('الملف مش نسخة صحيحة');}};
    r.readAsText(f);
  });
}
function exportBackup(){
  var b=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
  var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='mawaidi-backup-'+today()+'.json';document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},2000);toast('تم تنزيل النسخة');
}
function wipeAll(){
  if(!confirm('هيتم مسح كل الخدمات والحجوزات. متأكد؟'))return;
  if(!confirm('آخر تأكيد: مفيش رجوع إلا بنسخة احتياطية.'))return;
  state=defaultState();save();el('shopName').textContent=state.settings.shopName;go('home');toast('تم المسح');
}

/* التشغيل */
document.querySelectorAll('#tabbar button').forEach(function(b){b.addEventListener('click',function(){go(b.getAttribute('data-tab'));});});
el('trialBadge').addEventListener('click',function(){go('settings');});
el('shopName').textContent=state.settings.shopName;
el('shopSub').textContent=state.settings.owner||'حجز المواعيد';
go('home');
if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').catch(function(){});}
