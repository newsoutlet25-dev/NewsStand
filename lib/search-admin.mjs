import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {origin,callback,scope,properties,dimensions,settings,update,available,seal,unseal,token,sync} from './search-analytics.mjs';

const path = '/admin/search-console';
const cookie = '__Host-mshraq-gsc';
const headers = {'Cache-Control':'no-store','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const html = (value,status=200,extra={}) => new Response(value,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8',...extra}});
const redirect = (url,extra={}) => new Response(null,{status:303,headers:{...headers,Location:url,...extra}});
const hash = value => createHash('sha256').update(value).digest();
function guard(request) {
  const password = process.env.SEARCH_ANALYTICS_ADMIN_PASSWORD;
  if (!password || password.length<24) return html('إدارة الإحصائيات غير مهيأة.',503);
  const expected = 'Basic ' + Buffer.from('admin:'+password).toString('base64');
  if (!timingSafeEqual(hash(request.headers.get('authorization')||''),hash(expected))) {
    return html('يلزم دخول مدير الموقع.',401,{'WWW-Authenticate':'Basic realm="Mshraq analytics", charset="UTF-8"'});
  }
  if (request.method==='POST' && request.headers.get('origin')!==origin) return html('طلب غير مسموح.',403);
}
function oauthReady() {
  return Boolean(process.env.GSC_CLIENT_ID && process.env.GSC_CLIENT_SECRET &&
    Buffer.from(process.env.SEARCH_ANALYTICS_ENCRYPTION_KEY || '', 'base64').length===32);
}
const esc = x => String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cookieValue = (value,age) => cookie+'='+value+'; Path=/; Max-Age='+age+'; HttpOnly; Secure; SameSite=Lax';
const fields = 'revision,publication_enabled,search_enabled,property,details,credential,attempted_at,sync_failed,snapshot';
const labels = {page:'روابط الأخبار',query:'عبارات البحث المعتمدة',country:'الدول',device:'الأجهزة',searchAppearance:'شكل الظهور في البحث'};
export async function adminPage(request) {
  const denial = guard(request);
  if (denial) return denial;
  try {
    const row = await settings(fields);
    const revision = '<input type="hidden" name="revision" value="'+esc(row.revision)+'">';
    const form = (action,body) => '<form method="post" action="'+path+'">'+revision+'<input type="hidden" name="action" value="'+action+'">'+body+'</form>';
    const check = (name,label,on) => '<label><input type="checkbox" name="'+name+'" '+(on?'checked':'')+'> '+label+'</label>';
    const buttons = form('publication',check('enabled','إتاحة أعداد المقالات للعامة',row.publication_enabled)+'<button>حفظ إعداد النشر</button>');
    const options = properties.map(p=>'<option '+(row.property===p?'selected':'')+'>'+esc(p)+'</option>').join('');
    const google = row.credential ? form('preferences','<label>ملكية مشراق <select name="property">'+options+'</select></label>'+
      check('enabled','إتاحة إحصائيات البحث للعامة',row.search_enabled)+dimensions.map(d=>check(d,labels[d],row.details.includes(d))).join('')+
      '<p>تقتصر عبارات البحث على القائمة المعتمدة في إعدادات الخادم.</p><button>حفظ إعدادات البحث</button>')+
      form('sync','<button>مزامنة الآن</button>')+form('disconnect','<button>فصل الربط وحذف النسخة المحلية</button>') : '';
    const connect = oauthReady()?form('connect','<button>ربط حساب Google للقراءة فقط</button>'):'<p>يلزم تجهيز بيانات OAuth ومفتاح التشفير في Render.</p>';
    return html('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>إعدادات إحصائيات مشراق</title><style>body{font:1.05rem/1.8 system-ui;max-width:46rem;margin:3rem auto;padding:0 1rem}form,label{display:block;margin:.6rem 0}button,select{padding:.45rem}</style><main><h1>إعدادات إحصائيات مشراق</h1><h2>إحصائيات النشر</h2>'+buttons+
      '<h2>Google Search Console — إحصائيات البحث</h2><p>الاتصال: '+(row.credential?'مرتبط':'غير مرتبط')+' · آخر محاولة: '+esc(row.attempted_at||'—')+
      ' · آخر نجاح: '+esc(row.snapshot?.generated_at||'—')+' · آخر يوم مكتمل: '+esc(row.snapshot?.last_complete_date||'—')+
      (row.sync_failed?' · تعذرت المزامنة الأخيرة':'')+'</p>'+google+connect+'</main></html>');
  } catch { return html('تعذر قراءة الإعدادات.',503); }
}
export async function adminAction(request) {
  const denial = guard(request);
  if (denial) return denial;
  try {
    const form = new URLSearchParams(await request.text());
    const action = form.get('action');
    const row = await settings('revision,credential,property,details');
    if (form.get('revision')!==row.revision) return html('تغيّرت الإعدادات. حدّث الصفحة.',409);
    if (action==='publication') await update(row.revision,{publication_enabled:form.has('enabled')});
    else if (action==='connect' && oauthReady()) {
      const state = randomBytes(32).toString('base64url');
      const verifier = randomBytes(48).toString('base64url');
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({client_id:process.env.GSC_CLIENT_ID,redirect_uri:callback,response_type:'code',
        scope,state,code_challenge:hash(verifier).toString('base64url'),code_challenge_method:'S256',access_type:'offline',prompt:'consent'});
      return redirect(url.href,{'Set-Cookie':cookieValue(seal({state,verifier,expires:Date.now()+600000,revision:row.revision}),600)});
    } else if (action==='disconnect') {
      await update(row.revision,{search_enabled:false,credential:null,property:null,details:[],snapshot:null,sync_failed:false,attempted_at:null,lease_until:null});
    } else if (action==='preferences' && row.credential) {
      const property = form.get('property');
      if (!properties.includes(property)) return html('ملكية غير مسموحة.',400);
      const details = dimensions.filter(k=>form.has(k));
      if (property!==row.property || form.has('enabled')) {
        const auth = await token({grant_type:'refresh_token',refresh_token:unseal(row.credential)});
        if (!(await available(auth.access_token)).includes(property)) return html('ملكية مشراق غير متاحة لهذا الحساب.',400);
      }
      await update(row.revision,{property,details,search_enabled:form.has('enabled'),attempted_at:null,lease_until:null,
        ...(property!==row.property?{snapshot:null,sync_failed:false}:{})});
    } else if (action==='sync' && row.credential && row.property) await sync(true);
    else return html('طلب غير صالح.',400);
    return redirect(path);
  } catch { return html('تعذر تنفيذ الطلب. راجع حالة الاتصال ثم حدّث الصفحة.',503); }
}
export async function oauthCallback(request) {
  const denial = guard(request);
  if (denial) return denial;
  const clear = {'Set-Cookie':cookieValue('',0)};
  try {
    const raw = (request.headers.get('cookie')||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(cookie+'='));
    const state = unseal(raw.slice(cookie.length+1));
    const params = new URL(request.url).searchParams;
    if (state.expires<Date.now() || params.get('state')!==state.state || !params.get('code')) return html('انتهى التفويض أو أُلغي.',400,clear);
    const data = await token({grant_type:'authorization_code',code:params.get('code'),redirect_uri:callback,code_verifier:state.verifier});
    if (!data.refresh_token || !data.access_token || !(data.scope||'').split(' ').includes(scope)) return html('تعذر الحصول على صلاحية القراءة.',400,clear);
    const choices = await available(data.access_token);
    if (!choices.length) return html('الحساب لا يملك صلاحية على مشراق.',400,clear);
    await update(state.revision,{credential:seal(data.refresh_token),property:choices[0],search_enabled:false,details:[],snapshot:null,
      sync_failed:false,attempted_at:null,lease_until:null});
    return redirect(path,clear);
  } catch { return html('تعذر إكمال تفويض Google. ابدأ الربط مجددًا.',400,clear); }
}
