// Linen production-host candidate. NOT APPROVED FOR DEPLOYMENT.
// LIVE CONNECTION DIFF FOR REVIEW ONLY. NO DEPLOYMENT OR PAYMENT APPROVAL.
const liveKey=x=>typeof x==='string'&&/^(?:sk|rk)_live_[A-Za-z0-9]+$/.test(x);
const hookKey=x=>typeof x==='string'&&/^whsec_[A-Za-z0-9]+$/.test(x);
const priceShape=x=>typeof x==='string'&&/^price_[A-Za-z0-9]+$/.test(x);
const integrationShape=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{8,64}$/.test(x);
const LIVE_ROUTE_READY=Symbol('internal live readiness');
const liveReady=e=>e?.[LIVE_ROUTE_READY]===true;
const legalRefReady=e=>/^prod-approved-[A-Za-z0-9_-]{8,96}$/.test(e.LINEN_PRODUCTION_LEGAL_APPROVAL_REF||'');
// Each warning contains only fixed configuration/schema names. Suppress unchanged warnings for five minutes per isolate.
const liveWarningTimes=new Map();
function warnLiveNames(tag,names){
 const fields=[...new Set(names)].sort();
 if(!fields.length)return;
 const key=tag+':'+fields.join(','),now=Date.now();
 if(now-(liveWarningTimes.get(key)||0)<300000)return;
 if(liveWarningTimes.size>=64)liveWarningTimes.clear();
 liveWarningTimes.set(key,now);
 console.warn(tag,fields.join(', '));
}
function liveConfigMissing(e,origin){
 const missing=[],need=(name,ok)=>{if(!ok)missing.push(name);};
 need('DB',e.DB&&typeof e.DB.prepare==='function'&&typeof e.DB.batch==='function');
 need('LINEN_STRIPE_LIVE_ORIGIN',origin===PRODUCTION_ORIGIN&&e.LINEN_STRIPE_LIVE_ORIGIN===PRODUCTION_ORIGIN);
 need('LINEN_STRIPE_LIVE_ACCOUNT_ID',/^acct_[A-Za-z0-9]{8,100}$/.test(e.LINEN_STRIPE_LIVE_ACCOUNT_ID||''));
 for(const name of ['LINEN_SINGLE_STRIPE_KEY','LINEN_MONTHLY_STRIPE_KEY'])need(name,liveKey(e[name]));
 for(const name of ['LINEN_SINGLE_STRIPE_WEBHOOK','LINEN_MONTHLY_STRIPE_WEBHOOK_SECRET'])need(name,hookKey(e[name]));
 for(const name of ['LINEN_MONTHLY_LIVE_PRICE_3300','LINEN_MONTHLY_LIVE_PRICE_16280'])need(name,priceShape(e[name]));
 for(const name of ['LINEN_MONTHLY_LIVE_UNLIMITED_INTEGRATION_ID','LINEN_MONTHLY_LIVE_CARD_INTEGRATION_ID'])need(name,integrationShape(e[name]));
 for(const pair of [['LINEN_SINGLE_STRIPE_WEBHOOK','LINEN_MONTHLY_STRIPE_WEBHOOK_SECRET'],['LINEN_MONTHLY_LIVE_PRICE_3300','LINEN_MONTHLY_LIVE_PRICE_16280'],['LINEN_MONTHLY_LIVE_UNLIMITED_INTEGRATION_ID','LINEN_MONTHLY_LIVE_CARD_INTEGRATION_ID']]){
  if(e[pair[0]]&&e[pair[0]]===e[pair[1]])missing.push(...pair);
 }
 need('LINEN_SINGLE_LIVE_CANCEL_SECRET',/^[A-Za-z0-9_-]{43,128}$/.test(e.LINEN_SINGLE_LIVE_CANCEL_SECRET||''));
 let validLegacy=false;
 try{
  const a=JSON.parse(e.LINEN_MONTHLY_LIVE_LEGACY_PLANS);
  const ids=new Set(['monthly-4-3300','unlimited-16280']),prices=new Set([e.LINEN_MONTHLY_LIVE_PRICE_3300,e.LINEN_MONTHLY_LIVE_PRICE_16280]);
  validLegacy=typeof e.LINEN_MONTHLY_LIVE_LEGACY_PLANS==='string'&&Array.isArray(a)&&a.every(p=>{
   if(!p||!/^[-a-z0-9]{1,32}$/.test(p.id||'')||!priceShape(p.priceId)||
      !Number.isSafeInteger(p.amount)||p.amount<50||p.amount>1000000||!Number.isSafeInteger(p.credits)||p.credits<1||p.credits>100||
      ids.has(p.id)||prices.has(p.priceId))return false;
   ids.add(p.id);prices.add(p.priceId);return true;
  });
 }catch{}
 need('LINEN_MONTHLY_LIVE_LEGACY_PLANS',validLegacy);
 return [...new Set(missing)];
}
function liveEnvironmentComplete(e,origin){
 const missing=liveConfigMissing(e,origin);
 warnLiveNames('linen_live_config_missing_or_invalid',missing);
 return missing.length===0;
}
// Inspect the actual migrated DB rather than relying on a human confirmation flag. SQL guards remain authoritative.
const liveSchema={
 table:['users','bookings','schedules','lessons','payments','instructors','linen_intake_document_versions','linen_intake_acknowledgements','linen_monthly_eligible_lessons','linen_monthly_grants','linen_monthly_claims','linen_monthly_operator_returns','linen_single_orders','linen_single_late_refunds','linen_monthly_checkout','linen_monthly_card_setup','linen_unlimited_grants','linen_unlimited_claims','linen_unlimited_checkout','linen_unlimited_stripe_periods','linen_unlimited_earnings','linen_paid_attendance_earnings','linen_booking_cancellations','linen_cancel_refund_jobs','linen_legal_doc','linen_legal_assent','linen_purchase_assent','linen_gross75_booking_basis','linen_gross75_attendance_preview','linen_gross75_cancel_records','linen_operator_special_decisions'],
 view:['linen_monthly_consumed_claims','linen_single_confirmable','linen_single_occupancy','linen_cancel_policy','linen_gross75_preview_lines','linen_operator_no_lesson','linen_operator_frozen_booking'],
 trigger:['linen_monthly_checkout_new_guard','linen_monthly_checkout_history_guard','linen_monthly_checkout_no_delete','linen_unlimited_checkout_new_guard','linen_unlimited_checkout_history_guard','linen_unlimited_checkout_no_delete','linen_monthly_retired_grant_guard','linen_monthly_claim_book','linen_monthly_operator_return_guard','linen_single_complete','linen_single_protect_holds','linen_unlimited_stripe_grant','linen_unlimited_claim_book','linen_cancel_decision_guard','linen_cancel_apply','linen_purchase_assent_validate','linen_gross75_single_order_insert_guard','linen_gross75_monthly_checkout_insert_guard','linen_gross75_unlimited_checkout_insert_guard','linen_gross75_complete_guard','linen_monthly_operator_return_no_update','linen_monthly_operator_return_no_delete','linen_monthly_operator_return_no_double','linen_operator_special_guard','linen_operator_special_apply','linen_operator_special_no_update','linen_operator_special_no_delete','linen_operator_monthly_return_frozen','linen_operator_special_frozen','linen_operator_no_lesson_complete_guard','linen_operator_no_lesson_gross75_guard','linen_operator_no_lesson_unlimited_guard','linen_operator_no_lesson_paid_guard','linen_operator_no_lesson_cancel_guard']
};
async function liveDatabaseReady(e){
 if(!e.DB||typeof e.DB.prepare!=='function'||typeof e.DB.batch!=='function'){warnLiveNames('linen_live_schema_missing',['DB']);return false;}
 try{
  const required=Object.entries(liveSchema).flatMap(([type,names])=>names.map(name=>({type,name})));
  const {results}=await e.DB.prepare('SELECT name,type FROM sqlite_master WHERE name IN ('+required.map(()=>'?').join(',')+')').bind(...required.map(x=>x.name)).all();
  const actual=new Map(results.map(row=>[row.name,row.type]));
  const missing=required.filter(x=>actual.get(x.name)!==x.type).map(x=>x.name);
  warnLiveNames('linen_live_schema_missing',missing);
  return missing.length===0;
 }catch{warnLiveNames('linen_live_schema_missing',['DB']);return false;}
}
// Compare the authenticated Stripe account using the actual server key before its first outbound operation.
async function verifyLiveStripeAccount(e,keyName,fetcher=globalThis.fetch){
 if(!liveReady(e)||!liveKey(e[keyName])||!/^acct_[A-Za-z0-9]{8,100}$/.test(e.LINEN_STRIPE_LIVE_ACCOUNT_ID||''))return false;
 let reason='transport_error';
 try{
  const res=await fetcher('https://api.stripe.com/v1/account',{method:'GET',headers:{Authorization:'Bearer '+e[keyName]},redirect:'error',signal:AbortSignal.timeout(8000)});
  reason='http_'+res.status;
  if(res.ok){
   reason='invalid_json';
   const a=await res.json();
   if(a?.object==='account'&&a.id===e.LINEN_STRIPE_LIVE_ACCOUNT_ID)return true;
   reason=a?.object==='account'?'account_id_mismatch':'unexpected_response';
  }
 }catch(err){if(err?.name==='TimeoutError'||err?.name==='AbortError')reason='timeout_or_abort';}
 warnLiveNames('linen_stripe_account_check_failed',['LINEN_STRIPE_LIVE_ACCOUNT_ID',keyName,reason]);
 return false;
}
function checkedStripeFetcher(e,keyName,fetcher){
 let check;
 const verify=()=>check??=(verifyLiveStripeAccount(e,keyName,fetcher));
 const checked=async (...args)=>{if(!await verify())throw Error('linen Stripe account verification failed');return fetcher(...args);};
 return {verify,checked};
}
export {liveEnvironmentComplete};
const PRODUCTION_ORIGIN='https://linen-yoga.emikurekura.workers.dev';
const QA_U=(()=>{
 const positive=x=>Number.isSafeInteger(x)&&x>0;
 const error=code=>Object.assign(new Error(code),{code});
 const check=ok=>{if(!ok)throw error('invalid_input');};
 const byRequest="SELECT c.booking_id,c.schedule_id,c.jst_day,c.instructor_id,b.status booking_status FROM linen_unlimited_claims c LEFT JOIN bookings b ON b.id=c.booking_id WHERE c.member_id=? AND c.request_id=?";
 const result=(row,scheduleId)=>{
  if(!row||row.schedule_id!==scheduleId||!positive(row.booking_id))throw error('request_conflict');
  if(row.booking_status==='cancelled')throw error('cancelled');
  return {bookingId:row.booking_id,jstDay:row.jst_day,instructorId:row.instructor_id};
 };

 async function status(db,{memberId}){
  check(positive(memberId));
  const row=await db.prepare(`SELECT MAX(g.period_end) AS period_end FROM linen_unlimited_grants g
    JOIN users u ON u.id=g.member_id
    WHERE g.member_id=? AND u.role='customer' AND g.period_start<=unixepoch() AND unixepoch()<g.period_end`).bind(memberId).first();
  return {active:positive(row?.period_end),period_end:row?.period_end??null};
 }

 async function book(db,{memberId,scheduleId,requestId}){
  check(positive(memberId)&&positive(scheduleId)&&typeof requestId==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(requestId));
  const retry=await db.prepare(byRequest).bind(memberId,requestId).first();
  if(retry)return result(retry,scheduleId);
  let inserted;
  try{
   inserted=await db.prepare(`INSERT INTO linen_unlimited_claims(member_id,request_id,schedule_id,jst_day,instructor_id,grant_id)
     SELECT ?,?,s.id,date(s.start_at,'+9 hours'),l.instructor_id,(
       SELECT g.id FROM linen_unlimited_grants g WHERE g.member_id=? AND g.period_start<=unixepoch() AND unixepoch()<g.period_end
       AND julianday(s.start_at)>=julianday(g.period_start,'unixepoch')
       AND julianday(s.start_at,'+'||l.duration||' minutes')<=julianday(g.period_end,'unixepoch')
       ORDER BY g.period_end,g.id LIMIT 1
     )
     FROM schedules s JOIN lessons l ON l.id=s.lesson_id WHERE s.id=? AND date(s.start_at,'+9 hours') IS NOT NULL
     ON CONFLICT(member_id,request_id) DO NOTHING`).bind(memberId,requestId,memberId,scheduleId).run();
  }catch(e){
   const detail=String(e?.message);
   if(detail.includes('linen_unlimited_no_entitlement'))throw error('no_entitlement');
   if(detail.includes('linen_unlimited_unavailable')||detail.includes('linen-single-held'))throw error('unavailable');
   if(/UNIQUE constraint failed: linen_unlimited_claims\.member_id, linen_unlimited_claims\.jst_day/i.test(detail))throw error('daily_limit');
   throw e;
  }
  const row=await db.prepare(byRequest).bind(memberId,requestId).first();
  if(!row&&inserted?.meta?.changes===0)throw error('unavailable');
  return result(row,scheduleId);
 }

 async function isBooking(db,{memberId,bookingId}){
  check(positive(memberId)&&positive(bookingId));
  return Boolean(await db.prepare('SELECT 1 FROM linen_unlimited_claims WHERE member_id=? AND booking_id=?').bind(memberId,bookingId).first());
 }
 return {status,book,isBooking};
})();

// Linen QA only. Requires an instructor identity from the server-side session.
const QA_E=(()=>{
  const positive=x=>Number.isSafeInteger(x)&&x>0;
  const eligibleFrom=`FROM linen_unlimited_claims c
    JOIN bookings b ON b.id=c.booking_id AND b.user_id=c.member_id AND b.schedule_id=c.schedule_id
    JOIN schedules s ON s.id=c.schedule_id
    JOIN lessons l ON l.id=s.lesson_id AND l.instructor_id=c.instructor_id
    JOIN instructors i ON i.id=c.instructor_id AND i.approved=1`;
  const ended=`b.status='confirmed' AND l.duration>0 AND
    julianday(s.start_at,'+'||l.duration||' minutes')<=julianday('now')`;

  async function markAttended(db,{instructorId,bookingId}){
    if(!positive(instructorId)||!positive(bookingId))throw new TypeError('invalid_input');
    await db.prepare(`INSERT INTO linen_unlimited_earnings (booking_id,instructor_id,jst_day,amount_yen)
      SELECT c.booking_id,c.instructor_id,c.jst_day,370 ${eligibleFrom}
      WHERE c.booking_id=? AND c.instructor_id=? AND ${ended}
      ON CONFLICT(booking_id) DO NOTHING`).bind(bookingId,instructorId).run();
    return await db.prepare(`SELECT booking_id,jst_day,amount_yen
      FROM linen_unlimited_earnings WHERE booking_id=? AND instructor_id=?`)
      .bind(bookingId,instructorId).first()??null;
  }
  async function listMonthlyEarnings(db,{instructorId,month}){
    if(!positive(instructorId)||typeof month!=='string'||!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(month))
      throw new TypeError('invalid_input');
    const totals=await db.prepare(`SELECT COUNT(*) AS attended_count, COALESCE(SUM(amount_yen),0) AS amount_yen
      FROM linen_unlimited_earnings e WHERE instructor_id=? AND jst_day>=?||'-01' AND jst_day<=?||'-31'
      AND NOT EXISTS(SELECT 1 FROM linen_operator_no_lesson n WHERE n.booking_id=e.booking_id)`)
      .bind(instructorId,month,month).first();
    return {month,attended_count:totals.attended_count,amount_yen:totals.amount_yen};
  }
  async function listAttendanceCandidates(db,{instructorId}){
    if(!positive(instructorId))throw new TypeError('invalid_input');
    const {results}=await db.prepare(`SELECT c.booking_id,c.jst_day,s.start_at,l.title,
        CASE WHEN e.booking_id IS NULL THEN 0 ELSE 1 END AS attended ${eligibleFrom}
        LEFT JOIN linen_unlimited_earnings e ON e.booking_id=c.booking_id
        WHERE c.instructor_id=? AND ((${ended}) OR (b.status='completed' AND e.booking_id IS NOT NULL))
        ORDER BY c.jst_day DESC,c.booking_id DESC LIMIT 100`).bind(instructorId).all();
    return results;
  }
  return {markAttended,listMonthlyEarnings,listAttendanceCandidates};
})();

const QA_C=(()=>{
 const status=(r)=>({booking_id:r.booking_id,plan:r.plan,refund_yen:r.refund_yen,credit_return:r.credit_return,
   release_day:r.release_day,teacher_hundredths:r.teacher_hundredths,actor:r.actor});
 const same=(a,b)=>a&&['booking_id','plan','refund_yen','credit_return','release_day','teacher_hundredths','actor'].every(k=>a[k]===b[k]);
 const quoteSQL='SELECT booking_id,plan,refund_yen,credit_return,release_day,teacher_hundredths,actor FROM linen_cancel_policy WHERE booking_id=? AND actor_user_id=? AND actor=?';
 const decisionSQL='SELECT c.*,j.phase AS refund_phase FROM linen_booking_cancellations c LEFT JOIN linen_cancel_refund_jobs j ON j.booking_id=c.booking_id WHERE c.booking_id=? AND c.actor_user_id=? AND c.actor=?';
 async function enabled(db){return Boolean(await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='linen_booking_cancellations'").first());}
 async function handle(request,env,user,path){
  if(!['customer','instructor'].includes(user?.role))return Response.json({error:"ログインしてください"},{status:401});
  const actor=user.role==='customer'?'member':'instructor';
  const preview=path.endsWith('/quote');
  const body=preview?null:await request.json().catch(()=>null);
  const bookingId=preview?Number(new URL(request.url).searchParams.get('booking_id')):body?.booking_id;
  const fail=(error,status)=>Response.json({error},{status,headers:{'Cache-Control':'no-store'}});
  if(!Number.isSafeInteger(bookingId)||bookingId<=0)return fail("予約番号が正しくありません",400);
  const prior=()=>env.DB.prepare(decisionSQL).bind(bookingId,user.id,actor).first();
  const result=r=>Response.json({...status(r),success:true,cancelled:true,refund_phase:r.refund_phase??null},{headers:{'Cache-Control':'no-store'}});
  const saved=await prior();
  if(saved){if(!preview&&!same(status(saved),body?.expected))return fail("キャンセル内容を確認してください",409);return result(saved);}
  const q=await env.DB.prepare(quoteSQL).bind(bookingId,user.id,actor).first();
  if(!q)return fail("この予約は操作できません。開始後・期限切れ等の場合は運営へお問い合わせください。",409);
  const expected=status(q);
  if(preview)return Response.json({...expected,cancelled:false},{headers:{'Cache-Control':'no-store'}});
  if(!same(expected,body?.expected))return fail("時間または条件が変わりました。内容を再確認してください。",409);
  try{
   await env.DB.prepare(`INSERT INTO linen_booking_cancellations
    (booking_id,member_id,instructor_id,actor_user_id,actor,plan,requested_at,jst_day,paid_yen,refund_yen,credit_return,release_day,teacher_hundredths)
    SELECT booking_id,member_id,instructor_id,actor_user_id,actor,plan,unixepoch(),jst_day,paid_yen,refund_yen,credit_return,release_day,teacher_hundredths
    FROM linen_cancel_policy WHERE booking_id=? AND actor_user_id=? AND actor=?
    AND plan=? AND refund_yen=? AND credit_return=? AND release_day=? AND teacher_hundredths IS ?
    ON CONFLICT(booking_id) DO NOTHING`)
   .bind(bookingId,user.id,actor,expected.plan,expected.refund_yen,expected.credit_return,expected.release_day,expected.teacher_hundredths).run();
  }catch(e){if(!/linen_cancel_|linen_monthly_cannot_cancel/.test(String(e?.message)))throw e;}
  const final=await prior();
  if(!final||!same(status(final),expected))return fail("予約状態が変わりました。予約一覧をご確認ください。",409);
  return result(final);
 }
 // Live refund processor keeps the existing queue, 5-minute claim and one-order idempotency.
 // No fixed QA booking, no general Stripe refund endpoint accessible by a client.
 async function processRefunds(env,fetcher=(...a)=>globalThis.fetch(...a)){
  if(!liveReady(env)||!liveKey(env.LINEN_SINGLE_STRIPE_KEY)||
    !await enabled(env.DB))return;
  const db=env.DB;
  const job=await db.prepare(`UPDATE linen_cancel_refund_jobs SET next_run=unixepoch()+300
    WHERE booking_id=(SELECT booking_id FROM linen_cancel_refund_jobs
       WHERE phase IN ('queued','pending') AND next_run<=unixepoch() ORDER BY next_run,booking_id LIMIT 1)
      AND phase IN ('queued','pending') AND next_run<=unixepoch() RETURNING *`).first();
  if(!job)return;
  const only=job.booking_id;
  if(!Number.isSafeInteger(only)||only<=0)return;
  const state=async(phase,id=null)=>db.prepare(`UPDATE linen_cancel_refund_jobs SET phase=?,refund_id=COALESCE(?,refund_id)
    WHERE booking_id=? AND phase IN ('queued','pending') AND (refund_id IS NULL OR refund_id IS ?)`).bind(phase,id,only,id).run();
  const checkId=(x,prefix)=>typeof x==='string'&&x.startsWith(prefix)&&/^[A-Za-z0-9_]{8,180}$/.test(x);
  const order=await db.prepare(`SELECT o.id,o.amount,o.stripe_session_id,o.payment_intent,c.refund_yen
    FROM linen_single_orders o JOIN linen_booking_cancellations c ON c.booking_id=o.booking_id
    JOIN bookings b ON b.id=c.booking_id AND b.user_id=c.member_id AND b.user_id=o.user_id AND b.schedule_id=o.schedule_id
    JOIN schedules s ON s.id=b.schedule_id JOIN lessons l ON l.id=s.lesson_id AND l.instructor_id=c.instructor_id
    WHERE c.booking_id=? AND c.plan='single' AND b.status='cancelled' AND o.state='booked'
      AND o.paid_at IS NOT NULL AND c.paid_yen=o.amount AND c.refund_yen BETWEEN 1 AND o.amount
      AND NOT EXISTS(SELECT 1 FROM linen_single_late_refunds z WHERE z.order_id=o.id)`).bind(only).first();
  if(!order||order.id!==job.order_id||order.payment_intent!==job.payment_intent||order.refund_yen!==job.amount_yen||
    !checkId(order.stripe_session_id,'cs_live_')||!checkId(job.payment_intent,'pi_')||
    (job.refund_id&&!checkId(job.refund_id,'re_'))){await state('review',job.refund_id);return;}
  const headers={Authorization:'Bearer '+env.LINEN_SINGLE_STRIPE_KEY};
  async function call(path,form=null){
    const r=await fetcher('https://api.stripe.com/v1/'+path,{method:form?'POST':'GET',headers:form?{
      ...headers,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':'linen-qa-booking-cancel/'+job.order_id
    }:headers,...(form?{body:form}:{}),redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!r.ok){if(r.status>=400&&r.status<500&&![408,409,425,429].includes(r.status))await state('review',job.refund_id);return null;}
    return r.json();
  }
  const sess=await call('checkout/sessions/'+order.stripe_session_id);
  if(!sess)return;
  if(sess.object!=='checkout.session'||sess.id!==order.stripe_session_id||sess.livemode!==true||
    sess.mode!=='payment'||sess.payment_status!=='paid'||sess.currency!=='jpy'||sess.amount_total!==order.amount||
    sess.payment_intent!==job.payment_intent||sess.client_reference_id!==order.id||sess.metadata?.linen_single_order!==order.id){
    await state('review',job.refund_id);return;
  }
  const valid=r=>r?.object==='refund'&&(r.livemode===undefined||r.livemode===true)&&checkId(r.id,'re_')&&r.payment_intent===job.payment_intent&&r.currency==='jpy'&&
    r.amount===job.amount_yen&&r.metadata?.linen_cancel_order===job.order_id&&r.metadata?.linen_cancel_booking===String(only);
  // A lost POST response can be recovered from the list. Never create another refund if unrelated refunds exist.
  const list=await call('refunds?'+new URLSearchParams({payment_intent:job.payment_intent,limit:'100'}));
  if(!list)return;
  if(list.object!=='list'||!Array.isArray(list.data)||list.has_more!==false||
    list.data.some(r=>!valid(r))||list.data.length>1){await state('review',job.refund_id);return;}
  let refund=list.data[0];
  if(job.refund_id&&refund?.id!==job.refund_id){await state('review',job.refund_id);return;}
  if(!refund){
    if(job.first_attempt!==null&&Math.floor(Date.now()/1000)-job.first_attempt>=23*3600){await state('review');return;}
    await db.prepare('UPDATE linen_cancel_refund_jobs SET first_attempt=COALESCE(first_attempt,unixepoch()) WHERE booking_id=?').bind(only).run();
    refund=await call('refunds',new URLSearchParams({payment_intent:job.payment_intent,amount:String(job.amount_yen),
       'metadata[linen_cancel_order]':job.order_id,'metadata[linen_cancel_booking]':String(only)}));
    if(!refund)return;
  }
  if(!valid(refund)){await state('review',job.refund_id);return;}
  if(refund.status==='succeeded')await state('succeeded',refund.id);
  else if(['pending','requires_action'].includes(refund.status))await state('pending',refund.id);
  else if(['failed','canceled'].includes(refund.status))await state('failed',refund.id);
  else await state('review',refund.id);
 }
 return {enabled,handle,processRefunds};
})();

const QA_M=(()=>{

class MonthlyError extends Error { constructor(code) { super(code); this.code=code; } }
const positive=x=>Number.isSafeInteger(x)&&x>0;
const token=x=>typeof x==='string'&&/^[a-zA-Z0-9_.:-]{1,200}$/.test(x);
const requireInput=ok=>{if(!ok)throw new MonthlyError('invalid_input');};
const errorMap={gross75_booking_basis_required:'unavailable',linen_monthly_no_credit:'no_credit',linen_monthly_unavailable:'unavailable',linen_monthly_cannot_cancel:'cannot_cancel','linen-single-held':'unavailable'};
async function guarded(stmt){try{return await stmt.run();}catch(error){for(const [msg,code] of Object.entries(errorMap)){if(String(error?.message).includes(msg))throw new MonthlyError(code);}throw error;}}
async function grantMonthlyCredits(db,{memberId,subscriptionId,invoiceId,periodStart,periodEnd,credits}){
 requireInput(positive(memberId)&&token(subscriptionId)&&token(invoiceId)&&positive(periodStart)&&positive(periodEnd)&&periodEnd>periodStart&&positive(credits)&&credits<=1000);
 await db.prepare('INSERT INTO linen_monthly_grants(member_id,subscription_id,invoice_id,period_start,period_end,credits) VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING').bind(memberId,subscriptionId,invoiceId,periodStart,periodEnd,credits).run();
 const row=await db.prepare('SELECT * FROM linen_monthly_grants WHERE invoice_id=?').bind(invoiceId).first();
 if(!row||row.member_id!==memberId||row.subscription_id!==subscriptionId||row.period_start!==periodStart||row.period_end!==periodEnd||row.credits!==credits)throw new MonthlyError('grant_conflict');
 return {grantId:row.id};
}
async function listMonthlyBalance(db,{memberId}){
 requireInput(positive(memberId));
 const {results}=await db.prepare(`SELECT g.id,g.period_end,g.credits-(SELECT count(*) FROM linen_monthly_consumed_claims c WHERE c.grant_id=g.id) AS remaining FROM linen_monthly_grants g WHERE g.member_id=? AND g.period_start<=unixepoch() AND g.period_end>unixepoch() ORDER BY g.period_end,g.id`).bind(memberId).all();
 return {remaining:results.reduce((n,r)=>n+r.remaining,0),periods:results};
}
async function reserveMonthly(db,{memberId,scheduleId,requestId}){
 requireInput(positive(memberId)&&positive(scheduleId)&&token(requestId));
 await guarded(db.prepare(`INSERT INTO linen_monthly_claims(member_id,request_id,schedule_id,grant_id) VALUES(?,?,?,(SELECT g.id FROM linen_monthly_grants g WHERE g.member_id=? AND g.period_start<=unixepoch() AND g.period_end>unixepoch() AND (SELECT count(*) FROM linen_monthly_consumed_claims c WHERE c.grant_id=g.id)<g.credits AND EXISTS (SELECT 1 FROM schedules s JOIN lessons l ON l.id=s.lesson_id WHERE s.id=? AND julianday(s.start_at,'+'||l.duration||' minutes')<=julianday(g.period_end,'unixepoch')) ORDER BY g.period_end,g.id LIMIT 1)) ON CONFLICT(member_id,request_id) DO NOTHING`).bind(memberId,requestId,scheduleId,memberId,scheduleId));
 const row=await db.prepare('SELECT booking_id,schedule_id,cancelled_at FROM linen_monthly_claims WHERE member_id=? AND request_id=?').bind(memberId,requestId).first();
 if(!row||row.schedule_id!==scheduleId)throw new MonthlyError('request_conflict');
 return {bookingId:row.booking_id,cancelled:row.cancelled_at!==null};
}
async function isMonthlyBooking(db,{memberId,bookingId}){
 requireInput(positive(memberId)&&positive(bookingId));
 return Boolean(await db.prepare('SELECT 1 FROM linen_monthly_claims WHERE member_id=? AND booking_id=?').bind(memberId,bookingId).first());
}
async function cancelMonthly(db,{memberId,bookingId,returnCredit=false}){
 requireInput(positive(memberId)&&positive(bookingId)&&typeof returnCredit==='boolean');
 await guarded(db.prepare(`UPDATE linen_monthly_claims SET cancelled_at=unixepoch(),returned_at=CASE WHEN ?=1 AND EXISTS(SELECT 1 FROM linen_monthly_grants g WHERE g.id=grant_id AND g.period_end>unixepoch()) THEN unixepoch() ELSE NULL END WHERE member_id=? AND booking_id=? AND cancelled_at IS NULL`).bind(returnCredit?1:0,memberId,bookingId));
 const row=await db.prepare('SELECT cancelled_at,returned_at FROM linen_monthly_claims WHERE member_id=? AND booking_id=?').bind(memberId,bookingId).first();
 if(!row||row.cancelled_at===null)throw new MonthlyError('cannot_cancel');
 return {bookingId,cancelled:true,creditReturned:row.returned_at!==null};
}

return {MonthlyError,grantMonthlyCredits,listMonthlyBalance,reserveMonthly,isMonthlyBooking,cancelMonthly};
})();
const QA_S=(()=>{

const prefix='/api/linen-single';
const checkoutPath=prefix+'/checkout', cancelPath=prefix+'/cancel', statusPath=prefix+'/status', webhookPath=prefix+'/stripe-webhook';
const linenSingleRoute=p=>[checkoutPath,cancelPath,statusPath,webhookPath].includes(p);
const linenSingleEnabled=(e,origin)=>liveReady(e)&&PRODUCTION_ORIGIN===origin&&liveKey(e.LINEN_SINGLE_STRIPE_KEY)&&/^whsec_[a-z0-9_]+$/i.test(e.LINEN_SINGLE_STRIPE_WEBHOOK||'')&&!!e.DB;
const j=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const bad=(error,status=400)=>j({error},status);
const now=()=>Math.floor(Date.now()/1000);
const isOrder=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const isSession=x=>typeof x==='string'&&/^cs_live_[A-Za-z0-9]{8,160}$/.test(x);
const enc=new TextEncoder();
async function validSignature(raw,header,secret){
 if(!header||header.length>2048)return false;
 const pairs=header.split(',').map(x=>x.trim()), ts=pairs.filter(x=>/^t=[0-9]{1,12}$/.test(x));
 if(ts.length!==1)return false;
 const at=ts[0].slice(2);
 if(Math.abs(now()-Number(at))>300)return false;
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const data=enc.encode(at+'.'+raw);
 for(const p of pairs.filter(x=>/^v1=[0-9a-f]{64}$/i.test(x)).slice(0,8)){
  const sig=Uint8Array.from(p.slice(3).match(/../g),x=>Number.parseInt(x,16));
  if(await crypto.subtle.verify('HMAC',key,sig,data))return true;
 }
 return false;
}
const quote=`SELECT s.id,l.title,l.price,l.id AS lesson_id FROM schedules s JOIN lessons l ON l.id=s.lesson_id
 JOIN instructors i ON i.id=l.instructor_id WHERE s.id=? AND s.status='available' AND l.active=1
 AND l.is_trial=0 AND l.lesson_type<>'monthly' AND i.approved=1 AND typeof(l.price)='integer'
 AND l.price BETWEEN 50 AND 1000000 AND julianday(s.start_at)>julianday('now','+36 minute')`;
const holdSQL=`INSERT INTO linen_single_orders(id,user_id,schedule_id,amount,hold_until,state)
 SELECT ?,?,s.id,l.price,?,'creating' FROM schedules s JOIN lessons l ON l.id=s.lesson_id
 JOIN instructors i ON i.id=l.instructor_id WHERE s.id=? AND s.status='available'
 AND l.active=1 AND l.is_trial=0 AND l.lesson_type<>'monthly' AND i.approved=1 AND l.price=?
 AND julianday(s.start_at)>julianday('now','+36 minute')
 AND (SELECT count(*) FROM linen_single_occupancy x WHERE x.schedule_id=s.id)<s.capacity
 AND NOT EXISTS(SELECT 1 FROM linen_single_occupancy x WHERE x.user_id=?
  AND (x.schedule_id=s.id OR (julianday(x.start_at)<julianday(s.start_at)+l.duration/1440.0
  AND julianday(x.start_at)+x.duration/1440.0>julianday(s.start_at))))`;
async function start(request,url,e,user,fetcher){
 if(request.headers.get('Origin')!==url.origin||!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return bad('不正なリクエストです',403);
 let body;try{const raw=await request.text();if(raw.length>2048)return bad('予約情報が正しくありません');body=JSON.parse(raw)}catch{return bad('予約情報が正しくありません')}
 const docs=await purchaseDocs(e,body);
 if(!docs)return bad(PURCHASE_ASSENT_ERROR,409);
 const sid=body?.schedule_id;
 if(!Number.isSafeInteger(sid)||sid<1)return bad('日時を選択してください');
 const candidate=await e.DB.prepare(quote).bind(sid).first();
 if(!candidate)return bad('現在予約できない日時です',409);
 if((candidate.price!==1800||body.expected_amount!==undefined)&&body.expected_amount!==candidate.price)
  return bad('料金が更新されました。ページを再読み込みして、料金をご確認ください。',409);
 const id=crypto.randomUUID(),expires=now()+35*60;
 let result;
 try{
  const results=await e.DB.batch([...purchaseGeneric(e,user.id,docs),e.DB.prepare(holdSQL).bind(id,user.id,expires,sid,candidate.price,user.id),purchaseReceipt(e,user.id,'single',id,docs)]);
  result=results[2];
 }
 catch(error){if(/purchase_assent_not_ready/.test(String(error?.message)))return bad(PURCHASE_ASSENT_ERROR,409);if(/gross75_(origin_not_ready|instructor_or_amount_not_ready)/.test(String(error?.message)))return bad('新しい利用規約・担当講師の契約または講師権限を確認してください。',409);throw error;}

 if(result.meta.changes!==1)return bad('空き状況が変わったか、選択中の枠があります',409);
 const returnURL=new URL('/booking.html',url.origin);returnURL.searchParams.set('id',candidate.lesson_id);returnURL.searchParams.set('single_order',id);
 const cancelled=new URL(returnURL);cancelled.searchParams.set('checkout','cancelled');
 cancelled.searchParams.set('cancel_token',await makeCancelProof(e,id,user.id));
 const form=new URLSearchParams({mode:'payment',customer_creation:'always',expires_at:String(expires),success_url:returnURL.href,cancel_url:cancelled.href,client_reference_id:id,'metadata[linen_single_order]':id,'line_items[0][quantity]':'1','line_items[0][price_data][currency]':'jpy','line_items[0][price_data][unit_amount]':String(candidate.price),'line_items[0][price_data][product_data][name]':String(candidate.title||'Linen レッスン').slice(0,120)});
 let stage='通信',step='送信',stripeStatus,stripeError;
 const safeField=(value,allowed)=>value==null?'なし':allowed.includes(value)?value:'[redacted]';
 const stripeDetails=()=>{
  if(stripeStatus===undefined)return '段階：'+step;
  const type=safeField(stripeError?.type,['api_error','invalid_request_error','card_error','idempotency_error','authentication_error','permission_error','rate_limit_error']);
  const code=safeField(stripeError?.code,['api_key_expired','authentication_required','idempotency_key_in_use','invalid_api_key','missing','parameter_invalid_empty','parameter_invalid_integer','parameter_invalid_string_blank','parameter_invalid_string_empty','parameter_missing','parameter_unknown','resource_missing','url_invalid','rate_limit','secret_key_required','permission_denied','account_invalid','amount_too_large','amount_too_small','currency_not_supported','payment_method_unactivated']);
  const param=safeField(stripeError?.param,['mode','customer_creation','currency','expires_at','success_url','cancel_url','client_reference_id','metadata','metadata[linen_single_order]','line_items','line_items[0]','line_items[0][quantity]','line_items[0][price]','line_items[0][price_data]',...['currency','unit_amount','product','product_data','product_data][name'].map(field=>'line_items[0][price_data]['+field+']')]);
  return '段階：'+step+'／Stripe HTTP '+stripeStatus+'／type: '+type+'／code: '+code+'／param: '+param;
 };
 try{
  const pending=fetcher('https://api.stripe.com/v1/checkout/sessions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+e.LINEN_SINGLE_STRIPE_KEY,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':'linen-single-sandbox/'+id},body:form});
  step='返事の受け取り';
  const r=await pending;
  stripeStatus=r.status;
  step='返事の読み取り';
  stage='Stripe応答形式';
  const s=await r.json();
  stripeError=s?.error;
  if(!r.ok)return bad('決済画面を準備できませんでした。時間をおいて予約状況をご確認ください。／'+stripeDetails(),503);
  stage='決済URLの形式';
  step='URLの作成';
  const link=new URL(s.url);
  const mismatch=[
    [!isSession(s.id),'セッションID'],[s.object!=='checkout.session','応答タイプ'],
    [s.livemode!==true,'稼働モード'],[s.mode!=='payment','決済モード'],
    [s.client_reference_id!==id,'予約の照合'],[s.metadata?.linen_single_order!==id,'予約メタデータ'],
    [s.amount_total!==candidate.price,'金額'],[s.currency!=='jpy','通貨'],
    [s.expires_at!==expires,'有効期限'],[s.status!=='open','セッション状態'],
    [link.origin!=='https://checkout.stripe.com'||!!link.username||!!link.password,'決済URLの送信先']
  ].filter(([failed])=>failed).map(([,label])=>label);
  if(mismatch.length)return bad('決済画面を確認できませんでした（検証：'+mismatch.join('、')+'／'+stripeDetails()+'）',503);
  stage='検証DBへの保存';
  const saved=await e.DB.prepare(`UPDATE linen_single_orders SET stripe_session_id=?,state='checkout' WHERE id=? AND state='creating' AND hold_until>unixepoch()`).bind(s.id,id).run();
  if(saved.meta.changes!==1)return bad('予約状況をご確認ください',409);
  return j({order_id:id,checkout_url:link.href},201);
 }catch(err){
  const name=['TypeError','Error','AbortError','TimeoutError','RangeError','SyntaxError']
    .find(value=>value===err?.name) || '[redacted]';
  const raw=typeof err?.message==='string'?err.message:'';
  const byteString=raw.match(/\bCannot convert argument to a ByteString because the character at index ([0-9]{1,6}) has a value of ([0-9]{1,7}) which is greater than 255\./i);
  const byteDetail=raw.match(/\b(?:at )?index ([0-9]{1,6}) (?:has a value of|has (?:the )?character code|character code) ([0-9]{1,7})\b/i);
  const bytePair=byteString || byteDetail;
  const safePhrases=['Cannot convert argument to a ByteString','Invalid header value','Invalid URL',
    'fetch failed','Failed to fetch','Network connection lost.','Network connection lost',
    'NetworkError when attempting to fetch resource.','Internal error.','Illegal invocation',
    'The operation was aborted.','The operation was aborted due to timeout',
    'The operation was aborted due to timeout.'].sort((a,b)=>b.length-a.length);
  const full=safePhrases.find(value=>value===raw);
  const phrase=safePhrases.find(value=>raw.toLowerCase().includes(value.toLowerCase()));
  const safeByteDetail=phrase==='Cannot convert argument to a ByteString' && bytePair
    && Number(bytePair[2])>255 && Number(bytePair[2])<=0x10ffff;
  let message=full || (phrase?phrase+' [redacted]':'[redacted]');
  if(safeByteDetail){
    if(byteString) message=byteString[0]+(raw===byteString[0]?'':' [redacted]');
    else message=phrase+' [redacted] '+bytePair[0]+' [redacted]';
  }
  console.error('linen_single_checkout_exception',{stage,name,message});
  const detail=stage==='通信'?(err?.name==='TimeoutError'||err?.name==='AbortError'?'・タイムアウト':String(err?.message).includes('Illegal invocation')?'・呼び出し形式':err?.name==='TypeError'?'・接続エラー':'・その他'):'';
  const shown=stage==='検証DBへの保存'?'':('／'+stripeDetails());
  return bad('決済画面を確認できませんでした（検証：'+stage+detail+shown+'）',503)
 }
}
// QA-only durable queue. No email uses the normal (production) mail bindings.
const refundPI=x=>typeof x==='string'&&/^pi_[A-Za-z0-9]{8,160}$/.test(x);
const refundID=x=>typeof x==='string'&&/^re_[A-Za-z0-9]{8,160}$/.test(x);
const refundEnabled=e=>linenSingleEnabled(e,PRODUCTION_ORIGIN);
const sendRequest=(url,init)=>globalThis.fetch(url,init);

async function refundQueueStep(e,fetcher){
 const {results}=await e.DB.prepare(`SELECT order_id,phase FROM linen_single_late_refunds
  WHERE phase IN ('queued','pending') AND next_run<=unixepoch()
  ORDER BY next_run,order_id LIMIT 8`).all();
 for(const job of results){
  try {
   const claimed=await e.DB.prepare(`UPDATE linen_single_late_refunds SET next_run=unixepoch()+300
     WHERE order_id=? AND phase=? AND next_run<=unixepoch() RETURNING *`).bind(job.order_id,job.phase).first();
   if(!claimed)continue;
   await issueOrCheckRefund(e,claimed,fetcher);
  }catch{console.error('linen_single_qa_refund_retry');}
 }
}

async function issueOrCheckRefund(e,job,fetcher){
 const id=job.order_id;
 const order=await e.DB.prepare(`SELECT id,user_id,amount,paid_at,payment_intent,stripe_session_id FROM linen_single_orders
  WHERE id=? AND state='attention' AND booking_id IS NULL AND paid_at IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM linen_cancel_refund_jobs j WHERE j.order_id=linen_single_orders.id)`).bind(id).first();
 const fail=e.DB.prepare(`UPDATE linen_single_late_refunds SET phase='failed' WHERE order_id=? AND phase IN ('queued','pending')`).bind(id);
 const checkSession=x=>typeof x==='string'&&/^cs_live_[A-Za-z0-9]{8,160}$/.test(x);
 if(!order||order.payment_intent!==job.payment_intent||!refundPI(job.payment_intent)||!checkSession(order.stripe_session_id)||
   !Number.isSafeInteger(order.amount)||order.amount<50||order.amount>1000000||(job.refund_id&&!refundID(job.refund_id))){await fail.run();return;}
 const headers={Authorization:'Bearer '+e.LINEN_SINGLE_STRIPE_KEY};
 async function call(path,form=null){
  const res=await fetcher('https://api.stripe.com/v1/'+path,{method:form?'POST':'GET',headers:form?{
   ...headers,'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':'linen-qa-single-late-refund/'+id
  }:headers,...(form?{body:form}:{}),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!res.ok){if(res.status>=400&&res.status<500&&![408,409,425,429].includes(res.status))await fail.run();return null;}
  return res.json();
 }
 const sess=await call('checkout/sessions/'+order.stripe_session_id);
 if(!sess)return;
 if(sess.object!=='checkout.session'||sess.id!==order.stripe_session_id||sess.livemode!==true||sess.mode!=='payment'||
  sess.payment_status!=='paid'||sess.currency!=='jpy'||sess.amount_total!==order.amount||sess.payment_intent!==order.payment_intent||
  sess.client_reference_id!==id||sess.metadata?.linen_single_order!==id){await fail.run();return;}
 const valid=x=>x?.object==='refund'&&(x.livemode===undefined||x.livemode===true)&&refundID(x.id)&&x.amount===order.amount&&
  x.currency==='jpy'&&x.payment_intent===job.payment_intent&&x.metadata?.linen_single_order===id;
 const list=await call('refunds?'+new URLSearchParams({payment_intent:job.payment_intent,limit:'100'}));
 if(!list)return;
 if(list.object!=='list'||!Array.isArray(list.data)||list.has_more!==false||list.data.length>1||list.data.some(x=>!valid(x))){await fail.run();return;}
 let x=list.data[0];
 if(job.refund_id&&x?.id!==job.refund_id){await fail.run();return;}
 if(!x){
  if(job.first_attempt!==null && now()-job.first_attempt>=23*3600){await fail.run();return;}
  await e.DB.prepare(`UPDATE linen_single_late_refunds SET first_attempt=COALESCE(first_attempt,unixepoch()) WHERE order_id=? AND phase IN ('queued','pending')`).bind(id).run();
  x=await call('refunds',new URLSearchParams({payment_intent:job.payment_intent,amount:String(order.amount),'metadata[linen_single_order]':id}));
  if(!x)return;
 }
 if(!valid(x)){await fail.run();return;}
 if(['failed','canceled'].includes(x.status)){await fail.run();return;}
 if(['pending','requires_action'].includes(x.status)){
  await e.DB.prepare(`UPDATE linen_single_late_refunds SET phase='pending',refund_id=? WHERE order_id=? AND phase IN ('queued','pending')`).bind(x.id,id).run();
  return;
 }
 if(x.status!=='succeeded'){await fail.run();return;}
 // In-app notice and Stripe-confirmed refund commit together. No app refund email is sent.
 await e.DB.batch([
  e.DB.prepare(`UPDATE linen_single_orders SET state='refunded' WHERE id=? AND state='attention' AND booking_id IS NULL`).bind(id),
  e.DB.prepare(`UPDATE linen_single_late_refunds SET phase='done',refund_id=?,next_run=0
   WHERE order_id=? AND phase IN ('queued','pending')
   AND EXISTS(SELECT 1 FROM linen_single_orders WHERE id=? AND state='refunded')`).bind(x.id,id,id)
 ]);
}

// Stripe handles refund receipts via account settings. Older mail-phase records are preserved; no application email or resend is dispatched.
async function processLateRefunds(e,fetcher=sendRequest){
 if(refundEnabled(e))await refundQueueStep(e,fetcher);
}

async function cancelProofKey(e,usage){
 // Bind return links to this QA deployment, the cancellation purpose, order and member.
 return crypto.subtle.importKey('raw',enc.encode('linen-live-cancel-return:v1:'+e.LINEN_SINGLE_LIVE_CANCEL_SECRET),
  {name:'HMAC',hash:'SHA-256'},false,[usage]);
}
const cancelProofData=(id,userId)=>enc.encode(id+':'+userId);
async function makeCancelProof(e,id,userId){
 const sig=await crypto.subtle.sign('HMAC',await cancelProofKey(e,'sign'),cancelProofData(id,userId));
 return Array.from(new Uint8Array(sig),byte=>byte.toString(16).padStart(2,'0')).join('');
}
async function checkCancelProof(e,id,userId,proof){
 if(typeof proof!=='string'||!/^[0-9a-f]{64}$/.test(proof))return false;
 const bytes=Uint8Array.from(proof.match(/../g),pair=>Number.parseInt(pair,16));
 return crypto.subtle.verify('HMAC',await cancelProofKey(e,'verify'),bytes,cancelProofData(id,userId));
}

async function cancelCheckout(request,url,e,user,fetcher){
 if(url.search||request.headers.get('Origin')!==url.origin||
  !/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))
  return bad('不正なリクエストです',403);
 const reader=request.body?.getReader();
 if(!reader)return bad('予約情報が正しくありません');
 let size=0,raw='';
 const decoder=new TextDecoder();
 for(;;){
  const {value,done}=await reader.read();
  if(done)break;
  size+=value.length;
  if(size>1024){await reader.cancel();return bad('予約情報が正しくありません',413)}
  raw+=decoder.decode(value,{stream:true});
 }
 let body;
 try{body=JSON.parse(raw+decoder.decode())}catch{return bad('予約情報が正しくありません')}
 const id=body?.order_id;
 if(!isOrder(id)||!await checkCancelProof(e,id,user.id,body?.cancel_token))return bad('Not found',404);
 const getOrder=()=>e.DB.prepare(`SELECT state,booking_id,stripe_session_id,amount FROM linen_single_orders
  WHERE id=? AND user_id=?`).bind(id,user.id).first();
 const order=await getOrder();
 if(!order)return bad('Not found',404);
 if(order.state!=='checkout'||order.booking_id)
  return j({status:order.state,booking_id:order.booking_id});
 const sid=order.stripe_session_id;
 if(!isSession(sid))return bad('決済の終了を確認できませんでした',503);
 const base='https://api.stripe.com/v1/checkout/sessions/'+sid;
 const stripeHeaders={Authorization:'Bearer '+e.LINEN_SINGLE_STRIPE_KEY};
 const lookup=async(method,target,headers)=>{
  try{
   const r=await fetcher(target,{method,headers,redirect:'error',signal:AbortSignal.timeout(5000)});
   return r.ok?await r.json():null;
  }catch{return null;}
 };
 const match=s=>s?.id===sid&&s.object==='checkout.session'&&s.livemode===true&&s.mode==='payment'&&
  s.currency==='jpy'&&s.amount_total===order.amount&&s.client_reference_id===id&&s.metadata?.linen_single_order===id;
 const unpaidExpired=s=>match(s)&&s.status==='expired'&&s.payment_status==='unpaid';
 let s=await lookup('POST',base+'/expire',{...stripeHeaders,'Idempotency-Key':'linen-qa-cancel-checkout/'+id});
 // Stripe rejects expiry of completed or already-expired sessions. Recheck, never guess on a race or timeout.
 if(!unpaidExpired(s))s=await lookup('GET',base,stripeHeaders);
 if(match(s)&&(s.status==='complete'||s.payment_status==='paid'))
  return j({status:'payment_pending'}); // The signed Stripe completion webhook still owns fulfilment.
 if(!unpaidExpired(s))return bad('決済の終了を確認できませんでした',503);
 const change=await e.DB.prepare(`UPDATE linen_single_orders SET state='expired'
  WHERE id=? AND user_id=? AND stripe_session_id=? AND state='checkout' AND booking_id IS NULL AND paid_at IS NULL`)
  .bind(id,user.id,sid).run();
 if(change.meta.changes===1)return j({status:'expired',booking_id:null});
 const latest=await getOrder();
 return latest?j({status:latest.state,booking_id:latest.booking_id}):bad('Not found',404);
}

async function webhook(request,e){
 const raw=await request.text();if(raw.length>131072)return bad('payload_too_large',413);
 if(!await validSignature(raw,request.headers.get('Stripe-Signature'),e.LINEN_SINGLE_STRIPE_WEBHOOK))return bad('invalid_signature');
 let event;try{event=JSON.parse(raw)}catch{return bad('invalid_payload')}
 if(event?.livemode!==true)return bad('invalid_live_mode');
 if(event.account!=null)return j({received:true});
 if(!['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.expired'].includes(event?.type))return j({received:true});
 const s=event.data?.object,id=s?.metadata?.linen_single_order;
 if(s?.livemode!==true)return bad('invalid_live_mode');
 if(s.object!=='checkout.session'||s.mode!=='payment'||!isSession(s.id)||!isOrder(id)||s.client_reference_id!==id||s.currency!=='jpy'||!Number.isSafeInteger(s.amount_total))return j({received:true});
 // Signed notification is not a proof that this is our order.
 const owned=await e.DB.prepare('SELECT id,amount,stripe_session_id FROM linen_single_orders WHERE id=?').bind(id).first();
 if(!owned||owned.amount!==s.amount_total||owned.stripe_session_id!==s.id)return j({received:true});
 if(event.type==='checkout.session.expired'){
  if(s.status==='expired')await e.DB.prepare(`UPDATE linen_single_orders SET state='expired' WHERE id=? AND amount=? AND stripe_session_id=? AND state='checkout'`).bind(id,s.amount_total,s.id).run();
 }else if(s.status==='complete'&&s.payment_status==='paid'){
  if(refundEnabled(e)){
   // For a paid Checkout event, use Stripe's signed event time, never delivery time.
   // An async method uses its later paid event, not the earlier unpaid Checkout event.
   const paidAt=event.created, pi=typeof s.payment_intent==='string'?s.payment_intent:s.payment_intent?.id;
   if(!Number.isSafeInteger(paidAt)||paidAt<=0||paidAt>now()+300||!refundPI(pi))return bad('invalid_paid_event');
   await e.DB.prepare(`UPDATE linen_single_orders SET state='confirming',paid_at=COALESCE(paid_at,?),payment_intent=?
    WHERE id=? AND amount=? AND stripe_session_id=? AND booking_id IS NULL
    AND state IN ('checkout','expired','attention')
    AND (payment_intent IS NULL OR payment_intent=?)
    AND NOT EXISTS(SELECT 1 FROM linen_single_late_refunds WHERE order_id=?)`).bind(paidAt,pi,id,s.amount_total,s.id,pi,id).run();
  }else{
   await e.DB.prepare(`UPDATE linen_single_orders SET state='confirming' WHERE id=? AND amount=? AND stripe_session_id=? AND state IN ('checkout','expired')`).bind(id,s.amount_total,s.id).run();
  }
 }
 return j({received:true});
}
async function handleLinenSingle(request,e,user,fetcher=(input,init)=>globalThis.fetch(input,init)){
 const url=new URL(request.url),p=url.pathname;
 if(!linenSingleRoute(p)||!linenSingleEnabled(e,url.origin))return bad('Not found',404);
 if(request.method!==(p===statusPath?'GET':'POST'))return bad('Method not allowed',405);
 try{
  if(p===webhookPath)return await webhook(request,e);
  if(!user)return bad('ログインしてください',401);
  if(user.role!=='customer'||!Number.isSafeInteger(user.id)||user.id<1)return bad('このアカウントでは予約できません',403);
  if(p===checkoutPath){
   if(e.LINEN_LIVE_ACCEPTANCE_ENABLED!=='true')return bad('購入受付は準備中です。',503);
   return await start(request,url,e,user,checkedStripeFetcher(e,'LINEN_SINGLE_STRIPE_KEY',fetcher).checked);
  }
  if(p===cancelPath)return await cancelCheckout(request,url,e,user,checkedStripeFetcher(e,'LINEN_SINGLE_STRIPE_KEY',fetcher).checked);
  const id=url.searchParams.get('order');if(!isOrder(id))return bad('Not found',404);
  const row=await e.DB.prepare('SELECT state,hold_until,booking_id FROM linen_single_orders WHERE id=? AND user_id=?').bind(id,user.id).first();
  if(!row)return bad('Not found',404);
  const status=(row.state==='creating'||row.state==='checkout')&&row.hold_until<=now()?'expired':row.state;
  return j({status,booking_id:row.booking_id});
 }catch{return bad('予約状況を確認できませんでした',503)}
}

return {linenSingleRoute,linenSingleEnabled,validSignature,handleLinenSingle,processLateRefunds,linenSingleWebhookPath:webhookPath};
})();
const QA_B=(()=>{
const {grantMonthlyCredits}=QA_M;
// Non-public Linen subscription sandbox. Do not add live credentials or deploy as production.

const ROOT='/api/linen-subscription/', API='https://api.stripe.com/v1/';
const API_VERSION='2026-11-18.endive';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const key=liveKey;
const shapes={price:/^price_[A-Za-z0-9]+$/, checkout:/^cs_live_[A-Za-z0-9]+$/, sub:/^sub_[A-Za-z0-9]+$/, customer:/^cus_[A-Za-z0-9]+$/,invoice:/^in_[A-Za-z0-9]+$/, event:/^evt_[A-Za-z0-9]+$/};
const out=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const enc=new TextEncoder();
const id=(v,kind)=>typeof v==='string'&&shapes[kind].test(v);
const tagKey=p=>p?.kind==='unlimited'?'linen_unlimited_claim':'linen_monthly_claim';
 const tagged=(o,c,p)=>o?.metadata?.[tagKey(p)]===c;
 const checkoutTable=p=>p?.kind==='unlimited'?'linen_unlimited_checkout':'linen_monthly_checkout';
const same=(o,c)=>o?.price_id===c.priceId&&o?.amount===c.amount&&(c.kind==='unlimited'||o.credits===c.credits);
const newMonthlyId='monthly-4-3300', unlimitedId='unlimited-16280';
const epoch=(v)=>Number.isSafeInteger(v)&&v>0&&v<4102444800;
const reject=(status)=>Object.assign(Error('monthly request rejected'),{status});

function config(env) {
  if(!liveReady(env)||!key(env.LINEN_MONTHLY_STRIPE_KEY||'')||!/^whsec_[A-Za-z0-9]+$/.test(env.LINEN_MONTHLY_STRIPE_WEBHOOK_SECRET||''))
    throw reject(503);
  const origin=new URL(env.LINEN_STRIPE_LIVE_ORIGIN);
  // Explicit, dedicated private sandbox hostname only. Never use the current request host as redirect config.
  if(origin.protocol!=='https:'||origin.origin!==PRODUCTION_ORIGIN||origin.href!==origin.origin+'/')
    throw reject(503);
  const plans=new Map();
  for(const p of JSON.parse(env.LINEN_MONTHLY_LIVE_LEGACY_PLANS||'[]')){
    if(!p||!/^[-a-z0-9]{1,32}$/.test(p.id||'')||!id(p.priceId,'price')||!Number.isSafeInteger(p.amount)||p.amount<50||
       p.amount>1000000||!Number.isSafeInteger(p.credits)||p.credits<1||p.credits>100||
       p.id===newMonthlyId||p.id===unlimitedId||plans.has(p.id)||[...plans.values()].some(x=>x.priceId===p.priceId))throw reject(503);
    plans.set(p.id,Object.freeze({id:p.id,priceId:p.priceId,amount:p.amount,credits:p.credits}));
  }
  const requestedPrice=env.LINEN_MONTHLY_LIVE_PRICE_3300;
  const cutover=requestedPrice!=null&&requestedPrice!=='';
  const sale=(!cutover)?[...plans.values()]:[];
  if(cutover&&id(requestedPrice,'price')&&![...plans.values()].some(p=>p.priceId===requestedPrice)){
    const p=Object.freeze({id:newMonthlyId,priceId:requestedPrice,amount:3300,credits:4});
    plans.set(p.id,p);sale.push(p);
  }
  const unlimitedPrice=env.LINEN_MONTHLY_LIVE_PRICE_16280;
   if(id(unlimitedPrice,'price')&&![...plans.values()].some(p=>p.priceId===unlimitedPrice)){
     const p=Object.freeze({id:unlimitedId,priceId:unlimitedPrice,amount:16280,kind:'unlimited'});
     plans.set(p.id,p);
     sale.push(p);
   }
   return {origin:origin.origin,plans,sale,key:env.LINEN_MONTHLY_STRIPE_KEY,secret:env.LINEN_MONTHLY_STRIPE_WEBHOOK_SECRET,cardIntegrationId:env.LINEN_MONTHLY_LIVE_CARD_INTEGRATION_ID};
}
async function readBounded(req,max) {
  if(!req.body)throw reject(400);
  const reader=req.body.getReader();
  const parts=[];let size=0;
  while(true){
    const {done,value}=await reader.read();if(done)break;
    size+=value.byteLength;
    if(size>max){await reader.cancel();throw reject(413);}
    parts.push(value);
  }
  const bytes=new Uint8Array(size);let i=0;
  for(const p of parts){bytes.set(p,i);i+=p.byteLength;}
  return bytes;
}
async function validSignature(value,body,secret,now) {
  if(typeof value!=='string'||value.length>4096)return false;
  const parts=value.split(',').map(x=>x.trim());
  const stamps=parts.filter(x=>x.startsWith('t='));
  const signs=parts.filter(x=>/^v1=[a-f0-9]{64}$/.test(x));
  if(stamps.length!==1||!/^t=[0-9]{1,12}$/.test(stamps[0])||!signs.length||
     Math.abs(Math.floor(now/1000)-Number(stamps[0].slice(2)))>300)return false;
  const prefix=enc.encode(stamps[0].slice(2)+'.'), signed=new Uint8Array(prefix.length+body.length);
  signed.set(prefix);signed.set(body,prefix.length);
  const cryptoKey=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  return (await Promise.all(signs.map(s=>crypto.subtle.verify('HMAC',cryptoKey,Uint8Array.from(s.slice(3).match(/../g),h=>parseInt(h,16)),signed)))).some(Boolean);
}
async function http(cfg,path,fetcher,form,key) {
  const headers={'Authorization':'Bearer '+cfg.key,'Stripe-Version':API_VERSION};
  if(form){headers['Content-Type']='application/x-www-form-urlencoded';headers['Idempotency-Key']=key;}
  const response=await fetcher(API+path,{headers,method:form?'POST':'GET',body:form,redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw reject(503);
  const data=await response.json();
  if(data?.livemode!==true&&!(path.startsWith('invoices?')&&data?.object==='list'&&Array.isArray(data.data)&&data.data.every(x=>x.livemode===true)))throw reject(503);
  return data;
}
function checkoutURL(raw){
  try{const u=new URL(raw);return u.origin==='https://checkout.stripe.com'&&!u.username&&!u.password&&/^\/(?:c|g)\/pay\/cs_live_[A-Za-z0-9]+$/.test(u.pathname)?u:null;}
  catch{return null;}
}
// Historical rows remain immutable; only one current checkout/contract may be selected.
async function currentRecurring(db,cfg,memberId){
  let found=null;
  for(const [table,unlimited] of [['linen_monthly_checkout',false],['linen_unlimited_checkout',true]]){
    const row=await db.prepare('SELECT * FROM '+table+' WHERE member_id=? AND retired_at IS NULL').bind(memberId).first();
    if(!row)continue;
    const plan=cfg.plans.get(row.plan_id);
    if(found||!plan||!same(row,plan)||(plan.kind==='unlimited')!==unlimited)throw reject(409);
    found={...row,table,contractPlan:plan,plan:unlimited?plan:null};
  }
  return found;
}
function subscriptionMatchesEnrollment(sub,row){
  const item=sub.items?.data?.[0],price=item?.price,p=row.contractPlan;
  return sub.object==='subscription'&&sub.id===row.subscription_id&&sub.customer===row.customer_id&&
    tagged(sub,row.claim_id,p)&&!sub.metadata?.[p.kind==='unlimited'?'linen_monthly_claim':'linen_unlimited_claim']&&
    sub.items?.has_more===false&&sub.items.data.length===1&&item.quantity===1&&
    price?.livemode===true&&price.id===p.priceId&&price.type==='recurring'&&price.currency==='jpy'&&
    price.unit_amount===p.amount&&price.recurring?.interval==='month'&&price.recurring?.interval_count===1;
}
function purchaseSessionMatches(session,row){
  const p=row.contractPlan;
  return session.object==='checkout.session'&&session.id===row.checkout_id&&id(session.id,'checkout')&&
    session.mode==='subscription'&&session.client_reference_id===row.claim_id&&tagged(session,row.claim_id,p)&&
    !session.metadata?.[p.kind==='unlimited'?'linen_monthly_claim':'linen_unlimited_claim']&&
    session.currency==='jpy'&&session.amount_total===p.amount;
}
async function noUnexpiredRights(db,memberId,ts){
  return !await db.prepare('SELECT 1 FROM linen_monthly_grants WHERE member_id=? AND period_end>? UNION ALL SELECT 1 FROM linen_unlimited_grants WHERE member_id=? AND period_end>? LIMIT 1').bind(memberId,ts,memberId,ts).first();
}
// Only terminal Stripe state and reconciled invoice evidence can retire a row. No cancellation/expiry is performed here.
async function retirementDecision(db,cfg,row,fetcher,now,knownSub=null){
  const ts=Math.floor(now/1000);
  if(!uuid.test(row.claim_id)||!await noUnexpiredRights(db,row.member_id,ts))return null;
  if(!row.checkout_id)return !row.subscription_id&&ts-row.created_at>=48*3600?'checkout_expired':null;
  if(!id(row.checkout_id,'checkout'))return null;
  if(!row.subscription_id){
    const session=await http(cfg,'checkout/sessions/'+row.checkout_id,fetcher);
    if(!purchaseSessionMatches(session,row))throw reject(409);
    return session.status==='expired'&&session.payment_status==='unpaid'&&!session.subscription?'checkout_expired':null;
  }
  const sub=knownSub||await http(cfg,'subscriptions/'+row.subscription_id,fetcher);
  if(!subscriptionMatchesEnrollment(sub,row))throw reject(409);
  if(!['canceled','incomplete_expired'].includes(sub.status)||!epoch(sub.ended_at)||sub.ended_at>ts)return null;
  // A stale/missing payment notification must not lose an old paid rights period.
  if(!id(sub.latest_invoice,'invoice'))return null;
  const invoice=await http(cfg,'invoices/'+sub.latest_invoice,fetcher);
  const parent=invoice.parent?.subscription_details;
  if(invoice.object!=='invoice'||invoice.id!==sub.latest_invoice||invoice.customer!==row.customer_id||
      parent?.subscription!==row.subscription_id||!tagged(parent,row.claim_id,row.contractPlan))throw reject(409);
  if(invoice.status==='paid'){
    const line=invoice.lines?.data?.[0];
    if(invoice.lines?.has_more!==false||invoice.lines.data.length!==1||!epoch(line?.period?.start)||
       !epoch(line?.period?.end)||line.period.end>ts||invoice.amount_remaining!==0)return null;
    const q=row.contractPlan.kind==='unlimited'
      ?`SELECT 1 FROM linen_unlimited_stripe_periods p JOIN linen_unlimited_grants g ON g.grant_ref='stripe:'||p.invoice_id AND g.member_id=p.member_id AND g.period_start=p.period_start AND g.period_end=p.period_end WHERE p.member_id=? AND p.subscription_id=? AND p.invoice_id=? AND p.period_start=? AND p.period_end=?`
      :'SELECT 1 FROM linen_monthly_grants WHERE member_id=? AND subscription_id=? AND invoice_id=? AND period_start=? AND period_end=?';
    if(!await db.prepare(q).bind(row.member_id,row.subscription_id,invoice.id,line.period.start,line.period.end).first())return null;
  }else if(!['void','uncollectible'].includes(invoice.status)||invoice.amount_paid!==0)return null;
  // An open/draft bill may still be collectible after cancellation. Do not start another until reconciled.
  for(const status of ['open','draft']){
    const list=await http(cfg,'invoices?'+new URLSearchParams({subscription:row.subscription_id,status,limit:'1'}),fetcher);
    if(list.object!=='list'||list.has_more!==false||!Array.isArray(list.data)||list.data.length)return null;
  }
  return 'subscription_ended';
}
async function retireForEnrollment(db,cfg,row,fetcher,now){
  const reason=await retirementDecision(db,cfg,row,fetcher,now);
  if(!reason)return false;
  try{
    const saved=await db.prepare('UPDATE '+row.table+' SET retired_at=unixepoch(),retirement_reason=? WHERE member_id=? AND claim_id=? AND retired_at IS NULL AND checkout_id IS ? AND subscription_id IS ? AND customer_id IS ? RETURNING claim_id')
      .bind(reason,row.member_id,row.claim_id,row.checkout_id,row.subscription_id,row.customer_id).first();
    if(!saved)throw reject(409);
  }catch(e){if(String(e?.message).includes('linen_checkout_history_or_rights'))throw reject(409);throw e;}
  return true;
}
async function begin(req,env,cfg,memberId,fetcher,now) {
  const body=JSON.parse(new TextDecoder().decode(await readBounded(req,1024)));
  if(!body||Object.keys(body).some(k=>!['planId','purchase_consent'].includes(k))||typeof body.planId!=='string')throw reject(400);
  const docs=await purchaseDocs(env,body);
  if(!docs)return out({error:PURCHASE_ASSENT_ERROR},409);
  const p=cfg.plans.get(body.planId);
  if(!p)throw reject(400);
  const db=env.DB;
  const canStart=cfg.sale.includes(p), table=checkoutTable(p), isUnlimited=p.kind==='unlimited';
  let current=await currentRecurring(db,cfg,memberId);
  if(current&&canStart&&await retireForEnrollment(db,cfg,current,fetcher,now))current=null;
  if(current&&(current.plan_id!==p.id||current.subscription_id))throw reject(409);
  if(!current&&!canStart)throw reject(409);
  if(!current&&!await noUnexpiredRights(db,memberId,Math.floor(now/1000)))throw reject(409);
  const stripePrice=await http(cfg,'prices/'+p.priceId,fetcher);
  if(stripePrice.object!=='price'||stripePrice.id!==p.priceId||stripePrice.active!==true||
     stripePrice.type!=='recurring'||stripePrice.currency!=='jpy'||stripePrice.unit_amount!==p.amount||
     stripePrice.recurring?.interval!=='month'||stripePrice.recurring?.interval_count!==1||
     (stripePrice.recurring?.usage_type!=null&&stripePrice.recurring.usage_type!=='licensed')||
     ((p.id===newMonthlyId||isUnlimited)&&stripePrice.tax_behavior!=='inclusive'))throw reject(503);
  const action=isUnlimited?'unlimited':'monthly4';
  if(canStart){
     const old=await db.prepare('SELECT * FROM '+table+' WHERE member_id=? AND retired_at IS NULL').bind(memberId).first();
     if(!old){
       const claim=crypto.randomUUID();
       const statement=isUnlimited
         ?db.prepare('INSERT INTO linen_unlimited_checkout (member_id,claim_id,plan_id,price_id,amount,created_at) VALUES (?,?,?,?,?,?)')
           .bind(memberId,claim,p.id,p.priceId,p.amount,Math.floor(now/1000))
         :db.prepare('INSERT INTO linen_monthly_checkout (member_id,claim_id,plan_id,price_id,amount,credits,created_at) VALUES (?,?,?,?,?,?,?)')
           .bind(memberId,claim,p.id,p.priceId,p.amount,p.credits,Math.floor(now/1000));
       try{await db.batch([...purchaseGeneric(env,memberId,docs),statement,purchaseReceipt(env,memberId,action,claim,docs)]);}
       catch(e){
         // An identical concurrent submission may have won. Never attach new evidence to an older claim.
         const winner=await db.prepare('SELECT claim_id FROM '+table+' WHERE member_id=? AND retired_at IS NULL').bind(memberId).first();
         if(!winner||!await purchaseReceiptMatches(env,memberId,action,winner.claim_id,docs)){
           if(/purchase_assent_not_ready/.test(String(e?.message)))return out({error:PURCHASE_ASSENT_ERROR},409);
           if(/linen_plan_conflict|gross75_/.test(String(e?.message)))throw reject(409);
           throw e;
         }
       }
     }
  }
   const row=await db.prepare('SELECT * FROM '+table+' WHERE member_id=? AND retired_at IS NULL').bind(memberId).first();
  if(!row||(row.checkout_id&&!id(row.checkout_id,'checkout'))||row.plan_id!==p.id||!same(row,p)||row.subscription_id)throw reject(409);
  if(!await purchaseReceiptMatches(env,memberId,action,row.claim_id,docs))return out({error:'既存の申込みの確認が必要です。新しく購入せず、運営へお問い合わせください。'},409);
  // Retry only inside the idempotency window. Unknown/ambiguous Checkout cannot be retired.
  if(!row.checkout_id&&Math.floor(now/1000)-row.created_at>=23*3600)throw reject(409);
  const form=new URLSearchParams({
    mode:'subscription','line_items[0][price]':p.priceId,'line_items[0][quantity]':'1',
    client_reference_id:row.claim_id,
    ['metadata['+tagKey(p)+']']:row.claim_id,['subscription_data[metadata]['+tagKey(p)+']']:row.claim_id,
    success_url:cfg.origin+'/my-bookings.html',cancel_url:cfg.origin+'/lessons.html',
  });
  if(isUnlimited)form.set('integration_identifier',env.LINEN_MONTHLY_LIVE_UNLIMITED_INTEGRATION_ID);
  const session=row.checkout_id
    ? await http(cfg,'checkout/sessions/'+row.checkout_id,fetcher)
    : await http(cfg,'checkout/sessions',fetcher,form,(isUnlimited?'linen-unlimited-':'linen-monthly-')+row.claim_id);
  if(session.object!=='checkout.session'||!id(session.id,'checkout')||!tagged(session,row.claim_id,p)||
     session.client_reference_id!==row.claim_id||session.mode!=='subscription'||session.status!=='open'||
     ((p.id===newMonthlyId||isUnlimited)&&(session.amount_total!==p.amount||session.currency!=='jpy'))||
     (row.checkout_id&&row.checkout_id!==session.id))throw reject(409);
  const url=checkoutURL(session.url);
  if(!url||!url.pathname.endsWith('/'+session.id))throw reject(503);
  const committed=await db.prepare('UPDATE '+table+' SET checkout_id=? WHERE member_id=? AND claim_id=? AND retired_at IS NULL AND subscription_id IS NULL AND (checkout_id IS NULL OR checkout_id=?) RETURNING member_id')
    .bind(session.id,memberId,row.claim_id,session.id).first();
  if(!committed)throw reject(409);
  return out({url:url.href});
}
async function paid(req,env,cfg,fetcher,now,grant) {
  const body=await readBounded(req,256*1024);
  if(!await validSignature(req.headers.get('stripe-signature'),body,cfg.secret,now))throw reject(400);
  const event=JSON.parse(new TextDecoder().decode(body));
  if(event?.livemode!==true||event.object!=='event'||!id(event.id,'event'))throw reject(400);
  if(event.account!=null)return out({ok:true,ignored:true});
  if(event.type==='checkout.session.completed')return cardCompleted(env.DB,cfg,event.data?.object,fetcher,now);
  if(event.type!=='invoice.paid')return out({ok:true,ignored:true});
  if(String(event.api_version||'').split('.')[1]!==API_VERSION.split('.')[1])throw reject(409);
  const notice=event.data?.object;
  if(notice?.object!=='invoice'||notice.livemode!==true||!id(notice.id,'invoice'))throw reject(400);
  // Signed notification is only a routing hint. Never trust its amount or ownership for a grant.
  const hint=notice.parent?.subscription_details || notice.subscription_details;
  const hintMetadata=hint?.metadata || {};
  const hintMonthly=hintMetadata.linen_monthly_claim, hintUnlimited=hintMetadata.linen_unlimited_claim;
  const hintSub=typeof hint?.subscription==='string'?hint.subscription:notice.subscription;
  if(hintMonthly&&hintUnlimited)return out({ok:true,ignored:true});
  const hintedClaim=hintMonthly||hintUnlimited;
  let hintedRow;
  if(uuid.test(hintedClaim||'')){
    const table=hintUnlimited?'linen_unlimited_checkout':'linen_monthly_checkout';
    hintedRow=await env.DB.prepare('SELECT * FROM '+table+' WHERE claim_id=?').bind(hintedClaim).first();
    if(!hintedRow||hintedRow.retired_at!=null)return out({ok:true,ignored:true});
    const plan=cfg.plans.get(hintedRow.plan_id);
    if(!plan||!same(hintedRow,plan)||(plan.kind==='unlimited')!==Boolean(hintUnlimited))throw reject(409);
  }else if(id(hintSub,'sub')){
    // Older event payloads may omit parent metadata; a persisted Linen subscription is sufficient
    // to decide whether to retrieve its invoice, but not to grant rights.
    for(const table of ['linen_monthly_checkout','linen_unlimited_checkout']){
      const row=await env.DB.prepare('SELECT * FROM '+table+' WHERE subscription_id=?').bind(hintSub).first();
      if(row){
        if(row.retired_at!=null)return out({ok:true,ignored:true});
        if(hintedRow)throw reject(409);
        const plan=cfg.plans.get(row.plan_id);
        if(!plan||!same(row,plan))throw reject(409);
        hintedRow=row;
      }
    }
    if(!hintedRow)return out({ok:true,ignored:true});
  }else return out({ok:true,ignored:true});
  if(!id(hintSub,'sub')||!id(notice.customer,'customer')||
      (hintedRow.subscription_id&&hintedRow.subscription_id!==hintSub)||
      (hintedRow.customer_id&&hintedRow.customer_id!==notice.customer))throw reject(409);
  const invoice=await http(cfg,'invoices/'+notice.id,fetcher);
  if(invoice.object!=='invoice'||invoice.id!==notice.id)throw reject(503);
  const parent=invoice.parent?.subscription_details;
  const monthlyClaim=parent?.metadata?.linen_monthly_claim, unlimitedClaim=parent?.metadata?.linen_unlimited_claim;
   if(monthlyClaim&&unlimitedClaim)throw reject(409);
   const isUnlimited=Boolean(unlimitedClaim), table=isUnlimited?'linen_unlimited_checkout':'linen_monthly_checkout';
   const claim=unlimitedClaim||monthlyClaim, subId=parent?.subscription, customerId=invoice.customer;
  if(!uuid.test(claim||''))return out({ok:true,ignored:true});
  if(invoice.parent?.type!=='subscription_details'||!id(subId,'sub')||!id(customerId,'customer'))throw reject(400);
  const db=env.DB;
  const row=await db.prepare('SELECT * FROM '+table+' WHERE claim_id=?').bind(claim).first();
  if(!row||row.retired_at!=null)return out({ok:true,ignored:true});
  if(row.claim_id!==hintedRow.claim_id||row.member_id!==hintedRow.member_id||subId!==hintSub||customerId!==notice.customer)throw reject(409);
  if(!row.checkout_id)throw reject(503); // Stripe may deliver sooner than Checkout creation commits.
  if(!id(row.checkout_id,'checkout')||
     (row.subscription_id&&row.subscription_id!==subId)||(row.customer_id&&row.customer_id!==customerId))throw reject(409);
  const plan=cfg.plans.get(row.plan_id), lines=invoice.lines;
  const l=lines?.data?.[0], details=l?.parent?.subscription_item_details;
  if(!plan||(plan.kind==='unlimited')!==isUnlimited||!same(row,plan)||invoice.status!=='paid'||invoice.collection_method!=='charge_automatically'||
     !['subscription_create','subscription_cycle'].includes(invoice.billing_reason)||
     invoice.amount_paid!==plan.amount||invoice.currency!=='jpy'||invoice.amount_remaining!==0||
     lines?.has_more!==false||lines?.data?.length!==1||l.livemode!==true||
     l.parent?.type!=='subscription_item_details'||details?.subscription!==subId||details?.proration!==false||
     l.pricing?.type!=='price_details'||l.pricing?.price_details?.price!==plan.priceId||
     l.amount!==plan.amount||l.quantity!==1||l.currency!=='jpy'||!epoch(l.period?.start)||!epoch(l.period?.end)||
     l.period.end<=l.period.start||l.period.end-l.period.start>32*86400||l.period.end-l.period.start<27*86400)throw reject(409);
  if(!row.subscription_id&&invoice.billing_reason!=='subscription_create')throw reject(503);
  const [session,sub]=await Promise.all([
    http(cfg,'checkout/sessions/'+row.checkout_id,fetcher),
    http(cfg,'subscriptions/'+subId,fetcher)
  ]);
  const item=sub.items?.data?.[0], price=item?.price;
  if(!tagged(session,claim,plan)||session.object!=='checkout.session'||session.id!==row.checkout_id||session.client_reference_id!==claim||
     session.mode!=='subscription'||session.status!=='complete'||session.payment_status!=='paid'||
     session.subscription!==subId||session.customer!==customerId||
     sub.object!=='subscription'||sub.id!==subId||sub.customer!==customerId||!tagged(sub,claim,plan)||
     sub.items?.has_more!==false||sub.items?.data?.length!==1||item.id!==details.subscription_item||item.quantity!==1||
     price?.livemode!==true||price.id!==plan.priceId||price.type!=='recurring'||price.currency!=='jpy'||
     price.unit_amount!==plan.amount||price.recurring?.interval!=='month'||price.recurring?.interval_count!==1||
      (isUnlimited&&(price.tax_behavior!=='inclusive'||session.amount_total!==16280||session.currency!=='jpy')))throw reject(409);
  const bound=await db.prepare('UPDATE '+table+' SET subscription_id=?,customer_id=? WHERE member_id=? AND claim_id=? AND retired_at IS NULL AND checkout_id=? AND ((subscription_id IS NULL AND customer_id IS NULL) OR (subscription_id=? AND customer_id=?)) RETURNING member_id')
    .bind(subId,customerId,row.member_id,claim,row.checkout_id,subId,customerId).first();
  if(!bound)throw reject(409);
  // A crash after binding is recoverable: no credits were granted or the grant's
  // own D1 transaction rejects replay by both Invoice ID and period.
  if(isUnlimited){
     await db.prepare('INSERT INTO linen_unlimited_stripe_periods(invoice_id,member_id,subscription_id,period_start,period_end) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING')
       .bind(invoice.id,row.member_id,subId,l.period.start,l.period.end).run();
     const source=await db.prepare('SELECT * FROM linen_unlimited_stripe_periods WHERE invoice_id=?').bind(invoice.id).first();
     if(!source||source.member_id!==row.member_id||source.subscription_id!==subId||source.period_start!==l.period.start||source.period_end!==l.period.end)throw reject(409);
     const g=await db.prepare('SELECT member_id,period_start,period_end FROM linen_unlimited_grants WHERE grant_ref=?').bind('stripe:'+invoice.id).first();
     if(!g||g.member_id!==row.member_id||g.period_start!==l.period.start||g.period_end!==l.period.end)throw reject(503);
   }else await grant(db,{memberId:row.member_id,subscriptionId:subId,invoiceId:invoice.id,
     periodStart:l.period.start,periodEnd:l.period.end,credits:plan.credits});
  return out({ok:true});
}
const cardStates=['active','past_due','unpaid'];
const canChangeCard=sub=>cardStates.includes(sub.status)&&!sub.cancel_at_period_end&&
  !sub.cancel_at&&!sub.schedule&&!sub.pending_update&&sub.collection_method==='charge_automatically';
// One existing recurring contract per member (enforced by the existing 0009 QA triggers).
// Both plans reuse the same cancellation/card controls and card-attempt table.
async function recurringOwner(db,cfg,memberId) {
  return currentRecurring(db,cfg,memberId);
}
const recurringOwnerSame=(a,b)=>Boolean(a&&b&&a.claim_id===b.claim_id&&a.subscription_id===b.subscription_id&&
  a.customer_id===b.customer_id&&(a.plan?.id??null)===(b.plan?.id??null));
const recurringTag=(obj,row)=>tagged(obj,row.claim_id,row.plan)&&
  (!row.plan||!obj.metadata?.linen_monthly_claim);
const unlimitedItemsMatch=(sub,row)=>{
  if(!row.plan)return true;
  const item=sub.items?.data?.[0],price=item?.price;
  return sub.items?.has_more===false&&sub.items.data.length===1&&
    typeof item?.id==='string'&&item.id.startsWith('si_')&&item.quantity===1&&price?.livemode===true&&
    price.id===row.plan.priceId&&price.type==='recurring'&&price.currency==='jpy'&&price.unit_amount===row.plan.amount&&
    price.tax_behavior==='inclusive'&&price.recurring?.interval==='month'&&price.recurring?.interval_count===1;
};
const cardOwner=(sub,row)=>sub.object==='subscription'&&sub.id===row.subscription_id&&
  sub.customer===row.customer_id&&recurringTag(sub,row)&&unlimitedItemsMatch(sub,row);
const cardSession=(session,row)=>session.object==='checkout.session'&&id(session.id,'checkout')&&
  session.mode==='setup'&&session.customer===row.customer_id&&session.subscription===null&&
  session.client_reference_id===row.attempt_id&&session.metadata?.linen_monthly_card_attempt===row.attempt_id&&
  (!row.checkout_id||session.id===row.checkout_id);
const cardIgnored=()=>out({ok:true,ignored:true});

async function cardStart(db,cfg,memberId,fetcher,now) {
  const owner=await recurringOwner(db,cfg,memberId);
  if(!owner||!uuid.test(owner.claim_id)||!id(owner.subscription_id,'sub')||!id(owner.customer_id,'customer'))throw reject(409);
  const sub=await http(cfg,'subscriptions/'+owner.subscription_id,fetcher);
  if(!cardOwner(sub,owner)||!canChangeCard(sub))throw reject(409);

  const ts=Math.floor(now/1000);
  const current=await db.prepare('SELECT * FROM linen_monthly_card_setup WHERE claim_id=? AND member_id=?').bind(owner.claim_id,memberId).first();
  if(current?.state==='applying')return out({state:'pending'});
  let row, session;
  if(current?.state==='pending'){
    if(current.checkout_id){
      if(!id(current.checkout_id,'checkout'))throw reject(409);
      session=await http(cfg,'checkout/sessions/'+current.checkout_id,fetcher);
      if(!cardSession(session,current))throw reject(409);
      if(session.status==='complete')return out({state:'pending'});
      if(session.status==='open'){
        if(current.subscription_id!==owner.subscription_id||current.customer_id!==owner.customer_id||
           current.claim_id!==owner.claim_id||current.expires_at<=ts)throw reject(409);
        row=current;
      }else if(session.status!=='expired')throw reject(409);
    }else if(ts<current.expires_at){
      if(current.expires_at-ts<31*60)return out({state:'pending'});
      if(current.subscription_id!==owner.subscription_id||current.customer_id!==owner.customer_id||current.claim_id!==owner.claim_id)throw reject(409);
      row=current;
    }
  }
  if(!row){
    row=await db.prepare(`INSERT INTO linen_monthly_card_setup
      (member_id,attempt_id,subscription_id,customer_id,claim_id,expires_at)
      VALUES(?,?,?,?,?,?)
      ON CONFLICT(claim_id) DO UPDATE SET attempt_id=excluded.attempt_id, subscription_id=excluded.subscription_id,
        customer_id=excluded.customer_id, claim_id=excluded.claim_id, expires_at=excluded.expires_at,
        checkout_id=NULL, state='pending', apply_started_at=NULL, lease_until=NULL, lease_token=NULL
      WHERE linen_monthly_card_setup.attempt_id=? AND linen_monthly_card_setup.state=?
        AND linen_monthly_card_setup.checkout_id IS ?
      RETURNING *`).bind(memberId,crypto.randomUUID(),owner.subscription_id,owner.customer_id,
        owner.claim_id,ts+2*3600,current?.attempt_id??null,current?.state??null,current?.checkout_id??null).first();
    if(!row)throw reject(409);
    session=null;
  }
  if(!session){
    const back=cfg.origin+'/app.html?monthly_card='+row.attempt_id;
    session=await http(cfg,'checkout/sessions',fetcher,new URLSearchParams({
      mode:'setup', customer:row.customer_id, locale:'ja', 'allowed_payment_method_types[0]':'card',
      expires_at:String(row.expires_at), integration_identifier:cfg.cardIntegrationId,
      client_reference_id:row.attempt_id,'metadata[linen_monthly_card_attempt]':row.attempt_id,
      'setup_intent_data[metadata][linen_monthly_card_attempt]':row.attempt_id,
      'custom_text[submit][message]':'月会費に使うカードを登録します。この操作でLinenから請求することはありません。',
      success_url:back, cancel_url:cfg.origin+'/app.html'
    }),'linen-monthly-card-setup-'+row.attempt_id);
  }
  if(!cardSession(session,row)||session.status!=='open'||session.expires_at!==row.expires_at)throw reject(409);
  const url=checkoutURL(session.url);
  if(!url||!url.pathname.endsWith('/'+session.id))throw reject(503);
  const saved=await db.prepare(`UPDATE linen_monthly_card_setup SET checkout_id=?
    WHERE attempt_id=? AND state='pending' AND (checkout_id IS NULL OR checkout_id=?) RETURNING member_id`)
    .bind(session.id,row.attempt_id,session.id).first();
  if(!saved)throw reject(409);
  return out({url:url.href});
}

async function cardCompleted(db,cfg,notice,fetcher,now) {
  const attempt=notice?.metadata?.linen_monthly_card_attempt;
  if(notice?.mode!=='setup'||!uuid.test(attempt||''))return cardIgnored();
  if(notice.object!=='checkout.session'||notice.livemode!==true||!id(notice.id,'checkout'))throw reject(400);
  const row=await db.prepare('SELECT * FROM linen_monthly_card_setup WHERE attempt_id=?').bind(attempt).first();
  if(!row||row.state==='applied'||row.state==='closed')return cardIgnored();
  const owner=await recurringOwner(db,cfg,row.member_id);
  if(!owner||owner.claim_id!==row.claim_id||owner.subscription_id!==row.subscription_id||
     owner.customer_id!==row.customer_id)return cardIgnored();
  row.plan=owner.plan;
  if(!row.checkout_id)throw reject(503);
  if(notice.id!==row.checkout_id||notice.customer!==row.customer_id)throw reject(400);
  const session=await http(cfg,'checkout/sessions/'+row.checkout_id,fetcher);
  const setupId=session.setup_intent;
  if(!cardSession(session,row)||session.status!=='complete'||session.payment_status!=='no_payment_required'||
    !/^seti_[A-Za-z0-9]+$/.test(setupId||''))throw reject(409);
  const setup=await http(cfg,'setup_intents/'+setupId+'?expand%5B%5D=payment_method',fetcher);
  const pm=setup.payment_method;
  if(setup.object!=='setup_intent'||setup.id!==setupId||setup.status!=='succeeded'||
    setup.customer!==row.customer_id||setup.metadata?.linen_monthly_card_attempt!==attempt||
    pm?.object!=='payment_method'||pm.livemode!==true||pm.type!=='card'||pm.customer!==row.customer_id||
    !/^pm_[A-Za-z0-9]+$/.test(pm.id||''))throw reject(409);

  const ts=Math.floor(now/1000);
  const lease=crypto.randomUUID();
  const locked=await db.prepare(`UPDATE linen_monthly_card_setup SET state='applying',
    apply_started_at=COALESCE(apply_started_at,?), lease_until=?, lease_token=?
    WHERE attempt_id=? AND (state='pending' OR (state='applying' AND lease_until<=?))
    RETURNING apply_started_at`).bind(ts,ts+45,lease,attempt,ts).first();
  if(!locked){
    const current=await db.prepare('SELECT state FROM linen_monthly_card_setup WHERE attempt_id=?').bind(attempt).first();
    if(current?.state==='applying')throw reject(503);
    return cardIgnored();
  }
  try{
    const currentOwner=await recurringOwner(db,cfg,row.member_id);
    if(!recurringOwnerSame(currentOwner,row))throw reject(409);
    const path='subscriptions/'+row.subscription_id;
    let sub=await http(cfg,path,fetcher);
    if(!cardOwner(sub,row))throw reject(409);
    let state='applied';
    if(sub.default_payment_method!==pm.id){
      if(!canChangeCard(sub))state='closed';
      else{
        // Do not retry invoices or change the renewal, price, or paid-period rights.
        if(ts-locked.apply_started_at>=23*3600)throw reject(409);
        sub=await http(cfg,path,fetcher,new URLSearchParams({
          default_payment_method:pm.id, proration_behavior:'none'
        }),'linen-monthly-card-apply-'+attempt);
        if(!cardOwner(sub,row)||sub.default_payment_method!==pm.id)throw reject(503);
      }
    }
    const result=await db.prepare(`UPDATE linen_monthly_card_setup
      SET state=?,lease_until=NULL,lease_token=NULL WHERE attempt_id=? AND lease_token=? RETURNING state`)
      .bind(state,attempt,lease).first();
    if(!result)throw reject(503);
  }catch(e){
    await db.prepare('UPDATE linen_monthly_card_setup SET lease_until=0,lease_token=NULL WHERE attempt_id=? AND lease_token=?')
      .bind(attempt,lease).run();
    throw e;
  }
  return out({ok:true});
}

async function cardRequest(part,req,db,cfg,memberId,fetcher,now) {
  const body=JSON.parse(new TextDecoder().decode(await readBounded(req,128)));
  if(!body||Array.isArray(body)||typeof body!=='object')throw reject(400);
  if(part==='card-start'){
    if(Object.keys(body).length)throw reject(400);
    return cardStart(db,cfg,memberId,fetcher,now);
  }
  if(Object.keys(body).length!==1||typeof body.attempt!=='string'||!uuid.test(body.attempt))throw reject(400);
  const row=await db.prepare('SELECT state, expires_at, checkout_id, claim_id FROM linen_monthly_card_setup WHERE member_id=? AND attempt_id=?')
    .bind(memberId,body.attempt).first();
  const active=await recurringOwner(db,cfg,memberId);
  return out({state:!row?'unknown':row.state==='applied'?'applied':row.state==='closed'||active?.claim_id!==row.claim_id?'closed':
    row.state==='pending'&&!row.checkout_id&&row.expires_at<=Math.floor(now/1000)?'expired':'pending'});
}

// QA display/status only. Stripe controls collection; invoice.paid alone grants credits/paid periods.
const renewalGraceSeconds=3*24*60*60;
// For unlimited lifecycle only authoritative Stripe-linked grant periods count, never a manual QA grant.
const unlimitedPaidPeriods=`FROM linen_unlimited_stripe_periods p
  JOIN linen_unlimited_grants g ON g.grant_ref='stripe:'||p.invoice_id
    AND g.member_id=p.member_id AND g.period_start=p.period_start AND g.period_end=p.period_end
  WHERE p.member_id=? AND p.subscription_id=? AND p.period_start<=?`;
async function recurringPaidThrough(db,row,memberId,ts,ended=false){
  const sense=ended?'<=':'>';
  const sql=row.plan
    ?'SELECT MAX(p.period_end) AS paid_until '+unlimitedPaidPeriods+' AND p.period_end'+sense+'?'
    :'SELECT MAX(period_end) AS paid_until FROM linen_monthly_grants WHERE member_id=? AND subscription_id=? AND period_start<=? AND period_end'+sense+'?';
  const rowResult=await db.prepare(sql).bind(memberId,row.subscription_id,ts,ts).first();
  return epoch(rowResult?.paid_until)?rowResult.paid_until:null;
}
function unlimitedInvoiceMatch(invoice,line,details,sub,row){
  if(!row.plan)return true;
  return invoice.currency==='jpy'&&line.currency==='jpy'&&line.quantity===1&&line.amount===row.plan.amount&&
    line.pricing?.type==='price_details'&&line.pricing?.price_details?.price===row.plan.priceId&&
    details.subscription_item===sub.items?.data?.[0]?.id&&
    line.period.end-line.period.start>=27*86400&&line.period.end-line.period.start<=32*86400&&
    (invoice.status!=='paid'||invoice.amount_paid===row.plan.amount)&&
    (invoice.status!=='open'||invoice.amount_remaining<=row.plan.amount);
}

async function monthlyRenewalStatus(db,cfg,row,memberId,sub,ts,fetcher) {
  if(!['active','past_due','unpaid'].includes(sub.status)||
    sub.collection_method!=='charge_automatically'||sub.cancel_at||!id(sub.latest_invoice,'invoice'))return null;
  const ended=await recurringPaidThrough(db,row,memberId,ts,true);
  if(!epoch(ended))return null; // Never grant a grace period for the first failed payment.

  let invoice;
  try{invoice=await http(cfg,'invoices/'+sub.latest_invoice,fetcher);}
  catch{return null;} // Unknown is not a failed payment.
  const parent=invoice.parent?.subscription_details;
  const line=invoice.lines?.data?.[0], details=line?.parent?.subscription_item_details;
  if(invoice.object!=='invoice'||invoice.id!==sub.latest_invoice||invoice.customer!==row.customer_id||
     invoice.parent?.type!=='subscription_details'||parent?.subscription!==row.subscription_id||
     !recurringTag(parent,row)||invoice.billing_reason!=='subscription_cycle'||
     invoice.collection_method!=='charge_automatically'||invoice.lines?.has_more!==false||
     invoice.lines.data.length!==1||line.livemode!==true||line.parent?.type!=='subscription_item_details'||
     details?.subscription!==row.subscription_id||details.proration!==false||
     line.period?.start!==ended||!epoch(line.period.end)||line.period.end<=ended||
     !unlimitedInvoiceMatch(invoice,line,details,sub,row))return null;
  if(invoice.status==='paid'&&invoice.amount_remaining===0)return {state:'renewal_syncing'};
  if(!['past_due','unpaid'].includes(sub.status)||invoice.status!=='open'||invoice.attempted!==true||
     !Number.isSafeInteger(invoice.attempt_count)||invoice.attempt_count<1||
     !Number.isSafeInteger(invoice.amount_remaining)||invoice.amount_remaining<=0)return null;
  const graceUntil=ended+renewalGraceSeconds;
  return {state:ts<graceUntil?'renewal_grace':'renewal_overdue',grace_until:graceUntil};
}

async function monthlyCancellation(req,env,cfg,memberId,fetcher,now) {
  const cancel=req.method==='POST';
  if(cancel){
    const body=JSON.parse(new TextDecoder().decode(await readBounded(req,64)));
    if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).length)throw reject(400);
  }
  const row=await recurringOwner(env.DB,cfg,memberId);
  if(!row){
    if(cancel)throw reject(409);
    return out({state:'none',can_reenroll:await noUnexpiredRights(env.DB,memberId,Math.floor(now/1000))});
  }
  if(!row.subscription_id){
    if(cancel)throw reject(409);
    let can_reenroll=false,can_resume=false;
    if(row.checkout_id){
      const session=await http(cfg,'checkout/sessions/'+row.checkout_id,fetcher);
      if(!purchaseSessionMatches(session,row))throw reject(409);
      can_reenroll=session.status==='expired'&&session.payment_status==='unpaid'&&!session.subscription&&await noUnexpiredRights(env.DB,memberId,Math.floor(now/1000));
      can_resume=session.status==='open';
    }else{can_resume=Math.floor(now/1000)-row.created_at<23*3600;can_reenroll=Boolean(await retirementDecision(env.DB,cfg,row,fetcher,now));}
    return out({state:can_reenroll?'expired':'pending',can_reenroll,can_resume,pending_plan_id:row.plan_id,...(row.plan?{kind:'unlimited'}:{})});
  }
  if(!uuid.test(row.claim_id||'')||!id(row.subscription_id,'sub')||!id(row.customer_id,'customer'))throw reject(409);
  const ts=Math.floor(now/1000);
  const paidUntil=await recurringPaidThrough(env.DB,row,memberId,ts);
  const path='subscriptions/'+row.subscription_id;
  const matches=sub=>cardOwner(sub,row)&&typeof sub.cancel_at_period_end==='boolean';
  let sub=await http(cfg,path,fetcher);
  if(!matches(sub))throw reject(409);
  const state=()=>{
    if(['canceled','incomplete_expired'].includes(sub.status))return 'ended';
    if(sub.cancel_at_period_end)return 'scheduled';
    if(sub.status==='active'&&paidUntil&&!sub.schedule&&!sub.cancel_at&&!sub.pending_update)return 'active';
    return 'unavailable';
  };
  if(cancel&&state()==='active'){
    sub=await http(cfg,path,fetcher,new URLSearchParams({
      cancel_at_period_end:'true',proration_behavior:'none'
    }),'linen-monthly-stop-'+crypto.randomUUID());
    if(!matches(sub)||!sub.cancel_at_period_end)throw reject(503);
  }else if(cancel&&state()!=='scheduled'){
    throw reject(409);
  }
  const renewal=!cancel&&!paidUntil&&state()==='unavailable'
    ?await monthlyRenewalStatus(env.DB,cfg,row,memberId,sub,ts,fetcher):null;
  return out({state:state(),paid_until:paidUntil,can_reenroll:!cancel&&state()==='ended'&&Boolean(await retirementDecision(env.DB,cfg,row,fetcher,now,sub)),...(row.plan?{kind:'unlimited'}:{}),
    ...(!cancel?{can_change_card:canChangeCard(sub)}:{}),...renewal});
}

async function routeLinenMonthlyStripe(req,env,{authenticatedMember,fetcher=fetch,clock=Date.now,grant=grantMonthlyCredits}={}) {
  const u=new URL(req.url);
  if(!u.pathname.startsWith(ROOT))return;
  try{
    const cfg=config(env);
    if(u.origin!==cfg.origin||u.search)throw reject(404);
    fetcher=checkedStripeFetcher(env,'LINEN_MONTHLY_STRIPE_KEY',fetcher).checked;
    const part=u.pathname.slice(ROOT.length);
    if(part==='stripe-webhook'&&req.method==='POST')return await paid(req,env,cfg,fetcher,clock(),grant);
    if(part==='plans'&&req.method==='GET'){
      const acceptance_open=env.LINEN_LIVE_ACCEPTANCE_ENABLED==='true';
      return out({acceptance_open,plans:acceptance_open?cfg.sale.map(({id,amount,credits,kind})=>kind==='unlimited'?{id,amount,kind,currency:'jpy'}:{id,amount,credits,currency:'jpy'}):[]});
    }
     if(part==='unlimited-status'&&req.method==='GET'){
       if(!cfg.plans.has(unlimitedId))throw reject(404);
       const m=await authenticatedMember?.(req,env);
       if(!Number.isSafeInteger(m?.id)||m.id<=0)throw reject(401);
       const row=await env.DB.prepare('SELECT subscription_id FROM linen_unlimited_checkout WHERE member_id=? AND retired_at IS NULL').bind(m.id).first();
       const rights=await QA_U.status(env.DB,{memberId:m.id});
       return out({enrolled:Boolean(row?.subscription_id),pending:Boolean(row&&!row.subscription_id),active:rights.active,period_end:rights.period_end});
     }
    if((part==='card-start'||part==='card-result')&&req.method==='POST'){
      if(req.headers.get('Origin')!==cfg.origin||req.headers.get('Content-Type')?.split(';')[0]!=='application/json')throw reject(403);
      const m=await authenticatedMember?.(req,env);
      if(!Number.isSafeInteger(m?.id)||m.id<=0)throw reject(401);
      return await cardRequest(part,req,env.DB,cfg,m.id,fetcher,clock());
    }
    if((part==='status'&&req.method==='GET')||(part==='cancel'&&req.method==='POST')){
      if(part==='cancel'&&(req.headers.get('Origin')!==cfg.origin||
        req.headers.get('Content-Type')?.split(';')[0]!=='application/json'))throw reject(403);
      const m=await authenticatedMember?.(req,env);
      if(!Number.isSafeInteger(m?.id)||m.id<=0)throw reject(401);
      return await monthlyCancellation(req,env,cfg,m.id,fetcher,clock());
    }
    if(part==='checkout'&&req.method==='POST'){
      if(env.LINEN_LIVE_ACCEPTANCE_ENABLED!=='true')throw reject(503);
      if(req.headers.get('Origin')!==cfg.origin||req.headers.get('Content-Type')?.split(';')[0]!=='application/json')throw reject(403);
      const m=await authenticatedMember?.(req,env);
      if(!Number.isSafeInteger(m?.id)||m.id<=0)throw reject(401);
      return await begin(req,env,cfg,m.id,fetcher,clock());
    }
    throw reject(404);
  }catch(e){return out({ok:false},e instanceof SyntaxError?400:e.status||503);}
}

return {routeLinenMonthlyStripe};
})();
// Explicit, action-specific assent; signup assent is not a substitute.
// The generic per-version rows are required by existing gross75 triggers.
const PURCHASE_ASSENT_ERROR='利用規約・プライバシーポリシーへの同意を確認できません。ページを再読み込みし、内容を確認して同意してください。';
async function purchaseDocs(env,payload){
 const c=payload?.purchase_consent;
 if(c?.accepted!==true||Object.keys(c).length!==3)return null;
 const pair=[];
 for(const kind of ['terms','privacy']){
  const d=await QA_L.active(env.DB,kind,env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF);
  if(!d||Number(d.due)!==1||c[kind]?.version!==d.version||c[kind]?.sha256!==d.sha256)return null;
  pair.push(d);
 }
 return pair;
}
function purchaseGeneric(env,memberId,docs){
 return docs.map(d=>env.DB.prepare(`INSERT INTO linen_legal_assent(user_id,kind,version,sha256,title,body,signer_name,instructor_id)
 SELECT u.id,d.kind,d.version,d.sha256,d.title,d.body,u.name,NULL FROM linen_legal_doc d JOIN users u ON u.id=? AND u.role='customer'
 WHERE d.kind=? AND d.version=? AND d.sha256=? AND d.status='active' AND d.approved_ref=? AND datetime(d.effective_at)<=datetime('now')
 ON CONFLICT(user_id,kind,version) DO NOTHING`).bind(memberId,d.kind,d.version,d.sha256,env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF));
}
function purchaseReceipt(env,memberId,action,key,docs,scheduleId){
 const [terms,privacy]=docs;
 // For trial: link only when the immediately preceding INSERT created a booking,
 // and require matching owner, target schedule and confirmed state.
 const expr=action==='trial'?"(SELECT CAST(id AS TEXT) FROM bookings WHERE id=last_insert_rowid() AND changes()=1 AND user_id=? AND schedule_id=? AND status='confirmed')":"?";
 const ids=action==='trial'?[memberId,scheduleId]:[key];
 return env.DB.prepare(`INSERT INTO linen_purchase_assent(action,target_key,user_id,terms_version,terms_sha256,privacy_version,privacy_sha256,approved_ref)
 VALUES (?,${expr},?,?,?,?,?,?)`).bind(action,...ids,memberId,terms.version,terms.sha256,privacy.version,privacy.sha256,env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF);
}
async function purchaseReceiptMatches(env,memberId,action,key,docs){
 const [t,p]=docs;
 return Boolean(await env.DB.prepare('SELECT 1 FROM linen_purchase_assent WHERE action=? AND target_key=? AND user_id=? AND terms_version=? AND terms_sha256=? AND privacy_version=? AND privacy_sha256=? AND approved_ref=?').bind(action,key,memberId,t.version,t.sha256,p.version,p.sha256,env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF).first());
}

const QA_L=(()=>{
// QA-only candidate, no network calls and no transfer/settlement operations.
// MANIFEST is embedded by build-worker.mjs from the exact dated original HTML.
const manifest={"privacy":{"path":"/linen_privacy.html","version":"2026-12-25-01","title":"Linen プライバシーポリシー｜Linen","sha256":"34b2cbf95ba9264c757460b5aa9d9e10855ecd2f6791262db2621a1732e6af84","effective_at":"2026-12-24T15:00:00Z"},"contract-instructor":{"path":"/linen_teacher_contract.html","version":"2026-12-25-01","title":"Linen 講師プラットフォーム利用契約書｜Linen","sha256":"3635f6c1de153591be4d664b84141c4c62c88647e08e191dd1cc1a6b6f51c639","effective_at":"2026-12-24T15:00:00Z"},"terms":{"path":"/linen_terms.html","version":"2026-12-25-01","title":"Linen 利用規約｜Linen","sha256":"e288446484121c474ced6ecf1f898bdd140ff3fa0e62508fa7cae10221a5a20f","effective_at":"2026-12-24T15:00:00Z"},"tokushoho":{"path":"/linen_tokushoho.html","version":"2026-12-25-01","title":"特定商取引法に基づく表記｜Linen","sha256":"a856c14963a12599c726fff8fa019e4db1d1eb0423a1cbf441d2697cd7387ffe","effective_at":"2026-12-24T15:00:00Z"}};
const signKinds=new Set(['contract-instructor','terms']);
const normalize=s=>typeof s==='string'?s.normalize('NFKC').replace(/\s+/gu,' ').trim():'';
const j=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex,nofollow'}});
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const effective=manifest['contract-instructor'].effective_at;
const productionHost=request=>new URL(request.url).origin===PRODUCTION_ORIGIN;
async function schemaReady(db){
 try{
   const r=await db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('linen_legal_doc','linen_legal_assent')").first();
   return Number(r?.n)===2;
 }catch{return false}
}
async function approvalDue(db){
 // 12/25 00:00 JST, evaluated by database clock, not client input.
 const r=await db.prepare("SELECT CASE WHEN datetime('now')>=datetime(?) THEN 1 ELSE 0 END AS due").bind(effective).first();
 if(!r)throw Error('legal clock unavailable');
 return Number(r.due)===1;
}
async function active(db,kind,approvedRef){
 const m=manifest[kind]; if(!m||!approvedRef)return null;
 const row=await db.prepare("SELECT kind,version,title,body,sha256,effective_at,CASE WHEN datetime(effective_at)<=datetime('now') THEN 1 ELSE 0 END AS due FROM linen_legal_doc WHERE kind=? AND status='active' AND version=? AND sha256=? AND approved_ref=? AND effective_at=?")
 .bind(kind,m.version,m.sha256,approvedRef,m.effective_at).first();
 if(!row||row.title!==m.title||await sha(row.body)!==m.sha256)return null;
 return row;
}
const readOwn=(db,user,kind,version)=>db.prepare("SELECT user_id AS member_number,kind,version,title,body,sha256,signer_name,signed_at,instructor_id FROM linen_legal_assent WHERE user_id=? AND kind=? AND version=?").bind(user.id,kind,version).first();
async function readSmallJson(request){
 if(!request.body)return null;
 const reader=request.body.getReader();const chunks=[];let length=0;
 try{
   for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;
     if(length>4096){await reader.cancel();return null;}chunks.push(value);}
   const bytes=new Uint8Array(length);let offset=0;for(const value of chunks){bytes.set(value,offset);offset+=value.length}
   return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }catch{return null}finally{reader.releaseLock()}
}
async function routeLegal(request,env,currentUser){
 const url=new URL(request.url);
 if(!productionHost(request))return j({error:'準備中'},404);
 const path=url.pathname;
 const kind=url.searchParams.get('kind'), version=url.searchParams.get('version');
 const paths=['/api/legal/document','/api/legal/assent','/api/legal/copy','/api/legal/history'];
 if(!paths.includes(path)||!signKinds.has(kind))return j({error:'Not found'},404);
 const keys=[...url.searchParams.keys()];const expected=path==='/api/legal/copy'?['kind','version']:['kind'];
 if(keys.length!==expected.length||!expected.every(k=>keys.filter(x=>x===k).length===1))return j({error:'指定できない項目です'},400);
 if(path==='/api/legal/assent'&&request.method!=='POST'||path!=='/api/legal/assent'&&request.method!=='GET')return j({error:'Not found'},405);
 if(!await schemaReady(env.DB))return j({error:'電子契約準備中'},503);
 const user=await currentUser(request,env);
 if(!user)return j({error:'ログインしてください'},401);
 if(!['customer','instructor'].includes(user.role))return j({error:'本人アカウントのみ'},403);
 // Historical copies remain available only to the authenticated signer even if role/approval changed.
 if(path==='/api/legal/copy'){
   if(!version||!/^[A-Za-z0-9_.-]{1,64}$/.test(version))return j({error:'版を指定してください'},400);
   const row=await readOwn(env.DB,user,kind,version);
   return row&&await sha(row.body)===row.sha256?j(row):j({error:'控えが見つかりません'},404);
 }
 if(path==='/api/legal/history'){
   const result=await env.DB.prepare('SELECT kind,version,title,sha256,signed_at FROM linen_legal_assent WHERE user_id=? AND kind=? ORDER BY signed_at DESC,version DESC LIMIT 100').bind(user.id,kind).all();
   return j({versions:result.results||[]});
 }
 let instructor=null;
 if(kind==='contract-instructor'){
   instructor=await env.DB.prepare('SELECT id,approved FROM instructors WHERE user_id=? AND approved IN(0,1)').bind(user.id).first();
   if(!instructor)return j({error:'講師申請者本人のみ'},403);
 }else if(user.role!=='customer')return j({error:'受講者本人のアカウントのみ'},403);
 const doc=await active(env.DB,kind,env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF);
 if(!doc)return j({error:'契約書は準備中です'},409);
 if(path==='/api/legal/document')return j({...doc,can_sign:Number(doc.due)===1,member_number:user.id,...(kind==='terms'?{}:{registered_name:user.name,role_sync_required:user.role==='customer'&&Number(instructor.approved)===1})});
 if(request.headers.get('Origin')!==url.origin||request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')return j({error:'不正なリクエスト'},403);
 if(Number(doc.due)!==1)return j({error:kind==='terms'?'2026年12月25日から規約への同意を受け付けます':'2026年12月25日から署名を受け付けます'},409);
 const data=await readSmallJson(request);
 const termsOnly=kind==='terms';
 const expectedKeys=termsOnly?'agreed,sha256,version':'agreed,name,sha256,version';
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).sort().join(',')!==expectedKeys||data.agreed!==true||(!termsOnly&&(typeof data.name!=='string'||data.name.length>150||!normalize(data.name)||normalize(data.name)!==normalize(user.name))))return j({error:termsOnly?'利用規約への同意が必要です':'本人氏名と同意が必要です'},400);
 if(data.version!==doc.version||data.sha256!==doc.sha256)return j({error:'版が変更されました'},409);
 const m=manifest[kind];
 // Terms consent uses the authenticated account only. signer_name is retained solely for the existing immutable evidence schema; no typed name or electronic signature is requested.
 const saveAssent=env.DB.prepare(`INSERT INTO linen_legal_assent(user_id,kind,version,sha256,title,body,signer_name,instructor_id)
 SELECT u.id,d.kind,d.version,d.sha256,d.title,d.body,u.name,?
 FROM linen_legal_doc d JOIN users u ON u.id=? AND (u.role='customer' OR (d.kind='contract-instructor' AND u.role='instructor'))
 WHERE d.kind=? AND d.version=? AND d.sha256=? AND d.title=? AND d.body=? AND d.status='active'
 AND datetime(d.effective_at)<=datetime('now') AND d.approved_ref=? AND d.effective_at=? AND u.name=?
 AND (d.kind<>'contract-instructor' OR EXISTS(SELECT 1 FROM instructors i WHERE i.id=? AND i.user_id=u.id AND i.approved IN(0,1)))
 ON CONFLICT(user_id,kind,version) DO NOTHING`).bind(instructor?.id??null,user.id,kind,doc.version,doc.sha256,doc.title,doc.body,env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF,m.effective_at,user.name,instructor?.id??null);
 // Pre-approved instructor profiles remain unchanged until the applicant actually signs.
 // Save the signature and promote only the matching customer with an approved profile,
 // in one transaction. Identical signature replays reconcile the same valid record safely.
 if(kind==='contract-instructor'){
   await env.DB.batch([saveAssent,env.DB.prepare(`UPDATE users SET role='instructor'
     WHERE id=? AND role='customer'
       AND EXISTS(SELECT 1 FROM instructors i WHERE i.id=? AND i.user_id=users.id AND i.approved=1)
       AND ${signaturePredicate('?',1)}`)
   .bind(user.id,instructor.id,instructor.id,doc.version,doc.sha256,env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF,m.effective_at)]);
 }else await saveAssent.run();
 const row=await readOwn(env.DB,user,kind,doc.version);
 return row&&row.sha256===doc.sha256&&row.body===doc.body?j(row):j({error:termsOnly?'同意を保存できませんでした':'署名できませんでした'},409);
}
// Used for both pending approval and already-approved signature promotion.
const signaturePredicate=(instructorExpression,approvedState=0)=>`EXISTS(SELECT 1 FROM linen_legal_assent a
 JOIN instructors i ON i.id=a.instructor_id AND i.user_id=a.user_id
 JOIN linen_legal_doc d ON d.kind=a.kind AND d.version=a.version
 WHERE i.id=${instructorExpression} AND d.kind='contract-instructor'
 AND d.version=? AND d.sha256=? AND a.sha256=d.sha256 AND a.title=d.title AND a.body=d.body
 AND d.status='active' AND d.approved_ref=? AND d.effective_at=? AND datetime(d.effective_at)<=datetime('now') AND i.approved=${approvedState===1?1:0})`;
const approvalMeta=manifest['contract-instructor'];

return {schemaReady,routeLegal,active,signaturePredicate,approvalDue,approvalMeta};
})();
const productionIntake=(()=>{

const encoder = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function digest(value) {
  return hex(await crypto.subtle.digest(
    "SHA-256", encoder.encode(value)
  ));
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: encoder.encode(salt),
    iterations: 100000,
    hash: "SHA-256"
  }, key, 256);

  return hex(bits);
}

function cookieToken(request) {
  return (request.headers.get("Cookie") || "")
    .match(/(?:^|;\s*)linen_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

async function currentUser(request, env) {
  const token = cookieToken(request);
  if (!token) return null;

  return env.DB.prepare(`
    SELECT u.id, u.name, u.email, u.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
    AND s.expires_at > ?
  `).bind(
    await digest(token),
    new Date().toISOString()
  ).first();
}

async function loginSession(env, userId, remember = true) {
  const token = hex(
    crypto.getRandomValues(new Uint8Array(32))
  );

  const expires = new Date(
    Date.now() + 7 * 86400000
  ).toISOString();

  await env.DB.prepare(`
    INSERT INTO sessions
    (token_hash, user_id, expires_at)
    VALUES (?, ?, ?)
  `).bind(
    await digest(token), userId, expires
  ).run();

  return `linen_session=${token}; Path=/; HttpOnly; Secure; SameSite=Strict${remember ? '; Max-Age=604800' : ''}`;
}
// Registration-phase intake evidence; this is not the electronic-signature ledger.
const INTAKE_DOCS = {
  "terms": {
    "version": "2026-12-25-01",
    "sha256": "e288446484121c474ced6ecf1f898bdd140ff3fa0e62508fa7cae10221a5a20f",
    "path": "/linen_terms.html"
  },
  "privacy": {
    "version": "2026-12-25-01",
    "sha256": "34b2cbf95ba9264c757460b5aa9d9e10855ecd2f6791262db2621a1732e6af84",
    "path": "/linen_privacy.html"
  },
  "contract-instructor": {
    "version": "2026-12-25-01",
    "sha256": "3635f6c1de153591be4d664b84141c4c62c88647e08e191dd1cc1a6b6f51c639",
    "path": "/linen_teacher_contract.html"
  }
};
function intakeDocMatches(input, kind) {
  const doc = INTAKE_DOCS[kind];
  return input?.version === doc.version && input?.sha256 === doc.sha256;
}
async function verifyIntakeAssets(env, url, kinds) {
  for (const kind of kinds) {
    const doc = INTAKE_DOCS[kind];
    let res = await env.ASSETS.fetch(new Request(new URL(doc.path, url.origin)));
    // Static assets may canonicalize /name.html to /name. Follow only that
    // exact same-origin alias via the binding (never an external URL).
    if ([301, 302, 307, 308].includes(res.status) && res.headers.has("Location")) {
      const target = new URL(res.headers.get("Location"), url.origin);
      if (target.origin !== url.origin || target.pathname !== doc.path.slice(0, -5) ||
          target.search || target.hash) throw new Error("intake_doc_redirect_mismatch");
      res = await env.ASSETS.fetch(new Request(target));
    }
    if (res.status !== 200 || hex(await crypto.subtle.digest("SHA-256", await res.arrayBuffer())) !== doc.sha256) {
      throw new Error("intake_doc_asset_mismatch");
    }
  }
}
function duplicateConstraint(error, column) {
  // D1 reports SQLite constraint failures; no other write error is downgraded.
  return String(error?.message || error).includes("UNIQUE constraint failed: " + column);
}
async function sendEmail(env, to, subject, html) {
  const response = await fetch(
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [to],
        subject,
        html
      })
    }
  );

  if (!response.ok) {
    throw new Error("メール送信に失敗しました");
  }

  return await response.json();
}
return {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {

      // Registration-only release: all public lesson discovery and new booking are closed.
      // Keep prior-account login, instructor intake, and existing booking reads/cancels unchanged.
      if ((method === "GET" || method === "HEAD") &&
          ["/lessons", "/lessons/", "/lessons.html", "/booking", "/booking/", "/booking.html", "/instructor-profile", "/instructor-profile/", "/instructor-profile.html"].includes(path)) {
        // Own-profile edit is existing authenticated management, not public listing.
        if (["/instructor-profile", "/instructor-profile/", "/instructor-profile.html"].includes(path) &&
            url.searchParams.get("mode") === "edit" && !url.searchParams.has("id")) {
          return env.ASSETS.fetch(request);
        }
        const target = new URL("/preparing.html", url.origin);
        return new Response(null, {
          status: 302,
          headers: {"Location": target.href, "Cache-Control": "no-store"}
        });
      }
      if ((path === "/api/bookings" && method === "POST") ||
          ["/api/lessons", "/api/lesson-detail", "/api/availability", "/api/instructors", "/api/instructor-detail"].includes(path)) {
        return json({
          success: false,
          error: "レッスンの購入・月額・無料体験の申込みは準備中です。",
          state: "preparing"
        }, 503);
      }
      if (path === "/api/health") {
        await env.DB.prepare("SELECT 1").first();

        return json({
          success: true,
          app: "linen",
          database: "connected"
        });
      }

      if (!path.startsWith("/api/")) {
        return env.ASSETS.fetch(request);
      }

      if (method === "POST") {
        if (
          request.headers.get("Origin") !== url.origin ||
          !request.headers.get("Content-Type")
            ?.includes("application/json")
        ) {
          return json({
            error: "不正なリクエストです"
          }, 403);
        }
      }

      // 会員登録
      if (path === "/api/register" &&
          method === "POST") {

        const data = await request.json();

        if (data?.consent?.accepted !== true) {
          return json({error: "利用規約・プライバシーポリシーへの同意が必要です。画面を再読み込みしてください。"}, 400);
        }
        if (!intakeDocMatches(data.consent.terms, "terms") ||
            !intakeDocMatches(data.consent.privacy, "privacy")) {
          return json({error: "規約の版が変わりました。画面を再読み込みし、再確認してください。"}, 409);
        }

        const name = String(data.name || "").trim();
        const email = String(data.email || "")
          .trim().toLowerCase();
        const password = String(data.password || "");

        if (
          !name || name.length > 100 ||
          email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          password.length < 12 ||
          password.length > 128
        ) {
          return json({
            error: "入力内容を確認してください。パスワードは12文字以上です。"
          }, 400);
        }

        const salt = hex(
          crypto.getRandomValues(new Uint8Array(16))
        );

        const hash = await hashPassword(password, salt);

        await verifyIntakeAssets(env, url, ["terms", "privacy"]).catch(e => console.warn("linen-intake-doc", e.message));
        const terms = INTAKE_DOCS.terms;
        const privacy = INTAKE_DOCS.privacy;
        const token = hex(crypto.getRandomValues(new Uint8Array(32)));
        const tokenHash = await digest(token);
        const expires = new Date(Date.now() + 7 * 86400000).toISOString();

        try {
          // D1 batch is atomic; never leave an account or a session without both records.
          // No ON CONFLICT DO NOTHING: a duplicate account aborts the entire batch.
          await env.DB.batch([
            env.DB.prepare(`
              INSERT INTO users (name, email, password_hash, role)
              VALUES (?, ?, ?, 'customer')
            `).bind(name, email, salt + ":" + hash),
            env.DB.prepare(`
              INSERT INTO linen_intake_acknowledgements
                (user_id, kind, version, sha256, action, instructor_id)
              VALUES
                ((SELECT id FROM users WHERE email=?), 'terms', ?, ?, 'member_agreement', NULL),
                ((SELECT id FROM users WHERE email=?), 'privacy', ?, ?, 'member_agreement', NULL)
            `).bind(email, terms.version, terms.sha256, email, privacy.version, privacy.sha256),
            env.DB.prepare(`
              INSERT INTO sessions (token_hash, user_id, expires_at)
              VALUES (?, (SELECT id FROM users WHERE email=?), ?)
            `).bind(tokenHash, email, expires)
          ]);
        } catch (error) {
          if (duplicateConstraint(error, "users.email")) {
            return json({error: "この情報では登録できません"}, 409);
          }
          throw error;
        }

        const cookie = `linen_session=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=604800`;

        return json({
          success: true,
          message: "会員登録が完了しました"
        }, 201, {
          "Set-Cookie": cookie
        });
      }
// パスワード再設定メール
if (path === "/api/password/forgot" && method === "POST") {
  if (request.headers.get("Origin") !== url.origin) {
    return json({ error: "許可されていない操作です" }, 403);
  }

  const data = await request.json();
  const email = String(data.email || "").trim().toLowerCase();

  const message = "登録済みの場合、再設定メールが送信されます。";

  if (!email || email.length > 254) {
    return json({ success: true, message });
  }

  const user = await env.DB.prepare(
    "SELECT id, email FROM users WHERE email = ?"
  ).bind(email).first();

  if (user) {
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const tokenHash = await digest(token);
    const expires = new Date(Date.now() + 1800000).toISOString();

    const result = await env.DB.prepare(`
      INSERT INTO password_resets
      (token_hash, user_id, expires_at)
      SELECT ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM password_resets
        WHERE user_id = ?
        AND created_at > datetime('now', '-5 minutes')
      )
    `).bind(tokenHash, user.id, expires, user.id).run();

    if (result.meta.changes > 0) {
      const link = "https://linen-yoga.emikurekura.workers.dev/reset-password.html#" + token;

      try {
        await sendEmail(
          env,
          user.email,
          "linen｜パスワード再設定",
          `<h2>linen</h2>
          <p>パスワード再設定のお申し込みを受け付けました。</p>
          <p><a href="${link}">パスワードを再設定する</a></p>
          <p>有効期限は30分です。</p>
          <p>お心当たりがない場合は、このメールを破棄してください。</p>`
        );
      } catch {
        console.error("Password reset email failed");
      }
    }
  }

  return json({ success: true, message });
}

// 新しいパスワードの登録
if (path === "/api/password/reset" && method === "POST") {
  if (request.headers.get("Origin") !== url.origin) {
    return json({ error: "許可されていない操作です" }, 403);
  }

  const data = await request.json();
  const token = String(data.token || "");
  const password = String(data.password || "");

  if (password.length < 12 || password.length > 128) {
    return json({
      error: "パスワードは12〜128文字で入力してください"
    }, 400);
  }

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return json({ error: "無効な再設定リンクです" }, 400);
  }

  const tokenHash = await digest(token);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashPassword(password, salt);
  const now = new Date().toISOString();

  const validToken = `
    SELECT user_id FROM password_resets
    WHERE token_hash = ?
    AND used_at IS NULL
    AND expires_at > ?
  `;

  const results = await env.DB.batch([
    env.DB.prepare(`
      UPDATE users SET password_hash = ?
      WHERE id IN (${validToken})
    `).bind(salt + ":" + hash, tokenHash, now),

    env.DB.prepare(`
      DELETE FROM sessions
      WHERE user_id IN (${validToken})
    `).bind(tokenHash, now),

    env.DB.prepare(`
      UPDATE password_resets SET used_at = ?
      WHERE used_at IS NULL
      AND user_id IN (${validToken})
    `).bind(now, tokenHash, now)
  ]);

  if (!results[0].meta.changes) {
    return json({
      error: "リンクが無効、または有効期限切れです"
    }, 400);
  }

  return json({
    success: true,
    message: "パスワードを変更しました"
  });
}
      // ログイン
      if (path === "/api/login" &&
          method === "POST") {

        const data = await request.json();

        const email = String(data.email || "")
          .trim().toLowerCase();
        const password = String(data.password || "");

        if (email.length > 254 ||
            password.length > 128) {
          return json({
            error: "入力内容を確認してください"
          }, 400);
        }

        const user = await env.DB.prepare(`
          SELECT * FROM users WHERE email = ?
        `).bind(email).first();

        const [salt, stored] = (
          user?.password_hash ||
          "00000000000000000000000000000000:" +
          "0".repeat(64)
        ).split(":");

        const hash = await hashPassword(password, salt);

        const valid = crypto.subtle.timingSafeEqual(
          encoder.encode(hash),
          encoder.encode(stored)
        );

        if (!user || !valid) {
          return json({
            error: "メールアドレスまたはパスワードが違います"
          }, 401);
        }

        const cookie = await loginSession(
  env,
  user.id,
  user.role === "admin" ? data.remember === true : true
);

        return json({
          success: true,
          name: user.name,
          role: user.role
        }, 200, {
          "Set-Cookie": cookie
        });
      }

      // マイページ
      if (path === "/api/me" &&
          method === "GET") {

        const user = await currentUser(request, env);

        if (!user) {
          return json({
            error: "ログインしてください"
          }, 401);
        }

        return json({
          success: true,
          user
        });
      }

      // 管理者専用API
      if (path.startsWith("/api/admin/") &&
    path !== "/api/admin/instructors" &&
    path !== "/api/admin/instructors/review") {const admin = await currentUser(request, env);

        if (!admin) {
          return json({
            error: "ログインしてください"
          }, 401);
        }

        if (admin.role !== "admin") {
          return json({
            error: "管理者権限がありません"
          }, 403);
        }
// 管理者メール送信テスト
if (
  path === "/api/admin/test-email" &&
  method === "POST"
) {
  if (request.headers.get("Origin") !== url.origin) {
    return json({ error: "許可されていない操作です" }, 403);
  }

  try {
    await sendEmail(
      env,
      admin.email,
      "linen｜メール送信テスト",
      "<h2>linen</h2><p>メール送信テストに成功しました。</p>"
    );

    return json({
      success: true,
      message: "テストメールを送信しました"
    });
  } catch {
    return json({
      error: "メール送信に失敗しました"
    }, 500);
  }
}
        // ダッシュボード集計
        if (
          path === "/api/admin/dashboard" &&
          method === "GET"
        ) {

          const results = await env.DB.batch([

            env.DB.prepare(`
              SELECT COUNT(*) AS total
              FROM users
              WHERE role = 'customer'
            `),

            env.DB.prepare(`
              SELECT COUNT(*) AS total
              FROM instructors
            `),

            env.DB.prepare(`
              SELECT COUNT(*) AS total
              FROM bookings b
              JOIN schedules s
                ON s.id = b.schedule_id
              JOIN lessons l
                ON l.id = s.lesson_id
              WHERE b.status = 'confirmed'
                AND l.is_trial = 1
            `),

            env.DB.prepare(`
              SELECT COALESCE(SUM(amount), 0) AS total
              FROM payments
              WHERE status = 'paid'
              AND strftime(
                '%Y-%m', created_at, '+9 hours'
              ) = strftime(
                '%Y-%m', 'now', '+9 hours'
              )
            `)

          ]);

          return json({
            success: true,
            users: results[0].results[0].total,
            instructors: results[1].results[0].total,
            bookings: results[2].results[0].total,
            sales: results[3].results[0].total
          });
        }

        return json({
          error: "Not found"
        }, 404);
      }

// 講師プロフィール確認
if (
  url.pathname === "/api/instructor/me" &&
  request.method === "GET"
) {
  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください。"
    }, 401);
  }

  const instructor = await env.DB.prepare(
    "SELECT * FROM instructors WHERE user_id = ?"
  ).bind(user.id).first();

  return json({
    success: true,
    instructor: instructor || null
  });
}

// 講師登録申請
if (
  url.pathname === "/api/instructor/apply" &&
  request.method === "POST"
) {
  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください。"
    }, 401);
  }

  if (user.role !== "customer") {
    return json({
      error: "一般会員アカウントで申請してください。"
    }, 403);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです。"
    }, 403);
  }

  const data = await request.json();

  if (data?.contract_read?.acknowledged !== true) {
    return json({error: "講師契約の内容をご確認ください。画面を再読み込みしてください。"}, 400);
  }
  if (!intakeDocMatches(data.contract_read, "contract-instructor")) {
    return json({error: "講師契約の版が変わりました。画面を再読み込みし、再確認してください。"}, 409);
  }

  const displayName =
    String(data.display_name || "").trim();

  const profile =
    String(data.profile || "").trim();

  const qualification =
    String(data.qualification || "").trim();

  const photoUrl =
    String(data.photo_url || "").trim();

  if (
    !displayName ||
    !profile ||
    displayName.length > 80 ||
    profile.length > 3000 ||
    qualification.length > 1000 ||
    photoUrl.length > 2048
  ) {
    return json({
      error: "入力内容をご確認ください。"
    }, 400);
  }

  if (photoUrl) {
    try {
      const photo = new URL(photoUrl);

      if (photo.protocol !== "https:") {
        throw new Error();
      }
    } catch {
      return json({
        error: "写真はHTTPSのURLを入力してください。"
      }, 400);
    }
  }

  await verifyIntakeAssets(env, url, ["contract-instructor"]).catch(e => console.warn("linen-intake-doc", e.message));
  const doc = INTAKE_DOCS["contract-instructor"];

  try {
    // A read acknowledgement is NOT agreement/signature or approval.
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO instructors (
          user_id, display_name, profile, qualification, photo_url, approved, created_at
        ) VALUES (?, ?, ?, ?, ?, 0, ?)
      `).bind(user.id, displayName, profile, qualification, photoUrl, new Date().toISOString()),
      env.DB.prepare(`
        INSERT INTO linen_intake_acknowledgements
          (user_id, kind, version, sha256, action, instructor_id)
        VALUES (?, 'contract-instructor', ?, ?, 'instructor_read',
          (SELECT id FROM instructors WHERE user_id=?))
      `).bind(user.id, doc.version, doc.sha256, user.id)
    ]);
  } catch (error) {
    if (duplicateConstraint(error, "instructors.user_id")) {
      return json({error: "すでに講師登録されています。"}, 409);
    }
    throw error;
  }

  return json({
    success: true,
    message: "講師登録を受け付けました。"
  }, 201);
}
      // 管理者：講師一覧・審査
if (
  url.pathname === "/api/admin/instructors" ||
  url.pathname === "/api/admin/instructors/review"
) {
  const user = await currentUser(request, env);

  if (!user || user.role !== "admin") {
    return json({
      error: "管理者権限が必要です。"
    }, 403);
  }

  // 講師一覧の取得
  if (
    url.pathname === "/api/admin/instructors" &&
    request.method === "GET"
  ) {
    const result = await env.DB.prepare(`
      SELECT
        instructors.*,
        users.email
      FROM instructors
      JOIN users
        ON users.id = instructors.user_id
      ORDER BY instructors.created_at DESC
    `).all();

    return json({
      success: true,
      instructors: result.results
    });
  }

  // 講師の承認・否認
  if (
    url.pathname === "/api/admin/instructors/review" &&
    request.method === "POST"
  ) {
    if (
      request.headers.get("Origin") !== url.origin
    ) {
      return json({
        error: "不正なリクエストです。"
      }, 403);
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return json({
        error: "入力内容が正しくありません。"
      }, 400);
    }

    const id = Number(data?.id);
    const action = data?.action;

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !["approve", "reject"].includes(action)
    ) {
      return json({
        error: "入力内容をご確認ください。"
      }, 400);
    }

    const approved =
      action === "approve" ? 1 : -1;

    const result = await env.DB.prepare(`
      UPDATE instructors
      SET approved = ?
      WHERE id = ? AND approved = 0
    `).bind(approved, id).run();

    if (!result.meta.changes) {
      return json({
        error: "審査対象がないか、審査済みです。"
      }, 409);
    }

    return json({
      success: true,
      message: approved === 1
        ? "講師を承認しました。"
        : "講師を否認しました。"
    });
  }

  return json({
    error: "対応していない操作です。"
  }, 405);
}// 講師専用マイページ
if (
  path === "/api/instructor/dashboard" &&
  method === "GET"
) {
  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT *
    FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  return json({
    success: true,
    name: instructor.display_name || user.name,
    approved: true
  });
}    // 講師専用レッスン管理
if (path === "/api/instructor/lessons") {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  // 自分のレッスン一覧
  if (method === "GET") {

    const result = await env.DB.prepare(`
      SELECT lessons.*
      FROM lessons
      WHERE instructor_id = ?
      ORDER BY id DESC
    `).bind(instructor.id).all();

    return json({
      success: true,
      lessons: result.results
    });
  }

  // 新しいレッスンの登録
  if (method === "POST") {

    if (request.headers.get("Origin") !== url.origin) {
      return json({
        error: "不正なリクエストです"
      }, 403);
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return json({
        error: "入力内容が正しくありません"
      }, 400);
    }

    const title = String(data?.title || "").trim();
    const description = String(data?.description || "").trim();
    const lessonType = String(data?.lesson_type || "");
    const duration = Number(data?.duration);
    const isTrial = data?.is_trial === true ? 1 : 0;
    const price = isTrial ? 0 : Number(data?.price);

    const types = [
      "personal",
      "group",
      "diet",
      "monthly"
    ];

    if (
      !title ||
      title.length > 100 ||
      description.length > 3000 ||
      !types.includes(lessonType) ||
      !Number.isInteger(duration) ||
      duration < 10 ||
      duration > 180 ||
      !Number.isInteger(price) ||
      price < 0 ||
      price > 1000000
    ) {
      return json({
        error: "入力内容をご確認ください"
      }, 400);
    }

    const result = await env.DB.prepare(`
      INSERT INTO lessons (
        instructor_id,
        title,
        description,
        lesson_type,
        duration,
        price,
        is_trial,
        active
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `).bind(
      instructor.id,
      title,
      description,
      lessonType,
      duration,
      price,
      isTrial
    ).run();

    return json({
      success: true,
      message: "レッスンを登録しました",
      lesson_id: result.meta.last_row_id
    }, 201);
  }

  return json({
    error: "対応していない操作です"
  }, 405);
}
     // 講師専用スケジュール管理
if (path === "/api/instructor/schedules") {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  // スケジュール一覧
  if (method === "GET") {

    const result = await env.DB.prepare(`
      SELECT schedules.*,
        lessons.title,
        lessons.duration,
        lessons.lesson_type
      FROM schedules
      JOIN lessons
        ON schedules.lesson_id = lessons.id
      WHERE lessons.instructor_id = ?
      ORDER BY schedules.start_at ASC
    `).bind(instructor.id).all();

    return json({
      success: true,
      schedules: result.results
    });
  }

  // 開催日時の登録
  if (method === "POST") {

    if (request.headers.get("Origin") !== url.origin) {
      return json({
        error: "不正なリクエストです"
      }, 403);
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return json({
        error: "入力内容が正しくありません"
      }, 400);
    }

    const lessonId = Number(data?.lesson_id);
    const startAt = String(data?.start_at || "");
    const capacity = Number(data?.capacity);
    const meetingUrl = String(
      data?.meeting_url || ""
    ).trim();

    if (
      !Number.isInteger(lessonId) ||
      lessonId < 1 ||
      !/(Z|[+-]\d{2}:\d{2})$/.test(startAt) ||
      !Number.isFinite(Date.parse(startAt)) ||
      Date.parse(startAt) <= Date.now() ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 100
    ) {
      return json({
        error: "開催日時・定員をご確認ください"
      }, 400);
    }

    if (meetingUrl) {
      try {
        const meeting = new URL(meetingUrl);

        if (
          meeting.protocol !== "https:" ||
          meeting.username ||
          meeting.password ||
          meetingUrl.length > 2000
        ) {
          throw new Error();
        }

      } catch {
        return json({
          error: "正しいHTTPSのURLを入力してください"
        }, 400);
      }
    }

    // 自分のレッスンか確認
    const lesson = await env.DB.prepare(`
      SELECT id, duration, lesson_type
      FROM lessons
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      lessonId,
      instructor.id
    ).first();

    if (!lesson) {
      return json({
        error: "レッスンが見つかりません"
      }, 404);
    }

    if (
      lesson.lesson_type === "personal" &&
      capacity !== 1
    ) {
      return json({
        error: "パーソナルレッスンの定員は1名です"
      }, 400);
    }

    const start = new Date(startAt);
    const end = new Date(
      start.getTime() +
      Number(lesson.duration) * 60000
    );

    // 開催時間の重複を防止
    const result = await env.DB.prepare(`
      INSERT INTO schedules (
        lesson_id,
        start_at,
        capacity,
        meeting_url,
        status
      )
      SELECT ?, ?, ?, ?, 'available'
      WHERE NOT EXISTS (
        SELECT 1
        FROM schedules s
        JOIN lessons l
          ON s.lesson_id = l.id
        WHERE l.instructor_id = ?
        AND s.status != 'cancelled'
        AND julianday(s.start_at) < julianday(?)
        AND (
          julianday(s.start_at)
          + l.duration / 1440.0
        ) > julianday(?)
      )
    `).bind(
      lessonId,
      start.toISOString(),
      capacity,
      meetingUrl || null,
      instructor.id,
      end.toISOString(),
      start.toISOString()
    ).run();

    if (result.meta.changes === 0) {
      return json({
        error: "同じ時間帯に別のレッスンがあります"
      }, 409);
    }

    return json({
      success: true,
      message: "スケジュールを登録しました",
      schedule_id: result.meta.last_row_id
    }, 201);
  }

  return json({
    error: "対応していない操作です"
  }, 405);
}
     // 講師専用レッスン編集・公開管理
if (path === "/api/instructor/lesson-manage") {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  if (method !== "POST") {
    return json({
      error: "対応していない操作です"
    }, 405);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const lessonId = Number(data?.lesson_id);
  const action = String(data?.action || "");

  if (!Number.isInteger(lessonId) || lessonId < 1) {
    return json({
      error: "レッスンを選択してください"
    }, 400);
  }

  const lesson = await env.DB.prepare(`
    SELECT * FROM lessons
    WHERE id = ?
    AND instructor_id = ?
  `).bind(
    lessonId,
    instructor.id
  ).first();

  if (!lesson) {
    return json({
      error: "レッスンが見つかりません"
    }, 404);
  }

  // レッスンを公開する
  if (action === "publish") {

    const schedule = await env.DB.prepare(`
      SELECT id FROM schedules
      WHERE lesson_id = ?
      AND status = 'available'
      AND julianday(start_at) > julianday('now')
      LIMIT 1
    `).bind(lessonId).first();

    if (!schedule) {
      return json({
        error: "先に開催スケジュールを登録してください"
      }, 400);
    }

    await env.DB.prepare(`
      UPDATE lessons
      SET active = 1
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      lessonId,
      instructor.id
    ).run();

    return json({
      success: true,
      message: "公開設定に変更しました"
    });
  }

  // 非公開・掲載停止
  if (
    action === "unpublish" ||
    action === "archive"
  ) {

    await env.DB.prepare(`
      UPDATE lessons
      SET active = 0
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      lessonId,
      instructor.id
    ).run();

    return json({
      success: true,
      message: "レッスンを非公開にしました"
    });
  }

  // レッスン内容を編集
  if (action === "edit") {

    const title = String(
      data?.title || ""
    ).trim();

    const description = String(
      data?.description || ""
    ).trim();

    const isTrial =
      data?.is_trial === true ? 1 : 0;

    const price =
      isTrial ? 0 : Number(data?.price);

    if (
      !title ||
      title.length > 100 ||
      description.length > 3000 ||
      !Number.isInteger(price) ||
      price < 0 ||
      price > 1000000
    ) {
      return json({
        error: "入力内容をご確認ください"
      }, 400);
    }

    // 公開中のレッスンは先に非公開にする
    if (Number(lesson.active) === 1) {
      return json({
        error: "編集する前に非公開にしてください"
      }, 409);
    }

    // 開催枠がある場合は料金変更を制限
    const schedule = await env.DB.prepare(`
      SELECT id FROM schedules
      WHERE lesson_id = ?
      LIMIT 1
    `).bind(lessonId).first();

    if (
      schedule &&
      (
        Number(lesson.price) !== price ||
        Number(lesson.is_trial) !== isTrial
      )
    ) {
      return json({
        error: "開催枠が登録済みのため、料金変更には新しいレッスンを作成してください"
      }, 409);
    }

    await env.DB.prepare(`
      UPDATE lessons
      SET title = ?,
          description = ?,
          price = ?,
          is_trial = ?
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      title,
      description,
      price,
      isTrial,
      lessonId,
      instructor.id
    ).run();

    return json({
      success: true,
      message: "レッスンを更新しました"
    });
  }

  return json({
    error: "操作内容が正しくありません"
  }, 400);
}
     // お客様向けレッスン検索
if (
  path === "/api/lessons" &&
  method === "GET"
) {

  const keyword = (
    url.searchParams.get("q") || ""
  ).trim().slice(0, 100);

  const category =
    url.searchParams.get("category") || "all";

  const categories = [
    "all",
    "trial",
    "personal",
    "group",
    "diet",
    "monthly"
  ];

  if (!categories.includes(category)) {
    return json({
      error: "カテゴリーが正しくありません"
    }, 400);
  }

  const conditions = [
    "l.active = 1",
    "i.approved = 1",
    "s.status = 'available'",
    "julianday(s.start_at) > julianday('now')"
  ];

  const values = [];

  if (category === "trial") {

    conditions.push("l.is_trial = 1");

  } else if (category !== "all") {

    conditions.push("l.lesson_type = ?");
    values.push(category);

  }

  if (keyword) {

    conditions.push(`
      (
        l.title LIKE ?
        OR l.description LIKE ?
        OR i.display_name LIKE ?
        OR i.profile LIKE ?
      )
    `);

    const search = "%" + keyword + "%";

    values.push(
      search,
      search,
      search,
      search
    );

  }

  const result = await env.DB.prepare(`
    SELECT
      l.id,
      l.title,
      l.description,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,
      i.id AS instructor_id,
      i.display_name AS instructor_name,
      i.photo_url AS instructor_photo,
      MIN(s.start_at) AS next_start_at
    FROM lessons l
    JOIN instructors i
      ON l.instructor_id = i.id
    JOIN schedules s
      ON s.lesson_id = l.id
    WHERE ${conditions.join(" AND ")}
    GROUP BY l.id
    ORDER BY next_start_at ASC
    LIMIT 100
  `).bind(...values).all();

  return json({
    success: true,
    lessons: result.results
  });

}


// お客様向けレッスン詳細
if (
  path === "/api/lesson-detail" &&
  method === "GET"
) {

  const lessonId = Number(
    url.searchParams.get("id")
  );

  if (
    !Number.isInteger(lessonId) ||
    lessonId < 1
  ) {
    return json({
      error: "レッスンを選択してください"
    }, 400);
  }

  const lesson = await env.DB.prepare(`
    SELECT
      l.id,
      l.title,
      l.description,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,
      i.id AS instructor_id,
      i.display_name AS instructor_name,
      i.profile AS instructor_profile,
      i.qualification,
      i.photo_url AS instructor_photo
    FROM lessons l
    JOIN instructors i
      ON l.instructor_id = i.id
    WHERE l.id = ?
    AND l.active = 1
    AND i.approved = 1
  `).bind(lessonId).first();

  if (!lesson) {
    return json({
      error: "公開中のレッスンが見つかりません"
    }, 404);
  }

  const result = await env.DB.prepare(`
    SELECT
      id,
      lesson_id,
      start_at,
      capacity,
      status
    FROM schedules
    WHERE lesson_id = ?
    AND status = 'available'
    AND julianday(start_at) > julianday('now')
    ORDER BY start_at ASC
    LIMIT 100
  `).bind(lessonId).all();

  return json({
    success: true,
    lesson: lesson,
    schedules: result.results
  });

}
     // お客様の予約受付
if (
  path === "/api/bookings" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (user.role !== "customer") {
    return json({
      error: "お客様アカウントで予約してください"
    }, 403);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      error: "予約情報が正しくありません"
    }, 400);
  }

  const scheduleId = Number(body?.schedule_id);

  if (
    !Number.isInteger(scheduleId) ||
    scheduleId < 1
  ) {
    return json({
      error: "開催日時を選択してください"
    }, 400);
  }

  const schedule = await env.DB.prepare(`
    SELECT
      s.id,
      s.start_at,
      s.capacity,
      s.status,
      l.title,
      l.price,
      l.is_trial,
      l.lesson_type,
      l.active,
      i.approved
    FROM schedules s
    JOIN lessons l ON l.id = s.lesson_id
    JOIN instructors i ON i.id = l.instructor_id
    WHERE s.id = ?
  `).bind(scheduleId).first();

  if (
    !schedule ||
    schedule.active !== 1 ||
    schedule.approved !== 1 ||
    schedule.status !== "available" ||
    new Date(schedule.start_at).getTime() <= Date.now()
  ) {
    return json({
      error: "現在予約できないレッスンです"
    }, 400);
  }

  if (
    schedule.price !== 0 ||
    schedule.is_trial !== 1 ||
    schedule.lesson_type === "monthly"
  ) {
    return json({
      error: "有料・月額レッスンの予約は準備中です"
    }, 400);
  }

  const result = await env.DB.prepare(`
    INSERT INTO bookings (
      user_id,
      schedule_id,
      status
    )
    SELECT ?, s.id, 'confirmed'
    FROM schedules s
    JOIN lessons l ON l.id = s.lesson_id
    JOIN instructors i ON i.id = l.instructor_id
    WHERE s.id = ?
    AND s.status = 'available'
    AND l.active = 1
    AND i.approved = 1
    AND l.price = 0
    AND l.is_trial = 1
    AND l.lesson_type <> 'monthly'
    AND julianday(s.start_at) > julianday('now')

    AND (
      SELECT COUNT(*)
      FROM bookings b
      WHERE b.schedule_id = s.id
      AND b.status = 'confirmed'
    ) < s.capacity

    AND NOT EXISTS (
      SELECT 1
      FROM bookings b
      JOIN schedules bs
        ON bs.id = b.schedule_id
      JOIN lessons bl
        ON bl.id = bs.lesson_id
      WHERE b.user_id = ?
      AND b.status = 'confirmed'
      AND (
        b.schedule_id = s.id
        OR (
          julianday(bs.start_at) <
          julianday(s.start_at)
          + l.duration / 1440.0

          AND julianday(bs.start_at)
          + bl.duration / 1440.0
          > julianday(s.start_at)
        )
      )
    )
  `).bind(
    user.id,
    scheduleId,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "満席、重複予約、または受付終了のため予約できません"
    }, 409);
  }

  return json({
    success: true,
    booking_id: result.meta.last_row_id,
    message: "予約が完了しました"
  }, 201);

}


// お客様の予約一覧
if (
  path === "/api/bookings" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const result = await env.DB.prepare(`
    SELECT
      b.id,
      b.status,
      b.created_at,
      s.start_at,
      s.id AS schedule_id,
      l.title,
      l.duration,
      l.lesson_type,
      l.price,
      l.is_trial,
      i.display_name AS instructor_name
    FROM bookings b
    JOIN schedules s
      ON s.id = b.schedule_id
    JOIN lessons l
      ON l.id = s.lesson_id
    JOIN instructors i
      ON i.id = l.instructor_id
    WHERE b.user_id = ?
    ORDER BY s.start_at DESC
  `).bind(user.id).all();

  return json({
    success: true,
    bookings: result.results
  });

}


// 無料体験の予約キャンセル
if (
  path === "/api/bookings/cancel" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      error: "予約情報が正しくありません"
    }, 400);
  }

  const bookingId = Number(body?.booking_id);

  if (
    !Number.isInteger(bookingId) ||
    bookingId < 1
  ) {
    return json({
      error: "予約番号が正しくありません"
    }, 400);
  }

  const result = await env.DB.prepare(`
    UPDATE bookings
    SET status = 'cancelled'
    WHERE id = ?
    AND user_id = ?
    AND status = 'confirmed'
    AND schedule_id IN (
      SELECT s.id
      FROM schedules s
      JOIN lessons l ON l.id = s.lesson_id
      WHERE julianday(s.start_at) > julianday('now')
      AND l.price = 0
      AND l.is_trial = 1
    )
  `).bind(
    bookingId,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "キャンセルできない予約です"
    }, 400);
  }

  return json({
    success: true,
    message: "予約をキャンセルしました"
  });

}


// 開催日時ごとの残席数
if (
  path === "/api/availability" &&
  method === "GET"
) {

  const lessonId = Number(
    url.searchParams.get("lesson_id")
  );

  if (
    !Number.isInteger(lessonId) ||
    lessonId < 1
  ) {
    return json({
      error: "レッスンを選択してください"
    }, 400);
  }

  const result = await env.DB.prepare(`
    SELECT
      s.id,
      s.start_at,
      s.capacity,
      COUNT(b.id) AS booked,
      MAX(
        0,
        s.capacity - COUNT(b.id)
      ) AS remaining
    FROM schedules s
    JOIN lessons l ON l.id = s.lesson_id
    JOIN instructors i ON i.id = l.instructor_id
    LEFT JOIN bookings b
      ON b.schedule_id = s.id
      AND b.status = 'confirmed'
    WHERE s.lesson_id = ?
    AND s.status = 'available'
    AND l.active = 1
    AND i.approved = 1
    AND julianday(s.start_at) > julianday('now')
    GROUP BY s.id
    ORDER BY s.start_at ASC
    LIMIT 100
  `).bind(lessonId).all();

  return json({
    success: true,
    schedules: result.results
  });

}
     // お客様の予約一覧
if (
  path === "/api/my-bookings" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const result = await env.DB.prepare(`
    SELECT
      b.id,
      b.status,
      b.created_at,
      s.start_at,
      l.title,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,
      i.display_name AS instructor_name,
      CASE
        WHEN b.status = 'confirmed'
        AND julianday(s.start_at) > julianday('now')
        THEN 1
        ELSE 0
      END AS can_cancel,
      CASE
        WHEN b.status = 'confirmed'
        AND julianday('now') >=
          julianday(s.start_at, '-15 minutes')
        AND julianday('now') <
          julianday(s.start_at, '+' || l.duration || ' minutes')
        THEN s.meeting_url
        ELSE NULL
      END AS meeting_url
    FROM bookings b
    JOIN schedules s
      ON s.id = b.schedule_id
    JOIN lessons l
      ON l.id = s.lesson_id
    JOIN instructors i
      ON i.id = l.instructor_id
    WHERE b.user_id = ?
    ORDER BY s.start_at DESC
  `).bind(user.id).all();

  return json({
    success: true,
    bookings: result.results
  });

}


// お客様の予約キャンセル
if (
  path === "/api/my-bookings/cancel" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const bookingId = Number(data?.booking_id);

  if (
    !Number.isSafeInteger(bookingId) ||
    bookingId < 1
  ) {
    return json({
      error: "予約番号が正しくありません"
    }, 400);
  }

  const result = await env.DB.prepare(`
    UPDATE bookings
    SET status = 'cancelled'
    WHERE id = ?
      AND user_id = ?
      AND status = 'confirmed'
      AND EXISTS (
        SELECT 1
        FROM schedules s
        JOIN lessons l
          ON l.id = s.lesson_id
        WHERE s.id = bookings.schedule_id
          AND julianday(s.start_at) >
              julianday('now')
          AND l.price = 0
          AND l.is_trial = 1
          AND l.lesson_type <> 'monthly'
      )
  `).bind(
    bookingId,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "この予約はキャンセルできません"
    }, 409);
  }

  return json({
    success: true,
    message: "予約をキャンセルしました"
  });

}
      // 講師側の予約一覧
if (
  path === "/api/instructor/bookings" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ? AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  const result = await env.DB.prepare(`
    SELECT
      b.id AS booking_id,
      b.status,
      b.created_at,
      u.name AS customer_name,
      s.id AS schedule_id,
      s.start_at,
      s.capacity,
      s.meeting_url,
      l.id AS lesson_id,
      l.title,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,

      (
        SELECT COUNT(*)
        FROM bookings b2
        WHERE b2.schedule_id = s.id
        AND b2.status IN ('confirmed','completed')
      ) AS booked_count,

      CASE
        WHEN b.status = 'confirmed'
        AND julianday('now') >= julianday(
          s.start_at,
          '+' || l.duration || ' minutes'
        )
        THEN 1 ELSE 0
      END AS can_complete

    FROM bookings b

    JOIN users u
      ON u.id = b.user_id

    JOIN schedules s
      ON s.id = b.schedule_id

    JOIN lessons l
      ON l.id = s.lesson_id

    WHERE l.instructor_id = ?

    ORDER BY s.start_at DESC, b.id DESC

  `).bind(instructor.id).all();

  return json({
    success: true,
    bookings: result.results
  });

}


// 講師によるオンライン参加URLの登録
if (
  path === "/api/instructor/meeting-url" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ? AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "講師権限がありません"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const scheduleId = Number(data?.schedule_id);

  if (
    !Number.isSafeInteger(scheduleId) ||
    scheduleId < 1
  ) {
    return json({
      error: "スケジュールが正しくありません"
    }, 400);
  }

  const meetingUrl = String(
    data?.meeting_url ?? ""
  ).trim();

  try {

    const parsed = new URL(meetingUrl);

    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      meetingUrl.length > 2000
    ) {
      throw new Error("Invalid URL");
    }

  } catch {

    return json({
      error: "httpsから始まる正しいURLを入力してください"
    }, 400);

  }

  const result = await env.DB.prepare(`
    UPDATE schedules
    SET meeting_url = ?

    WHERE id = ?
    AND status = 'available'

    AND EXISTS (
      SELECT 1 FROM lessons l
      WHERE l.id = schedules.lesson_id
      AND l.instructor_id = ?

      AND julianday('now') < julianday(
        schedules.start_at,
        '+' || l.duration || ' minutes'
      )
    )

  `).bind(
    meetingUrl,
    scheduleId,
    instructor.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "このスケジュールは変更できません"
    }, 409);
  }

  return json({
    success: true,
    message: "参加URLを保存しました"
  });

}


// 講師によるレッスン完了処理
if (
  path === "/api/instructor/booking-complete" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ? AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "講師権限がありません"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const bookingId = Number(data?.booking_id);

  if (
    !Number.isSafeInteger(bookingId) ||
    bookingId < 1
  ) {
    return json({
      error: "予約番号が正しくありません"
    }, 400);
  }

  const result = await env.DB.prepare(`
    UPDATE bookings

    SET status = 'completed'

    WHERE id = ?
    AND status = 'confirmed'

    AND EXISTS (

      SELECT 1

      FROM schedules s

      JOIN lessons l
        ON l.id = s.lesson_id

      WHERE s.id = bookings.schedule_id

      AND l.instructor_id = ?

      AND julianday('now') >= julianday(
        s.start_at,
        '+' || l.duration || ' minutes'
      )

    )

  `).bind(
    bookingId,
    instructor.id
  ).run();

  if (!result.meta.changes) {

    return json({
      error: "この予約はまだ完了処理できません"
    }, 409);

  }

  return json({
    success: true,
    message: "レッスンを完了しました"
  });

}
      // 通知一覧・未読件数の取得
if (
  path === "/api/notifications" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const result = await env.DB.prepare(`
    SELECT
      id,
      booking_id,
      type,
      title,
      message,
      is_read,
      created_at
    FROM notifications
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 100
  `).bind(user.id).all();

  const unread = await env.DB.prepare(`
    SELECT COUNT(*) AS count
    FROM notifications
    WHERE user_id = ?
    AND is_read = 0
  `).bind(user.id).first();

  return json({
    success: true,
    notifications: result.results,
    unread_count: Number(unread?.count || 0)
  });

}


// 通知を個別に既読にする
if (
  path === "/api/notifications/read" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {

    data = await request.json();

  } catch {

    return json({
      error: "入力内容が正しくありません"
    }, 400);

  }

  const notificationId = Number(
    data?.notification_id
  );

  if (
    !Number.isSafeInteger(notificationId) ||
    notificationId < 1
  ) {

    return json({
      error: "通知番号が正しくありません"
    }, 400);

  }

  const result = await env.DB.prepare(`
    UPDATE notifications
    SET is_read = 1
    WHERE id = ?
    AND user_id = ?
  `).bind(
    notificationId,
    user.id
  ).run();

  if (!result.meta.changes) {

    return json({
      error: "通知が見つかりません"
    }, 404);

  }

  return json({
    success: true,
    message: "既読にしました"
  });

}


// すべての通知を既読にする
if (
  path === "/api/notifications/read-all" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {

    return json({
      error: "不正なリクエストです"
    }, 403);

  }

  await env.DB.prepare(`
    UPDATE notifications
    SET is_read = 1
    WHERE user_id = ?
    AND is_read = 0
  `).bind(user.id).run();

  return json({
    success: true,
    message: "すべて既読にしました"
  });

}
      // 講師プロフィール取得・編集
if (
  path === "/api/instructor/profile" &&
  (method === "GET" || method === "POST")
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT
      id,
      display_name,
      profile,
      qualification,
      photo_url,
      specialties
    FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師専用です"
    }, 403);
  }

  if (method === "GET") {

    return json({
      success: true,
      instructor
    });

  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const displayName = String(
    data?.display_name || ""
  ).trim();

  const profile = String(
    data?.profile || ""
  ).trim();

  const qualification = String(
    data?.qualification || ""
  ).trim();

  const specialties = String(
    data?.specialties || ""
  ).trim();

  const photoUrl = String(
    data?.photo_url || ""
  ).trim();

  if (
    !displayName ||
    displayName.length > 80 ||
    profile.length > 3000 ||
    qualification.length > 1000 ||
    specialties.length > 500 ||
    photoUrl.length > 2000
  ) {

    return json({
      error: "入力内容または文字数を確認してください"
    }, 400);

  }

  if (photoUrl) {

    try {

      const photo = new URL(photoUrl);

      if (
        photo.protocol !== "https:" ||
        photo.username ||
        photo.password
      ) {
        throw new Error();
      }

    } catch {

      return json({
        error: "写真はHTTPSの画像URLを入力してください"
      }, 400);

    }

  }

  const result = await env.DB.prepare(`
    UPDATE instructors
    SET
      display_name = ?,
      profile = ?,
      qualification = ?,
      specialties = ?,
      photo_url = ?
    WHERE id = ?
    AND user_id = ?
    AND approved = 1
  `).bind(
    displayName,
    profile,
    qualification,
    specialties,
    photoUrl,
    instructor.id,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "プロフィールを更新できませんでした"
    }, 409);
  }

  return json({
    success: true,
    message: "プロフィールを保存しました"
  });

}


// お客様向け講師一覧
if (
  path === "/api/instructors" &&
  method === "GET"
) {

  const result = await env.DB.prepare(`
    SELECT
      i.id,
      i.display_name,
      i.profile,
      i.qualification,
      i.specialties,
      i.photo_url,

      (
        SELECT COUNT(*)
        FROM lessons l
        WHERE l.instructor_id = i.id
        AND l.active = 1
      ) AS lesson_count

    FROM instructors i
    WHERE i.approved = 1
    ORDER BY i.id DESC
    LIMIT 100
  `).all();

  return json({
    success: true,
    instructors: result.results
  });

}


// お客様向け講師詳細
if (
  path === "/api/instructor-detail" &&
  method === "GET"
) {

  const instructorId = Number(
    url.searchParams.get("id")
  );

  if (
    !Number.isSafeInteger(instructorId) ||
    instructorId < 1
  ) {

    return json({
      error: "講師番号が正しくありません"
    }, 400);

  }

  const instructor = await env.DB.prepare(`
    SELECT
      id,
      display_name,
      profile,
      qualification,
      specialties,
      photo_url
    FROM instructors
    WHERE id = ?
    AND approved = 1
  `).bind(instructorId).first();

  if (!instructor) {

    return json({
      error: "講師が見つかりません"
    }, 404);

  }

  const lessons = await env.DB.prepare(`
    SELECT
      id,
      title,
      description,
      lesson_type,
      duration,
      price,
      is_trial
    FROM lessons
    WHERE instructor_id = ?
    AND active = 1
    ORDER BY id DESC
  `).bind(instructorId).all();

  return json({
    success: true,
    instructor,
    lessons: lessons.results
  });

}
      // ログアウト
      if (path === "/api/logout" &&
          method === "POST") {

        const token = cookieToken(request);

        if (token) {
          await env.DB.prepare(`
            DELETE FROM sessions
            WHERE token_hash = ?
          `).bind(await digest(token)).run();
        }

        return json({
          success: true
        }, 200, {
          "Set-Cookie":
            "linen_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"
        });
      }

      return json({
        error: "Not found"
      }, 404);

    } catch (error) {
      console.error(error);

      return json({
        success: false,
        error: "処理に失敗しました"
      }, 500);
    }
  }
};

})();
const core=(()=>{
const {handleLinenSingle,linenSingleRoute,linenSingleWebhookPath,linenSingleEnabled}=QA_S; const {routeLinenMonthlyStripe}=QA_B; const {listMonthlyBalance,reserveMonthly,MonthlyError}=QA_M;

const encoder = new TextEncoder();

function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function digest(value) {
  return hex(await crypto.subtle.digest(
    "SHA-256", encoder.encode(value)
  ));
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: encoder.encode(salt),
    iterations: 100000,
    hash: "SHA-256"
  }, key, 256);

  return hex(bits);
}

function cookieToken(request) {
  return (request.headers.get("Cookie") || "")
    .match(/(?:^|;\s*)linen_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

async function currentUser(request, env) {
  const token = cookieToken(request);
  if (!token) return null;

  return env.DB.prepare(`
    SELECT u.id, u.name, u.email, u.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
    AND s.expires_at > ?
  `).bind(
    await digest(token),
    new Date().toISOString()
  ).first();
}

async function loginSession(env, userId, remember = true) {
  const token = hex(
    crypto.getRandomValues(new Uint8Array(32))
  );

  const expires = new Date(
    Date.now() + 7 * 86400000
  ).toISOString();

  await env.DB.prepare(`
    INSERT INTO sessions
    (token_hash, user_id, expires_at)
    VALUES (?, ?, ?)
  `).bind(
    await digest(token), userId, expires
  ).run();

  return `linen_session=${token}; Path=/; HttpOnly; Secure; SameSite=Strict${remember ? '; Max-Age=604800' : ''}`;
}
async function sendEmail(env, to, subject, html) {
  const response = await fetch(
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [to],
        subject,
        html
      })
    }
  );

  if (!response.ok) {
    throw new Error("メール送信に失敗しました");
  }

  return await response.json();
}
return {
  currentUser,
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      if (path === "/api/health") {
        await env.DB.prepare("SELECT 1").first();

        return json({
          success: true,
          app: "linen",
          database: "connected"
        });
      }

      if(path==='/legal-contract.html'||path==='/legal-qa-panel.js'){
        if(method!=='GET'||url.origin!==PRODUCTION_ORIGIN)return json({error:'準備中'},404);
        return new Response(path==='/legal-contract.html'?"<!doctype html><html lang=\"ja\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex,nofollow\"><title>Linen・契約／規約同意</title><style>body{margin:0;background:#faf8f4;color:#433f38;font:16px/1.8 sans-serif}main{max-width:760px;margin:auto;padding:18px}button,input{font:inherit;margin:6px;padding:7px}label{display:block}a{color:#594c40}</style><main><p>現在有効な契約書・規約をご確認のうえ、本人として署名・同意してください。</p><nav><a href=\"/app.html\">会員ページ</a> ｜ <a href=\"?kind=contract-instructor\">講師契約</a> ｜ <a href=\"?kind=terms\">受講者規約</a></nav><div id=\"pane\"></div></main><script src=\"/legal-qa-panel.js\"></script></html>":"// Contract signature page; original four HTML assets remain byte-for-byte.\nfunction mountLinenContract(root,{request=fetch,document:doc=root.ownerDocument,kind='contract-instructor'}={}){\n const termsOnly=kind==='terms';\n const elem=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e};\n const status=elem('p','書類を確認しています。');status.setAttribute('role','status');status.setAttribute('aria-live','polite');\n const paper=elem('iframe');paper.setAttribute('title',termsOnly?'利用規約の全文':'署名対象書類の全文');paper.setAttribute('sandbox','');paper.style.width='100%';paper.style.height='55vh';paper.style.border='1px solid #ddd';\n const meta=elem('p');let name=null,nameLabel=null;\n if(!termsOnly){name=elem('input');name.type='text';name.autocomplete='name';name.maxLength=150;name.required=true;nameLabel=elem('label','登録氏名（本人）');nameLabel.append(name);}\n const checked=elem('input');checked.type='checkbox';const checkLabel=elem('label',termsOnly?' 利用規約の全文を読み、同意します。':' 書類の全文を読み、同意します。');checkLabel.prepend(checked);\n const submit=elem('button',kind==='terms'?'利用規約に同意する':'電子署名する');submit.type='button';submit.disabled=true;\n const copy=elem('button',termsOnly?'同意控えを保存する':'署名控えを保存する');copy.type='button';copy.hidden=true;\n const sourceCopy=elem('button',termsOnly?'同意対象の原文HTMLを保存する':'署名対象の原文HTMLを保存する');sourceCopy.type='button';sourceCopy.hidden=true;\n const controls=elem('section');controls.hidden=true;if(nameLabel)controls.append(nameLabel);controls.append(checkLabel,submit);\n const history=elem('select');history.setAttribute('aria-label',termsOnly?'過去に同意した利用規約':'過去に署名した書類');const histLabel=elem('label',termsOnly?'同意履歴：':'署名履歴：');histLabel.append(history);histLabel.hidden=true;\n const openHistory=elem('button',termsOnly?'同意控えを表示':'署名控えを表示');openHistory.type='button';openHistory.hidden=true;\n const back=elem('button','現在の書類に戻る');back.type='button';back.hidden=true;\n root.replaceChildren(elem('h2',kind==='terms'?'受講者利用規約への同意':'講師向け電子契約書'),status,meta,paper,controls,copy,sourceCopy,histLabel,openHistory,back);\n let active=null,signed=null,busy=false;\n const sync=()=>submit.disabled=busy||!active||!active.can_sign||!checked.checked||(!termsOnly&&!name.value.trim());\n checked.addEventListener('change',sync);if(name)name.addEventListener('input',sync);\n const query='?kind='+encodeURIComponent(kind),get=path=>request('/api/legal/'+path,{credentials:'same-origin',cache:'no-store'});\n const present=row=>{paper.srcdoc=row.body}; // sandbox has no scripts, forms, popups, or same-origin privilege; exact original.\n async function populate(){\n   try{const res=await get('history'+query);if(!res.ok)return;const rows=(await res.json()).versions||[];history.replaceChildren();\n   for(const row of rows){const opt=elem('option',row.version+'　'+row.signed_at);opt.value=row.version;history.append(opt)}\n   histLabel.hidden=!rows.length;openHistory.hidden=!rows.length;}catch{}\n }\n async function load(){\n   active=null;signed=null;busy=false;submit.textContent=termsOnly?'利用規約に同意する':'電子署名する';controls.hidden=true;copy.hidden=true;sourceCopy.hidden=true;paper.srcdoc='';meta.textContent='';checked.checked=false;if(name)name.value='';back.hidden=true;sync();\n   await populate();\n   try{\n     const res=await get('document'+query);\n     if(!res.ok){status.textContent='書類は準備中、または閲覧権限がありません。会員ページでログインしてください。';return;}\n     active=await res.json();present(active);status.textContent='版：'+active.version+'　適用日：2026年12月25日';meta.textContent='会員番号（会員ID）：'+active.member_number;\n     const old=await get('copy'+query+'&version='+encodeURIComponent(active.version));\n     if(old.ok){const row=await old.json();if(!termsOnly&&active.role_sync_required===true&&active.can_sign&&row.sha256===active.sha256){status.textContent='署名済み契約（控えは変更されません）。講師アカウントの状態を更新するため本人確認を行ってください。';submit.textContent='署名済み契約を確認・講師アカウントを更新する';controls.hidden=false;sync();return;}showSigned(row);return;}\n     if(!active.can_sign){status.textContent+=termsOnly?'　12月25日から同意受付':'　12月25日から署名受付';return;}\n     controls.hidden=false;sync();\n   }catch{status.textContent='書類を確認できません。'}\n }\n function signedTime(row){try{return new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',dateStyle:'long',timeStyle:'medium'}).format(new Date(row.signed_at))}catch{return row.signed_at}}\n function showSigned(row){\n   signed=row;active=null;controls.hidden=true;copy.hidden=false;sourceCopy.hidden=false;present(row);\n   status.textContent=(termsOnly?'同意済み　版：':'署名済み　版：')+row.version+'　日時：'+signedTime(row);\n   meta.textContent=(termsOnly?'':'署名者：'+row.signer_name+'　')+'会員番号（会員ID）：'+row.member_number+'　SHA-256：'+row.sha256;sync();\n }\n submit.addEventListener('click',async()=>{\n   if(submit.disabled||!active)return;\n   busy=true;sync();\n   try{\n     const res=await request('/api/legal/assent'+query,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},\n         body:JSON.stringify({version:active.version,sha256:active.sha256,agreed:checked.checked,...(termsOnly?{}:{name:name.value})})});\n     if(res.status===409){await load();status.textContent+=termsOnly?'　規約の版または同意条件を再確認してください。':'　書類版または署名条件を再確認してください。';return;}\n     if(!res.ok){status.textContent=termsOnly?'同意を保存できません。チェックをご確認ください。':'署名を保存できません。登録氏名・同意をご確認ください。';return;}\n     showSigned(await res.json());await populate();\n   }catch{status.textContent=termsOnly?'同意結果が確認できません。画面を再読み込みして控えをご確認ください。':'署名結果が確認できません。画面を再読み込みして控えをご確認ください。';}\n   finally{busy=false;sync();}\n });\n openHistory.addEventListener('click',async()=>{\n   try{const r=await get('copy'+query+'&version='+encodeURIComponent(history.value));if(r.ok){showSigned(await r.json());back.hidden=false;}else status.textContent='指定した控えが見つかりません。';}catch{status.textContent='控えを確認できません。';}\n });\n back.addEventListener('click',load);\n function download(contents,type,filename){const blob=new Blob([contents],{type});const url=URL.createObjectURL(blob);const a=elem('a');a.href=url;a.download=filename;root.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}\n sourceCopy.addEventListener('click',()=>{if(signed)download(signed.body,'text/html;charset=utf-8','Linen-'+kind+'-'+signed.version+'-original.html')});\n copy.addEventListener('click',()=>{\n   if(!signed)return;\n   // Evidence includes the untouched HTML as a separately escaped payload and SHA-256.\n   download('\\ufeff'+signed.title+'\\n版：'+signed.version+'\\nSHA-256：'+signed.sha256+(termsOnly?'\\n同意方法：ログイン済み会員本人のチェック＋同意ボタン':'\\n署名者：'+signed.signer_name)+'\\n会員番号（会員ID）：'+signed.member_number+(termsOnly?'\\n同意日時（UTC）：':'\\n署名日時（UTC）：')+signed.signed_at+(termsOnly?'\\n同意日時（JST）：':'\\n署名日時（JST）：')+signedTime(signed)+(termsOnly?'\\n\\n同意対象の原文HTML（UTF-8）\\n':'\\n\\n署名対象の原文HTML（UTF-8）\\n')+signed.body,'text/plain;charset=utf-8','Linen-'+kind+'-'+signed.version+'-record.txt');\n });\n return {load};\n}\n\nmountLinenContract(document.getElementById(\"pane\"),{kind:new URLSearchParams(location.search).get(\"kind\")===\"terms\"?\"terms\":\"contract-instructor\"}).load();",{headers:{'Content-Type':path.endsWith('.html')?'text/html; charset=utf-8':'application/javascript; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; frame-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}});
      }
      if (!path.startsWith("/api/")) {
        return env.ASSETS.fetch(request);
      }

      // Do not activate any sandbox processor by changing live environment variables.
      const linenSandbox = liveReady(env)&&url.origin===PRODUCTION_ORIGIN;
      const linenMonthly = linenSandbox;
      const linenUnlimited = linenSandbox;
      if (linenSandbox && linenSingleRoute(path)) {
        return handleLinenSingle(request, env, path === linenSingleWebhookPath ? null : await currentUser(request,env));
      }
      if (linenMonthly && path.startsWith("/api/linen-subscription/")) {
        return routeLinenMonthlyStripe(request,env,{authenticatedMember:async(req,e)=>{
          const user=await currentUser(req,e);
          return user?.role==="customer" ? user : null;
        }});
      }

      if (method === "POST") {
        if (
          request.headers.get("Origin") !== url.origin ||
          !request.headers.get("Content-Type")
            ?.includes("application/json")
        ) {
          return json({
            error: "不正なリクエストです"
          }, 403);
        }
      }

      if(path.startsWith('/api/legal/'))return QA_L.routeLegal(request,env,currentUser);
      if (path === "/api/linen-options" && method === "GET") {
        if(!linenSandbox) return json({single:false,monthly:false});
        const lessonId=Number(url.searchParams.get("lesson_id"));
        if(!Number.isSafeInteger(lessonId)||lessonId<1) return json({error:"レッスンを選択してください"},400);
        const lesson=await env.DB.prepare(`SELECT l.id,l.price,l.is_trial,l.lesson_type FROM lessons l
          JOIN instructors i ON i.id=l.instructor_id WHERE l.id=? AND l.active=1 AND i.approved=1`).bind(lessonId).first();
        if(!lesson) return json({error:"公開中のレッスンが見つかりません"},404);
        const user=await currentUser(request,env);
        const signedIn=user?.role==="customer";
        const monthly=Boolean(linenMonthly&&lesson.is_trial===0&&await env.DB.prepare(
          "SELECT 1 FROM linen_monthly_eligible_lessons WHERE lesson_id=? AND enabled=1").bind(lessonId).first());
        const remaining=monthly&&signedIn?(await listMonthlyBalance(env.DB,{memberId:user.id})).remaining:0;
        const single=linenSingleEnabled(env,url.origin)&&lesson.is_trial===0&&lesson.lesson_type!=="monthly"&&lesson.price>=50;
        const result={single,monthly,remaining,signed_in:signedIn};
        if(linenUnlimited&&signedIn&&lesson.is_trial===0){
          const enabled=await env.DB.prepare(
            "SELECT 1 FROM linen_monthly_eligible_lessons WHERE lesson_id=? AND enabled=1").bind(lessonId).first();
          if(enabled)result.unlimited=(await QA_U.status(env.DB,{memberId:user.id})).active;
        }
        return json(result);
      }
      if (linenMonthly && path === "/api/linen-monthly/balance" && method === "GET") {
        const user=await currentUser(request,env);
        if(user?.role!=="customer")return json({error:"ログインしてください"},401);
        const {remaining,periods}=await listMonthlyBalance(env.DB,{memberId:user.id});
        return json({remaining,periods:periods.map(({period_end,remaining})=>({period_end,remaining}))});
      }
      if (linenMonthly && path === "/api/linen-monthly/book" && method === "POST") {
        const user=await currentUser(request,env);
        if(user?.role!=="customer")return json({error:"ログインしてください"},401);
        const payload=await request.json().catch(()=>null);
        if(!payload) return json({error:"予約情報が正しくありません"},400);
        try{
          const result=await reserveMonthly(env.DB,{memberId:user.id,scheduleId:payload.schedule_id,requestId:payload.request_id});
          if(result.cancelled)return json({error:"この予約はキャンセル済みです"},409);
          return json({success:true,booking_id:result.bookingId});
        }catch(e){
          if(!(e instanceof MonthlyError))throw e;
          if(e.code==="invalid_input")return json({error:"予約情報が正しくありません"},400);
          return json({error:e.code==="no_credit"?"有効な残り回数がないか、予約日が利用期間外です。":"予約できない枠です。空き状況をご確認ください。"},409);
        }
      }

      if(linenSandbox&&((path==="/api/linen-cancellation/quote"&&method==="GET")||(path==="/api/linen-cancellation/commit"&&method==="POST"))){
        if(!await QA_C.enabled(env.DB))return json({error:"検証準備中"},404);
        return QA_C.handle(request,env,await currentUser(request,env),path);
      }
      if(linenUnlimited&&path==="/api/linen-unlimited/book"&&method==="POST"){
        const user=await currentUser(request,env);
        if(user?.role!=="customer")return json({error:"お客様としてログインしてください"},401);
        const data=await request.json().catch(()=>null);
        if(!data)return json({error:"予約情報が正しくありません"},400);
        try{
          const r=await QA_U.book(env.DB,{memberId:user.id,scheduleId:data.schedule_id,requestId:data.request_id});
          return json({success:true,booking_id:r.bookingId});
        }catch(error){
          if(String(error?.message).includes('gross75_booking_basis_required'))return json({error:"担当講師の新契約確認が必要です。近日の別の枠をご確認ください。"},409);
          const messages={invalid_input:"予約情報が正しくありません",no_entitlement:"この日時に使える通い放題プランがありません。",
            daily_limit:"この日は通い放題ですでに予約しています。",unavailable:"この枠は予約できません。空き状況をご確認ください。",
            request_conflict:"予約内容が変わりました。予約一覧をご確認ください。",cancelled:"この予約はキャンセル済みです。新しく予約してください。"};
          if(!Object.hasOwn(messages,error?.code))throw error;
          return json({error:messages[error.code]},error.code==="invalid_input"?400:409);
        }
      }
      if(linenUnlimited&&path==="/api/instructor/lesson-earnings"&&method==="GET"){
        const user=await currentUser(request,env);
        if(!user)return json({error:"ログインしてください"},401);
        const instructor=await env.DB.prepare("SELECT id FROM instructors WHERE user_id=? AND approved=1").bind(user.id).first();
        if(!instructor)return json({error:"講師権限がありません"},403);
        const month=url.searchParams.get("month");
        if(!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(month||""))return json({error:"集計月が正しくありません"},400);
        const unlimited=await QA_E.listMonthlyEarnings(env.DB,{instructorId:instructor.id,month});
        const {results}=await env.DB.prepare(`SELECT plan,COUNT(*) AS attended_count,SUM(amount_hundredths) AS amount_hundredths
          FROM linen_paid_attendance_earnings e WHERE instructor_id=? AND jst_day>=?||'-01' AND jst_day<=?||'-31' AND NOT EXISTS(SELECT 1 FROM linen_operator_no_lesson n WHERE n.booking_id=e.booking_id)
          GROUP BY plan`).bind(instructor.id,month,month).all();
        const rows=[...results,{plan:"unlimited",attended_count:unlimited.attended_count,amount_hundredths:100*unlimited.amount_yen}];
        if(await QA_C.enabled(env.DB)){
          const c=await env.DB.prepare("SELECT COUNT(*) AS cancellation_count,COALESCE(SUM(teacher_hundredths),0) AS amount_hundredths FROM linen_booking_cancellations c WHERE instructor_id=? AND plan='monthly4' AND teacher_hundredths>0 AND jst_day>=?||'-01' AND jst_day<=?||'-31' AND NOT EXISTS(SELECT 1 FROM linen_operator_no_lesson n WHERE n.booking_id=c.booking_id)").bind(instructor.id,month,month).first();
          rows.push({plan:"monthly4_cancel",attended_count:0,...c});
        }
        return json({month,rows,total_hundredths:rows.reduce((sum,item)=>sum+item.amount_hundredths,0)});
      }
if(path==="/api/instructor/new-earning-records"){
  if(!linenSandbox||method!=="GET")return json({error:"対象外です"},404);
  const user=await currentUser(request,env);
  if(user?.role!=="instructor")return json({error:"講師本人としてログインしてください"},403);
  const i=await env.DB.prepare("SELECT id FROM instructors WHERE user_id=? AND approved=1").bind(user.id).first();
  if(!i)return json({error:"講師権限がありません"},403);
  const month=url.searchParams.get("month");
  if(!/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month||"")||[...url.searchParams.keys()].some(k=>k!=="month"))return json({error:"集計月が正しくありません"},400);
  if(!await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='view' AND name='linen_gross75_preview_lines'").first())return json({error:"準備中"},503);
  const {results}=await env.DB.prepare("SELECT jst_day,source,amount_hundredths,review_state FROM linen_gross75_preview_lines WHERE instructor_id=? AND substr(jst_day,1,7)=? ORDER BY jst_day,booking_id").bind(i.id,month).all();
  return json({month,rows:results,settlement_eligible:false,willSend:false});
}
// Local candidate: read only, never invokes Stripe or writes D1.
if(path==="/api/instructor/monthly-settlement"){
  return json({error:"対象外です"},404); // Formal settlement is outside the payment intake release.
  const user=await currentUser(request,env);
  if(!user)return json({error:"ログインしてください"},401);
  if(user.role!=="instructor")return json({error:"講師権限がありません"},403);
  const instructor=await env.DB.prepare("SELECT id FROM instructors WHERE user_id=? AND approved=1").bind(user.id).first();
  if(!instructor)return json({error:"講師権限がありません"},403);
  const month=url.searchParams.get("month");
  if(!/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month||"")||url.searchParams.has("instructor_id"))return json({error:"集計月が正しくありません"},400);
  const schemas=await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name IN ('linen_monthly_settlement_statements','linen_monthly_settlement_lines','linen_monthly_settlement_transfer_jobs','linen_instructor_connect_qa_accounts','linen_settlement_all_review_lines','linen_settlement_late_review')").first();
  if(schemas?.n!==6)return json({error:"精算機能は準備中です"},503);
  const i=instructor.id;
  // One read-only statement, one consistent SQLite snapshot. No customer names, Stripe account IDs,
  // bank details, payment IDs, approval references, or other instructors' data are returned.
  const result=await env.DB.prepare(`WITH scoped AS (
    SELECT (SELECT snapshot_id FROM linen_monthly_settlement_statements WHERE instructor_id=?1 AND month=?2) AS sid
  )
  SELECT
    COALESCE((SELECT SUM(amount_hundredths) FROM linen_settlement_earning_lines WHERE instructor_id=?1 AND substr(jst_day,1,7)=?2),0) AS known_hundredths,
    (SELECT COUNT(*) FROM linen_settlement_all_review_lines WHERE instructor_id=?1 AND substr(jst_day,1,7)=?2) AS review_count,
    (SELECT COUNT(*) FROM linen_settlement_late_review WHERE instructor_id=?1 AND substr(jst_day,1,7)=?2) AS late_count,
    (SELECT COUNT(*) FROM linen_settlement_all_review_lines WHERE instructor_id=?1 AND substr(jst_day,1,7)<?2) +
    (SELECT COUNT(*) FROM linen_settlement_late_review WHERE instructor_id=?1 AND substr(jst_day,1,7)<?2) AS prior_review_count,
    date(?2||'-01','+1 month','+14 days') AS due_jst,
    CASE WHEN date('now','+9 hours')>=date(?2||'-01','+1 month') THEN 1 ELSE 0 END AS month_closed,
    s.earned_hundredths,s.prior_carry_hundredths,s.payout_yen,s.next_carry_hundredths,
    j.phase AS transfer_phase,CASE WHEN a.enabled=1 THEN 'mapped' ELSE 'unverified' END AS destination_status,
    COALESCE((SELECT json_group_array(json_object('day',jst_day,'source',source,'amount_hundredths',amount_hundredths))
      FROM (SELECT jst_day,source,amount_hundredths FROM linen_monthly_settlement_lines WHERE instructor_id=?1 AND snapshot_id=scoped.sid ORDER BY jst_day,booking_id)), '[]') AS frozen_lines,
    COALESCE((SELECT json_group_array(json_object('day',jst_day,'source',source,'amount_hundredths',amount_hundredths))
      FROM (SELECT jst_day,source,amount_hundredths FROM linen_settlement_earning_lines WHERE instructor_id=?1 AND substr(jst_day,1,7)=?2 ORDER BY jst_day,booking_id)), '[]') AS preview_lines
    FROM scoped
    LEFT JOIN linen_monthly_settlement_statements s ON s.snapshot_id=scoped.sid AND s.instructor_id=?1
    LEFT JOIN linen_monthly_settlement_transfer_jobs j ON j.snapshot_id=s.snapshot_id
    LEFT JOIN linen_instructor_connect_qa_accounts a ON a.instructor_id=?1 AND a.sandbox_only=1`).bind(i,month).first();
  if(!result)return json({error:"集計できませんでした"},503);
  const {frozen_lines,preview_lines,...safe}=result;
  const finalized=safe.earned_hundredths!==null;
  const review=safe.review_count>0||safe.late_count>0||safe.prior_review_count>0;
  const status=safe.transfer_phase==="succeeded"?(review?"sent_review":"sent"):
    review?"review":safe.transfer_phase==="sending"?"reconciling":safe.transfer_phase==="review"?"review":
    safe.transfer_phase==="ready"?"approved":finalized?(safe.payout_yen===0?"carried":"finalized"):"preview";
  return json({month,...safe,finalized,status,lines:JSON.parse(finalized?frozen_lines:preview_lines)});
}

      // 会員登録
      if (path === "/api/register" &&
          method === "POST") {

        const data = await request.json();

        const name = String(data.name || "").trim();
        const email = String(data.email || "")
          .trim().toLowerCase();
        const password = String(data.password || "");

        if (
          !name || name.length > 100 ||
          email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          password.length < 12 ||
          password.length > 128
        ) {
          return json({
            error: "入力内容を確認してください。パスワードは12文字以上です。"
          }, 400);
        }

        const salt = hex(
          crypto.getRandomValues(new Uint8Array(16))
        );

        const hash = await hashPassword(password, salt);

        const result = await env.DB.prepare(`
          INSERT INTO users
          (name, email, password_hash, role)
          VALUES (?, ?, ?, 'customer')
          ON CONFLICT(email) DO NOTHING
        `).bind(
          name, email, salt + ":" + hash
        ).run();

        if (!result.meta.changes) {
          return json({
            error: "この情報では登録できません"
          }, 409);
        }

        const cookie = await loginSession(
          env, result.meta.last_row_id
        );

        return json({
          success: true,
          message: "会員登録が完了しました"
        }, 201, {
          "Set-Cookie": cookie
        });
      }
// パスワード再設定メール
if (path === "/api/password/forgot" && method === "POST") {
  if (request.headers.get("Origin") !== url.origin) {
    return json({ error: "許可されていない操作です" }, 403);
  }

  const data = await request.json();
  const email = String(data.email || "").trim().toLowerCase();

  const message = "登録済みの場合、再設定メールが送信されます。";

  if (!email || email.length > 254) {
    return json({ success: true, message });
  }

  const user = await env.DB.prepare(
    "SELECT id, email FROM users WHERE email = ?"
  ).bind(email).first();

  if (user) {
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const tokenHash = await digest(token);
    const expires = new Date(Date.now() + 1800000).toISOString();

    const result = await env.DB.prepare(`
      INSERT INTO password_resets
      (token_hash, user_id, expires_at)
      SELECT ?, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM password_resets
        WHERE user_id = ?
        AND created_at > datetime('now', '-5 minutes')
      )
    `).bind(tokenHash, user.id, expires, user.id).run();

    if (result.meta.changes > 0) {
      const link = "https://linen-yoga.emikurekura.workers.dev/reset-password.html#" + token;

      try {
        await sendEmail(
          env,
          user.email,
          "linen｜パスワード再設定",
          `<h2>linen</h2>
          <p>パスワード再設定のお申し込みを受け付けました。</p>
          <p><a href="${link}">パスワードを再設定する</a></p>
          <p>有効期限は30分です。</p>
          <p>お心当たりがない場合は、このメールを破棄してください。</p>`
        );
      } catch {
        console.error("Password reset email failed");
      }
    }
  }

  return json({ success: true, message });
}

// 新しいパスワードの登録
if (path === "/api/password/reset" && method === "POST") {
  if (request.headers.get("Origin") !== url.origin) {
    return json({ error: "許可されていない操作です" }, 403);
  }

  const data = await request.json();
  const token = String(data.token || "");
  const password = String(data.password || "");

  if (password.length < 12 || password.length > 128) {
    return json({
      error: "パスワードは12〜128文字で入力してください"
    }, 400);
  }

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return json({ error: "無効な再設定リンクです" }, 400);
  }

  const tokenHash = await digest(token);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await hashPassword(password, salt);
  const now = new Date().toISOString();

  const validToken = `
    SELECT user_id FROM password_resets
    WHERE token_hash = ?
    AND used_at IS NULL
    AND expires_at > ?
  `;

  const results = await env.DB.batch([
    env.DB.prepare(`
      UPDATE users SET password_hash = ?
      WHERE id IN (${validToken})
    `).bind(salt + ":" + hash, tokenHash, now),

    env.DB.prepare(`
      DELETE FROM sessions
      WHERE user_id IN (${validToken})
    `).bind(tokenHash, now),

    env.DB.prepare(`
      UPDATE password_resets SET used_at = ?
      WHERE used_at IS NULL
      AND user_id IN (${validToken})
    `).bind(now, tokenHash, now)
  ]);

  if (!results[0].meta.changes) {
    return json({
      error: "リンクが無効、または有効期限切れです"
    }, 400);
  }

  return json({
    success: true,
    message: "パスワードを変更しました"
  });
}
      // ログイン
      if (path === "/api/login" &&
          method === "POST") {

        const data = await request.json();

        const email = String(data.email || "")
          .trim().toLowerCase();
        const password = String(data.password || "");

        if (email.length > 254 ||
            password.length > 128) {
          return json({
            error: "入力内容を確認してください"
          }, 400);
        }

        const user = await env.DB.prepare(`
          SELECT * FROM users WHERE email = ?
        `).bind(email).first();

        const [salt, stored] = (
          user?.password_hash ||
          "00000000000000000000000000000000:" +
          "0".repeat(64)
        ).split(":");

        const hash = await hashPassword(password, salt);

        const valid = crypto.subtle.timingSafeEqual(
          encoder.encode(hash),
          encoder.encode(stored)
        );

        if (!user || !valid) {
          return json({
            error: "メールアドレスまたはパスワードが違います"
          }, 401);
        }

        const cookie = await loginSession(
  env,
  user.id,
  user.role === "admin" ? data.remember === true : true
);

        return json({
          success: true,
          name: user.name,
          role: user.role
        }, 200, {
          "Set-Cookie": cookie
        });
      }

      // マイページ
      if (path === "/api/me" &&
          method === "GET") {

        const user = await currentUser(request, env);

        if (!user) {
          return json({
            error: "ログインしてください"
          }, 401);
        }

        return json({
          success: true,
          user
        });
      }

      // 管理者専用API
      if (path.startsWith("/api/admin/") &&
    path !== "/api/admin/instructors" &&
    path !== "/api/admin/instructors/review") {const admin = await currentUser(request, env);

        if (!admin) {
          return json({
            error: "ログインしてください"
          }, 401);
        }

        if (admin.role !== "admin") {
          return json({
            error: "管理者権限がありません"
          }, 403);
        }
// 管理者メール送信テスト
if (
  path === "/api/admin/test-email" &&
  method === "POST"
) {
  if (request.headers.get("Origin") !== url.origin) {
    return json({ error: "許可されていない操作です" }, 403);
  }

  try {
    await sendEmail(
      env,
      admin.email,
      "linen｜メール送信テスト",
      "<h2>linen</h2><p>メール送信テストに成功しました。</p>"
    );

    return json({
      success: true,
      message: "テストメールを送信しました"
    });
  } catch {
    return json({
      error: "メール送信に失敗しました"
    }, 500);
  }
}
        // 運営専用：開始後の返還。報酬を0にするか、変更しないかを明示記録。
        if(path==="/api/admin/monthly-credit-return" && ["GET","POST"].includes(method)){
          const headers={'Cache-Control':'no-store'};
          if(method==='POST'&&request.headers.get("Origin")!==url.origin)return json({error:'不正なリクエストです'},403,headers);
          const body=method==='POST'?await request.json().catch(()=>null):null;
          const bookingId=method==='POST'?body?.booking_id:Number(url.searchParams.get('booking_id'));
          if(!Number.isSafeInteger(bookingId)||bookingId<=0)return json({error:'予約番号が正しくありません'},400,headers);
          const lookup=()=>env.DB.prepare(`SELECT c.booking_id,c.member_id,c.grant_id,s.start_at,b.status,g.period_end,
            c.returned_at AS normal_returned_at,r.returned_at AS operator_returned_at,r.lesson_held,
            EXISTS(SELECT 1 FROM linen_operator_frozen_booking f WHERE f.booking_id=c.booking_id) AS frozen,
            CASE WHEN c.returned_at IS NULL AND r.booking_id IS NULL AND b.status IN ('confirmed','completed','cancelled')
            AND julianday(s.start_at)<=julianday('now') AND g.period_start<=unixepoch() AND g.period_end>unixepoch() THEN 1 ELSE 0 END AS can_return
            FROM linen_monthly_claims c JOIN bookings b ON b.id=c.booking_id AND b.user_id=c.member_id AND b.schedule_id=c.schedule_id
            JOIN schedules s ON s.id=c.schedule_id JOIN linen_monthly_grants g ON g.id=c.grant_id AND g.member_id=c.member_id
            LEFT JOIN linen_monthly_operator_returns r ON r.booking_id=c.booking_id WHERE c.booking_id=?`).bind(bookingId).first();
          const row=await lookup();
          if(!row)return json({error:'月4回の予約がありません'},404,headers);
          if(method==='GET')return json({success:true,booking:row},200,headers);
          if(![0,1].includes(body?.lesson_held))return json({error:'レッスンが行われたか選択してください'},400,headers);
          if(row.operator_returned_at!==null){
            if(row.lesson_held!==body.lesson_held)return json({error:'すでに別の判断で返還済みです。運営で確認してください'},409,headers);
            return json({success:true,already_returned:true,booking:row},200,headers);
          }
          const reason=typeof body?.reason==='string'?body.reason.trim():'';
          if(!reason||reason.length>500||body?.expected_member_id!==row.member_id||body?.expected_grant_id!==row.grant_id||body?.expected_start_at!==row.start_at||row.can_return!==1)return json({error:'返還条件または対象が変わりました。再確認してください'},409,headers);
          if(body.lesson_held===0&&row.frozen)return json({error:'精算が確定済みです。記録を変更せず運営で調整してください'},409,headers);
          try{
            await env.DB.prepare(`INSERT INTO linen_monthly_operator_returns(booking_id,admin_user_id,reason,lesson_held)
             SELECT c.booking_id,?,?,? FROM linen_monthly_claims c JOIN schedules s ON s.id=c.schedule_id
             WHERE c.booking_id=? AND c.member_id=? AND c.grant_id=? AND s.start_at=?
             AND NOT EXISTS(SELECT 1 FROM linen_monthly_operator_returns r WHERE r.booking_id=c.booking_id)`)
             .bind(admin.id,reason,body.lesson_held,bookingId,row.member_id,row.grant_id,row.start_at).run();
          }catch(e){if(!/linen_operator_return_not_allowed|linen_operator_frozen_settlement|UNIQUE constraint failed/.test(String(e?.message)))throw e;}
          const saved=await lookup();
          if(saved?.operator_returned_at==null||saved.lesson_held!==body.lesson_held)return json({error:'返還条件が変わりました。返還していません'},409,headers);
          return json({success:true,booking:saved},200,headers);
        }
        // 運営専用：単発の開始後全額返金／通い放題の報酬0（Stripeを直接呼ばず永続キューに登録）
        if(path==="/api/admin/lesson-not-held" && ["GET","POST"].includes(method)){
          const headers={'Cache-Control':'no-store'};
          if(method==='POST'&&request.headers.get("Origin")!==url.origin)return json({error:'不正なリクエストです'},403,headers);
          const body=method==='POST'?await request.json().catch(()=>null):null;
          const bookingId=method==='POST'?body?.booking_id:Number(url.searchParams.get('booking_id'));
          if(!Number.isSafeInteger(bookingId)||bookingId<=0)return json({error:'予約番号が正しくありません'},400,headers);
          const lookup=()=>env.DB.prepare(`SELECT b.id booking_id,b.user_id member_id,s.start_at,b.status,
            CASE WHEN o.id IS NOT NULL AND u.booking_id IS NULL AND m.booking_id IS NULL THEN 'single'
              WHEN u.booking_id IS NOT NULL AND o.id IS NULL AND m.booking_id IS NULL THEN 'unlimited' ELSE NULL END plan,
            CASE WHEN o.id IS NOT NULL THEN o.amount ELSE 0 END refund_yen,
            x.reason_code,x.recorded_at,j.phase AS refund_phase,
            EXISTS(SELECT 1 FROM linen_operator_frozen_booking f WHERE f.booking_id=b.id) AS frozen,
            CASE WHEN x.booking_id IS NULL AND c.booking_id IS NULL AND j.booking_id IS NULL
            AND NOT EXISTS(SELECT 1 FROM linen_operator_frozen_booking f WHERE f.booking_id=b.id)
            AND b.status IN('confirmed','completed') AND julianday(s.start_at)<=julianday('now')
            AND m.booking_id IS NULL AND ((o.id IS NOT NULL AND u.booking_id IS NULL AND o.user_id=b.user_id
              AND o.schedule_id=b.schedule_id AND o.state='booked' AND o.paid_at IS NOT NULL
              AND o.payment_intent GLOB 'pi_*' AND o.stripe_session_id GLOB 'cs_live_*'
              AND NOT EXISTS(SELECT 1 FROM linen_single_late_refunds z WHERE z.order_id=o.id))
              OR (u.booking_id IS NOT NULL AND o.id IS NULL AND u.member_id=b.user_id AND u.schedule_id=b.schedule_id AND u.instructor_id=l.instructor_id))
            THEN 1 ELSE 0 END can_decide
            FROM bookings b JOIN schedules s ON s.id=b.schedule_id JOIN lessons l ON l.id=s.lesson_id
            LEFT JOIN linen_single_orders o ON o.booking_id=b.id
            LEFT JOIN linen_unlimited_claims u ON u.booking_id=b.id
            LEFT JOIN linen_monthly_claims m ON m.booking_id=b.id
            LEFT JOIN linen_booking_cancellations c ON c.booking_id=b.id
            LEFT JOIN linen_cancel_refund_jobs j ON j.booking_id=b.id
            LEFT JOIN linen_operator_special_decisions x ON x.booking_id=b.id WHERE b.id=?`).bind(bookingId).first();
          const row=await lookup();
          if(!row||!row.plan)return json({error:'単発・通い放題の予約がありません'},404,headers);
          if(method==='GET')return json({success:true,booking:row},200,headers);
          if(row.recorded_at!==null)return json({success:true,already_recorded:true,booking:row},200,headers);
          const reason=typeof body?.reason==='string'?body.reason.trim():'';
          if(!['instructor_absent','disaster','connection_failure'].includes(body?.reason_code)||!reason||reason.length>500)return json({error:'理由を選び、詳細を入力してください'},400,headers);
          if(row.frozen)return json({error:'精算が確定済みです。記録を変更せず運営で調整してください'},409,headers);
          if(row.can_decide!==1||body.expected_member_id!==row.member_id||body.expected_start_at!==row.start_at||body.expected_plan!==row.plan||body.expected_refund_yen!==row.refund_yen)
            return json({error:'対象または条件が変わりました。既存取消・返金・精算がある場合は運営で照合してください'},409,headers);
          try{
            await env.DB.prepare(`INSERT INTO linen_operator_special_decisions(booking_id,admin_user_id,plan,reason_code,reason)
             SELECT b.id,?,?,?,? FROM bookings b JOIN schedules s ON s.id=b.schedule_id
             WHERE b.id=? AND b.user_id=? AND s.start_at=?
             AND NOT EXISTS(SELECT 1 FROM linen_operator_special_decisions x WHERE x.booking_id=b.id)`)
             .bind(admin.id,row.plan,body.reason_code,reason,bookingId,row.member_id,row.start_at).run();
          }catch(e){if(!/linen_operator_special|linen_operator_frozen_settlement|linen_cancel_|UNIQUE constraint failed/.test(String(e?.message)))throw e;}
          const saved=await lookup();
          if(saved?.recorded_at==null||saved.reason_code!==body.reason_code||saved.plan==='single'&&!saved.refund_phase)
            return json({error:'条件が変わりました。記録していません。運営で確認してください'},409,headers);
          return json({success:true,booking:saved},200,headers);
        }
        // 管理者専用・返金確認一覧。決済が停止中でも読み取り可能。
        if(path === "/api/admin/refunds-stopped" && method === "GET"){
          const offsetRaw=url.searchParams.get('offset')??'0';
          if(!/^(0|[1-9][0-9]{0,5})$/.test(offsetRaw))return json({error:'ページ指定が正しくありません。'},400,{'Cache-Control':'no-store'});
          const offset=Number(offsetRaw);
          const needed=await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('linen_single_orders','linen_booking_cancellations','linen_cancel_refund_jobs','linen_single_late_refunds')").first();
          if(needed?.n!==4)return json({error:'返金一覧はDB準備中です。'},503,{'Cache-Control':'no-store'});
          const {results}=await env.DB.prepare(`WITH unresolved AS (
            SELECT 'cancel' kind,j.phase,j.order_id,j.booking_id,c.member_id AS member_id,j.amount_yen,
             o.amount paid_yen,j.payment_intent,j.refund_id,c.requested_at,j.first_attempt,j.next_run,
             CASE WHEN j.phase IN('failed','review') THEN 0 ELSE 1 END priority
            FROM linen_cancel_refund_jobs j
            JOIN linen_booking_cancellations c ON c.booking_id=j.booking_id
            LEFT JOIN linen_single_orders o ON o.id=j.order_id
            WHERE j.phase IN('queued','pending','failed','review')
            UNION ALL
            SELECT 'late',j.phase,j.order_id,NULL,o.user_id,o.amount,o.amount,j.payment_intent,j.refund_id,
             o.paid_at,j.first_attempt,j.next_run,CASE WHEN j.phase='failed' THEN 0 ELSE 1 END
            FROM linen_single_late_refunds j LEFT JOIN linen_single_orders o ON o.id=j.order_id
            WHERE j.phase IN('queued','pending','failed')
            UNION ALL
            SELECT 'attention','attention',o.id,NULL,o.user_id,NULL,o.amount,o.payment_intent,NULL,
             o.paid_at,NULL,NULL,0
            FROM linen_single_orders o
            WHERE o.state='attention' AND o.booking_id IS NULL AND o.paid_at IS NOT NULL
              AND o.payment_intent GLOB 'pi_*'
              AND NOT EXISTS(SELECT 1 FROM linen_single_late_refunds j WHERE j.order_id=o.id)
              AND NOT EXISTS(SELECT 1 FROM linen_cancel_refund_jobs j WHERE j.order_id=o.id)
          )
          SELECT kind,phase,order_id,booking_id,member_id,amount_yen,paid_yen,payment_intent,refund_id,requested_at,first_attempt,next_run,priority
          FROM unresolved ORDER BY priority,COALESCE(requested_at,0) DESC,kind,order_id LIMIT 51 OFFSET ?`).bind(offset).all();
          return json({success:true,items:results.slice(0,50),offset,has_more:results.length>50},200,{'Cache-Control':'no-store'});
        }
        // ダッシュボード集計
        if (
          path === "/api/admin/dashboard" &&
          method === "GET"
        ) {

          const results = await env.DB.batch([

            env.DB.prepare(`
              SELECT COUNT(*) AS total
              FROM users
              WHERE role = 'customer'
            `),

            env.DB.prepare(`
              SELECT COUNT(*) AS total
              FROM instructors
            `),

            env.DB.prepare(`
              SELECT COUNT(*) AS total
              FROM bookings b
              JOIN schedules s
                ON s.id = b.schedule_id
              JOIN lessons l
                ON l.id = s.lesson_id
              WHERE b.status = 'confirmed'
                AND l.is_trial = 1
            `),

            env.DB.prepare(`
              SELECT COALESCE(SUM(amount), 0) AS total
              FROM payments
              WHERE status = 'paid'
              AND strftime(
                '%Y-%m', created_at, '+9 hours'
              ) = strftime(
                '%Y-%m', 'now', '+9 hours'
              )
            `)

          ]);

          return json({
            success: true,
            users: results[0].results[0].total,
            instructors: results[1].results[0].total,
            bookings: results[2].results[0].total,
            sales: results[3].results[0].total
          });
        }

        return json({
          error: "Not found"
        }, 404);
      }

// 講師プロフィール確認
if (
  url.pathname === "/api/instructor/me" &&
  request.method === "GET"
) {
  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください。"
    }, 401);
  }

  const instructor = await env.DB.prepare(
    "SELECT * FROM instructors WHERE user_id = ?"
  ).bind(user.id).first();

  return json({
    success: true,
    instructor: instructor || null
  });
}

// 講師登録申請
if (
  url.pathname === "/api/instructor/apply" &&
  request.method === "POST"
) {
  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください。"
    }, 401);
  }

  if (user.role !== "customer") {
    return json({
      error: "一般会員アカウントで申請してください。"
    }, 403);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです。"
    }, 403);
  }

  const data = await request.json();

  const displayName =
    String(data.display_name || "").trim();

  const profile =
    String(data.profile || "").trim();

  const qualification =
    String(data.qualification || "").trim();

  const photoUrl =
    String(data.photo_url || "").trim();

  if (
    !displayName ||
    !profile ||
    displayName.length > 80 ||
    profile.length > 3000 ||
    qualification.length > 1000 ||
    photoUrl.length > 2048
  ) {
    return json({
      error: "入力内容をご確認ください。"
    }, 400);
  }

  if (photoUrl) {
    try {
      const photo = new URL(photoUrl);

      if (photo.protocol !== "https:") {
        throw new Error();
      }
    } catch {
      return json({
        error: "写真はHTTPSのURLを入力してください。"
      }, 400);
    }
  }

  const result = await env.DB.prepare(`
    INSERT INTO instructors (
      user_id,
      display_name,
      profile,
      qualification,
      photo_url,
      approved,
      created_at
    )
    VALUES (?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT(user_id) DO NOTHING
  `).bind(
    user.id,
    displayName,
    profile,
    qualification,
    photoUrl,
    new Date().toISOString()
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "すでに講師登録されています。"
    }, 409);
  }

  return json({
    success: true,
    message: "講師登録を受け付けました。"
  }, 201);
}
      // 管理者：講師一覧・審査
if (
  url.pathname === "/api/admin/instructors" ||
  url.pathname === "/api/admin/instructors/review"
) {
  const user = await currentUser(request, env);

  if (!user || user.role !== "admin") {
    return json({
      error: "管理者権限が必要です。"
    }, 403);
  }

  // 講師一覧の取得
  if (
    url.pathname === "/api/admin/instructors" &&
    request.method === "GET"
  ) {
    const result = await env.DB.prepare(`
      SELECT
        instructors.*,
        users.email
      FROM instructors
      JOIN users
        ON users.id = instructors.user_id
      ORDER BY instructors.created_at DESC
    `).all();

    return json({
      success: true,
      instructors: result.results
    });
  }

  // 講師の承認・否認
  if (
    url.pathname === "/api/admin/instructors/review" &&
    request.method === "POST"
  ) {
    if (
      request.headers.get("Origin") !== url.origin
    ) {
      return json({
        error: "不正なリクエストです。"
      }, 403);
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return json({
        error: "入力内容が正しくありません。"
      }, 400);
    }

    const id = Number(data?.id);
    const action = data?.action;

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !["approve", "reject"].includes(action)
    ) {
      return json({
        error: "入力内容をご確認ください。"
      }, 400);
    }

    const approved =
      action === "approve" ? 1 : -1;

    let result;
    if(approved===1){
      if(!await QA_L.schemaReady(env.DB))return json({error:'電子契約準備中'},409);
      const d=await QA_L.active(env.DB,'contract-instructor',env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF), m=QA_L.approvalMeta;
      if(!d||Number(d.due)!==1)return json({error:'承認済みの講師契約書がありません'},409);
      [result]=await env.DB.batch([
        env.DB.prepare(`UPDATE instructors SET approved=? WHERE id=? AND approved=0 AND ${QA_L.signaturePredicate('instructors.id')}`).bind(approved,id,d.version,d.sha256,env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF,m.effective_at),
        env.DB.prepare("UPDATE users SET role='instructor' WHERE changes()=1 AND role='customer' AND id=(SELECT user_id FROM instructors WHERE id=?)").bind(id)
      ]);
      if(!result.meta.changes)return json({error:'本人署名・現行契約を確認してください'},409);
    }else{
      result=await env.DB.prepare(`UPDATE instructors SET approved=? WHERE id=? AND approved=0`).bind(approved,id).run();
    }

    if (!result.meta.changes) {
      return json({
        error: "審査対象がないか、審査済みです。"
      }, 409);
    }

    return json({
      success: true,
      message: approved === 1
        ? "講師を承認しました。"
        : "講師を否認しました。"
    });
  }

  return json({
    error: "対応していない操作です。"
  }, 405);
}// 講師専用マイページ
if (
  path === "/api/instructor/dashboard" &&
  method === "GET"
) {
  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT *
    FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  return json({
    success: true,
    name: instructor.display_name || user.name,
    approved: true
  });
}    // 講師専用レッスン管理
if (path === "/api/instructor/lessons") {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  // 自分のレッスン一覧
  if (method === "GET") {

    const result = await env.DB.prepare(`
      SELECT lessons.*
      FROM lessons
      WHERE instructor_id = ?
      ORDER BY id DESC
    `).bind(instructor.id).all();

    return json({
      success: true,
      lessons: result.results
    });
  }

  // 新しいレッスンの登録
  if (method === "POST") {

    if (request.headers.get("Origin") !== url.origin) {
      return json({
        error: "不正なリクエストです"
      }, 403);
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return json({
        error: "入力内容が正しくありません"
      }, 400);
    }

    const title = String(data?.title || "").trim();
    const description = String(data?.description || "").trim();
    const lessonType = String(data?.lesson_type || "");
    const duration = Number(data?.duration);
    const isTrial = data?.is_trial === true ? 1 : 0;
    const price = isTrial ? 0 : Number(data?.price);

    const types = [
      "personal",
      "group",
      "diet",
      "monthly"
    ];

    if (
      !title ||
      title.length > 100 ||
      description.length > 3000 ||
      !types.includes(lessonType) ||
      !Number.isInteger(duration) ||
      duration < 10 ||
      duration > 180 ||
      !Number.isInteger(price) ||
      price < 0 ||
      price > 1000000
    ) {
      return json({
        error: "入力内容をご確認ください"
      }, 400);
    }

    const result = await env.DB.prepare(`
      INSERT INTO lessons (
        instructor_id,
        title,
        description,
        lesson_type,
        duration,
        price,
        is_trial,
        active
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `).bind(
      instructor.id,
      title,
      description,
      lessonType,
      duration,
      price,
      isTrial
    ).run();

    return json({
      success: true,
      message: "レッスンを登録しました",
      lesson_id: result.meta.last_row_id
    }, 201);
  }

  return json({
    error: "対応していない操作です"
  }, 405);
}
     // 講師専用スケジュール管理
if (path === "/api/instructor/schedules") {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  // スケジュール一覧
  if (method === "GET") {

    const result = await env.DB.prepare(`
      SELECT schedules.*,
        lessons.title,
        lessons.duration,
        lessons.lesson_type
      FROM schedules
      JOIN lessons
        ON schedules.lesson_id = lessons.id
      WHERE lessons.instructor_id = ?
      ORDER BY schedules.start_at ASC
    `).bind(instructor.id).all();

    return json({
      success: true,
      schedules: result.results
    });
  }

  // 開催日時の登録
  if (method === "POST") {

    if (request.headers.get("Origin") !== url.origin) {
      return json({
        error: "不正なリクエストです"
      }, 403);
    }

    let data;

    try {
      data = await request.json();
    } catch {
      return json({
        error: "入力内容が正しくありません"
      }, 400);
    }

    const lessonId = Number(data?.lesson_id);
    const startAt = String(data?.start_at || "");
    const capacity = Number(data?.capacity);
    const meetingUrl = String(
      data?.meeting_url || ""
    ).trim();

    if (
      !Number.isInteger(lessonId) ||
      lessonId < 1 ||
      !/(Z|[+-]\d{2}:\d{2})$/.test(startAt) ||
      !Number.isFinite(Date.parse(startAt)) ||
      Date.parse(startAt) <= Date.now() ||
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > 100
    ) {
      return json({
        error: "開催日時・定員をご確認ください"
      }, 400);
    }

    if (meetingUrl) {
      try {
        const meeting = new URL(meetingUrl);

        if (
          meeting.protocol !== "https:" ||
          meeting.username ||
          meeting.password ||
          meetingUrl.length > 2000
        ) {
          throw new Error();
        }

      } catch {
        return json({
          error: "正しいHTTPSのURLを入力してください"
        }, 400);
      }
    }

    // 自分のレッスンか確認
    const lesson = await env.DB.prepare(`
      SELECT id, duration, lesson_type
      FROM lessons
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      lessonId,
      instructor.id
    ).first();

    if (!lesson) {
      return json({
        error: "レッスンが見つかりません"
      }, 404);
    }

    if (
      lesson.lesson_type === "personal" &&
      capacity !== 1
    ) {
      return json({
        error: "パーソナルレッスンの定員は1名です"
      }, 400);
    }

    const start = new Date(startAt);
    const end = new Date(
      start.getTime() +
      Number(lesson.duration) * 60000
    );

    // 開催時間の重複を防止
    const result = await env.DB.prepare(`
      INSERT INTO schedules (
        lesson_id,
        start_at,
        capacity,
        meeting_url,
        status
      )
      SELECT ?, ?, ?, ?, 'available'
      WHERE NOT EXISTS (
        SELECT 1
        FROM schedules s
        JOIN lessons l
          ON s.lesson_id = l.id
        WHERE l.instructor_id = ?
        AND s.status != 'cancelled'
        AND julianday(s.start_at) < julianday(?)
        AND (
          julianday(s.start_at)
          + l.duration / 1440.0
        ) > julianday(?)
      )
    `).bind(
      lessonId,
      start.toISOString(),
      capacity,
      meetingUrl || null,
      instructor.id,
      end.toISOString(),
      start.toISOString()
    ).run();

    if (result.meta.changes === 0) {
      return json({
        error: "同じ時間帯に別のレッスンがあります"
      }, 409);
    }

    return json({
      success: true,
      message: "スケジュールを登録しました",
      schedule_id: result.meta.last_row_id
    }, 201);
  }

  return json({
    error: "対応していない操作です"
  }, 405);
}
     // 講師専用レッスン編集・公開管理
if (path === "/api/instructor/lesson-manage") {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  if (method !== "POST") {
    return json({
      error: "対応していない操作です"
    }, 405);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const lessonId = Number(data?.lesson_id);
  const action = String(data?.action || "");

  if (!Number.isInteger(lessonId) || lessonId < 1) {
    return json({
      error: "レッスンを選択してください"
    }, 400);
  }

  const lesson = await env.DB.prepare(`
    SELECT * FROM lessons
    WHERE id = ?
    AND instructor_id = ?
  `).bind(
    lessonId,
    instructor.id
  ).first();

  if (!lesson) {
    return json({
      error: "レッスンが見つかりません"
    }, 404);
  }

  // レッスンを公開する
  if (action === "publish") {

    const schedule = await env.DB.prepare(`
      SELECT id FROM schedules
      WHERE lesson_id = ?
      AND status = 'available'
      AND julianday(start_at) > julianday('now')
      LIMIT 1
    `).bind(lessonId).first();

    if (!schedule) {
      return json({
        error: "先に開催スケジュールを登録してください"
      }, 400);
    }

    await env.DB.prepare(`
      UPDATE lessons
      SET active = 1
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      lessonId,
      instructor.id
    ).run();

    return json({
      success: true,
      message: "公開設定に変更しました"
    });
  }

  // 非公開・掲載停止
  if (
    action === "unpublish" ||
    action === "archive"
  ) {

    await env.DB.prepare(`
      UPDATE lessons
      SET active = 0
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      lessonId,
      instructor.id
    ).run();

    return json({
      success: true,
      message: "レッスンを非公開にしました"
    });
  }

  // レッスン内容を編集
  if (action === "edit") {

    const title = String(
      data?.title || ""
    ).trim();

    const description = String(
      data?.description || ""
    ).trim();

    const isTrial =
      data?.is_trial === true ? 1 : 0;

    const price =
      isTrial ? 0 : Number(data?.price);

    if (
      !title ||
      title.length > 100 ||
      description.length > 3000 ||
      !Number.isInteger(price) ||
      price < 0 ||
      price > 1000000
    ) {
      return json({
        error: "入力内容をご確認ください"
      }, 400);
    }

    // 公開中のレッスンは先に非公開にする
    if (Number(lesson.active) === 1) {
      return json({
        error: "編集する前に非公開にしてください"
      }, 409);
    }

    // 開催枠がある場合は料金変更を制限
    const schedule = await env.DB.prepare(`
      SELECT id FROM schedules
      WHERE lesson_id = ?
      LIMIT 1
    `).bind(lessonId).first();

    if (
      schedule &&
      (
        Number(lesson.price) !== price ||
        Number(lesson.is_trial) !== isTrial
      )
    ) {
      return json({
        error: "開催枠が登録済みのため、料金変更には新しいレッスンを作成してください"
      }, 409);
    }

    await env.DB.prepare(`
      UPDATE lessons
      SET title = ?,
          description = ?,
          price = ?,
          is_trial = ?
      WHERE id = ?
      AND instructor_id = ?
    `).bind(
      title,
      description,
      price,
      isTrial,
      lessonId,
      instructor.id
    ).run();

    return json({
      success: true,
      message: "レッスンを更新しました"
    });
  }

  return json({
    error: "操作内容が正しくありません"
  }, 400);
}
     // お客様向けレッスン検索
if (
  path === "/api/lessons" &&
  method === "GET"
) {

  const keyword = (
    url.searchParams.get("q") || ""
  ).trim().slice(0, 100);

  const category =
    url.searchParams.get("category") || "all";

  const categories = [
    "all",
    "trial",
    "personal",
    "group",
    "diet",
    "monthly"
  ];

  if (!categories.includes(category)) {
    return json({
      error: "カテゴリーが正しくありません"
    }, 400);
  }

  const conditions = [
    "l.active = 1",
    "i.approved = 1",
    "s.status = 'available'",
    "julianday(s.start_at) > julianday('now')"
  ];

  const values = [];

  if (category === "trial") {

    conditions.push("l.is_trial = 1");

  } else if (category !== "all") {

    conditions.push("l.lesson_type = ?");
    values.push(category);

  }

  if (keyword) {

    conditions.push(`
      (
        l.title LIKE ?
        OR l.description LIKE ?
        OR i.display_name LIKE ?
        OR i.profile LIKE ?
      )
    `);

    const search = "%" + keyword + "%";

    values.push(
      search,
      search,
      search,
      search
    );

  }

  const result = await env.DB.prepare(`
    SELECT
      l.id,
      l.title,
      l.description,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,
      i.id AS instructor_id,
      i.display_name AS instructor_name,
      i.photo_url AS instructor_photo,
      MIN(s.start_at) AS next_start_at
    FROM lessons l
    JOIN instructors i
      ON l.instructor_id = i.id
    JOIN schedules s
      ON s.lesson_id = l.id
    WHERE ${conditions.join(" AND ")}
    GROUP BY l.id
    ORDER BY next_start_at ASC
    LIMIT 100
  `).bind(...values).all();

  return json({
    success: true,
    lessons: result.results
  });

}


// お客様向けレッスン詳細
if (
  path === "/api/lesson-detail" &&
  method === "GET"
) {

  const lessonId = Number(
    url.searchParams.get("id")
  );

  if (
    !Number.isInteger(lessonId) ||
    lessonId < 1
  ) {
    return json({
      error: "レッスンを選択してください"
    }, 400);
  }

  const lesson = await env.DB.prepare(`
    SELECT
      l.id,
      l.title,
      l.description,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,
      i.id AS instructor_id,
      i.display_name AS instructor_name,
      i.profile AS instructor_profile,
      i.qualification,
      i.photo_url AS instructor_photo
    FROM lessons l
    JOIN instructors i
      ON l.instructor_id = i.id
    WHERE l.id = ?
    AND l.active = 1
    AND i.approved = 1
  `).bind(lessonId).first();

  if (!lesson) {
    return json({
      error: "公開中のレッスンが見つかりません"
    }, 404);
  }

  const result = await env.DB.prepare(`
    SELECT
      id,
      lesson_id,
      start_at,
      capacity,
      status
    FROM schedules
    WHERE lesson_id = ?
    AND status = 'available'
    AND julianday(start_at) > julianday('now')
    ORDER BY start_at ASC
    LIMIT 100
  `).bind(lessonId).all();

  return json({
    success: true,
    lesson: lesson,
    schedules: result.results
  });

}
     // お客様の予約受付
if (
  path === "/api/bookings" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (user.role !== "customer") {
    return json({
      error: "お客様アカウントで予約してください"
    }, 403);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      error: "予約情報が正しくありません"
    }, 400);
  }

  const scheduleId = Number(body?.schedule_id);

  if (
    !Number.isInteger(scheduleId) ||
    scheduleId < 1
  ) {
    return json({
      error: "開催日時を選択してください"
    }, 400);
  }

  const schedule = await env.DB.prepare(`
    SELECT
      s.id,
      s.start_at,
      s.capacity,
      s.status,
      l.title,
      l.price,
      l.is_trial,
      l.lesson_type,
      l.active,
      i.approved
    FROM schedules s
    JOIN lessons l ON l.id = s.lesson_id
    JOIN instructors i ON i.id = l.instructor_id
    WHERE s.id = ?
  `).bind(scheduleId).first();

  if (
    !schedule ||
    schedule.active !== 1 ||
    schedule.approved !== 1 ||
    schedule.status !== "available" ||
    new Date(schedule.start_at).getTime() <= Date.now()
  ) {
    return json({
      error: "現在予約できないレッスンです"
    }, 400);
  }

  if (
    schedule.price !== 0 ||
    schedule.is_trial !== 1 ||
    schedule.lesson_type === "monthly"
  ) {
    return json({
      error: "有料・月額レッスンの予約は準備中です"
    }, 400);
  }

  // New trial requests must explicitly assent. Existing bookings are never backfilled.
  const docs=await purchaseDocs(env,body);
  if(!docs)return json({error:PURCHASE_ASSENT_ERROR,code:'terms_assent_required'},409);
  const trialTerms=docs[0];
  const booking = env.DB.prepare(`
    INSERT INTO bookings (
      user_id,
      schedule_id,
      status
    )
    SELECT ?, s.id, 'confirmed'
    FROM schedules s
    JOIN lessons l ON l.id = s.lesson_id
    JOIN instructors i ON i.id = l.instructor_id
    WHERE s.id = ?
    AND s.status = 'available'
    AND l.active = 1
    AND i.approved = 1
    AND l.price = 0
    AND l.is_trial = 1
    AND l.lesson_type <> 'monthly'
    AND julianday(s.start_at) > julianday('now')
    ${`AND EXISTS (
      SELECT 1 FROM linen_legal_assent a
      JOIN linen_legal_doc d ON d.kind=a.kind AND d.version=a.version AND d.sha256=a.sha256 AND d.body=a.body
      WHERE a.user_id=? AND a.kind='terms' AND a.version=? AND a.sha256=? AND a.body=?
        AND a.instructor_id IS NULL AND d.effective_at=? AND d.status='active' AND d.approved_ref=?
        AND datetime(a.signed_at)>=datetime(d.effective_at) AND datetime(a.signed_at)<=datetime('now')
    )`}

    AND (
      SELECT COUNT(*)
      FROM bookings b
      WHERE b.schedule_id = s.id
      AND b.status = 'confirmed'
    ) < s.capacity

    AND NOT EXISTS (
      SELECT 1
      FROM bookings b
      JOIN schedules bs
        ON bs.id = b.schedule_id
      JOIN lessons bl
        ON bl.id = bs.lesson_id
      WHERE b.user_id = ?
      AND b.status = 'confirmed'
      AND (
        b.schedule_id = s.id
        OR (
          julianday(bs.start_at) <
          julianday(s.start_at)
          + l.duration / 1440.0

          AND julianday(bs.start_at)
          + bl.duration / 1440.0
          > julianday(s.start_at)
        )
      )
    )
  `).bind(
    user.id,
    scheduleId,
    user.id,trialTerms.version,trialTerms.sha256,trialTerms.body,trialTerms.effective_at,env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF,
    user.id
  );
  let result;
  try{
    const batch=await env.DB.batch([...purchaseGeneric(env,user.id,docs),booking,purchaseReceipt(env,user.id,'trial',null,docs,scheduleId)]);
    result=batch[2];
  }catch(e){
    if(/purchase_assent_not_ready|NOT NULL constraint failed: linen_purchase_assent.target_key/.test(String(e?.message)))return json({error:'満席、重複予約、受付終了、または規約が更新されたため予約できません。ページを再読み込みしてください。'},409);
    throw e;
  }

  if (!result.meta.changes) {
    return json({
      error: "満席、重複予約、または受付終了のため予約できません"
    }, 409);
  }

  return json({
    success: true,
    booking_id: result.meta.last_row_id,
    message: "予約が完了しました"
  }, 201);

}


// お客様の予約一覧
if (
  path === "/api/bookings" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const result = await env.DB.prepare(`
    SELECT
      b.id,
      b.status,
      b.created_at,
      s.start_at,
      s.id AS schedule_id,
      l.title,
      l.duration,
      l.lesson_type,
      l.price,
      l.is_trial,
      i.display_name AS instructor_name
    FROM bookings b
    JOIN schedules s
      ON s.id = b.schedule_id
    JOIN lessons l
      ON l.id = s.lesson_id
    JOIN instructors i
      ON i.id = l.instructor_id
    WHERE b.user_id = ?
    ORDER BY s.start_at DESC
  `).bind(user.id).all();

  return json({
    success: true,
    bookings: result.results
  });

}


// 無料体験の予約キャンセル
if (
  path === "/api/bookings/cancel" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({
      error: "予約情報が正しくありません"
    }, 400);
  }

  const bookingId = Number(body?.booking_id);

  if (
    !Number.isInteger(bookingId) ||
    bookingId < 1
  ) {
    return json({
      error: "予約番号が正しくありません"
    }, 400);
  }

  if(linenSandbox){
    const tables=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('linen_monthly_claims','linen_single_orders')").all();
    for(const {name} of tables.results){
      const query=name==="linen_monthly_claims"
        ? "SELECT 1 FROM linen_monthly_claims WHERE booking_id=? AND member_id=?"
        : "SELECT 1 FROM linen_single_orders WHERE booking_id=? AND user_id=?";
      if(await env.DB.prepare(query).bind(bookingId,user.id).first()){
        return json({error:"このテスト予約のキャンセル・返金はまだアプリから操作できません。"},409);
      }
    }
  }

  const result = await env.DB.prepare(`
    UPDATE bookings
    SET status = 'cancelled'
    WHERE id = ?
    AND user_id = ?
    AND status = 'confirmed'
    AND schedule_id IN (
      SELECT s.id
      FROM schedules s
      JOIN lessons l ON l.id = s.lesson_id
      WHERE julianday(s.start_at) > julianday('now')
      AND l.price = 0
      AND l.is_trial = 1
    )
  `).bind(
    bookingId,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "キャンセルできない予約です"
    }, 400);
  }

  return json({
    success: true,
    message: "予約をキャンセルしました"
  });

}


// 開催日時ごとの残席数
if (
  path === "/api/availability" &&
  method === "GET"
) {

  const lessonId = Number(
    url.searchParams.get("lesson_id")
  );

  if (
    !Number.isInteger(lessonId) ||
    lessonId < 1
  ) {
    return json({
      error: "レッスンを選択してください"
    }, 400);
  }

  const result = await env.DB.prepare(`
    SELECT
      s.id,
      s.start_at,
      s.capacity,
      COUNT(b.id) AS booked,
      MAX(
        0,
        s.capacity - COUNT(b.id)
      ) AS remaining
    FROM schedules s
    JOIN lessons l ON l.id = s.lesson_id
    JOIN instructors i ON i.id = l.instructor_id
    LEFT JOIN bookings b
      ON b.schedule_id = s.id
      AND b.status = 'confirmed'
    WHERE s.lesson_id = ?
    AND s.status = 'available'
    AND l.active = 1
    AND i.approved = 1
    AND julianday(s.start_at) > julianday('now')
    GROUP BY s.id
    ORDER BY s.start_at ASC
    LIMIT 100
  `).bind(lessonId).all();

  return json({
    success: true,
    schedules: result.results
  });

}
     // お客様の予約一覧
if (
  path === "/api/my-bookings" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const cancelReady=linenSandbox&&await QA_C.enabled(env.DB);
  const paidCancel=cancelReady?"EXISTS(SELECT 1 FROM linen_cancel_policy p WHERE p.booking_id=b.id AND p.actor='member' AND p.actor_user_id=b.user_id)":"0";
  const cancelStatus=cancelReady?"(SELECT CASE WHEN j.phase IS NOT NULL THEN j.phase ELSE 'none' END FROM linen_booking_cancellations c LEFT JOIN linen_cancel_refund_jobs j ON j.booking_id=c.booking_id WHERE c.booking_id=b.id)":"NULL";
  const cancelRefund=cancelReady?"(SELECT refund_yen FROM linen_booking_cancellations WHERE booking_id=b.id)":"NULL";
  const bookingPlan=cancelReady?"CASE WHEN EXISTS(SELECT 1 FROM linen_unlimited_claims c WHERE c.booking_id=b.id AND c.member_id=b.user_id) THEN 'unlimited' WHEN EXISTS(SELECT 1 FROM linen_monthly_claims c WHERE c.booking_id=b.id AND c.member_id=b.user_id) THEN 'monthly4' WHEN EXISTS(SELECT 1 FROM linen_single_orders o WHERE o.booking_id=b.id AND o.user_id=b.user_id AND o.state='booked') THEN 'single' ELSE NULL END":"NULL";
  const bookedAmount=cancelReady?"(SELECT amount FROM linen_single_orders o WHERE o.booking_id=b.id AND o.user_id=b.user_id AND o.state='booked')":"NULL";
  const result = await env.DB.prepare(`
    SELECT
      ${paidCancel} AS paid_cancel,
      ${cancelStatus} AS refund_phase,
      ${cancelRefund} AS refund_yen,
      ${bookingPlan} AS booking_plan,
      ${bookedAmount} AS booked_amount,
      b.id,
      b.status,
      b.created_at,
      s.start_at,
      l.title,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,
      i.display_name AS instructor_name,
      CASE
        WHEN b.status = 'confirmed'
        AND julianday(s.start_at) > julianday('now')
        AND l.price = 0 AND l.is_trial = 1 AND l.lesson_type <> 'monthly'
        THEN 1
        ELSE 0
      END AS can_cancel,
      CASE
        WHEN b.status = 'confirmed'
        AND julianday('now') >=
          julianday(s.start_at, '-15 minutes')
        AND julianday('now') <
          julianday(s.start_at, '+' || l.duration || ' minutes')
        THEN s.meeting_url
        ELSE NULL
      END AS meeting_url
    FROM bookings b
    JOIN schedules s
      ON s.id = b.schedule_id
    JOIN lessons l
      ON l.id = s.lesson_id
    JOIN instructors i
      ON i.id = l.instructor_id
    WHERE b.user_id = ?
    ORDER BY s.start_at DESC
  `).bind(user.id).all();

  return json({
    success: true,
    bookings: result.results
  });

}


// お客様の予約キャンセル
if (
  path === "/api/my-bookings/cancel" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const bookingId = Number(data?.booking_id);

  if (
    !Number.isSafeInteger(bookingId) ||
    bookingId < 1
  ) {
    return json({
      error: "予約番号が正しくありません"
    }, 400);
  }

  if(linenSandbox){
    const tables=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('linen_monthly_claims','linen_single_orders')").all();
    for(const {name} of tables.results){
      const query=name==="linen_monthly_claims"
        ? "SELECT 1 FROM linen_monthly_claims WHERE booking_id=? AND member_id=?"
        : "SELECT 1 FROM linen_single_orders WHERE booking_id=? AND user_id=?";
      if(await env.DB.prepare(query).bind(bookingId,user.id).first()){
        return json({error:"このテスト予約のキャンセル・返金はまだアプリから操作できません。"},409);
      }
    }
  }

  const result = await env.DB.prepare(`
    UPDATE bookings
    SET status = 'cancelled'
    WHERE id = ?
      AND user_id = ?
      AND status = 'confirmed'
      AND EXISTS (
        SELECT 1
        FROM schedules s
        JOIN lessons l
          ON l.id = s.lesson_id
        WHERE s.id = bookings.schedule_id
          AND julianday(s.start_at) >
              julianday('now')
          AND l.price = 0
          AND l.is_trial = 1
          AND l.lesson_type <> 'monthly'
      )
  `).bind(
    bookingId,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "この予約はキャンセルできません"
    }, 409);
  }

  return json({
    success: true,
    message: "予約をキャンセルしました"
  });

}
      // 講師側の予約一覧
if (
  path === "/api/instructor/bookings" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ? AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師のみ利用できます"
    }, 403);
  }

  const hasUnlimitedLedger=linenSandbox&&await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='linen_unlimited_claims'").first();
  const unlimitedColumn=hasUnlimitedLedger?"EXISTS(SELECT 1 FROM linen_unlimited_claims c WHERE c.booking_id=b.id AND c.instructor_id=l.instructor_id)":"0";
  const cancelReady=linenSandbox&&await QA_C.enabled(env.DB);
  const paidCancel=cancelReady?"EXISTS(SELECT 1 FROM linen_cancel_policy p WHERE p.booking_id=b.id AND p.actor='instructor' AND p.instructor_id=l.instructor_id)":"0";
  const newCancelReady=cancelReady&&await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='linen_gross75_cancel_records'").first();
  const noLessonReady=cancelReady&&await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='view' AND name='linen_operator_no_lesson'").first();
  const noLesson=noLessonReady?"EXISTS(SELECT 1 FROM linen_operator_no_lesson n WHERE n.booking_id=b.id)":"0";
  const cancelAmount=newCancelReady?"CASE WHEN EXISTS(SELECT 1 FROM linen_gross75_booking_basis x WHERE x.booking_id=b.id) THEN (SELECT amount_hundredths FROM linen_gross75_cancel_records r WHERE r.booking_id=b.id) ELSE (SELECT teacher_hundredths FROM linen_booking_cancellations WHERE booking_id=b.id) END":cancelReady?"(SELECT teacher_hundredths FROM linen_booking_cancellations WHERE booking_id=b.id)":"NULL";
  const hasCancel=cancelReady?"EXISTS(SELECT 1 FROM linen_booking_cancellations WHERE booking_id=b.id)":"0";
  const monthlyColumn=cancelReady?"EXISTS(SELECT 1 FROM linen_monthly_claims c WHERE c.booking_id=b.id AND c.member_id=b.user_id)":"0";
  const bookedAmount=cancelReady?"(SELECT amount FROM linen_single_orders o WHERE o.booking_id=b.id AND o.user_id=b.user_id AND o.state='booked')":"NULL";
  const result = await env.DB.prepare(`
    SELECT
      b.id AS booking_id,
      b.status,
      b.created_at,
      u.name AS customer_name,
      s.id AS schedule_id,
      s.start_at,
      s.capacity,
      s.meeting_url,
      l.id AS lesson_id,
      l.title,
      l.lesson_type,
      l.duration,
      l.price,
      l.is_trial,
      ${unlimitedColumn} AS is_unlimited,
      ${monthlyColumn} AS is_monthly4,
      ${bookedAmount} AS booked_amount,
      ${paidCancel} AS paid_cancel,
      CASE WHEN ${noLesson} THEN 0 ELSE ${cancelAmount} END AS cancel_teacher_hundredths,
      ${noLesson} AS operator_no_lesson,
      ${hasCancel} AS paid_cancelled,

      (
        SELECT COUNT(*)
        FROM bookings b2
        WHERE b2.schedule_id = s.id
        AND b2.status IN ('confirmed','completed')
      ) AS booked_count,

      CASE
        WHEN b.status = 'confirmed'
        AND julianday('now') >= julianday(
          s.start_at,
          '+' || l.duration || ' minutes'
        )
        THEN 1 ELSE 0
      END AS can_complete

    FROM bookings b

    JOIN users u
      ON u.id = b.user_id

    JOIN schedules s
      ON s.id = b.schedule_id

    JOIN lessons l
      ON l.id = s.lesson_id

    WHERE l.instructor_id = ?

    ORDER BY s.start_at DESC, b.id DESC

  `).bind(instructor.id).all();

  return json({
    success: true,
    bookings: result.results
  });

}


// 講師によるオンライン参加URLの登録
if (
  path === "/api/instructor/meeting-url" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ? AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "講師権限がありません"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const scheduleId = Number(data?.schedule_id);

  if (
    !Number.isSafeInteger(scheduleId) ||
    scheduleId < 1
  ) {
    return json({
      error: "スケジュールが正しくありません"
    }, 400);
  }

  const meetingUrl = String(
    data?.meeting_url ?? ""
  ).trim();

  try {

    const parsed = new URL(meetingUrl);

    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      meetingUrl.length > 2000
    ) {
      throw new Error("Invalid URL");
    }

  } catch {

    return json({
      error: "httpsから始まる正しいURLを入力してください"
    }, 400);

  }

  const result = await env.DB.prepare(`
    UPDATE schedules
    SET meeting_url = ?

    WHERE id = ?
    AND status = 'available'

    AND EXISTS (
      SELECT 1 FROM lessons l
      WHERE l.id = schedules.lesson_id
      AND l.instructor_id = ?

      AND julianday('now') < julianday(
        schedules.start_at,
        '+' || l.duration || ' minutes'
      )
    )

  `).bind(
    meetingUrl,
    scheduleId,
    instructor.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "このスケジュールは変更できません"
    }, 409);
  }

  return json({
    success: true,
    message: "参加URLを保存しました"
  });

}


// 講師によるレッスン完了処理
if (
  path === "/api/instructor/booking-complete" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (request.headers.get("Origin") !== url.origin) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  const instructor = await env.DB.prepare(`
    SELECT id FROM instructors
    WHERE user_id = ? AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "講師権限がありません"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const bookingId = Number(data?.booking_id);

  if (
    !Number.isSafeInteger(bookingId) ||
    bookingId < 1
  ) {
    return json({
      error: "予約番号が正しくありません"
    }, 400);
  }

  if(linenSandbox&&await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='view' AND name='linen_operator_no_lesson'").first()){
    const noLesson=await env.DB.prepare(`SELECT b.status, julianday(sc.start_at,'+'||l.duration||' minutes')<=julianday('now') AS ended
      FROM linen_operator_no_lesson n JOIN bookings b ON b.id=n.booking_id
      JOIN schedules sc ON sc.id=b.schedule_id JOIN lessons l ON l.id=sc.lesson_id WHERE b.id=? AND l.instructor_id=?`).bind(bookingId,instructor.id).first();
    if(noLesson){
      if(noLesson.status==='confirmed'&&noLesson.ended===1){
        await env.DB.prepare(`UPDATE bookings SET status='completed' WHERE id=? AND status='confirmed'
          AND EXISTS(SELECT 1 FROM linen_operator_no_lesson n WHERE n.booking_id=bookings.id)
          AND EXISTS(SELECT 1 FROM schedules sc JOIN lessons l ON l.id=sc.lesson_id WHERE sc.id=bookings.schedule_id
            AND l.instructor_id=? AND julianday(sc.start_at,'+'||l.duration||' minutes')<=julianday('now'))`).bind(bookingId,instructor.id).run();
      }else if(noLesson.status!=='completed')return json({error:"この予約は完了できません。運営の未実施記録を確認してください。"},409);
      const completed=await env.DB.prepare("SELECT status FROM bookings WHERE id=?").bind(bookingId).first();
      if(completed?.status!=='completed')return json({error:"予約状態が変わりました。再確認してください。"},409);
      return json({success:true,message:"運営の未実施記録により講師報酬は0円です。新たな報酬は記録しません。",amount_hundredths:0,amount_yen:0,settlement_eligible:false});
    }
  }
  if(linenSandbox&&await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='linen_gross75_booking_basis'").first()){
    const basis=await env.DB.prepare("SELECT booking_id FROM linen_gross75_booking_basis WHERE booking_id=? AND instructor_id=?").bind(bookingId,instructor.id).first();
    if(basis){
      try{
        await env.DB.prepare(`INSERT INTO linen_gross75_attendance_preview(booking_id,amount_hundredths,operator_hundredths)
          SELECT x.booking_id,r.teacher_hundredths,r.operator_hundredths
          FROM linen_gross75_booking_basis x JOIN linen_gross75_rate_basis r ON r.source=x.source
          WHERE x.booking_id=? AND x.instructor_id=?
          AND NOT EXISTS(SELECT 1 FROM linen_gross75_attendance_preview a WHERE a.booking_id=x.booking_id)
          ON CONFLICT(booking_id) DO NOTHING`).bind(bookingId,instructor.id).run();
      }catch(error){if(String(error?.message).match(/gross75_attendance_ineligible|linen_operator_no_lesson/))return json({error:"この予約は受講済みにできません。担当と時間をご確認ください。"},409);throw error;}
      const r=await env.DB.prepare(`SELECT a.amount_hundredths FROM linen_gross75_attendance_preview a
        JOIN linen_gross75_booking_basis x ON x.booking_id=a.booking_id JOIN bookings b ON b.id=a.booking_id AND b.status='completed'
        WHERE x.booking_id=? AND x.instructor_id=?`).bind(bookingId,instructor.id).first();
      if(!r)return json({error:"受講記録を確認できません。"},409);
      return json({success:true,message:"受講を確定し、新契約の受取基準額を記録しました（未精算）",amount_hundredths:r.amount_hundredths,amount_yen:r.amount_hundredths/100,settlement_eligible:false});
    }
  }
  if(linenSandbox&&await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='linen_unlimited_earnings'").first()){
    const claim=await env.DB.prepare("SELECT 1 FROM linen_unlimited_claims WHERE booking_id=?").bind(bookingId).first();
    if(claim){
      const r=await QA_E.markAttended(env.DB,{instructorId:instructor.id,bookingId});
      if(!r)return json({error:"この予約は受講済みにできません。担当講師と時間をご確認ください。"},409);
      return json({success:true,message:"受講を確定し、報酬を記録しました",amount_yen:r.amount_yen});
    }
  }

  const result = await env.DB.prepare(`
    UPDATE bookings

    SET status = 'completed'

    WHERE id = ?
    AND status = 'confirmed'

    AND EXISTS (

      SELECT 1

      FROM schedules s

      JOIN lessons l
        ON l.id = s.lesson_id

      WHERE s.id = bookings.schedule_id

      AND l.instructor_id = ?

      AND julianday('now') >= julianday(
        s.start_at,
        '+' || l.duration || ' minutes'
      )

    )

  `).bind(
    bookingId,
    instructor.id
  ).run();

  if (!result.meta.changes) {

    return json({
      error: "この予約はまだ完了処理できません"
    }, 409);

  }

  return json({
    success: true,
    message: "レッスンを完了しました"
  });

}
      // 通知一覧・未読件数の取得
if (
  path === "/api/notifications" &&
  method === "GET"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const result = await env.DB.prepare(`
    SELECT
      id,
      booking_id,
      type,
      title,
      message,
      is_read,
      created_at
    FROM notifications
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 100
  `).bind(user.id).all();

  const unread = await env.DB.prepare(`
    SELECT COUNT(*) AS count
    FROM notifications
    WHERE user_id = ?
    AND is_read = 0
  `).bind(user.id).first();

  return json({
    success: true,
    notifications: result.results,
    unread_count: Number(unread?.count || 0)
  });

}


// 通知を個別に既読にする
if (
  path === "/api/notifications/read" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {

    data = await request.json();

  } catch {

    return json({
      error: "入力内容が正しくありません"
    }, 400);

  }

  const notificationId = Number(
    data?.notification_id
  );

  if (
    !Number.isSafeInteger(notificationId) ||
    notificationId < 1
  ) {

    return json({
      error: "通知番号が正しくありません"
    }, 400);

  }

  const result = await env.DB.prepare(`
    UPDATE notifications
    SET is_read = 1
    WHERE id = ?
    AND user_id = ?
  `).bind(
    notificationId,
    user.id
  ).run();

  if (!result.meta.changes) {

    return json({
      error: "通知が見つかりません"
    }, 404);

  }

  return json({
    success: true,
    message: "既読にしました"
  });

}


// すべての通知を既読にする
if (
  path === "/api/notifications/read-all" &&
  method === "POST"
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {

    return json({
      error: "不正なリクエストです"
    }, 403);

  }

  await env.DB.prepare(`
    UPDATE notifications
    SET is_read = 1
    WHERE user_id = ?
    AND is_read = 0
  `).bind(user.id).run();

  return json({
    success: true,
    message: "すべて既読にしました"
  });

}
      // 講師プロフィール取得・編集
if (
  path === "/api/instructor/profile" &&
  (method === "GET" || method === "POST")
) {

  const user = await currentUser(request, env);

  if (!user) {
    return json({
      error: "ログインしてください"
    }, 401);
  }

  const instructor = await env.DB.prepare(`
    SELECT
      id,
      display_name,
      profile,
      qualification,
      photo_url,
      specialties
    FROM instructors
    WHERE user_id = ?
    AND approved = 1
  `).bind(user.id).first();

  if (!instructor) {
    return json({
      error: "承認済みの講師専用です"
    }, 403);
  }

  if (method === "GET") {

    return json({
      success: true,
      instructor
    });

  }

  if (
    request.headers.get("Origin") !== url.origin
  ) {
    return json({
      error: "不正なリクエストです"
    }, 403);
  }

  let data;

  try {
    data = await request.json();
  } catch {
    return json({
      error: "入力内容が正しくありません"
    }, 400);
  }

  const displayName = String(
    data?.display_name || ""
  ).trim();

  const profile = String(
    data?.profile || ""
  ).trim();

  const qualification = String(
    data?.qualification || ""
  ).trim();

  const specialties = String(
    data?.specialties || ""
  ).trim();

  const photoUrl = String(
    data?.photo_url || ""
  ).trim();

  if (
    !displayName ||
    displayName.length > 80 ||
    profile.length > 3000 ||
    qualification.length > 1000 ||
    specialties.length > 500 ||
    photoUrl.length > 2000
  ) {

    return json({
      error: "入力内容または文字数を確認してください"
    }, 400);

  }

  if (photoUrl) {

    try {

      const photo = new URL(photoUrl);

      if (
        photo.protocol !== "https:" ||
        photo.username ||
        photo.password
      ) {
        throw new Error();
      }

    } catch {

      return json({
        error: "写真はHTTPSの画像URLを入力してください"
      }, 400);

    }

  }

  const result = await env.DB.prepare(`
    UPDATE instructors
    SET
      display_name = ?,
      profile = ?,
      qualification = ?,
      specialties = ?,
      photo_url = ?
    WHERE id = ?
    AND user_id = ?
    AND approved = 1
  `).bind(
    displayName,
    profile,
    qualification,
    specialties,
    photoUrl,
    instructor.id,
    user.id
  ).run();

  if (!result.meta.changes) {
    return json({
      error: "プロフィールを更新できませんでした"
    }, 409);
  }

  return json({
    success: true,
    message: "プロフィールを保存しました"
  });

}


// お客様向け講師一覧
if (
  path === "/api/instructors" &&
  method === "GET"
) {

  const result = await env.DB.prepare(`
    SELECT
      i.id,
      i.display_name,
      i.profile,
      i.qualification,
      i.specialties,
      i.photo_url,

      (
        SELECT COUNT(*)
        FROM lessons l
        WHERE l.instructor_id = i.id
        AND l.active = 1
      ) AS lesson_count

    FROM instructors i
    WHERE i.approved = 1
    ORDER BY i.id DESC
    LIMIT 100
  `).all();

  return json({
    success: true,
    instructors: result.results
  });

}


// お客様向け講師詳細
if (
  path === "/api/instructor-detail" &&
  method === "GET"
) {

  const instructorId = Number(
    url.searchParams.get("id")
  );

  if (
    !Number.isSafeInteger(instructorId) ||
    instructorId < 1
  ) {

    return json({
      error: "講師番号が正しくありません"
    }, 400);

  }

  const instructor = await env.DB.prepare(`
    SELECT
      id,
      display_name,
      profile,
      qualification,
      specialties,
      photo_url
    FROM instructors
    WHERE id = ?
    AND approved = 1
  `).bind(instructorId).first();

  if (!instructor) {

    return json({
      error: "講師が見つかりません"
    }, 404);

  }

  const lessons = await env.DB.prepare(`
    SELECT
      id,
      title,
      description,
      lesson_type,
      duration,
      price,
      is_trial
    FROM lessons
    WHERE instructor_id = ?
    AND active = 1
    ORDER BY id DESC
  `).bind(instructorId).all();

  return json({
    success: true,
    instructor,
    lessons: lessons.results
  });

}
      // ログアウト
      if (path === "/api/logout" &&
          method === "POST") {

        const token = cookieToken(request);

        if (token) {
          await env.DB.prepare(`
            DELETE FROM sessions
            WHERE token_hash = ?
          `).bind(await digest(token)).run();
        }

        return json({
          success: true
        }, 200, {
          "Set-Cookie":
            "linen_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"
        });
      }

      return json({
        error: "Not found"
      }, 404);

    } catch (error) {
      if(String(error?.message).includes("linen-single-held"))return json({error:"他の予約手続きでこの枠が仮押さえされています。"},409);
      if(String(error?.message).includes("linen_monthly_use_cancel"))return json({error:"この月額予約はここからキャンセルできません。"},409);
      console.error(error);

      return json({
        success: false,
        error: "処理に失敗しました"
      }, 500);
    }
  }
};

})();
const QA_ASSETS={"/admin.html":["text/html; charset=utf-8","CjwhRE9DVFlQRSBodG1sPgo8aHRtbCBsYW5nPSJqYSI+CjxoZWFkPgo8bWV0YSBjaGFyc2V0PSJVVEYtOCI+CjxtZXRhIG5hbWU9InZpZXdwb3J0IiBjb250ZW50PSJ3aWR0aD1kZXZpY2Utd2lkdGgsIGluaXRpYWwtc2NhbGU9MSI+CjxtZXRhIG5hbWU9InJvYm90cyIgY29udGVudD0ibm9pbmRleCxub2ZvbGxvdyI+Cjx0aXRsZT5saW5lbiB8IEFkbWluaXN0cmF0aW9uPC90aXRsZT4KCjxzdHlsZT4KKntib3gtc2l6aW5nOmJvcmRlci1ib3h9CmJvZHl7CiAgbWFyZ2luOjA7CiAgYmFja2dyb3VuZDojZjNmMGVhOwogIGNvbG9yOiM2MTU5NGM7CiAgZm9udC1mYW1pbHk6IkhlbHZldGljYSBOZXVlIixzYW5zLXNlcmlmOwp9CmhlYWRlcnsKICBwYWRkaW5nOjI1cHggMjBweDsKICBib3JkZXItYm90dG9tOjFweCBzb2xpZCAjZGVkOGNlOwogIGJhY2tncm91bmQ6I2ZmZmRmYTsKfQoubG9nb3sKICBmb250LWZhbWlseTpHZW9yZ2lhLHNlcmlmOwogIGZvbnQtc2l6ZTo0MHB4OwogIGxldHRlci1zcGFjaW5nOjRweDsKfQouc3VidGl0bGV7CiAgZm9udC1zaXplOjEwcHg7CiAgbGV0dGVyLXNwYWNpbmc6M3B4OwogIGNvbG9yOiM5Mzg5N2I7Cn0KbWFpbnsKICBtYXgtd2lkdGg6OTAwcHg7CiAgbWFyZ2luOmF1dG87CiAgcGFkZGluZzoyNXB4IDE4cHggNjBweDsKfQpoMSxoMnsKICBmb250LWZhbWlseTpHZW9yZ2lhLHNlcmlmOwogIGZvbnQtd2VpZ2h0OjQwMDsKfQpoMXtmb250LXNpemU6MzBweH0KaDJ7Zm9udC1zaXplOjIycHh9Ci5jYXB0aW9uewogIGNvbG9yOiM5Mzg5N2I7CiAgZm9udC1zaXplOjEycHg7Cn0KLnBhbmVsewogIGJhY2tncm91bmQ6I2ZmZmRmYTsKICBib3JkZXItcmFkaXVzOjE2cHg7CiAgcGFkZGluZzoyMnB4OwogIG1hcmdpbi1ib3R0b206MThweDsKfQoubG9naW57CiAgbWF4LXdpZHRoOjQ0MHB4OwogIG1hcmdpbjoyNXB4IGF1dG87Cn0KbGFiZWx7CiAgZGlzcGxheTpibG9jazsKICBmb250LXNpemU6MTNweDsKICBtYXJnaW46MThweCAwIDhweDsKfQppbnB1dHsKICB3aWR0aDoxMDAlOwogIHBhZGRpbmc6MTRweDsKICBib3JkZXI6MXB4IHNvbGlkICNkZWQ4Y2U7CiAgYm9yZGVyLXJhZGl1czo4cHg7CiAgYmFja2dyb3VuZDojZmZmZGZhOwogIGNvbG9yOiM2MTU5NGM7CiAgZm9udC1zaXplOjE2cHg7Cn0KYnV0dG9uewogIGJvcmRlcjowOwogIGJvcmRlci1yYWRpdXM6OHB4OwogIHBhZGRpbmc6MTRweDsKICBmb250LXNpemU6MTRweDsKICBjdXJzb3I6cG9pbnRlcjsKfQpidXR0b246ZGlzYWJsZWR7CiAgb3BhY2l0eTouNTsKICBjdXJzb3I6ZGVmYXVsdDsKfQoucHJpbWFyeXsKICB3aWR0aDoxMDAlOwogIGJhY2tncm91bmQ6IzgyOGI3MzsKICBjb2xvcjp3aGl0ZTsKICBtYXJnaW4tdG9wOjIycHg7Cn0KLmdyaWR7CiAgZGlzcGxheTpncmlkOwogIGdyaWQtdGVtcGxhdGUtY29sdW1uczpyZXBlYXQoMiwxZnIpOwogIGdhcDoxMnB4OwogIG1hcmdpbjoyMnB4IDA7Cn0KLnN0YXR7CiAgYmFja2dyb3VuZDojZmZmZGZhOwogIHBhZGRpbmc6MjBweCAxNnB4OwogIGJvcmRlci1yYWRpdXM6MTRweDsKfQoubnVtYmVyewogIGZvbnQtZmFtaWx5Okdlb3JnaWEsc2VyaWY7CiAgZm9udC1zaXplOjI4cHg7CiAgbWFyZ2luLXRvcDoxMnB4Owp9Ci5tZW51ewogIHdpZHRoOjEwMCU7CiAgZGlzcGxheTpmbGV4OwogIGFsaWduLWl0ZW1zOmNlbnRlcjsKICBqdXN0aWZ5LWNvbnRlbnQ6c3BhY2UtYmV0d2VlbjsKICBwYWRkaW5nOjE5cHggMDsKICBib3JkZXItYm90dG9tOjFweCBzb2xpZCAjZWFlNWRkOwogIGJhY2tncm91bmQ6dHJhbnNwYXJlbnQ7CiAgY29sb3I6IzYxNTk0YzsKICB0ZXh0LWFsaWduOmxlZnQ7CiAgYm9yZGVyLXJhZGl1czowOwp9Ci5tZW51Omxhc3QtY2hpbGR7Ym9yZGVyLWJvdHRvbTowfQoubWVzc2FnZXsKICBjb2xvcjojYTA1MDQ1OwogIGZvbnQtc2l6ZToxM3B4OwogIGxpbmUtaGVpZ2h0OjEuNzsKfQoubG9nb3V0ewogIGJhY2tncm91bmQ6I2U3ZTFkODsKICBjb2xvcjojNjE1OTRjOwogIHdpZHRoOjEwMCU7Cn0KZm9vdGVyewogIHRleHQtYWxpZ246Y2VudGVyOwogIGNvbG9yOiM5Mzg5N2I7CiAgZm9udC1zaXplOjExcHg7CiAgbGV0dGVyLXNwYWNpbmc6MnB4OwogIHBhZGRpbmc6MzBweDsKfQpbaGlkZGVuXXtkaXNwbGF5Om5vbmUhaW1wb3J0YW50fQo8L3N0eWxlPgo8L2hlYWQ+Cgo8Ym9keT4KCjxoZWFkZXI+CiAgPGRpdiBjbGFzcz0ibG9nbyI+bGluZW48L2Rpdj4KICA8ZGl2IGNsYXNzPSJzdWJ0aXRsZSI+CiAgICBBRE1JTklTVFJBVElPTgogIDwvZGl2Pgo8L2hlYWRlcj4KCjxtYWluPgoKPHNlY3Rpb24gY2xhc3M9InBhbmVsIGxvZ2luIiBpZD0ibG9naW5QYW5lbCI+CgogIDxoMT5BZG1pbiBMb2dpbjwvaDE+CgogIDxwIGNsYXNzPSJjYXB0aW9uIj4KICAgIOmBi+WWtuiAheWwgueUqOODreOCsOOCpOODswogIDwvcD4KCiAgPGZvcm0gaWQ9ImFkbWluTG9naW4iPgoKICAgIDxsYWJlbCBmb3I9ImVtYWlsIj4KICAgICAg44Oh44O844Or44Ki44OJ44Os44K5CiAgICA8L2xhYmVsPgoKICAgIDxpbnB1dCBpZD0iZW1haWwiCiAgICAgIHR5cGU9ImVtYWlsIiBhdXRvY29tcGxldGU9InVzZXJuYW1lIgogICAgICBhdXRvY29tcGxldGU9InVzZXJuYW1lIgogICAgICByZXF1aXJlZD4KCiAgICA8bGFiZWwgZm9yPSJwYXNzd29yZCI+CiAgICAgIOODkeOCueODr+ODvOODiQogICAgPC9sYWJlbD4KCiAgPGlucHV0IGlkPSJwYXNzd29yZCIKICB0eXBlPSJwYXNzd29yZCIKICBhdXRvY29tcGxldGU9ImN1cnJlbnQtcGFzc3dvcmQiCiAgcmVxdWlyZWQ+Cgo8bGFiZWwgc3R5bGU9ImRpc3BsYXk6ZmxleDthbGlnbi1pdGVtczpjZW50ZXI7Z2FwOjhweDttYXJnaW46MTJweCAwO2ZvbnQtc2l6ZToxM3B4OyI+CiAgPGlucHV0IHR5cGU9ImNoZWNrYm94IgogICAgc3R5bGU9IndpZHRoOjE4cHg7aGVpZ2h0OjE4cHg7IgogICAgb25jaGFuZ2U9ImRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdwYXNzd29yZCcpLnR5cGU9dGhpcy5jaGVja2VkPyd0ZXh0JzoncGFzc3dvcmQnIj4KICDjg5Hjgrnjg6/jg7zjg4njgpLooajnpLrjgZnjgosKPC9sYWJlbD4KCjxsYWJlbCBzdHlsZT0iZGlzcGxheTpmbGV4O2FsaWduLWl0ZW1zOmNlbnRlcjtnYXA6OHB4O21hcmdpbjoxNnB4IDA7Zm9udC1zaXplOjEzcHg7Ij4KICA8aW5wdXQgdHlwZT0iY2hlY2tib3giIGlkPSJyZW1lbWJlck1lIgogICAgc3R5bGU9IndpZHRoOjE4cHg7aGVpZ2h0OjE4cHg7Ij4KICDjg63jgrDjgqTjg7PnirbmhYvjgpLkv53mjIHjgZnjgovvvIg35pel6ZaT77yJCjwvbGFiZWw+Cgo8YnV0dG9uIGNsYXNzPSJwcmltYXJ5IiB0eXBlPSJzdWJtaXQiPgogIOeuoeeQhueUu+mdouOBuOODreOCsOOCpOODswo8L2J1dHRvbj4KICA8L2Zvcm0+CgogIDxwIGNsYXNzPSJtZXNzYWdlIiBpZD0ibG9naW5NZXNzYWdlIgogICAgYXJpYS1saXZlPSJwb2xpdGUiPjwvcD4KCjwvc2VjdGlvbj4KCjxzZWN0aW9uIGlkPSJkYXNoYm9hcmQiIGhpZGRlbj4KCiAgPGgxPkRhc2hib2FyZDwvaDE+CgogIDxwIGNsYXNzPSJjYXB0aW9uIj4KICAgIGxpbmVuIOmBi+WWtueuoeeQhuODgOODg+OCt+ODpeODnOODvOODiQogIDwvcD4KPGRpdiBjbGFzcz0icGFuZWwiPgogIDxkaXYgY2xhc3M9InBhbmVsIj4KICA8aDI+44Oh44O844Or6Kit5a6aPC9oMj4KICA8cCBjbGFzcz0iY2FwdGlvbiI+55m76Yyy5riI44G/44Gu566h55CG6ICF44Oh44O844Or44Ki44OJ44Os44K544Gr6YCB5L+h44GX44G+44GZ44CCPC9wPgoKICA8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgY2xhc3M9InByaW1hcnkiIGlkPSJ0ZXN0RW1haWxCdXR0b24iPgogICAg44OG44K544OI44Oh44O844Or44KS6YCB5L+h44GZ44KLCiAgPC9idXR0b24+CgogIDxwIGlkPSJ0ZXN0RW1haWxNZXNzYWdlIiBhcmlhLWxpdmU9InBvbGl0ZSI+PC9wPgo8L2Rpdj4KICA8aDI+44Oh44O844Or6Kit5a6aPC9oMj4KCiAgPHAgY2xhc3M9ImNhcHRpb24iPueZu+mMsua4iOOBv+OBrueuoeeQhuiAheODoeODvOODq+OCouODieODrOOCueOBq+mAgeS/oeOBl+OBvuOBmeOAgjwvcD4KCiAgPGJ1dHRvbiB0eXBlPSJidXR0b24iIGNsYXNzPSJwcmltYXJ5IiBpZD0idGVzdEVtYWlsQnV0dG9uIj4KICAgIOODhuOCueODiOODoeODvOODq+OCkumAgeS/oeOBmeOCiwogIDwvYnV0dG9uPgoKICA8cCBpZD0idGVzdEVtYWlsTWVzc2FnZSIgYXJpYS1saXZlPSJwb2xpdGUiPjwvcD4KPC9kaXY+CiAgPHAgaWQ9ImFkbWluTmFtZSI+PC9wPgoKICA8ZGl2IGNsYXNzPSJncmlkIj4KCiAgICA8ZGl2IGNsYXNzPSJzdGF0Ij4KICAgICAgPGRpdiBjbGFzcz0iY2FwdGlvbiI+55m76Yyy5Lya5ZOh5pWwPC9kaXY+CiAgICAgIDxkaXYgY2xhc3M9Im51bWJlciIgaWQ9InVzZXJDb3VudCI+4oCUPC9kaXY+CiAgICA8L2Rpdj4KCiAgICA8ZGl2IGNsYXNzPSJzdGF0Ij4KICAgICAgPGRpdiBjbGFzcz0iY2FwdGlvbiI+55m76Yyy6Kyb5bir5pWwPC9kaXY+CiAgICAgIDxkaXYgY2xhc3M9Im51bWJlciIgaWQ9Imluc3RydWN0b3JDb3VudCI+4oCUPC9kaXY+CiAgICA8L2Rpdj4KCiAgICA8ZGl2IGNsYXNzPSJzdGF0Ij4KICAgICAgPGRpdiBjbGFzcz0iY2FwdGlvbiI+5L2T6aiT5LqI57SEPC9kaXY+CiAgICAgIDxkaXYgY2xhc3M9Im51bWJlciIgaWQ9ImJvb2tpbmdDb3VudCI+4oCUPC9kaXY+CiAgICA8L2Rpdj4KCiAgICA8ZGl2IGNsYXNzPSJzdGF0Ij4KICAgICAgPGRpdiBjbGFzcz0iY2FwdGlvbiI+5LuK5pyI44Gu5aOy5LiKPC9kaXY+CiAgICAgIDxkaXYgY2xhc3M9Im51bWJlciIgaWQ9InNhbGVzIj7igJQ8L2Rpdj4KICAgIDwvZGl2PgoKICA8L2Rpdj4KCiAgPHNlY3Rpb24gY2xhc3M9InBhbmVsIiBpZD0ibW9udGhseVJldHVyblBhbmVsIj4KICAgIDxoMj7mnIg05Zue44Gu54m55Yil5Zue5pWw6L+U6YKEPC9oMj4KICAgIDxwIGNsYXNzPSJjYXB0aW9uIj7plovlp4vlvozjg7vmnInlirnmnJ/plpPlhoXjga7kuojntITjgasx5Zue44Gu44G/44CC44Os44OD44K544Oz44GM6KGM44KP44KM44Gf44GL6YG45oqe44GX44Gm44GP44Gg44GV44GE44CC5LqI57SE54q25oWL44GoU3RyaXBl44Gv5aSJ5pu044GX44G+44Gb44KT44CCPC9wPgogICAgPGxhYmVsIGZvcj0icmV0dXJuQm9va2luZ0lkIj7kuojntITnlarlj7c8L2xhYmVsPgogICAgPGlucHV0IGlkPSJyZXR1cm5Cb29raW5nSWQiIHR5cGU9Im51bWJlciIgbWluPSIxIiBzdGVwPSIxIj4KICAgIDxidXR0b24gdHlwZT0iYnV0dG9uIiBjbGFzcz0icHJpbWFyeSIgaWQ9InJldHVyblByZXZpZXciPuWvvuixoeOCkueiuuiqjeOBmeOCizwvYnV0dG9uPgogICAgPHAgaWQ9InJldHVybkluZm8iIHJvbGU9InN0YXR1cyIgYXJpYS1saXZlPSJwb2xpdGUiPjwvcD4KICAgIDxsYWJlbCBmb3I9InJldHVyblJlYXNvbiI+55CG55Sx77yI5b+F6aCI77yJPC9sYWJlbD4KICAgIDxpbnB1dCBpZD0icmV0dXJuUmVhc29uIiBtYXhsZW5ndGg9IjUwMCI+CiAgICA8bGFiZWwgZm9yPSJyZXR1cm5IZWxkIj7jg6zjg4Pjgrnjg7Plrp/mlr3vvIjlv4XpoIjvvIk8L2xhYmVsPgogICAgPHNlbGVjdCBpZD0icmV0dXJuSGVsZCI+PG9wdGlvbiB2YWx1ZT0iIj7pgbjmip7jgZfjgabjgY/jgaDjgZXjgYQ8L29wdGlvbj48b3B0aW9uIHZhbHVlPSIwIj7ooYzjgo/jgozjgarjgYvjgaPjgZ/vvIjorJvluKvloLHphaww5YaG44O757K+566X5a++6LGh5aSW77yJPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT0iMSI+6KGM44KP44KM44Gf77yI6Kyb5bir5aCx6YWs44Gv5aSJ5pu044GX44Gq44GE77yJPC9vcHRpb24+PC9zZWxlY3Q+CiAgICA8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgY2xhc3M9InByaW1hcnkiIGlkPSJyZXR1cm5Db21taXQiIGRpc2FibGVkPjHlm57liIbjgpLov5TpgoTjgZnjgos8L2J1dHRvbj4KICA8L3NlY3Rpb24+CgogIDxzZWN0aW9uIGNsYXNzPSJwYW5lbCIgaWQ9InNwZWNpYWxMZXNzb25QYW5lbCI+CiAgICA8aDI+6ZaL5aeL5b6M44Gr6KGM44KP44KM44Gq44GL44Gj44Gf44Os44OD44K544OzPC9oMj4KICAgIDxwIGNsYXNzPSJjYXB0aW9uIj7ljZjnmbrjga/lhajpoY3ov5Tph5Hjga7lh6bnkIblvoXjgaHjgavnmbvpjLLjgZfjgIHpgJrjgYTmlL7poYzjga/orJvluKvloLHphaww5YaG44CC6YGO5Y6744Gu5aCx6YWs6KiY6Yyy44Gv5YmK6Zmk44GX44Gq44GE44Gn57K+566X44GL44KJ6Zmk44GN44G+44GZ44CCPC9wPgogICAgPGxhYmVsIGZvcj0ic3BlY2lhbEJvb2tpbmdJZCI+5LqI57SE55Wq5Y+3PC9sYWJlbD4KICAgIDxpbnB1dCBpZD0ic3BlY2lhbEJvb2tpbmdJZCIgdHlwZT0ibnVtYmVyIiBtaW49IjEiIHN0ZXA9IjEiPgogICAgPGJ1dHRvbiB0eXBlPSJidXR0b24iIGNsYXNzPSJwcmltYXJ5IiBpZD0ic3BlY2lhbFByZXZpZXciPuWvvuixoeOCkueiuuiqjeOBmeOCizwvYnV0dG9uPgogICAgPHAgaWQ9InNwZWNpYWxJbmZvIiByb2xlPSJzdGF0dXMiIGFyaWEtbGl2ZT0icG9saXRlIj48L3A+CiAgICA8bGFiZWwgZm9yPSJzcGVjaWFsUmVhc29uQ29kZSI+5pyq5a6f5pa955CG55Sx77yI5b+F6aCI77yJPC9sYWJlbD4KICAgIDxzZWxlY3QgaWQ9InNwZWNpYWxSZWFzb25Db2RlIj48b3B0aW9uIHZhbHVlPSIiPumBuOaKnuOBl+OBpuOBj+OBoOOBleOBhDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9Imluc3RydWN0b3JfYWJzZW50Ij7orJvluKvjga7mrKDluK08L29wdGlvbj48b3B0aW9uIHZhbHVlPSJkaXNhc3RlciI+54G95a6zPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT0iY29ubmVjdGlvbl9mYWlsdXJlIj7pgJrkv6HpmpzlrrM8L29wdGlvbj48L3NlbGVjdD4KICAgIDxsYWJlbCBmb3I9InNwZWNpYWxSZWFzb24iPuips+e0sO+8iOW/hemgiO+8iTwvbGFiZWw+CiAgICA8aW5wdXQgaWQ9InNwZWNpYWxSZWFzb24iIG1heGxlbmd0aD0iNTAwIj4KICAgIDxidXR0b24gdHlwZT0iYnV0dG9uIiBpZD0ic3BlY2lhbENvbW1pdCIgY2xhc3M9InByaW1hcnkiIGRpc2FibGVkPuacquWun+aWveOCkuiomOmMsuOBmeOCizwvYnV0dG9uPgogIDwvc2VjdGlvbj4KCiAgPHNlY3Rpb24gY2xhc3M9InBhbmVsIiBpZD0icmVmdW5kUmV2aWV3UGFuZWwiIGFyaWEtbGFiZWxsZWRieT0icmVmdW5kUmV2aWV3SGVhZGluZyI+CiAgICA8aDIgaWQ9InJlZnVuZFJldmlld0hlYWRpbmciPui/lOmHkeOBjOatouOBvuOBo+OBpuOBhOOCi+azqOaWhzwvaDI+CiAgICA8cCBjbGFzcz0iY2FwdGlvbiI+5aSx5pWX44O76KaB56K66KqN44KS5YSq5YWI6KGo56S644GX44CB5pyq5Yem55CG44O7U3RyaXBl56K66KqN5Lit44KC56K66KqN44Gn44GN44G+44GZ44CC44GT44GT44Gn44Gv6L+U6YeR44KS5a6f6KGM44GX44G+44Gb44KT44CCPC9wPgogICAgPGJ1dHRvbiB0eXBlPSJidXR0b24iIGNsYXNzPSJtZW51IiBpZD0icmVmdW5kUmVsb2FkIj7mnIDmlrDjga7nirbmhYvjgpLoqq3jgb/ovrzjgoAgPHNwYW4+4oa7PC9zcGFuPjwvYnV0dG9uPgogICAgPHAgaWQ9InJlZnVuZFN0YXR1cyIgcm9sZT0ic3RhdHVzIiBhcmlhLWxpdmU9InBvbGl0ZSI+PC9wPgogICAgPGRpdiBpZD0icmVmdW5kUm93cyI+PC9kaXY+CiAgICA8ZGl2IGlkPSJyZWZ1bmRQYWdpbmciIGhpZGRlbj4KICAgICAgPGJ1dHRvbiB0eXBlPSJidXR0b24iIGlkPSJyZWZ1bmRQcmV2Ij7liY3jga41MOS7tjwvYnV0dG9uPgogICAgICA8YnV0dG9uIHR5cGU9ImJ1dHRvbiIgaWQ9InJlZnVuZE5leHQiPuasoeOBrjUw5Lu2PC9idXR0b24+CiAgICA8L2Rpdj4KICA8L3NlY3Rpb24+CgogIDxzZWN0aW9uIGNsYXNzPSJwYW5lbCI+CgogICAgPGgyPk1hbmFnZW1lbnQ8L2gyPgoKICAgIDxidXR0b24gY2xhc3M9Im1lbnUiIGlkPSJ1c2Vyc01lbnUiIGRpc2FibGVkPgogICAgICDkvJrlk6HnrqHnkIYgPHNwYW4+4oC6PC9zcGFuPgogICAgPC9idXR0b24+CgogICAgPGJ1dHRvbiBjbGFzcz0ibWVudSIgaWQ9Imluc3RydWN0b3JzTWVudSIgZGlzYWJsZWQ+CiAgICAgIOOCpOODs+OCueODiOODqeOCr+OCv+ODvOWvqeafuyA8c3Bhbj7igLo8L3NwYW4+CiAgICA8L2J1dHRvbj4KCiAgICA8YnV0dG9uIGNsYXNzPSJtZW51IiBpZD0ibGVzc29uc01lbnUiIGRpc2FibGVkPgogICAgICDjg6zjg4Pjgrnjg7PnrqHnkIYgPHNwYW4+4oC6PC9zcGFuPgogICAgPC9idXR0b24+CgogICAgPGJ1dHRvbiBjbGFzcz0ibWVudSIgaWQ9ImJvb2tpbmdzTWVudSIgZGlzYWJsZWQ+CiAgICAgIOS6iOe0hOeuoeeQhiA8c3Bhbj7igLo8L3NwYW4+CiAgICA8L2J1dHRvbj4KCiAgICA8YnV0dG9uIGNsYXNzPSJtZW51IiBpZD0icGF5bWVudHNNZW51IiBkaXNhYmxlZD4KICAgICAg5aOy5LiK44O75rG65riI566h55CGIDxzcGFuPuKAujwvc3Bhbj4KICAgIDwvYnV0dG9uPgoKICAgIDxidXR0b24gY2xhc3M9Im1lbnUiIGlkPSJzZXR0aW5nc01lbnUiIGRpc2FibGVkPgogICAgICDjgrXjg7zjg5PjgrnoqK3lrpogPHNwYW4+4oC6PC9zcGFuPgogICAgPC9idXR0b24+CgogIDwvc2VjdGlvbj4KCiAgPHNlY3Rpb24gY2xhc3M9InBhbmVsIiBpZD0iY29udGVudFBhbmVsIiBoaWRkZW4+CiAgICA8aDIgaWQ9ImNvbnRlbnRUaXRsZSI+PC9oMj4KICAgIDxkaXYgaWQ9ImNvbnRlbnRCb2R5Ij48L2Rpdj4KICA8L3NlY3Rpb24+CgogIDxwIGNsYXNzPSJtZXNzYWdlIiBpZD0iYWRtaW5NZXNzYWdlIgogICAgYXJpYS1saXZlPSJwb2xpdGUiPjwvcD4KCiAgPGJ1dHRvbiBjbGFzcz0ibG9nb3V0IiBpZD0ibG9nb3V0QnV0dG9uIj4KICAgIOODreOCsOOCouOCpuODiAogIDwvYnV0dG9uPgoKPC9zZWN0aW9uPgoKPC9tYWluPgoKPGZvb3Rlcj4KICBsaW5lbiDigJQgWU9HQSAmIERJRVQKPC9mb290ZXI+Cgo8c2NyaXB0IHNyYz0iLi9hZG1pbi5qcyIgZGVmZXI+PC9zY3JpcHQ+Cgo8L2JvZHk+CjwvaHRtbD4K"],"/admin.js":["text/javascript; charset=utf-8","InVzZSBzdHJpY3QiOwoKY29uc3QgJCA9IGlkID0+IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKGlkKTsKbGV0IHJlZnVuZEdlbmVyYXRpb249MCxyZWZ1bmRPZmZzZXQ9MDsKY29uc3QgeWVuPXY9PnY9PW51bGw/IuacqueiuuWumiI6TnVtYmVyKHYpLnRvTG9jYWxlU3RyaW5nKCJqYS1KUCIpKyLlhoYiOwpjb25zdCBlcG9jaExhYmVsPXY9PnY9PW51bGx8fCFOdW1iZXIuaXNGaW5pdGUoTnVtYmVyKHYpKT8i4oCUIjpuZXcgSW50bC5EYXRlVGltZUZvcm1hdCgiamEtSlAiLHt0aW1lWm9uZToiQXNpYS9Ub2t5byIsZGF0ZVN0eWxlOiJzaG9ydCIsdGltZVN0eWxlOiJzaG9ydCJ9KS5mb3JtYXQobmV3IERhdGUoTnVtYmVyKHYpKjEwMDApKTsKY29uc3QgcmVmdW5kUGhhc2VMYWJlbD17ZmFpbGVkOiLlpLHmlZfjg7vopoHnorroqo0iLHJldmlldzoi6KaB56K66KqN77yI5YaN6YCB44GX44Gq44GE77yJIixxdWV1ZWQ6IuWHpueQhuW+heOBoSIscGVuZGluZzoiU3RyaXBl56K66KqN5LitIixhdHRlbnRpb246IuS6iOe0hOacqueiuuWumuODu+i/lOmHkeimgeWIpOaWrSJ9OwpmdW5jdGlvbiBjbGVhclJlZnVuZFJldmlldygpewogIHJlZnVuZEdlbmVyYXRpb24rKztyZWZ1bmRPZmZzZXQ9MDsKICAkKCJyZWZ1bmRSb3dzIikucmVwbGFjZUNoaWxkcmVuKCk7JCgicmVmdW5kUGFnaW5nIikuaGlkZGVuPXRydWU7JCgicmVmdW5kU3RhdHVzIikudGV4dENvbnRlbnQ9IiI7Cn0KYXN5bmMgZnVuY3Rpb24gbG9hZFJlZnVuZFJldmlldyhvZmZzZXQ9MCl7CiAgY29uc3Qgbj0rK3JlZnVuZEdlbmVyYXRpb24scm93cz0kKCJyZWZ1bmRSb3dzIiksc3RhdHVzPSQoInJlZnVuZFN0YXR1cyIpOwogIGlmKCQoImRhc2hib2FyZCIpLmhpZGRlbilyZXR1cm47CiAgcm93cy5yZXBsYWNlQ2hpbGRyZW4oKTskKCJyZWZ1bmRQYWdpbmciKS5oaWRkZW49dHJ1ZTskKCJyZWZ1bmRSZWxvYWQiKS5kaXNhYmxlZD10cnVlO3N0YXR1cy50ZXh0Q29udGVudD0i6Kqt44G/6L6844G/5Lit4oCmIjsKICB0cnl7CiAgICBjb25zdCBkYXRhPWF3YWl0IGFwaSgiYWRtaW4vcmVmdW5kcy1zdG9wcGVkP29mZnNldD0iK2VuY29kZVVSSUNvbXBvbmVudChvZmZzZXQpKTsKICAgIGlmKG4hPT1yZWZ1bmRHZW5lcmF0aW9ufHwkKCJkYXNoYm9hcmQiKS5oaWRkZW4pcmV0dXJuOwogICAgaWYoIUFycmF5LmlzQXJyYXkoZGF0YS5pdGVtcyl8fGRhdGEub2Zmc2V0IT09b2Zmc2V0KXRocm93IEVycm9yKCLkuIDopqfjga7lj5blvpfjgavlpLHmlZfjgZfjgb7jgZfjgZ8iKTsKICAgIHJlZnVuZE9mZnNldD1vZmZzZXQ7CiAgICBmb3IoY29uc3QgaXRlbSBvZiBkYXRhLml0ZW1zKXsKICAgICAgY29uc3QgY2FyZD1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJhcnRpY2xlIik7Y2FyZC5zdHlsZS5jc3NUZXh0PSJwYWRkaW5nOjEycHg7Ym9yZGVyOjFweCBzb2xpZCAjZGVkOGNlO2JvcmRlci1yYWRpdXM6MTBweDttYXJnaW46LjY1cmVtIDA7b3ZlcmZsb3ctd3JhcDphbnl3aGVyZSI7CiAgICAgIGNvbnN0IHRpdGxlPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoInN0cm9uZyIpLHBoYXNlPXJlZnVuZFBoYXNlTGFiZWxbaXRlbS5waGFzZV18fCLnirbmhYvnorroqo3jgYzlv4XopoEiOwogICAgICB0aXRsZS50ZXh0Q29udGVudD1waGFzZSsoaXRlbS5raW5kPT09ImNhbmNlbCI/IiDjg7sg5LqI57SE5Y+W5raIIjppdGVtLmtpbmQ9PT0ibGF0ZSI/IiDjg7sg5LqI57SE5pyq56K65a6a44Gu6L+U6YeRIjoiIOODuyDkuojntITmnKrnorrlrpoiKTsKICAgICAgdGl0bGUuc3R5bGUuY29sb3I9aXRlbS5wcmlvcml0eT09PTA/IiNhMDUwNDUiOiIjNjE1OTRjIjtjYXJkLmFwcGVuZCh0aXRsZSk7CiAgICAgIGNvbnN0IGZpZWxkcz1bWyLms6jmlodJRCIsaXRlbS5vcmRlcl9pZF0sWyLkuojntITnlarlj7ciLGl0ZW0uYm9va2luZ19pZF0sWyLkvJrlk6Hnlarlj7ciLGl0ZW0ubWVtYmVyX2lkXSxbIuaxuua4iOmhjSIseWVuKGl0ZW0ucGFpZF95ZW4pXSxbIui/lOmHkeS6iOWumumhjSIseWVuKGl0ZW0uYW1vdW50X3llbildLFsi6KiY6Yyy5pel5pmCIixlcG9jaExhYmVsKGl0ZW0ucmVxdWVzdGVkX2F0KV0sWyLmnIDliJ3jga7lh6bnkIYiLGVwb2NoTGFiZWwoaXRlbS5maXJzdF9hdHRlbXB0KV0sWyLmrKHlm57norroqo0iLGVwb2NoTGFiZWwoaXRlbS5uZXh0X3J1bnx8bnVsbCldLFsiUGF5bWVudEludGVudCBJRCIsaXRlbS5wYXltZW50X2ludGVudF0sWyLov5Tph5FJRCIsaXRlbS5yZWZ1bmRfaWRdXTsKICAgICAgZm9yKGNvbnN0IFtsYWJlbCx2YWx1ZV0gb2YgZmllbGRzKXtjb25zdCBsaW5lPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoInAiKTtsaW5lLnN0eWxlLmNzc1RleHQ9Im1hcmdpbjouMjhyZW0gMDtmb250LXNpemU6Ljg1cmVtIjtsaW5lLnRleHRDb250ZW50PWxhYmVsKyLvvJoiKyh2YWx1ZT8/IuKAlCIpO2NhcmQuYXBwZW5kKGxpbmUpO30KICAgICAgcm93cy5hcHBlbmQoY2FyZCk7CiAgICB9CiAgICBzdGF0dXMudGV4dENvbnRlbnQ9ZGF0YS5pdGVtcy5sZW5ndGg/KChvZmZzZXQrMSkrIuOAnCIrKG9mZnNldCtkYXRhLml0ZW1zLmxlbmd0aCkrIuS7tuOCkuihqOekuuOBl+OBpuOBhOOBvuOBmeOAgiIpOihvZmZzZXQ/IuOBk+OBruODmuODvOOCuOOBq+azqOaWh+OBr+OBguOCiuOBvuOBm+OCk+OAgiI6IuimgeeiuuiqjeODu+WHpueQhuW+heOBoeOBrui/lOmHkeazqOaWh+OBr+OBguOCiuOBvuOBm+OCk+OAgiIpOwogICAgJCgicmVmdW5kUHJldiIpLmRpc2FibGVkPW9mZnNldD09PTA7JCgicmVmdW5kTmV4dCIpLmRpc2FibGVkPSFkYXRhLmhhc19tb3JlOyQoInJlZnVuZFBhZ2luZyIpLmhpZGRlbj1vZmZzZXQ9PT0wJiYhZGF0YS5oYXNfbW9yZTsKICB9Y2F0Y2goZXJyb3IpewogICAgaWYobiE9PXJlZnVuZEdlbmVyYXRpb258fCQoImRhc2hib2FyZCIpLmhpZGRlbilyZXR1cm47CiAgICBpZihlcnJvci5zdGF0dXM9PT00MDF8fGVycm9yLnN0YXR1cz09PTQwMyl7c2hvd0xvZ2luKCLnrqHnkIbogIXjgajjgZfjgabjg63jgrDjgqTjg7PjgZfnm7TjgZfjgabjgY/jgaDjgZXjgYTjgIIiKTtyZXR1cm47fQogICAgc3RhdHVzLnRleHRDb250ZW50PSLov5Tph5HkuIDopqfjgpLlj5blvpfjgafjgY3jgb7jgZvjgpPjgafjgZfjgZ/jgILlho3oqq3jgb/ovrzjgb/jgZfjgabjgY/jgaDjgZXjgYTjgIIiOwogIH1maW5hbGx5e2lmKG49PT1yZWZ1bmRHZW5lcmF0aW9uKSQoInJlZnVuZFJlbG9hZCIpLmRpc2FibGVkPWZhbHNlO30KfQoKCmFzeW5jIGZ1bmN0aW9uIGFwaShwYXRoLCBkYXRhKSB7CiAgY29uc3Qgb3B0aW9ucyA9IHsKICAgIG1ldGhvZDogZGF0YSA9PT0gdW5kZWZpbmVkID8gIkdFVCIgOiAiUE9TVCIsCiAgICBjcmVkZW50aWFsczogInNhbWUtb3JpZ2luIiwKICAgIGNhY2hlOiAibm8tc3RvcmUiLAogICAgaGVhZGVyczogewogICAgICAiQ29udGVudC1UeXBlIjogImFwcGxpY2F0aW9uL2pzb24iCiAgICB9CiAgfTsKCiAgaWYgKGRhdGEgIT09IHVuZGVmaW5lZCkgewogICAgb3B0aW9ucy5ib2R5ID0gSlNPTi5zdHJpbmdpZnkoZGF0YSk7CiAgfQoKICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGZldGNoKCIvYXBpLyIgKyBwYXRoLCBvcHRpb25zKTsKICBjb25zdCByZXN1bHQgPSBhd2FpdCByZXNwb25zZS5qc29uKCk7CgogIGlmICghcmVzcG9uc2Uub2spIHsKICAgIGNvbnN0IGVycm9yID0gbmV3IEVycm9yKHJlc3VsdC5lcnJvciB8fCAi5Yem55CG44Gr5aSx5pWX44GX44G+44GX44GfIik7CiAgICBlcnJvci5zdGF0dXMgPSByZXNwb25zZS5zdGF0dXM7CiAgICB0aHJvdyBlcnJvcjsKICB9CgogIHJldHVybiByZXN1bHQ7Cn0KCmZ1bmN0aW9uIHNob3dMb2dpbihtZXNzYWdlID0gIiIpIHsKICAkKCJkYXNoYm9hcmQiKS5oaWRkZW4gPSB0cnVlOwogIGNsZWFyUmVmdW5kUmV2aWV3KCk7CiAgJCgicmVmdW5kUmVsb2FkIikuZGlzYWJsZWQ9ZmFsc2U7CiAgJCgibG9naW5QYW5lbCIpLmhpZGRlbiA9IGZhbHNlOwogICQoImxvZ2luTWVzc2FnZSIpLnRleHRDb250ZW50ID0gbWVzc2FnZTsKICAkKCJwYXNzd29yZCIpLnZhbHVlID0gIiI7Cn0KCmFzeW5jIGZ1bmN0aW9uIHNob3dEYXNoYm9hcmQodXNlcikgewogIGlmICh1c2VyLnJvbGUgIT09ICJhZG1pbiIpIHsKICAgIHNob3dMb2dpbigi566h55CG6ICF5qip6ZmQ44GM44GC44KK44G+44Gb44KT44CCIik7CiAgICByZXR1cm47CiAgfQoKICAkKCJsb2dpblBhbmVsIikuaGlkZGVuID0gdHJ1ZTsKICAkKCJkYXNoYm9hcmQiKS5oaWRkZW4gPSBmYWxzZTsKICAkKCJhZG1pbk5hbWUiKS50ZXh0Q29udGVudCA9IHVzZXIubmFtZSArICIg5qeYIjsKCiAgYXdhaXQgUHJvbWlzZS5hbGwoW2xvYWREYXNoYm9hcmQoKSxsb2FkUmVmdW5kUmV2aWV3KDApXSk7Cn0KCmFzeW5jIGZ1bmN0aW9uIGxvYWREYXNoYm9hcmQoKSB7CiAgdHJ5IHsKICAgIGNvbnN0IGRhdGEgPSBhd2FpdCBhcGkoImFkbWluL2Rhc2hib2FyZCIpOwoKICAgICQoInVzZXJDb3VudCIpLnRleHRDb250ZW50ID0KICAgICAgTnVtYmVyKGRhdGEudXNlcnMgfHwgMCkgKyAiIOWQjSI7CgogICAgJCgiaW5zdHJ1Y3RvckNvdW50IikudGV4dENvbnRlbnQgPQogICAgICBOdW1iZXIoZGF0YS5pbnN0cnVjdG9ycyB8fCAwKSArICIg5ZCNIjsKCiAgICAkKCJib29raW5nQ291bnQiKS50ZXh0Q29udGVudCA9CiAgICAgIE51bWJlcihkYXRhLmJvb2tpbmdzIHx8IDApICsgIiDku7YiOwoKICAgICQoInNhbGVzIikudGV4dENvbnRlbnQgPQogICAgICAiwqUiICsgTnVtYmVyKGRhdGEuc2FsZXMgfHwgMCkudG9Mb2NhbGVTdHJpbmcoImphLUpQIik7CgogICAgJCgiYWRtaW5NZXNzYWdlIikudGV4dENvbnRlbnQgPSAiIjsKCiAgfSBjYXRjaCAoZXJyb3IpIHsKICAgIGlmIChlcnJvci5zdGF0dXMgPT09IDQwMSB8fCBlcnJvci5zdGF0dXMgPT09IDQwMykgewogICAgICBzaG93TG9naW4oIueuoeeQhuiAheOBqOOBl+OBpuODreOCsOOCpOODs+OBl+OBpuOBj+OBoOOBleOBhOOAgiIpOwogICAgICByZXR1cm47CiAgICB9CgogICAgJCgiYWRtaW5NZXNzYWdlIikudGV4dENvbnRlbnQgPQogICAgICAi6ZuG6KiI5qmf6IO944Gv5rqW5YKZ5Lit44CB44G+44Gf44Gv5Y+W5b6X44Gn44GN44G+44Gb44KT44CCIjsKICB9Cn0KCiQoImFkbWluTG9naW4iKS5hZGRFdmVudExpc3RlbmVyKCJzdWJtaXQiLCBhc3luYyBldmVudCA9PiB7CiAgZXZlbnQucHJldmVudERlZmF1bHQoKTsKCiAgY29uc3QgYnV0dG9uID0gZXZlbnQuY3VycmVudFRhcmdldC5xdWVyeVNlbGVjdG9yKCJidXR0b24iKTsKICBidXR0b24uZGlzYWJsZWQgPSB0cnVlOwoKICAkKCJsb2dpbk1lc3NhZ2UiKS50ZXh0Q29udGVudCA9ICLjg63jgrDjgqTjg7PjgZfjgabjgYTjgb7jgZnigKYiOwoKICB0cnkgewogICAgYXdhaXQgYXBpKCJsb2dpbiIsIHsKICAgICAgZW1haWw6ICQoImVtYWlsIikudmFsdWUudHJpbSgpLAogICAgcGFzc3dvcmQ6ICQoInBhc3N3b3JkIikudmFsdWUsCnJlbWVtYmVyOiAkKCJyZW1lbWJlck1lIik/LmNoZWNrZWQgPT09IHRydWUKICAgIH0pOwoKICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGFwaSgibWUiKTsKCiAgICBpZiAocmVzdWx0LnVzZXIucm9sZSAhPT0gImFkbWluIikgewogICAgICBhd2FpdCBhcGkoImxvZ291dCIsIHt9KTsKICAgICAgc2hvd0xvZ2luKCLnrqHnkIbogIXmqKnpmZDjgYzjgYLjgorjgb7jgZvjgpPjgIIiKTsKICAgICAgcmV0dXJuOwogICAgfQoKICAgICQoInBhc3N3b3JkIikudmFsdWUgPSAiIjsKICAgIGF3YWl0IHNob3dEYXNoYm9hcmQocmVzdWx0LnVzZXIpOwoKICB9IGNhdGNoIChlcnJvcikgewogICAgc2hvd0xvZ2luKGVycm9yLm1lc3NhZ2UpOwogIH0gZmluYWxseSB7CiAgICBidXR0b24uZGlzYWJsZWQgPSBmYWxzZTsKICB9Cn0pOwoKJCgibG9nb3V0QnV0dG9uIikuYWRkRXZlbnRMaXN0ZW5lcigiY2xpY2siLCBhc3luYyAoKSA9PiB7CiAgdHJ5IHsKICAgIGF3YWl0IGFwaSgibG9nb3V0Iiwge30pOwogICAgc2hvd0xvZ2luKCLjg63jgrDjgqLjgqbjg4jjgZfjgb7jgZfjgZ/jgIIiKTsKICB9IGNhdGNoIChlcnJvcikgewogICAgJCgiYWRtaW5NZXNzYWdlIikudGV4dENvbnRlbnQgPQogICAgICAi44Ot44Kw44Ki44Km44OI44Gr5aSx5pWX44GX44G+44GX44Gf44CCIjsKICB9Cn0pOwoKYXN5bmMgZnVuY3Rpb24gaW5pdGlhbGl6ZSgpIHsKICB0cnkgewogICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgYXBpKCJtZSIpOwoKICAgIGlmIChyZXN1bHQudXNlci5yb2xlID09PSAiYWRtaW4iKSB7CiAgICAgIGF3YWl0IHNob3dEYXNoYm9hcmQocmVzdWx0LnVzZXIpOwogICAgfSBlbHNlIHsKICAgICAgc2hvd0xvZ2luKCk7CiAgICB9CiAgfSBjYXRjaCB7CiAgICBzaG93TG9naW4oKTsKICB9Cn0KCiQoInJlZnVuZFJlbG9hZCIpLmFkZEV2ZW50TGlzdGVuZXIoImNsaWNrIiwoKT0+bG9hZFJlZnVuZFJldmlldygwKSk7CiQoInJlZnVuZFByZXYiKS5hZGRFdmVudExpc3RlbmVyKCJjbGljayIsKCk9PmxvYWRSZWZ1bmRSZXZpZXcoTWF0aC5tYXgoMCxyZWZ1bmRPZmZzZXQtNTApKSk7CiQoInJlZnVuZE5leHQiKS5hZGRFdmVudExpc3RlbmVyKCJjbGljayIsKCk9PmxvYWRSZWZ1bmRSZXZpZXcocmVmdW5kT2Zmc2V0KzUwKSk7CmluaXRpYWxpemUoKTsKLy8g6Kyb5bir5a+p5p+744O7566h55CG5qmf6IO9Cgpjb25zdCBpbnN0cnVjdG9yTWVudSA9ICQoImluc3RydWN0b3JzTWVudSIpOwoKaW5zdHJ1Y3Rvck1lbnUuZGlzYWJsZWQgPSBmYWxzZTsKCmluc3RydWN0b3JNZW51LmFkZEV2ZW50TGlzdGVuZXIoImNsaWNrIiwgbG9hZEluc3RydWN0b3JzKTsKCmFzeW5jIGZ1bmN0aW9uIGxvYWRJbnN0cnVjdG9ycygpIHsKICAkKCJjb250ZW50UGFuZWwiKS5oaWRkZW4gPSBmYWxzZTsKICAkKCJjb250ZW50VGl0bGUiKS50ZXh0Q29udGVudCA9ICLorJvluKvnmbvpjLLjg7vlr6nmn7vnrqHnkIYiOwoKICBjb25zdCBib2R5ID0gJCgiY29udGVudEJvZHkiKTsKICBib2R5LnRleHRDb250ZW50ID0gIuiqreOBv+i+vOOBv+S4reKApiI7CgogIHRyeSB7CiAgICBjb25zdCBkYXRhID0gYXdhaXQgYXBpKCJhZG1pbi9pbnN0cnVjdG9ycyIpOwoKICAgIGJvZHkucmVwbGFjZUNoaWxkcmVuKCk7CgogICAgaWYgKCFkYXRhLmluc3RydWN0b3JzLmxlbmd0aCkgewogICAgICBib2R5LnRleHRDb250ZW50ID0gIueZu+mMsuism+W4q+OBr+OBvuOBoOOBhOOBvuOBm+OCk+OAgiI7CiAgICAgIHJldHVybjsKICAgIH0KCiAgICBmb3IgKGNvbnN0IGl0ZW0gb2YgZGF0YS5pbnN0cnVjdG9ycykgewogICAgICBjb25zdCBjYXJkID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgiZGl2Iik7CgogICAgICBjYXJkLnN0eWxlLmNzc1RleHQgPSBgCiAgICAgICAgYmFja2dyb3VuZDojZmNmYWY3OwogICAgICAgIGJvcmRlcjoxcHggc29saWQgI2RlZDhjZTsKICAgICAgICBib3JkZXItcmFkaXVzOjE2cHg7CiAgICAgICAgcGFkZGluZzoyMHB4OwogICAgICAgIG1hcmdpbjoxNnB4IDA7CiAgICAgICAgY29sb3I6IzYyNWI0ZjsKICAgICAgYDsKCiAgICAgIGNvbnN0IG5hbWUgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCJoMyIpOwogICAgICBuYW1lLnRleHRDb250ZW50ID0gaXRlbS5kaXNwbGF5X25hbWU7CiAgICAgIGNhcmQuYXBwZW5kQ2hpbGQobmFtZSk7CgogICAgICBjb25zdCBzdGF0dXMgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCJwIik7CgogICAgICBzdGF0dXMudGV4dENvbnRlbnQgPQogICAgICAgIE51bWJlcihpdGVtLmFwcHJvdmVkKSA9PT0gMQogICAgICAgICAgPyAi5om/6KqN5riI44G/IgogICAgICAgICAgOiBOdW1iZXIoaXRlbS5hcHByb3ZlZCkgPT09IC0xCiAgICAgICAgICA/ICLlkKboqo0iCiAgICAgICAgICA6ICLlr6nmn7vkuK0iOwoKICAgICAgc3RhdHVzLnN0eWxlLmNzc1RleHQgPSBgCiAgICAgICAgY29sb3I6Izc4ODY2ZTsKICAgICAgICBmb250LXdlaWdodDpib2xkOwogICAgICBgOwoKICAgICAgY2FyZC5hcHBlbmRDaGlsZChzdGF0dXMpOwoKICAgICAgY29uc3QgZmllbGRzID0gWwogICAgICAgIFsi44Oh44O844Or44Ki44OJ44Os44K5IiwgaXRlbS5lbWFpbF0sCiAgICAgICAgWyLkv53mnInos4fmoLwiLCBpdGVtLnF1YWxpZmljYXRpb25dLAogICAgICAgIFsi6Ieq5bex57S55LuL44O757WM5q20IiwgaXRlbS5wcm9maWxlXSwKICAgICAgICBbIuWGmeecn1VSTCIsIGl0ZW0ucGhvdG9fdXJsXQogICAgICBdOwoKICAgICAgZm9yIChjb25zdCBbbGFiZWwsIHZhbHVlXSBvZiBmaWVsZHMpIHsKICAgICAgICBjb25zdCBoZWFkaW5nID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgicCIpOwogICAgICAgIGhlYWRpbmcudGV4dENvbnRlbnQgPSBsYWJlbDsKICAgICAgICBoZWFkaW5nLnN0eWxlLmNzc1RleHQgPQogICAgICAgICAgImZvbnQtc2l6ZToxMnB4O2NvbG9yOiM5NThiN2M7bWFyZ2luLWJvdHRvbTo1cHg7IjsKCiAgICAgICAgY29uc3QgdGV4dCA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoInAiKTsKICAgICAgICB0ZXh0LnRleHRDb250ZW50ID0gdmFsdWUgfHwgIuacqueZu+mMsiI7CiAgICAgICAgdGV4dC5zdHlsZS5jc3NUZXh0ID0KICAgICAgICAgICJ3aGl0ZS1zcGFjZTpwcmUtd3JhcDtvdmVyZmxvdy13cmFwOmFueXdoZXJlOyI7CgogICAgICAgIGNhcmQuYXBwZW5kKGhlYWRpbmcsIHRleHQpOwogICAgICB9CgogICAgICBpZiAoTnVtYmVyKGl0ZW0uYXBwcm92ZWQpID09PSAwKSB7CiAgICAgICAgY29uc3QgYWN0aW9ucyA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImRpdiIpOwoKICAgICAgICBhY3Rpb25zLnN0eWxlLmNzc1RleHQgPQogICAgICAgICAgImRpc3BsYXk6ZmxleDtnYXA6MTBweDttYXJnaW4tdG9wOjIwcHg7IjsKCiAgICAgICAgZm9yIChjb25zdCBhY3Rpb24gb2YgWyJhcHByb3ZlIiwgInJlamVjdCJdKSB7CiAgICAgICAgICBjb25zdCBidXR0b24gPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCJidXR0b24iKTsKCiAgICAgICAgICBidXR0b24udHlwZSA9ICJidXR0b24iOwoKICAgICAgICAgIGJ1dHRvbi50ZXh0Q29udGVudCA9CiAgICAgICAgICAgIGFjdGlvbiA9PT0gImFwcHJvdmUiCiAgICAgICAgICAgICAgPyAi5om/6KqN44GZ44KLIgogICAgICAgICAgICAgIDogIuWQpuiqjeOBmeOCiyI7CgogICAgICAgICAgYnV0dG9uLnN0eWxlLmNzc1RleHQgPSBgCiAgICAgICAgICAgIGZsZXg6MTsKICAgICAgICAgICAgcGFkZGluZzoxM3B4OwogICAgICAgICAgICBib3JkZXI6MDsKICAgICAgICAgICAgYm9yZGVyLXJhZGl1czoxMHB4OwogICAgICAgICAgICBiYWNrZ3JvdW5kOiR7CiAgICAgICAgICAgICAgYWN0aW9uID09PSAiYXBwcm92ZSIKICAgICAgICAgICAgICAgID8gIiM5MjliODciCiAgICAgICAgICAgICAgICA6ICIjYjQ5YTkxIgogICAgICAgICAgICB9OwogICAgICAgICAgICBjb2xvcjp3aGl0ZTsKICAgICAgICAgICAgY3Vyc29yOnBvaW50ZXI7CiAgICAgICAgICBgOwoKICAgICAgICAgIGJ1dHRvbi5hZGRFdmVudExpc3RlbmVyKCJjbGljayIsIGFzeW5jICgpID0+IHsKICAgICAgICAgICAgY29uc3QgbGFiZWwgPQogICAgICAgICAgICAgIGFjdGlvbiA9PT0gImFwcHJvdmUiID8gIuaJv+iqjSIgOiAi5ZCm6KqNIjsKCiAgICAgICAgICAgIGlmICghY29uZmlybSgKICAgICAgICAgICAgICBpdGVtLmRpc3BsYXlfbmFtZSArICLjgZXjgpPjgpIiICsKICAgICAgICAgICAgICBsYWJlbCArICLjgZfjgb7jgZnjgYvvvJ8iCiAgICAgICAgICAgICkpIHJldHVybjsKCiAgICAgICAgICAgIGNvbnN0IGJ1dHRvbnMgPQogICAgICAgICAgICAgIGFjdGlvbnMucXVlcnlTZWxlY3RvckFsbCgiYnV0dG9uIik7CgogICAgICAgICAgICBidXR0b25zLmZvckVhY2goYiA9PiBiLmRpc2FibGVkID0gdHJ1ZSk7CgogICAgICAgICAgICB0cnkgewogICAgICAgICAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGFwaSgKICAgICAgICAgICAgICAgICJhZG1pbi9pbnN0cnVjdG9ycy9yZXZpZXciLAogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICBpZDogaXRlbS5pZCwKICAgICAgICAgICAgICAgICAgYWN0aW9uOiBhY3Rpb24KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICApOwoKICAgICAgICAgICAgICBhbGVydChyZXN1bHQubWVzc2FnZSk7CgogICAgICAgICAgICAgIGF3YWl0IGxvYWRJbnN0cnVjdG9ycygpOwogICAgICAgICAgICAgIGF3YWl0IGxvYWREYXNoYm9hcmQoKTsKCiAgICAgICAgICAgIH0gY2F0Y2ggKGVycm9yKSB7CiAgICAgICAgICAgICAgYWxlcnQoZXJyb3IubWVzc2FnZSk7CiAgICAgICAgICAgICAgYnV0dG9ucy5mb3JFYWNoKGIgPT4gYi5kaXNhYmxlZCA9IGZhbHNlKTsKICAgICAgICAgICAgfQogICAgICAgICAgfSk7CgogICAgICAgICAgYWN0aW9ucy5hcHBlbmRDaGlsZChidXR0b24pOwogICAgICAgIH0KCiAgICAgICAgY2FyZC5hcHBlbmRDaGlsZChhY3Rpb25zKTsKICAgICAgfQoKICAgICAgYm9keS5hcHBlbmRDaGlsZChjYXJkKTsKICAgIH0KCiAgfSBjYXRjaCAoZXJyb3IpIHsKICAgIGJvZHkudGV4dENvbnRlbnQgPQogICAgICAi6Kyb5bir5LiA6Kan44KS5Y+W5b6X44Gn44GN44G+44Gb44KT44Gn44GX44Gf44CCIiArCiAgICAgIGVycm9yLm1lc3NhZ2U7CiAgfQp9CmRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoImNsaWNrIiwgYXN5bmMgKGV2ZW50KSA9PiB7CiAgY29uc3QgYnV0dG9uID0gZXZlbnQudGFyZ2V0LmNsb3Nlc3QoIiN0ZXN0RW1haWxCdXR0b24iKTsKICBpZiAoIWJ1dHRvbiB8fCBidXR0b24uZGlzYWJsZWQpIHJldHVybjsKCiAgY29uc3QgbWVzc2FnZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCJ0ZXN0RW1haWxNZXNzYWdlIik7CgogIGJ1dHRvbi5kaXNhYmxlZCA9IHRydWU7CiAgYnV0dG9uLnRleHRDb250ZW50ID0gIumAgeS/oeS4reKApiI7CgogIHRyeSB7CiAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBhcGkoImFkbWluL3Rlc3QtZW1haWwiLCB7fSk7CiAgICBtZXNzYWdlLnRleHRDb250ZW50ID0gcmVzdWx0Lm1lc3NhZ2U7CiAgICBhbGVydChyZXN1bHQubWVzc2FnZSk7CiAgfSBjYXRjaCAoZXJyb3IpIHsKICAgIG1lc3NhZ2UudGV4dENvbnRlbnQgPSBlcnJvci5tZXNzYWdlOwogICAgYWxlcnQoZXJyb3IubWVzc2FnZSk7CiAgfSBmaW5hbGx5IHsKICAgIGJ1dHRvbi5kaXNhYmxlZCA9IGZhbHNlOwogICAgYnV0dG9uLnRleHRDb250ZW50ID0gIuODhuOCueODiOODoeODvOODq+OCkumAgeS/oeOBmeOCiyI7CiAgfQp9KTsKCi8vIFN0b3JlZCBzdGFydF9hdCBpcyBVVEMgSVNPOyBmb3JtYXQgb24gdGhlIHNjcmlwdCBleHBsaWNpdGx5IGluIEphcGFuIFN0YW5kYXJkIFRpbWUuCmZ1bmN0aW9uIG9wZXJhdG9yU3RhcnRMYWJlbCh2YWx1ZSl7CiAgY29uc3QgZD1uZXcgRGF0ZSh2YWx1ZSk7CiAgcmV0dXJuIE51bWJlci5pc0Zpbml0ZShkLmdldFRpbWUoKSk/ZC50b0xvY2FsZVN0cmluZygiamEtSlAiLHt0aW1lWm9uZToiQXNpYS9Ub2t5byJ9KSsi77yI5pel5pys5pmC6ZaT77yJIjoi5pmC5Yi75LiN5piOIjsKfQovLyBBZG1pbi1vbmx5IGNvdXJ0ZXN5IGNyZWRpdCByZXR1cm4uIEEgcHJldmlldyBuZXZlciBhbHRlcnMgZGF0YS4KbGV0IHJldHVyblByZXZpZXdSb3c9bnVsbDsKJCgicmV0dXJuQm9va2luZ0lkIikuYWRkRXZlbnRMaXN0ZW5lcigiaW5wdXQiLCgpPT57CiAgcmV0dXJuUHJldmlld1Jvdz1udWxsOyQoInJldHVybkNvbW1pdCIpLmRpc2FibGVkPXRydWU7JCgicmV0dXJuSW5mbyIpLnRleHRDb250ZW50PSIiOwp9KTsKJCgicmV0dXJuUHJldmlldyIpLmFkZEV2ZW50TGlzdGVuZXIoImNsaWNrIixhc3luYygpPT57CiAgY29uc3QgaWQ9TnVtYmVyKCQoInJldHVybkJvb2tpbmdJZCIpLnZhbHVlKTsKICByZXR1cm5QcmV2aWV3Um93PW51bGw7JCgicmV0dXJuQ29tbWl0IikuZGlzYWJsZWQ9dHJ1ZTsKICAkKCJyZXR1cm5QcmV2aWV3IikuZGlzYWJsZWQ9dHJ1ZTsKICB0cnl7CiAgICBjb25zdCByPWF3YWl0IGFwaSgiYWRtaW4vbW9udGhseS1jcmVkaXQtcmV0dXJuP2Jvb2tpbmdfaWQ9IitlbmNvZGVVUklDb21wb25lbnQoaWQpKTsKICAgIGlmKE51bWJlcigkKCJyZXR1cm5Cb29raW5nSWQiKS52YWx1ZSkhPT1pZClyZXR1cm47CiAgICBjb25zdCBiPXIuYm9va2luZzsKICAgICQoInJldHVybkluZm8iKS50ZXh0Q29udGVudD0i5LqI57SEICMiK2IuYm9va2luZ19pZCsi77yP5Lya5ZOhSUQgIitiLm1lbWJlcl9pZCsi77yP6ZaL5aeLICIrb3BlcmF0b3JTdGFydExhYmVsKGIuc3RhcnRfYXQpKyLvvI/nirbmhYsgIitiLnN0YXR1cysi77yP5pyf6ZmQICIrbmV3IERhdGUoYi5wZXJpb2RfZW5kKjEwMDApLnRvTG9jYWxlU3RyaW5nKCJqYS1KUCIse3RpbWVab25lOiJBc2lhL1Rva3lvIn0pKyhiLmNhbl9yZXR1cm49PT0xPyLvvI/ov5TpgoTlj6/og70iOiLvvI/ov5TpgoTkuI3lj6/jg7vov5TpgoTmuIjjgb8iKSsoYi5mcm96ZW4/Iu+8j+eyvueul+eiuuWumua4iOOBv++8iOWgsemFrOWkieabtOS4jeWPr++8iSI6IiIpOwogICAgaWYoYi5jYW5fcmV0dXJuPT09MSl7cmV0dXJuUHJldmlld1Jvdz1iOyQoInJldHVybkNvbW1pdCIpLmRpc2FibGVkPWZhbHNlO30KICB9Y2F0Y2goZSl7JCgicmV0dXJuSW5mbyIpLnRleHRDb250ZW50PWUubWVzc2FnZTt9CiAgZmluYWxseXskKCJyZXR1cm5QcmV2aWV3IikuZGlzYWJsZWQ9ZmFsc2U7fQp9KTsKJCgicmV0dXJuQ29tbWl0IikuYWRkRXZlbnRMaXN0ZW5lcigiY2xpY2siLGFzeW5jKCk9PnsKICBjb25zdCBiPXJldHVyblByZXZpZXdSb3cscmVhc29uPSQoInJldHVyblJlYXNvbiIpLnZhbHVlLnRyaW0oKSxoZWxkPSQoInJldHVybkhlbGQiKS52YWx1ZTsKICBpZighYnx8TnVtYmVyKCQoInJldHVybkJvb2tpbmdJZCIpLnZhbHVlKSE9PWIuYm9va2luZ19pZHx8IXJlYXNvbnx8IVsiMCIsIjEiXS5pbmNsdWRlcyhoZWxkKSl7ICQoInJldHVybkluZm8iKS50ZXh0Q29udGVudD0i55CG55Sx44Go5a6f5pa95pyJ54Sh44KS6YG45oqe44GX44Gm44GP44Gg44GV44GEIjtyZXR1cm47fQogIGlmKGhlbGQ9PT0iMCImJmIuZnJvemVuKXskKCJyZXR1cm5JbmZvIikudGV4dENvbnRlbnQ9Iueyvueul+eiuuWumua4iOOBv+OBp+OBmeOAgumBi+WWtuOBp+iqv+aVtOOBl+OBpuOBj+OBoOOBleOBhCI7cmV0dXJuO30KICBpZighY29uZmlybSgi5LqI57SEICMiK2IuYm9va2luZ19pZCsiIOOBruWbnuaVsOOCkjHlm57ov5TpgoTjgZfjgb7jgZnjgYvvvJ8gIisoaGVsZD09PSIwIj8i6Kyb5bir5aCx6YWs44KSMOWGhuOBqOOBl+OAgemBjuWOu+OBruiomOmMsuOCkueyvueul+OBi+OCiemZpOWkluOBl+OBvuOBmeOAgiI6Iuism+W4q+WgsemFrOOBr+WkieabtOOBl+OBvuOBm+OCk+OAgiIpKSlyZXR1cm47CiAgJCgicmV0dXJuQ29tbWl0IikuZGlzYWJsZWQ9dHJ1ZTskKCJyZXR1cm5QcmV2aWV3IikuZGlzYWJsZWQ9dHJ1ZTtyZXR1cm5QcmV2aWV3Um93PW51bGw7CiAgdHJ5ewogICAgY29uc3Qgcj1hd2FpdCBhcGkoImFkbWluL21vbnRobHktY3JlZGl0LXJldHVybiIse2Jvb2tpbmdfaWQ6Yi5ib29raW5nX2lkLHJlYXNvbixsZXNzb25faGVsZDpOdW1iZXIoaGVsZCksZXhwZWN0ZWRfbWVtYmVyX2lkOmIubWVtYmVyX2lkLGV4cGVjdGVkX2dyYW50X2lkOmIuZ3JhbnRfaWQsZXhwZWN0ZWRfc3RhcnRfYXQ6Yi5zdGFydF9hdH0pOwogICAgJCgicmV0dXJuSW5mbyIpLnRleHRDb250ZW50PXIuYWxyZWFkeV9yZXR1cm5lZD8i5pei44Gr6L+U6YKE5riI44G/44Gn44GZIjoiMeWbnuWIhuOCkui/lOmChOOBl+OBvuOBl+OBnyI7CiAgICAkKCJyZXR1cm5SZWFzb24iKS52YWx1ZT0iIjskKCJyZXR1cm5IZWxkIikudmFsdWU9IiI7CiAgfWNhdGNoKGUpeyQoInJldHVybkluZm8iKS50ZXh0Q29udGVudD1lLm1lc3NhZ2UrIu+8iOWvvuixoeOCkuWGjeeiuuiqjeOBl+OBpuOBj+OBoOOBleOBhO+8iSI7fQogIGZpbmFsbHl7JCgicmV0dXJuUHJldmlldyIpLmRpc2FibGVkPWZhbHNlO30KfSk7CgovLyBTZXBhcmF0ZSBuby1sZXNzb24gYWN0aW9uIGZvciBzaW5nbGUgLyB1bmxpbWl0ZWQuIE5vIGNsaWVudC1zaWRlIFN0cmlwZSBvcGVyYXRpb25zLgpsZXQgc3BlY2lhbFByZXZpZXdSb3c9bnVsbDsKJCgic3BlY2lhbEJvb2tpbmdJZCIpLmFkZEV2ZW50TGlzdGVuZXIoImlucHV0IiwoKT0+ewogIHNwZWNpYWxQcmV2aWV3Um93PW51bGw7JCgic3BlY2lhbENvbW1pdCIpLmRpc2FibGVkPXRydWU7JCgic3BlY2lhbEluZm8iKS50ZXh0Q29udGVudD0iIjsKfSk7CiQoInNwZWNpYWxQcmV2aWV3IikuYWRkRXZlbnRMaXN0ZW5lcigiY2xpY2siLGFzeW5jKCk9PnsKICBjb25zdCBpZD1OdW1iZXIoJCgic3BlY2lhbEJvb2tpbmdJZCIpLnZhbHVlKTsKICBzcGVjaWFsUHJldmlld1Jvdz1udWxsOyQoInNwZWNpYWxDb21taXQiKS5kaXNhYmxlZD10cnVlOyQoInNwZWNpYWxQcmV2aWV3IikuZGlzYWJsZWQ9dHJ1ZTsKICB0cnl7CiAgICBjb25zdCByPWF3YWl0IGFwaSgiYWRtaW4vbGVzc29uLW5vdC1oZWxkP2Jvb2tpbmdfaWQ9IitlbmNvZGVVUklDb21wb25lbnQoaWQpKTsKICAgIGlmKE51bWJlcigkKCJzcGVjaWFsQm9va2luZ0lkIikudmFsdWUpIT09aWQpcmV0dXJuOwogICAgY29uc3QgYj1yLmJvb2tpbmc7CiAgICAkKCJzcGVjaWFsSW5mbyIpLnRleHRDb250ZW50PSLkuojntIQgIyIrYi5ib29raW5nX2lkKyLvvI/plovlp4sgIitvcGVyYXRvclN0YXJ0TGFiZWwoYi5zdGFydF9hdCkrIu+8jyIrKGIucGxhbj09PSJzaW5nbGUiPyLljZjnmbrvvIjlhajpoY3ov5Tph5EgIit5ZW4oYi5yZWZ1bmRfeWVuKSsi77yJIjoi6YCa44GE5pS+6aGMIikrIu+8j+ism+W4q+WgsemFrDDlhoYiKyhiLnJlY29yZGVkX2F0IT09bnVsbD8i77yP6KiY6Yyy5riI44G/IisoYi5yZWZ1bmRfcGhhc2U/IuODu+i/lOmHke+8miIrKHJlZnVuZFBoYXNlTGFiZWxbYi5yZWZ1bmRfcGhhc2VdfHxiLnJlZnVuZF9waGFzZSk6IiIpOmIuY2FuX2RlY2lkZT09PTE/Iu+8j+acquWun+aWveOBruiomOmMsuOBjOWPr+iDvSI6Iu+8j+aTjeS9nOS4jeWPr++8iOWPlua2iOODu+i/lOmHkeODu+eyvueul+OCkueiuuiqje+8iSIpOwogICAgaWYoYi5jYW5fZGVjaWRlPT09MSl7c3BlY2lhbFByZXZpZXdSb3c9YjskKCJzcGVjaWFsQ29tbWl0IikuZGlzYWJsZWQ9ZmFsc2U7fQogIH1jYXRjaChlKXskKCJzcGVjaWFsSW5mbyIpLnRleHRDb250ZW50PWUubWVzc2FnZTt9CiAgZmluYWxseXskKCJzcGVjaWFsUHJldmlldyIpLmRpc2FibGVkPWZhbHNlO30KfSk7CiQoInNwZWNpYWxDb21taXQiKS5hZGRFdmVudExpc3RlbmVyKCJjbGljayIsYXN5bmMoKT0+ewogIGNvbnN0IGI9c3BlY2lhbFByZXZpZXdSb3cscmVhc29uPSQoInNwZWNpYWxSZWFzb24iKS52YWx1ZS50cmltKCkscmVhc29uX2NvZGU9JCgic3BlY2lhbFJlYXNvbkNvZGUiKS52YWx1ZTsKICBpZighYnx8TnVtYmVyKCQoInNwZWNpYWxCb29raW5nSWQiKS52YWx1ZSkhPT1iLmJvb2tpbmdfaWR8fCFyZWFzb25fY29kZXx8IXJlYXNvbil7JCgic3BlY2lhbEluZm8iKS50ZXh0Q29udGVudD0i55CG55Sx44KS6YG444Gz44CB6Kmz57Sw44KS5YWl5Yqb44GX44Gm44GP44Gg44GV44GEIjtyZXR1cm47fQogIGlmKCFjb25maXJtKCLkuojntIQgIyIrYi5ib29raW5nX2lkKyIg44KS5pyq5a6f5pa944Go6KiY6Yyy44GX44CB6Kyb5bir5aCx6YWs44KSMOWGhuOBqOOBl+OBvuOBmeOAgiIrKGIucGxhbj09PSJzaW5nbGUiPyLlhajpoY3ov5Tph5HjgpLlh6bnkIblvoXjgaHjgavnmbvpjLLjgZfjgb7jgZnjgIIiOiIiKSApIClyZXR1cm47CiAgJCgic3BlY2lhbENvbW1pdCIpLmRpc2FibGVkPXRydWU7JCgic3BlY2lhbFByZXZpZXciKS5kaXNhYmxlZD10cnVlO3NwZWNpYWxQcmV2aWV3Um93PW51bGw7CiAgdHJ5ewogICAgY29uc3Qgcj1hd2FpdCBhcGkoImFkbWluL2xlc3Nvbi1ub3QtaGVsZCIse2Jvb2tpbmdfaWQ6Yi5ib29raW5nX2lkLHJlYXNvbl9jb2RlLHJlYXNvbixleHBlY3RlZF9tZW1iZXJfaWQ6Yi5tZW1iZXJfaWQsZXhwZWN0ZWRfc3RhcnRfYXQ6Yi5zdGFydF9hdCxleHBlY3RlZF9wbGFuOmIucGxhbixleHBlY3RlZF9yZWZ1bmRfeWVuOmIucmVmdW5kX3llbn0pOwogICAgJCgic3BlY2lhbEluZm8iKS50ZXh0Q29udGVudD1yLmFscmVhZHlfcmVjb3JkZWQ/IuaXouOBq+iomOmMsua4iOOBv+OBp+OBmSI6KGIucGxhbj09PSJzaW5nbGUiPyLmnKrlrp/mlr3jgpLoqJjpjLLjg7vov5Tph5Hlh6bnkIblvoXjgaHvvIjov5Tph5Hlrozkuobjgafjga/jgYLjgorjgb7jgZvjgpPvvIkiOiLmnKrlrp/mlr3jgpLoqJjpjLLjgZfjgb7jgZfjgZ/vvIjorJvluKvloLHphaww5YaG77yJIik7CiAgICAkKCJzcGVjaWFsUmVhc29uQ29kZSIpLnZhbHVlPSIiOyQoInNwZWNpYWxSZWFzb24iKS52YWx1ZT0iIjsKICB9Y2F0Y2goZSl7JCgic3BlY2lhbEluZm8iKS50ZXh0Q29udGVudD1lLm1lc3NhZ2UrIu+8iOWvvuixoeOCkuWGjeeiuuiqjeOBl+OBpuOBj+OBoOOBleOBhO+8iSI7fQogIGZpbmFsbHl7JCgic3BlY2lhbFByZXZpZXciKS5kaXNhYmxlZD1mYWxzZTt9Cn0pOwo="],"/app.html":["text/html; charset=utf-8","CjwhRE9DVFlQRSBodG1sPgo8aHRtbCBsYW5nPSJqYSI+CjxoZWFkPgo8bWV0YSBjaGFyc2V0PSJVVEYtOCI+CjxtZXRhIG5hbWU9InZpZXdwb3J0IiBjb250ZW50PSJ3aWR0aD1kZXZpY2Utd2lkdGgsIGluaXRpYWwtc2NhbGU9MSI+Cjx0aXRsZT5saW5lbiB8IE1lbWJlcidzIFJvb208L3RpdGxlPgoKPHN0eWxlPgoqe2JveC1zaXppbmc6Ym9yZGVyLWJveH0KYm9keXsKICBtYXJnaW46MDsKICBiYWNrZ3JvdW5kOiNmMWVkZTY7CiAgY29sb3I6IzYxNTk0YzsKICBmb250LWZhbWlseToiSGVsdmV0aWNhIE5ldWUiLHNhbnMtc2VyaWY7Cn0KaGVhZGVyewogIHRleHQtYWxpZ246Y2VudGVyOwogIHBhZGRpbmc6MjhweCAxNXB4IDIwcHg7Cn0KLmxvZ297CiAgZm9udC1mYW1pbHk6R2VvcmdpYSxzZXJpZjsKICBmb250LXNpemU6NDhweDsKICBsZXR0ZXItc3BhY2luZzo0cHg7Cn0KLnN1YnRpdGxlewogIGZvbnQtc2l6ZToxMHB4OwogIGxldHRlci1zcGFjaW5nOjVweDsKfQouaGVyb3sKICB3aWR0aDoxMDAlOwogIGhlaWdodDoyMjBweDsKICBvYmplY3QtZml0OmNvdmVyOwogIGJvcmRlci1yYWRpdXM6MTZweDsKfQptYWluewogIG1heC13aWR0aDo0ODBweDsKICBtYXJnaW46YXV0bzsKICBwYWRkaW5nOjAgMjBweCA1MHB4Owp9CmgxewogIGZvbnQtZmFtaWx5OnNlcmlmOwogIGZvbnQtd2VpZ2h0OjQwMDsKICBmb250LXNpemU6MjNweDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICBsaW5lLWhlaWdodDoxLjg7Cn0KLmludHJvewogIHRleHQtYWxpZ246Y2VudGVyOwogIGZvbnQtc2l6ZToxM3B4OwogIGNvbG9yOiM5Mzg5N2I7CiAgbWFyZ2luLWJvdHRvbToyNXB4Owp9Ci5wYW5lbHsKICBiYWNrZ3JvdW5kOiNmZmZkZmE7CiAgcGFkZGluZzoyNHB4OwogIGJvcmRlci1yYWRpdXM6MjBweDsKICBib3gtc2hhZG93OjAgOHB4IDMwcHggIzYzNTIzYjBiOwp9Ci50YWJzewogIGRpc3BsYXk6ZmxleDsKICBtYXJnaW4tYm90dG9tOjI0cHg7Cn0KLnRhYnMgYnV0dG9uewogIGZsZXg6MTsKICBiYWNrZ3JvdW5kOnRyYW5zcGFyZW50OwogIGNvbG9yOiM4YjgxNzI7CiAgYm9yZGVyLWJvdHRvbToxcHggc29saWQgI2RkZDVjOTsKICBib3JkZXItcmFkaXVzOjA7Cn0KLnRhYnMgYnV0dG9uLmFjdGl2ZXsKICBjb2xvcjojNjI2YjU0OwogIGJvcmRlci1ib3R0b206MnB4IHNvbGlkICM4MjhiNzM7Cn0KbGFiZWx7CiAgZGlzcGxheTpibG9jazsKICBmb250LXNpemU6MTJweDsKICBtYXJnaW46MTVweCAwIDhweDsKfQppbnB1dHsKICB3aWR0aDoxMDAlOwogIHBhZGRpbmc6MTVweDsKICBib3JkZXI6MXB4IHNvbGlkICNkZWQ4Y2U7CiAgYmFja2dyb3VuZDojZmZmZGZhOwogIGJvcmRlci1yYWRpdXM6OHB4OwogIGZvbnQtc2l6ZToxNnB4OwogIGNvbG9yOiM2MTU5NGM7Cn0KYnV0dG9uewogIGJvcmRlcjowOwogIGJvcmRlci1yYWRpdXM6OXB4OwogIHBhZGRpbmc6MTVweDsKICBmb250LXNpemU6MTRweDsKICBjdXJzb3I6cG9pbnRlcjsKfQpidXR0b246ZGlzYWJsZWR7b3BhY2l0eTouNX0KLnByaW1hcnl7CiAgd2lkdGg6MTAwJTsKICBiYWNrZ3JvdW5kOiM4MjhiNzM7CiAgY29sb3I6d2hpdGU7CiAgbWFyZ2luLXRvcDoyNHB4Owp9Ci5zZWNvbmRhcnl7CiAgd2lkdGg6MTAwJTsKICBiYWNrZ3JvdW5kOiNlZWU4ZGY7CiAgY29sb3I6IzYxNTk0YzsKICBtYXJnaW4tdG9wOjEycHg7Cn0KLm1lc3NhZ2V7CiAgZm9udC1zaXplOjEzcHg7CiAgY29sb3I6I2EwNTA0NTsKICBsaW5lLWhlaWdodDoxLjc7Cn0KZm9vdGVyewogIHRleHQtYWxpZ246Y2VudGVyOwogIGZvbnQtc2l6ZToxMXB4OwogIGNvbG9yOiM5Mzg5N2I7CiAgcGFkZGluZzozMHB4IDA7CiAgbGV0dGVyLXNwYWNpbmc6MnB4Owp9CmF7Y29sb3I6IzgyOGI3M30KW2hpZGRlbl17ZGlzcGxheTpub25lIWltcG9ydGFudH0KPC9zdHlsZT4KPC9oZWFkPgoKPGJvZHk+Cgo8aGVhZGVyPgogIDxkaXYgY2xhc3M9ImxvZ28iPmxpbmVuPC9kaXY+CiAgPGRpdiBjbGFzcz0ic3VidGl0bGUiPllPR0EgJiBESUVUPC9kaXY+CjwvaGVhZGVyPgoKPG1haW4+Cgo8aW1nIHNyYz0iLi9oZXJvLmpwZyIgY2xhc3M9Imhlcm8iIGFsdD0ibGluZW4geW9nYSI+Cgo8aDE+56eB44KS5pW044GI44KL44CBPGJyPuW/g+WcsOOCiOOBhOaZgumWk+OAgjwvaDE+Cgo8cCBjbGFzcz0iaW50cm8iPgrku4rml6XjgYvjgonlp4vjgoHjgovjgIHnp4HjgonjgZfjgYTnv5LmhaPjgIIKPC9wPgoKPHNlY3Rpb24gY2xhc3M9InBhbmVsIiBpZD0iYXV0aFBhbmVsIj4KCiAgPGRpdiBjbGFzcz0idGFicyI+CiAgICA8YnV0dG9uIGlkPSJsb2dpblRhYiIgY2xhc3M9ImFjdGl2ZSI+CiAgICAgIOODreOCsOOCpOODswogICAgPC9idXR0b24+CiAgICA8YnV0dG9uIGlkPSJyZWdpc3RlclRhYiI+CiAgICAgIOaWsOimj+S8muWToeeZu+mMsgogICAgPC9idXR0b24+CiAgPC9kaXY+CgogIDxmb3JtIGlkPSJsb2dpbkZvcm0iPgogICAgPGxhYmVsIGZvcj0ibG9naW5FbWFpbCI+CiAgICAgIOODoeODvOODq+OCouODieODrOOCuQogICAgPC9sYWJlbD4KICAgIDxpbnB1dCBpZD0ibG9naW5FbWFpbCIgdHlwZT0iZW1haWwiCiAgICAgIGF1dG9jb21wbGV0ZT0iZW1haWwiIHJlcXVpcmVkPgoKICAgIDxsYWJlbCBmb3I9ImxvZ2luUGFzc3dvcmQiPgogICAgICDjg5Hjgrnjg6/jg7zjg4kKICAgIDwvbGFiZWw+CiAgICA8aW5wdXQgaWQ9ImxvZ2luUGFzc3dvcmQiIHR5cGU9InBhc3N3b3JkIgogICAgICBhdXRvY29tcGxldGU9ImN1cnJlbnQtcGFzc3dvcmQiIHJlcXVpcmVkPgoKICAgIDxidXR0b24gY2xhc3M9InByaW1hcnkiIHR5cGU9InN1Ym1pdCI+CiAgICAgIOODreOCsOOCpOODs+OBmeOCiwogICAgPC9idXR0b24+CiAgPC9mb3JtPgoKICA8Zm9ybSBpZD0icmVnaXN0ZXJGb3JtIiBoaWRkZW4+CiAgICA8bGFiZWwgZm9yPSJyZWdpc3Rlck5hbWUiPuOBiuWQjeWJjTwvbGFiZWw+CiAgICA8aW5wdXQgaWQ9InJlZ2lzdGVyTmFtZSIgdHlwZT0idGV4dCIKICAgICAgYXV0b2NvbXBsZXRlPSJuYW1lIiBtYXhsZW5ndGg9IjEwMCIgcmVxdWlyZWQ+CgogICAgPGxhYmVsIGZvcj0icmVnaXN0ZXJFbWFpbCI+CiAgICAgIOODoeODvOODq+OCouODieODrOOCuQogICAgPC9sYWJlbD4KICAgIDxpbnB1dCBpZD0icmVnaXN0ZXJFbWFpbCIgdHlwZT0iZW1haWwiCiAgICAgIGF1dG9jb21wbGV0ZT0iZW1haWwiIHJlcXVpcmVkPgoKICAgIDxsYWJlbCBmb3I9InJlZ2lzdGVyUGFzc3dvcmQiPgogICAgICDjg5Hjgrnjg6/jg7zjg4nvvIgxMuaWh+Wtl+S7peS4iu+8iQogICAgPC9sYWJlbD4KICAgIDxpbnB1dCBpZD0icmVnaXN0ZXJQYXNzd29yZCIgdHlwZT0icGFzc3dvcmQiCiAgICAgIGF1dG9jb21wbGV0ZT0ibmV3LXBhc3N3b3JkIgogICAgICBtaW5sZW5ndGg9IjEyIiBtYXhsZW5ndGg9IjEyOCIgcmVxdWlyZWQ+CgogICAgPGxhYmVsIHN0eWxlPSJkaXNwbGF5OmJsb2NrIj48aW5wdXQgdHlwZT0iY2hlY2tib3giIHJlcXVpcmVkIHN0eWxlPSJ3aWR0aDphdXRvO21hcmdpbi1yaWdodDo4cHgiIGlkPSJtZW1iZXJBZ3JlZW1lbnQiIGRhdGEtdGVybXMtdmVyc2lvbj0iMjAyNi0xMi0yNS0wMSIgZGF0YS1wcml2YWN5LXZlcnNpb249IjIwMjYtMTItMjUtMDEiIGRhdGEtdGVybXMtc2hhPSJlMjg4NDQ2NDg0MTIxYzQ3NGNlZDZlY2YxZjg5OGJkZDE0MGZmM2ZhMGU2MjUwOGZhN2NhZTEwMjIxYTVhMjBmIiBkYXRhLXByaXZhY3ktc2hhPSIzNGIyY2JmOTViYTkyNjRjNzU3NDYwYjVhYTlkOWUxMDg1NWVjZDJmNjc5MTI2MmRiMjYyMWExNzMyZTZhZjg0Ij48YSBocmVmPSIvbGluZW5fdGVybXMuaHRtbCIgdGFyZ2V0PSJfYmxhbmsiPuWIqeeUqOimj+e0hDwvYT7jgag8YSBocmVmPSIvbGluZW5fcHJpdmFjeS5odG1sIiB0YXJnZXQ9Il9ibGFuayI+44OX44Op44Kk44OQ44K344O844Od44Oq44K344O8PC9hPuOBq+WQjOaEj+OBl+OBvuOBmTwvbGFiZWw+CiAgICA8YnV0dG9uIGNsYXNzPSJwcmltYXJ5IiB0eXBlPSJzdWJtaXQiPgogICAgICDkvJrlk6HnmbvpjLLjgZnjgosKICAgIDwvYnV0dG9uPgogIDwvZm9ybT4KCiAgPHAgY2xhc3M9Im1lc3NhZ2UiIGlkPSJtZXNzYWdlIgogICAgYXJpYS1saXZlPSJwb2xpdGUiPjwvcD4KCjwvc2VjdGlvbj4KCjxzZWN0aW9uIGNsYXNzPSJwYW5lbCIgaWQ9Im1lbWJlclBhbmVsIiBoaWRkZW4+CgogIDxwPk1FTUJFUidTIFJPT008L3A+CgogIDxoMiBpZD0ibWVtYmVyTmFtZSI+PC9oMj4KCiAgPHA+5LuK5pel44KC44CB6Ieq5YiG44KS5aSn5YiH44Gr44GZ44KL5pmC6ZaT44KS44CCPC9wPgoKPGJ1dHRvbiBjbGFzcz0icHJpbWFyeSIgaWQ9InRyaWFsQm9va2luZ0J1dHRvbiIgdHlwZT0iYnV0dG9uIiBkaXNhYmxlZAogIG9uY2xpY2s9ImxvY2F0aW9uLmhyZWY9Jy4vbGVzc29ucy5odG1sJyI+CiAg44Os44OD44K544Oz55Sz6L6844G/44Gv5rqW5YKZ5LitCjwvYnV0dG9uPgoKPGJ1dHRvbiBjbGFzcz0ic2Vjb25kYXJ5IiB0eXBlPSJidXR0b24iCiAgb25jbGljaz0ibG9jYXRpb24uaHJlZj0nLi9teS1ib29raW5ncy5odG1sJyI+CiAg5LqI57SE5LiA6Kan44O744Kt44Oj44Oz44K744OrCjwvYnV0dG9uPgoKICA8c2VjdGlvbiBpZD0ibW9udGhseVBhbmVsIiBoaWRkZW4gYXJpYS1sYWJlbGxlZGJ5PSJtb250aGx5VGl0bGUiPgogICAgPGgzIGlkPSJtb250aGx5VGl0bGUiPuaciOmhjeODl+ODqeODszwvaDM+CiAgICA8cD7lr77osaHjg6zjg4Pjgrnjg7PjgarjgonorJvluKvjgpLpgbjjgbnjgb7jgZnjgILmrovjgorlm57mlbDjga/jganjga7orJvluKvjgafjgoLlhbHpgJrjgafjgZnjgII8L3A+CiAgICA8cCBpZD0ibW9udGhseUJhbGFuY2UiIGFyaWEtbGl2ZT0icG9saXRlIj48L3A+CiAgICA8bGFiZWwgaWQ9Im1vbnRobHlQdXJjaGFzZUFzc2VudExhYmVsIiBoaWRkZW4gc3R5bGU9ImRpc3BsYXk6YmxvY2s7bWFyZ2luOjEycHggMCI+PGlucHV0IHR5cGU9ImNoZWNrYm94IiBpZD0ibW9udGhseVB1cmNoYXNlQXNzZW50IiByZXF1aXJlZCBzdHlsZT0id2lkdGg6YXV0bzttYXJnaW4tcmlnaHQ6OHB4Ij48YSBocmVmPSIvbGluZW5fdGVybXMuaHRtbCIgdGFyZ2V0PSJfYmxhbmsiIHJlbD0ibm9vcGVuZXIiPuWIqeeUqOimj+e0hDwvYT7jgag8YSBocmVmPSIvbGluZW5fcHJpdmFjeS5odG1sIiB0YXJnZXQ9Il9ibGFuayIgcmVsPSJub29wZW5lciI+44OX44Op44Kk44OQ44K344O844Od44Oq44K344O8PC9hPuOBq+WQjOaEj+OBl+OBvuOBmTwvbGFiZWw+CiAgICA8ZGl2IGlkPSJtb250aGx5UGxhbnMiPjwvZGl2PgogICAgPHAgaWQ9Im1vbnRobHlNZXNzYWdlIiByb2xlPSJzdGF0dXMiPjwvcD4KICA8L3NlY3Rpb24+CgogIDxidXR0b24gY2xhc3M9InNlY29uZGFyeSIgaWQ9ImxvZ291dEJ1dHRvbiI+CiAgICDjg63jgrDjgqLjgqbjg4gKICA8L2J1dHRvbj4KCiAgPHAgY2xhc3M9Im1lc3NhZ2UiIGlkPSJtZW1iZXJNZXNzYWdlIgogICAgYXJpYS1saXZlPSJwb2xpdGUiPjwvcD4KCjwvc2VjdGlvbj4KCjxmb290ZXI+CiAgTWFrZSB0aW1lIGZvciB5b3Vyc2VsZi4KICA8cD48YSBocmVmPSIuLyI+44OI44OD44OX44Oa44O844K444G45oi744KLPC9hPjwvcD4KPHAgY2xhc3M9ImxpbmVuLWxlZ2FsLWxpbmtzIiBzdHlsZT0idGV4dC1hbGlnbjpjZW50ZXI7Zm9udC1zaXplOjEycHg7bGluZS1oZWlnaHQ6MiI+PGEgaHJlZj0iL2xpbmVuX3Rlcm1zLmh0bWwiPuWIqeeUqOimj+e0hDwvYT4g772cIDxhIGhyZWY9Ii9saW5lbl90ZWFjaGVyX2NvbnRyYWN0Lmh0bWwiPuism+W4q+Wlkee0hDwvYT4g772cIDxhIGhyZWY9Ii9saW5lbl90b2t1c2hvaG8uaHRtbCI+54m55ZWG5rOV6KGo6KiYPC9hPiDvvZwgPGEgaHJlZj0iL2xpbmVuX3ByaXZhY3kuaHRtbCI+44OX44Op44Kk44OQ44K344O844Od44Oq44K344O8PC9hPjwvcD4KPC9mb290ZXI+Cgo8L21haW4+Cgo8c2NyaXB0IHNyYz0iLi9hcHAuanMiIGRlZmVyPjwvc2NyaXB0PgoKPC9ib2R5Pgo8L2h0bWw+Cg=="],"/app.js":["text/javascript; charset=utf-8","CmNvbnN0ICQgPSBpZCA9PiBkb2N1bWVudC5nZXRFbGVtZW50QnlJZChpZCk7Cgphc3luYyBmdW5jdGlvbiBhcGkocGF0aCwgZGF0YSkgewogIGNvbnN0IG9wdGlvbnMgPSB7CiAgICBtZXRob2Q6IGRhdGEgPT09IHVuZGVmaW5lZCA/ICJHRVQiIDogIlBPU1QiLAogICAgY3JlZGVudGlhbHM6ICJzYW1lLW9yaWdpbiIsCiAgICBjYWNoZTogIm5vLXN0b3JlIiwKICAgIGhlYWRlcnM6IHsKICAgICAgIkNvbnRlbnQtVHlwZSI6ICJhcHBsaWNhdGlvbi9qc29uIgogICAgfQogIH07CgogIGlmIChkYXRhICE9PSB1bmRlZmluZWQpIHsKICAgIG9wdGlvbnMuYm9keSA9IEpTT04uc3RyaW5naWZ5KGRhdGEpOwogIH0KCiAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBmZXRjaCgiL2FwaS8iICsgcGF0aCwgb3B0aW9ucyk7CiAgY29uc3QgcmVzdWx0ID0gYXdhaXQgcmVzcG9uc2UuanNvbigpOwoKICBpZiAoIXJlc3BvbnNlLm9rKSB7CiAgICB0aHJvdyBuZXcgRXJyb3IocmVzdWx0LmVycm9yIHx8ICLlh6bnkIbjgavlpLHmlZfjgZfjgb7jgZfjgZ8iKTsKICB9CgogIHJldHVybiByZXN1bHQ7Cn0KCmZ1bmN0aW9uIHNob3dBdXRoKHJlZ2lzdGVyID0gZmFsc2UpIHsKICAkKCJhdXRoUGFuZWwiKS5oaWRkZW4gPSBmYWxzZTsKICAkKCJtZW1iZXJQYW5lbCIpLmhpZGRlbiA9IHRydWU7CiAgJCgibW9udGhseVBhbmVsIikuaGlkZGVuID0gdHJ1ZTsKICAkKCJsb2dpbkZvcm0iKS5oaWRkZW4gPSByZWdpc3RlcjsKICAkKCJyZWdpc3RlckZvcm0iKS5oaWRkZW4gPSAhcmVnaXN0ZXI7CiAgJCgibG9naW5UYWIiKS5jbGFzc0xpc3QudG9nZ2xlKCJhY3RpdmUiLCAhcmVnaXN0ZXIpOwogICQoInJlZ2lzdGVyVGFiIikuY2xhc3NMaXN0LnRvZ2dsZSgiYWN0aXZlIiwgcmVnaXN0ZXIpOwogICQoIm1lc3NhZ2UiKS50ZXh0Q29udGVudCA9ICIiOwp9CgokKCJsb2dpblRhYiIpLm9uY2xpY2sgPSAoKSA9PiBzaG93QXV0aChmYWxzZSk7CiQoInJlZ2lzdGVyVGFiIikub25jbGljayA9ICgpID0+IHNob3dBdXRoKHRydWUpOwoKYXN5bmMgZnVuY3Rpb24gc2hvd01lbWJlcigpIHsKICBjb25zdCByZXN1bHQgPSBhd2FpdCBhcGkoIm1lIik7CmlmIChyZXN1bHQudXNlci5yb2xlID09PSAiYWRtaW4iKSB7CiAgbG9jYXRpb24ucmVwbGFjZSgiLi9hZG1pbi5odG1sIik7CiAgcmV0dXJuOwp9Cgpjb25zdCBpbnN0cnVjdG9yQ2hlY2sgPSBhd2FpdCBmZXRjaCgKICAiL2FwaS9pbnN0cnVjdG9yL2Rhc2hib2FyZCIsCiAgewogICAgY3JlZGVudGlhbHM6ICJzYW1lLW9yaWdpbiIsCiAgICBjYWNoZTogIm5vLXN0b3JlIgogIH0KKTsKCmlmIChpbnN0cnVjdG9yQ2hlY2sub2spIHsKICBsb2NhdGlvbi5yZXBsYWNlKCIuL2luc3RydWN0b3ItZGFzaGJvYXJkLmh0bWwiKTsKICByZXR1cm47Cn0KICAkKCJhdXRoUGFuZWwiKS5oaWRkZW4gPSB0cnVlOwogICQoIm1lbWJlclBhbmVsIikuaGlkZGVuID0gZmFsc2U7CiAgJCgibWVtYmVyTmFtZSIpLnRleHRDb250ZW50ID0gcmVzdWx0LnVzZXIubmFtZSArICIg5qeYIjsKICBjb25zdCBtZW1iZXJOdW1iZXIgPSAkKCJtZW1iZXJOdW1iZXIiKSB8fCBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCJwIik7CiAgbWVtYmVyTnVtYmVyLmlkID0gIm1lbWJlck51bWJlciI7CiAgbWVtYmVyTnVtYmVyLmhpZGRlbiA9IHJlc3VsdC51c2VyLnJvbGUgIT09ICJjdXN0b21lciIgfHwgIU51bWJlci5pc1NhZmVJbnRlZ2VyKHJlc3VsdC51c2VyLmlkKSB8fCByZXN1bHQudXNlci5pZCA8IDE7CiAgbWVtYmVyTnVtYmVyLnRleHRDb250ZW50ID0gbWVtYmVyTnVtYmVyLmhpZGRlbiA/ICIiIDogIuS8muWToeeVquWPtyAiICsgcmVzdWx0LnVzZXIuaWQ7CiAgaWYgKCFtZW1iZXJOdW1iZXIuaXNDb25uZWN0ZWQpICQoIm1lbWJlck5hbWUiKS5hZnRlcihtZW1iZXJOdW1iZXIpOwogIHZvaWQgc2hvd01vbnRobHkoKTsKfQoKZnVuY3Rpb24ganN0UGFpZFRocm91Z2goc2Vjb25kcykgewogIGlmKCFOdW1iZXIuaXNTYWZlSW50ZWdlcihzZWNvbmRzKXx8c2Vjb25kczw9MClyZXR1cm4gIiI7CiAgcmV0dXJuIG5ldyBJbnRsLkRhdGVUaW1lRm9ybWF0KCJqYS1KUCIsewogICAgdGltZVpvbmU6IkFzaWEvVG9reW8iLHllYXI6Im51bWVyaWMiLG1vbnRoOiJsb25nIixkYXk6Im51bWVyaWMiLAogICAgaG91cjoiMi1kaWdpdCIsbWludXRlOiIyLWRpZ2l0IixzZWNvbmQ6IjItZGlnaXQiLGhvdXJDeWNsZToiaDIzIgogIH0pLmZvcm1hdChuZXcgRGF0ZShzZWNvbmRzKjEwMDApKTsKfQoKZnVuY3Rpb24gbW9udGhseUNhcmRDb250cm9scyhib3gpIHsKICBjb25zdCBpbmZvPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoInAiKTsKICBpbmZvLnNldEF0dHJpYnV0ZSgicm9sZSIsInN0YXR1cyIpOwogIGNvbnN0IGNoYW5nZT1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJidXR0b24iKTsKICBjaGFuZ2UudHlwZT0iYnV0dG9uIjsKICBjaGFuZ2UuY2xhc3NOYW1lPSJzZWNvbmRhcnkiOwogIGNoYW5nZS50ZXh0Q29udGVudD0i5pyI5Lya6LK744Gu44Kr44O844OJ44KS5aSJ5pu044GZ44KLIjsKICBjaGFuZ2Uub25jbGljaz1hc3luYyAoKT0+ewogICAgaWYoIXdpbmRvdy5jb25maXJtKCJTdHJpcGXjga7jgqvjg7zjg4nnmbvpjLLnlLvpnaLjgbjpgLLjgb/jgb7jgZnjgILjgZPjga7mk43kvZzjgadMaW5lbuOBi+OCieiri+axguOBmeOCi+OBk+OBqOOBr+OBguOCiuOBvuOBm+OCk+OAgiIpKXJldHVybjsKICAgIGNoYW5nZS5kaXNhYmxlZD10cnVlOwogICAgaW5mby50ZXh0Q29udGVudD0i44Kr44O844OJ55m76Yyy55S76Z2i44KS5rqW5YKZ44GX44Gm44GE44G+44GZ4oCmIjsKICAgIHRyeXsKICAgICAgY29uc3QgcmVzdWx0PWF3YWl0IGFwaSgibGluZW4tc3Vic2NyaXB0aW9uL2NhcmQtc3RhcnQiLHt9KTsKICAgICAgaWYocmVzdWx0LnN0YXRlPT09InBlbmRpbmciKXsKICAgICAgICBpbmZvLnRleHRDb250ZW50PSLliY3jga7jgqvjg7zjg4nlpInmm7TjgpLnorroqo3kuK3jgafjgZnjgILlsJHjgZfmmYLplpPjgpLjgYrjgYTjgabjgYvjgonjgZTnorroqo3jgY/jgaDjgZXjgYTjgIIiOwogICAgICAgIHJldHVybjsKICAgICAgfQogICAgICBjb25zdCB1cmw9bmV3IFVSTChyZXN1bHQudXJsKTsKICAgICAgaWYodXJsLm9yaWdpbiE9PSJodHRwczovL2NoZWNrb3V0LnN0cmlwZS5jb20ifHx1cmwudXNlcm5hbWV8fHVybC5wYXNzd29yZHx8CiAgICAgICAgIS9eXC8oPzpjfGcpXC9wYXlcL2NzX2xpdmVfW0EtWmEtejAtOV0rJC8udGVzdCh1cmwucGF0aG5hbWUpKXRocm93IG5ldyBFcnJvcigpOwogICAgICBsb2NhdGlvbi5hc3NpZ24odXJsLmhyZWYpOwogICAgfWNhdGNoewogICAgICBpbmZvLnRleHRDb250ZW50PSLjgqvjg7zjg4nnmbvpjLLnlLvpnaLjgpLplovjgZHjgb7jgZvjgpPjgafjgZfjgZ/jgILmmYLplpPjgpLjgYrjgYTjgabjgoLjgYbkuIDluqbjgYroqabjgZfjgY/jgaDjgZXjgYTjgIIiOwogICAgfWZpbmFsbHl7Y2hhbmdlLmRpc2FibGVkPWZhbHNlO30KICB9OwogIGJveC5hcHBlbmQoY2hhbmdlLGluZm8pOwp9Cgphc3luYyBmdW5jdGlvbiBzaG93TW9udGhseUNhcmRSZXR1cm4oYm94KSB7CiAgY29uc3QgYXR0ZW1wdD1uZXcgVVJMKGxvY2F0aW9uLmhyZWYpLnNlYXJjaFBhcmFtcy5nZXQoIm1vbnRobHlfY2FyZCIpOwogIGlmKCFhdHRlbXB0fHwhL15bYS1mMC05XXs4fSg/Oi1bYS1mMC05XXs0fSl7M30tW2EtZjAtOV17MTJ9JC9pLnRlc3QoYXR0ZW1wdCkpcmV0dXJuOwogIGNvbnN0IGluZm89ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgicCIpOwogIGluZm8uc2V0QXR0cmlidXRlKCJyb2xlIiwic3RhdHVzIik7CiAgaW5mby50ZXh0Q29udGVudD0i44Kr44O844OJ5aSJ5pu044KS56K66KqN44GX44Gm44GE44G+44GZ4oCmIjsKICBib3guYXBwZW5kKGluZm8pOwogIHRyeXsKICAgIGZvcihsZXQgaT0wO2k8NjtpKyspewogICAgICBpZighYm94LmlzQ29ubmVjdGVkfHwkKCJtZW1iZXJQYW5lbCIpLmhpZGRlbilyZXR1cm47CiAgICAgIGNvbnN0IHtzdGF0ZX09YXdhaXQgYXBpKCJsaW5lbi1zdWJzY3JpcHRpb24vY2FyZC1yZXN1bHQiLHthdHRlbXB0fSk7CiAgICAgIGlmKHN0YXRlPT09ImFwcGxpZWQifHxzdGF0ZT09PSJjbG9zZWQifHxzdGF0ZT09PSJleHBpcmVkIil7CiAgICAgICAgaW5mby50ZXh0Q29udGVudD1zdGF0ZT09PSJhcHBsaWVkIj8i5pyI5Lya6LK744Gr5L2/44GG44Kr44O844OJ44KS5aSJ5pu044GX44G+44GX44Gf44CCIjoKICAgICAgICAgIHN0YXRlPT09ImV4cGlyZWQiPyLjgqvjg7zjg4nnmbvpjLLnlLvpnaLjga7mnInlirnmnJ/pmZDjgYzliIfjgozjgb7jgZfjgZ/jgIIiOgogICAgICAgICAgIuWlkee0hOeKtuazgeOBjOWkieOCj+OBo+OBn+OBn+OCgeOAgeaciOS8muiyu+OBq+S9v+OBhuOCq+ODvOODieOBr+WkieabtOOBl+OBpuOBhOOBvuOBm+OCk+OAgiI7CiAgICAgICAgcmV0dXJuOwogICAgICB9CiAgICAgIGlmKHN0YXRlIT09InBlbmRpbmciKWJyZWFrOwogICAgICBpZihpPDUpYXdhaXQgbmV3IFByb21pc2UocmVzb2x2ZT0+c2V0VGltZW91dChyZXNvbHZlLDE2MDApKTsKICAgIH0KICB9Y2F0Y2h7fQogIGluZm8udGV4dENvbnRlbnQ9IuOCq+ODvOODieWkieabtOOCkueiuuiqjeOBp+OBjeOBvuOBm+OCk+OBp+OBl+OBn+OAguWwkeOBl+aZgumWk+OCkuOBiuOBhOOBpuOAgeOBk+OBrueUu+mdouOCkuWGjeiqreOBv+i+vOOBv+OBl+OBpuOBj+OBoOOBleOBhOOAgiI7Cn0KCmFzeW5jIGZ1bmN0aW9uIHNob3dNb250aGx5Q2FuY2VsbGF0aW9uKGJveCxwbGFucykgewogIGNvbnN0IHN0YXR1cz1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJwIik7CiAgc3RhdHVzLnNldEF0dHJpYnV0ZSgicm9sZSIsInN0YXR1cyIpOwogIGJveC5hcHBlbmQoc3RhdHVzKTsKICB0cnkgewogICAgY29uc3QgcmVuZGVyID0gKHtzdGF0ZSxwYWlkX3VudGlsLGNhbl9jaGFuZ2VfY2FyZCxncmFjZV91bnRpbCxraW5kLGNhbl9yZWVucm9sbCxjYW5fcmVzdW1lLHBlbmRpbmdfcGxhbl9pZH0pPT57CiAgICAgIGlmKCFib3guaXNDb25uZWN0ZWR8fCQoIm1lbWJlclBhbmVsIikuaGlkZGVuKXJldHVybjsKICAgICAgY29uc3QgdW50aWw9anN0UGFpZFRocm91Z2gocGFpZF91bnRpbCk7CiAgICAgIGJveC5yZXBsYWNlQ2hpbGRyZW4oc3RhdHVzKTsKICAgICAgaWYoc3RhdGU9PT0ibm9uZSIpe3N0YXR1cy50ZXh0Q29udGVudD1jYW5fcmVlbnJvbGw9PT1mYWxzZT8i54++5Zyo5aWR57SE5Lit44Gu5pyI6aGN44OX44Op44Oz44Gv44GC44KK44G+44Gb44KT44GM44CB5Yip55So5pyf6ZaT44GM5q6L44Gj44Gm44GE44G+44GZ44CC5rqA5LqG5b6M44Gr44GK55Sz44GX6L6844G/44GE44Gf44Gg44GR44G+44GZ44CCIjoi54++5Zyo44CB5aWR57SE5Lit44Gu5pyI6aGN44OX44Op44Oz44Gv44GC44KK44G+44Gb44KT44CCIjtmb3IoY29uc3QgaXRlbSBvZiBwbGFucylpdGVtLmhpZGRlbj1jYW5fcmVlbnJvbGw9PT1mYWxzZTtyZXR1cm47fQogICAgICBmb3IoY29uc3QgaXRlbSBvZiBwbGFucylpdGVtLmhpZGRlbj1jYW5fcmVlbnJvbGwhPT10cnVlJiYhKHN0YXRlPT09InBlbmRpbmciJiZjYW5fcmVzdW1lPT09dHJ1ZSYmaXRlbS5kYXRhc2V0LnBsYW5JZD09PXBlbmRpbmdfcGxhbl9pZCk7CiAgICAgIGlmKHN0YXRlPT09ImV4cGlyZWQiKXtzdGF0dXMudGV4dENvbnRlbnQ9IuWJjeOBruaxuua4iOeUu+mdouOBruacieWKueacn+mZkOOBjOWIh+OCjOOBvuOBl+OBn+OAguaWsOOBl+OBhOODl+ODqeODs+OCkuOBiueUs+OBl+i+vOOBv+OBhOOBn+OBoOOBkeOBvuOBmeOAgiI7cmV0dXJuO30KICAgICAgaWYoc3RhdGU9PT0icGVuZGluZyIpe3N0YXR1cy50ZXh0Q29udGVudD1jYW5fcmVzdW1lPyLliY3jga7nlLPovrzjgb/jgYzpgJTkuK3jgafjgZnjgILlkIzjgZjjg5fjg6njg7Pjga7msbrmuIjnlLvpnaLjgpLlho3plovjgafjgY3jgb7jgZnjgIIiOiLliY3jga7lpZHntITjga7msbrmuIjnorroqo3kuK3jgafjgZnjgILlho3nlLPovrzjgb/jga/jgafjgY3jgb7jgZvjgpPjgIIiO3JldHVybjt9CiAgICAgIGNvbnN0IHVubGltaXRlZD1raW5kPT09InVubGltaXRlZCI7CiAgICAgIGNvbnN0IGxhYmVsPXVubGltaXRlZD8i6YCa44GE5pS+6aGMIjoi5pyI6aGN5aWR57SEIjsKICAgICAgY29uc3QgdW5wYWlkPXVubGltaXRlZD8i44GK5pSv5omV44GE44GM56K66KqN44Gn44GN44KL44G+44Gn44CB5paw44GX44GE6YCa44GE5pS+6aGM44Gu5Yip55So5pyf6ZaT44Gv6L+95Yqg44GV44KM44Ga44CB5LqI57SE44Gn44GN44G+44Gb44KT44CCIjoi44GK5pSv5omV44GE44GM56K66KqN44Gn44GN44KL44G+44Gn44CB5paw44GX44GENOWbnuWIhuOBr+i/veWKoOOBleOCjOOBvuOBm+OCk+OAgiI7CiAgICAgIGNvbnN0IHBlcmlvZD11bnRpbD8i5Yip55So5pyf6ZmQ77yI5pel5pys5pmC6ZaT77yJ77yaIit1bnRpbCsodW5saW1pdGVkPyLjgILmnJ/pmZDjgb7jgafjga8x5pelMeWbnuWIqeeUqOOBp+OBjeOBvuOBmeOAgiI6IuOAguacn+mZkOOBvuOBp+OBr+aui+OCiuWbnuaVsOOCkuS9v+OBiOOBvuOBmeOAgiIpOiLnj77lnKjkvb/jgYjjgovmlK/miZXjgYTmuIjjgb/mnJ/plpPjga/jgYLjgorjgb7jgZvjgpPjgIIiOwogICAgICBzdGF0dXMudGV4dENvbnRlbnQ9c3RhdGU9PT0ic2NoZWR1bGVkIj8i5qyh5Zue44Gu6Ieq5YuV5pu05paw44Gv5YGc5q2i5riI44G/44Gn44GZ44CCIitwZXJpb2Q6CiAgICAgICAgc3RhdGU9PT0iYWN0aXZlIj9wZXJpb2Q6c3RhdGU9PT0iZW5kZWQiP2xhYmVsKyLjga/ntYLkuobjgZfjgabjgYTjgb7jgZnjgIIiK3BlcmlvZCsoY2FuX3JlZW5yb2xsPyIg5paw44GX44GE44OX44Op44Oz44KS44GK55Sz44GX6L6844G/44GE44Gf44Gg44GR44G+44GZ44CCIjoiIOaUr+aJleeKtuazgeOBrueiuuiqjeOBjOW/heimgeOBp+OBmeOAguWGjeeUs+i+vOOBv+OBr+OBvuOBoOOBp+OBjeOBvuOBm+OCk+OAgiIpOgogICAgICAgIHN0YXRlPT09InJlbmV3YWxfZ3JhY2UiPyLmnIjkvJrosrvjga7mm7TmlrDjga7jgYrmlK/miZXjgYTjgYzjgafjgY3jgb7jgZvjgpPjgafjgZfjgZ/jgILnjLbkuojmnJ/pmZDvvIjml6XmnKzmmYLplpPvvInvvJoiKwogICAgICAgICAganN0UGFpZFRocm91Z2goZ3JhY2VfdW50aWwpKyLjgIIiK3VucGFpZDoKICAgICAgICBzdGF0ZT09PSJyZW5ld2FsX292ZXJkdWUiPyLmnIjkvJrosrvjga7jgYrmlK/miZXjgYTjgYznorroqo3jgafjgY3jgarjgYTjgb7jgb7jgIEz5pel6ZaT44Gu54y25LqI44GM57WC5LqG44GX44G+44GX44Gf44CCIisKICAgICAgICAgIHVucGFpZDoKICAgICAgICBzdGF0ZT09PSJyZW5ld2FsX3N5bmNpbmciPyLmnIjkvJrosrvjga7jgYrmlK/miZXjgYTjgpLnorroqo3jgZfjgb7jgZfjgZ/jgIIiKyh1bmxpbWl0ZWQ/IuWIqeeUqOacn+mWkyI6IuWbnuaVsCIpKyLjga7lj43mmKDjgb7jgaflsJHjgZfjgYrlvoXjgaHjgY/jgaDjgZXjgYTjgIIiOgogICAgICAgICLku4rjga/jg57jgqTjg5rjg7zjgrjjgYvjgonmrKHlm57mm7TmlrDjgpLlgZzmraLjgafjgY3jgb7jgZvjgpPjgIIiK3BlcmlvZDsKICAgICAgaWYoY2FuX2NoYW5nZV9jYXJkPT09dHJ1ZSltb250aGx5Q2FyZENvbnRyb2xzKGJveCk7CiAgICAgIGlmKHN0YXRlIT09ImFjdGl2ZSIpcmV0dXJuOwogICAgICBjb25zdCBzdG9wPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImJ1dHRvbiIpOwogICAgICBzdG9wLnR5cGU9ImJ1dHRvbiI7CiAgICAgIHN0b3AuY2xhc3NOYW1lPSJzZWNvbmRhcnkiOwogICAgICBzdG9wLnRleHRDb250ZW50PSLmrKHlm57jga7oh6rli5Xmm7TmlrDjgpLlgZzmraLjgZnjgosiOwogICAgICBzdG9wLm9uY2xpY2s9YXN5bmMgKCk9PnsKICAgICAgICBpZighd2luZG93LmNvbmZpcm0oIuasoeWbnuOBruiHquWLleabtOaWsOOCkuatouOCgeOBvuOBmeOBi++8n1xuIitwZXJpb2QpKXJldHVybjsKICAgICAgICBzdG9wLmRpc2FibGVkPXRydWU7CiAgICAgICAgc3RhdHVzLnRleHRDb250ZW50PSLmrKHlm57jga7oh6rli5Xmm7TmlrDjgpLnorroqo3jgZfjgabjgYTjgb7jgZnigKYiOwogICAgICAgIHRyeSB7CiAgICAgICAgICBjb25zdCByZXN1bHQ9YXdhaXQgYXBpKCJsaW5lbi1zdWJzY3JpcHRpb24vY2FuY2VsIix7fSk7CiAgICAgICAgICBpZihyZXN1bHQuc3RhdGUhPT0ic2NoZWR1bGVkIil0aHJvdyBuZXcgRXJyb3IoKTsKICAgICAgICAgIHJlbmRlcihyZXN1bHQpOwogICAgICAgIH1jYXRjaHsKICAgICAgICAgIGlmKCFib3guaXNDb25uZWN0ZWQpcmV0dXJuOwogICAgICAgICAgc3RhdHVzLnRleHRDb250ZW50PSLlgZzmraLjgafjgY3jgZ/jgYvnorroqo3jgafjgY3jgb7jgZvjgpPjgafjgZfjgZ/jgILlho3oqq3jgb/ovrzjgb/jgZfjgablpZHntITnirbms4HjgpLnorroqo3jgZfjgabjgY/jgaDjgZXjgYTjgIIiOwogICAgICAgIH0KICAgICAgfTsKICAgICAgYm94LmFwcGVuZChzdG9wKTsKICAgIH07CiAgICByZW5kZXIoYXdhaXQgYXBpKCJsaW5lbi1zdWJzY3JpcHRpb24vc3RhdHVzIikpOwogIH1jYXRjaHsKICAgIGlmKGJveC5pc0Nvbm5lY3RlZCYmISQoIm1lbWJlclBhbmVsIikuaGlkZGVuKXN0YXR1cy50ZXh0Q29udGVudD0i5aWR57SE54q25rOB44KS5Y+W5b6X44Gn44GN44G+44Gb44KT44Gn44GX44Gf44CCIjsKICB9Cn0KCmFzeW5jIGZ1bmN0aW9uIHNob3dNb250aGx5KCl7CiAgJCgibW9udGhseVBhbmVsIikuaGlkZGVuPXRydWU7CiAgJCgibW9udGhseVBsYW5zIikucmVwbGFjZUNoaWxkcmVuKCk7CiAgJCgibW9udGhseVB1cmNoYXNlQXNzZW50IikuY2hlY2tlZD1mYWxzZTsKICAkKCJtb250aGx5UHVyY2hhc2VBc3NlbnRMYWJlbCIpLmhpZGRlbj10cnVlOwogICQoInRyaWFsQm9va2luZ0J1dHRvbiIpLmRpc2FibGVkPXRydWU7CiAgJCgidHJpYWxCb29raW5nQnV0dG9uIikudGV4dENvbnRlbnQ9IuODrOODg+OCueODs+eUs+i+vOOBv+OBr+a6luWCmeS4rSI7CiAgJCgibW9udGhseU1lc3NhZ2UiKS50ZXh0Q29udGVudD0iIjsKICB0cnkgewogICAgY29uc3QgZGF0YT1hd2FpdCBhcGkoImxpbmVuLXN1YnNjcmlwdGlvbi9wbGFucyIpOwogICAgY29uc3QgYmFsYW5jZT1hd2FpdCBhcGkoImxpbmVuLW1vbnRobHkvYmFsYW5jZSIpLmNhdGNoKCgpPT5udWxsKTsKICAgIGlmKCQoIm1lbWJlclBhbmVsIikuaGlkZGVufHwhQXJyYXkuaXNBcnJheShkYXRhLnBsYW5zKSlyZXR1cm47CiAgICBjb25zdCBvcGVuPWRhdGEuYWNjZXB0YW5jZV9vcGVuPT09dHJ1ZTsKICAgICQoInRyaWFsQm9va2luZ0J1dHRvbiIpLmRpc2FibGVkPSFvcGVuOwogICAgJCgidHJpYWxCb29raW5nQnV0dG9uIikudGV4dENvbnRlbnQ9b3Blbj8i5L2T6aiT44Os44OD44K544Oz44KS5LqI57SE44GZ44KLIjoi44Os44OD44K544Oz55Sz6L6844G/44Gv5rqW5YKZ5LitIjsKICAgICQoIm1vbnRobHlQdXJjaGFzZUFzc2VudExhYmVsIikuaGlkZGVuPSFvcGVufHwhZGF0YS5wbGFucy5sZW5ndGg7CiAgICBpZighb3BlbikkKCJtb250aGx5TWVzc2FnZSIpLnRleHRDb250ZW50PSLmlrDopo/os7zlhaXjga7lj5fku5jjga/mupblgpnkuK3jgafjgZnjgILml6LlrZjjga7lpZHntITnirbms4Hjg7vmm7TmlrDlgZzmraLjg7vjgqvjg7zjg4nlpInmm7Tjga/ku6XkuIvjgYvjgonjgZTnorroqo3jgYTjgZ/jgaDjgZHjgb7jgZnjgIIiOwogICAgJCgibW9udGhseUJhbGFuY2UiKS50ZXh0Q29udGVudD1iYWxhbmNlPyLmrovjgoogIitOdW1iZXIoYmFsYW5jZS5yZW1haW5pbmd8fDApKyIg5ZueIjoi5q6L44KK5Zue5pWw44KS5Y+W5b6X44Gn44GN44G+44Gb44KT44Gn44GX44Gf44CCIjsKICAgIGZvcihjb25zdCBwbGFuIG9mIGRhdGEucGxhbnMpewogICAgICBjb25zdCB1bmxpbWl0ZWQ9cGxhbi5raW5kPT09InVubGltaXRlZCI7CiAgICAgIGlmKHBsYW4uY3VycmVuY3khPT0ianB5Inx8IU51bWJlci5pc1NhZmVJbnRlZ2VyKHBsYW4uYW1vdW50KXx8KCF1bmxpbWl0ZWQmJiFOdW1iZXIuaXNTYWZlSW50ZWdlcihwbGFuLmNyZWRpdHMpKSljb250aW51ZTsKICAgICAgY29uc3QgYnV0dG9uPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImJ1dHRvbiIpOwogICAgICBidXR0b24udHlwZT0iYnV0dG9uIjsKICAgICAgYnV0dG9uLmNsYXNzTmFtZT0ic2Vjb25kYXJ5IjsKICAgICAgYnV0dG9uLmRhdGFzZXQua2luZD11bmxpbWl0ZWQ/InVubGltaXRlZCI6Im1vbnRobHk0IjsKICAgICAgYnV0dG9uLmRhdGFzZXQucGxhbklkPXBsYW4uaWQ7CiAgICAgIGJ1dHRvbi5oaWRkZW49dHJ1ZTsKICAgICAgYnV0dG9uLnRleHRDb250ZW50PXVubGltaXRlZD8i6YCa44GE5pS+6aGM44O7wqUxNiwyODDvvIjnqI7ovrzvvInvvI/ml6XmnKzmmYLplpPjgacx5pelMeWbniI6IuaciCIrcGxhbi5jcmVkaXRzKyLlm57jg7vCpSIrcGxhbi5hbW91bnQudG9Mb2NhbGVTdHJpbmcoImphLUpQIikrKHBsYW4uYW1vdW50PT09MzMwMD8i77yI56iO6L6877yJIjoiIik7CiAgICAgIGJ1dHRvbi5hZGRFdmVudExpc3RlbmVyKCJjbGljayIsYXN5bmMgKCk9PnsKICAgICAgICBpZighJCgibW9udGhseVB1cmNoYXNlQXNzZW50IikuY2hlY2tlZCl7JCgibW9udGhseU1lc3NhZ2UiKS50ZXh0Q29udGVudD0i5Yip55So6KaP57SE44O744OX44Op44Kk44OQ44K344O844Od44Oq44K344O844G444Gu5ZCM5oSP44GM5b+F6KaB44Gn44GZ44CCIjtyZXR1cm47fQogICAgICAgIGNvbnN0IHB1cmNoYXNlX2NvbnNlbnQ9e2FjY2VwdGVkOnRydWUsLi4ueyJ0ZXJtcyI6eyJ2ZXJzaW9uIjoiMjAyNi0xMi0yNS0wMSIsInNoYTI1NiI6ImUyODg0NDY0ODQxMjFjNDc0Y2VkNmVjZjFmODk4YmRkMTQwZmYzZmEwZTYyNTA4ZmE3Y2FlMTAyMjFhNWEyMGYifSwicHJpdmFjeSI6eyJ2ZXJzaW9uIjoiMjAyNi0xMi0yNS0wMSIsInNoYTI1NiI6IjM0YjJjYmY5NWJhOTI2NGM3NTc0NjBiNWFhOWQ5ZTEwODU1ZWNkMmY2NzkxMjYyZGIyNjIxYTE3MzJlNmFmODQifX19OwogICAgICAgIGlmKCF3aW5kb3cuY29uZmlybShidXR0b24udGV4dENvbnRlbnQrIuOBruaxuua4iOeUu+mdouOBq+mAsuOBv+OBvuOBmeOBi++8nyDmlK/miZXjgYTjgYznmbrnlJ/jgZfjgb7jgZnjgIIiKSlyZXR1cm47CiAgICAgICAgY29uc3QgYWxsPSQoIm1vbnRobHlQbGFucyIpLnF1ZXJ5U2VsZWN0b3JBbGwoImJ1dHRvbiIpOwogICAgICAgIGZvcihjb25zdCBpdGVtIG9mIGFsbClpdGVtLmRpc2FibGVkPXRydWU7CiAgICAgICAgJCgibW9udGhseU1lc3NhZ2UiKS50ZXh0Q29udGVudD0i5rG65riI55S76Z2i44KS5rqW5YKZ44GX44Gm44GE44G+44GZ4oCmIjsKICAgICAgICB0cnl7CiAgICAgICAgICBjb25zdCBkYXRhPWF3YWl0IGFwaSgibGluZW4tc3Vic2NyaXB0aW9uL2NoZWNrb3V0Iix7cGxhbklkOnBsYW4uaWQscHVyY2hhc2VfY29uc2VudH0pOwogICAgICAgICAgY29uc3QgdGFyZ2V0PW5ldyBVUkwoZGF0YS51cmwpOwogICAgICAgICAgaWYodGFyZ2V0Lm9yaWdpbiE9PSJodHRwczovL2NoZWNrb3V0LnN0cmlwZS5jb20ifHx0YXJnZXQudXNlcm5hbWV8fHRhcmdldC5wYXNzd29yZCl0aHJvdyBuZXcgRXJyb3IoKTsKICAgICAgICAgIGxvY2F0aW9uLmFzc2lnbih0YXJnZXQuaHJlZik7CiAgICAgICAgfWNhdGNoKGVycm9yKXsKICAgICAgICAgICQoIm1vbnRobHlNZXNzYWdlIikudGV4dENvbnRlbnQ9U3RyaW5nKGVycm9yPy5tZXNzYWdlfHwiIikuaW5jbHVkZXMoIuWIqeeUqOimj+e0hOODu+ODl+ODqeOCpOODkOOCt+ODvOODneODquOCt+ODvCIpP2Vycm9yLm1lc3NhZ2U6IueUs+i+vOeKtuazgeOCkueiuuiqjeOBp+OBjeOBvuOBm+OCk+OBp+OBl+OBn+OAgumHjeOBreOBpuizvOWFpeOBm+OBmuOAgeaZgumWk+OCkuOBiuOBhOOBpuOCguOBhuS4gOW6puOBlOeiuuiqjeOBj+OBoOOBleOBhOOAgiI7CiAgICAgICAgICBmb3IoY29uc3QgaXRlbSBvZiBhbGwpaXRlbS5kaXNhYmxlZD1mYWxzZTsKICAgICAgICB9CiAgICAgIH0pOwogICAgICAkKCJtb250aGx5UGxhbnMiKS5hcHBlbmQoYnV0dG9uKTsKICAgIH0KICAgIC8vIFRoZSBjb250cmFjdC1tYWludGVuYW5jZSBwYW5lbCBhbHNvIGFwcGVhcnMgd2hlbiBubyBwdXJjaGFzYWJsZSBwbGFucyBhcmUgb24gc2FsZS4KICAgICQoIm1vbnRobHlQYW5lbCIpLmhpZGRlbj1mYWxzZTsKICAgIGlmKCEkKCJtb250aGx5UGFuZWwiKS5oaWRkZW4pewogICAgICBjb25zdCBwbGFucz1BcnJheS5mcm9tKCQoIm1vbnRobHlQbGFucyIpLmNoaWxkcmVuKTsKICAgICAgY29uc3QgY29udHJvbHM9ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgiZGl2Iik7CiAgICAgICQoIm1vbnRobHlQbGFucyIpLmFwcGVuZChjb250cm9scyk7CiAgICAgIGNvbnN0IGNhcmRSZXN1bHQ9ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgiZGl2Iik7CiAgICAgICQoIm1vbnRobHlQbGFucyIpLmFwcGVuZChjYXJkUmVzdWx0KTsKICAgICAgdm9pZCBzaG93TW9udGhseUNhbmNlbGxhdGlvbihjb250cm9scyxwbGFucyk7CiAgICAgIHZvaWQgc2hvd01vbnRobHlDYXJkUmV0dXJuKGNhcmRSZXN1bHQpOwogICAgICB7IC8vIEV4aXN0aW5nIHVubGltaXRlZCByaWdodHMgZG8gbm90IGRlcGVuZCBvbiBzYWxlIHZpc2liaWxpdHkuCiAgICAgICAgdHJ5ewogICAgICAgICAgY29uc3QgcmlnaHQ9YXdhaXQgYXBpKCJsaW5lbi1zdWJzY3JpcHRpb24vdW5saW1pdGVkLXN0YXR1cyIpOwogICAgICAgICAgaWYocmlnaHQuYWN0aXZlfHxyaWdodC5lbnJvbGxlZHx8cmlnaHQucGVuZGluZyl7CiAgICAgICAgICAgIC8vIENvbnRyYWN0IHN0YXR1cyBpcyBhdXRob3JpdGF0aXZlIGZvciBzYWxlIHZpc2liaWxpdHk7IG5ldmVyIG92ZXJyaWRlIGl0cyB0ZXJtaW5hbC9leHBpcmVkIGRlY2lzaW9uIGhlcmUuCiAgICAgICAgICAgICQoIm1vbnRobHlCYWxhbmNlIikudGV4dENvbnRlbnQ9cmlnaHQuYWN0aXZlPyLpgJrjgYTmlL7poYzvvIjliKnnlKjkuK3vvIkiOnJpZ2h0LmVucm9sbGVkPyLpgJrjgYTmlL7poYzvvIjmnInlirnjgarmlK/miZXjgYTmuIjjgb/mnJ/plpPjgarjgZfvvIkiOiLpgJrjgYTmlL7poYzvvIjnlLPovrzpgJTkuK3vvIkiOwogICAgICAgICAgICBpZihyaWdodC5hY3RpdmUmJm9wZW4pJCgibW9udGhseU1lc3NhZ2UiKS50ZXh0Q29udGVudD0i5Yip55So5pyf6ZmQ77yI5pel5pys5pmC6ZaT77yJ77yaIitqc3RQYWlkVGhyb3VnaChyaWdodC5wZXJpb2RfZW5kKSsiIO+8jyAx5pelMeWbnuOBvuOBpyI7CiAgICAgICAgICB9CiAgICAgICAgfWNhdGNoe30KICAgICAgfQogICAgfQogIH1jYXRjaHsKICAgIGlmKCEkKCJtZW1iZXJQYW5lbCIpLmhpZGRlbil7CiAgICAgICQoIm1vbnRobHlQYW5lbCIpLmhpZGRlbj1mYWxzZTsKICAgICAgJCgibW9udGhseUJhbGFuY2UiKS50ZXh0Q29udGVudD0i5aWR57SE54q25rOB44Gv5o6l57aa56K66KqN5Lit44Gn44GZ44CCIjsKICAgICAgJCgibW9udGhseU1lc3NhZ2UiKS50ZXh0Q29udGVudD0i54++5Zyo44CB5aWR57SE54q25rOB44KS5Y+W5b6X44Gn44GN44G+44Gb44KT44CC5pmC6ZaT44KS44GK44GE44Gm5YaN6Kqt44G/6L6844G/44GX44Gm44GP44Gg44GV44GE44CCIjsKICAgIH0KICB9Cn0KCiQoInJlZ2lzdGVyRm9ybSIpLm9uc3VibWl0ID0gYXN5bmMgZXZlbnQgPT4gewogIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7CgogIGNvbnN0IGJ1dHRvbiA9IGV2ZW50LmN1cnJlbnRUYXJnZXQucXVlcnlTZWxlY3RvcigiYnV0dG9uIik7CiAgYnV0dG9uLmRpc2FibGVkID0gdHJ1ZTsKCiAgJCgibWVzc2FnZSIpLnRleHRDb250ZW50ID0gIueZu+mMsuOBl+OBpuOBhOOBvuOBmeKApiI7CgogIHRyeSB7CiAgICBjb25zdCBjb25zZW50ID0gJCgibWVtYmVyQWdyZWVtZW50Iik7CiAgICBpZiAoIWNvbnNlbnQ/LmNoZWNrZWQpIHRocm93IG5ldyBFcnJvcigi6KaP57SE44O744OX44Op44Kk44OQ44K344O844Od44Oq44K344O844G444Gu5ZCM5oSP44GM5b+F6KaB44Gn44GZ44CC55S76Z2i44KS5YaN6Kqt44G/6L6844G/44GX44Gm44GP44Gg44GV44GE44CCIik7CiAgICBhd2FpdCBhcGkoInJlZ2lzdGVyIiwgewogICAgICBjb25zZW50OiB7IGFjY2VwdGVkOiB0cnVlLAogICAgICAgIHRlcm1zOiB7IHZlcnNpb246IGNvbnNlbnQuZGF0YXNldC50ZXJtc1ZlcnNpb24sIHNoYTI1NjogY29uc2VudC5kYXRhc2V0LnRlcm1zU2hhIH0sCiAgICAgICAgcHJpdmFjeTogeyB2ZXJzaW9uOiBjb25zZW50LmRhdGFzZXQucHJpdmFjeVZlcnNpb24sIHNoYTI1NjogY29uc2VudC5kYXRhc2V0LnByaXZhY3lTaGEgfQogICAgICB9LAogICAgICBuYW1lOiAkKCJyZWdpc3Rlck5hbWUiKS52YWx1ZS50cmltKCksCiAgICAgIGVtYWlsOiAkKCJyZWdpc3RlckVtYWlsIikudmFsdWUudHJpbSgpLAogICAgICBwYXNzd29yZDogJCgicmVnaXN0ZXJQYXNzd29yZCIpLnZhbHVlCiAgICB9KTsKCiAgICAkKCJyZWdpc3RlclBhc3N3b3JkIikudmFsdWUgPSAiIjsKCiAgICBhd2FpdCBzaG93TWVtYmVyKCk7CgogIH0gY2F0Y2ggKGVycm9yKSB7CiAgICAkKCJtZXNzYWdlIikudGV4dENvbnRlbnQgPSBlcnJvci5tZXNzYWdlOwogIH0gZmluYWxseSB7CiAgICBidXR0b24uZGlzYWJsZWQgPSBmYWxzZTsKICB9Cn07CgokKCJsb2dpbkZvcm0iKS5vbnN1Ym1pdCA9IGFzeW5jIGV2ZW50ID0+IHsKICBldmVudC5wcmV2ZW50RGVmYXVsdCgpOwoKICBjb25zdCBidXR0b24gPSBldmVudC5jdXJyZW50VGFyZ2V0LnF1ZXJ5U2VsZWN0b3IoImJ1dHRvbiIpOwogIGJ1dHRvbi5kaXNhYmxlZCA9IHRydWU7CgogICQoIm1lc3NhZ2UiKS50ZXh0Q29udGVudCA9ICLjg63jgrDjgqTjg7PjgZfjgabjgYTjgb7jgZnigKYiOwoKICB0cnkgewogICAgYXdhaXQgYXBpKCJsb2dpbiIsIHsKICAgICAgZW1haWw6ICQoImxvZ2luRW1haWwiKS52YWx1ZS50cmltKCksCiAgICAgIHBhc3N3b3JkOiAkKCJsb2dpblBhc3N3b3JkIikudmFsdWUKICAgIH0pOwoKICAgICQoImxvZ2luUGFzc3dvcmQiKS52YWx1ZSA9ICIiOwoKICAgIGF3YWl0IHNob3dNZW1iZXIoKTsKCiAgfSBjYXRjaCAoZXJyb3IpIHsKICAgICQoIm1lc3NhZ2UiKS50ZXh0Q29udGVudCA9IGVycm9yLm1lc3NhZ2U7CiAgfSBmaW5hbGx5IHsKICAgIGJ1dHRvbi5kaXNhYmxlZCA9IGZhbHNlOwogIH0KfTsKCiQoImxvZ291dEJ1dHRvbiIpLm9uY2xpY2sgPSBhc3luYyAoKSA9PiB7CiAgdHJ5IHsKICAgIGF3YWl0IGFwaSgibG9nb3V0Iiwge30pOwogICAgc2hvd0F1dGgoZmFsc2UpOwogIH0gY2F0Y2ggKGVycm9yKSB7CiAgICAkKCJtZW1iZXJNZXNzYWdlIikudGV4dENvbnRlbnQgPSBlcnJvci5tZXNzYWdlOwogIH0KfTsKCnNob3dNZW1iZXIoKS5jYXRjaCgoKSA9PiBzaG93QXV0aChmYWxzZSkpOwo="],"/body.jpg":["image/jpeg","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"],"/booking.html":["text/html; charset=utf-8","PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImphIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9IlVURi04Ij4KPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCxpbml0aWFsLXNjYWxlPTEsdmlld3BvcnQtZml0PWNvdmVyIj4KPG1ldGEgbmFtZT0iY29sb3Itc2NoZW1lIiBjb250ZW50PSJsaWdodCI+Cjx0aXRsZT7jg6zjg4Pjgrnjg7PkuojntIQgfCBsaW5lbiBZT0dBICYgRElFVDwvdGl0bGU+Cgo8bGluayBocmVmPSJodHRwczovL2ZvbnRzLmdvb2dsZWFwaXMuY29tL2NzczI/ZmFtaWx5PVNoaXBwb3JpK01pbmNobzp3Z2h0QDQwMDs1MDA7NjAwJmZhbWlseT1Ob3RvK1NhbnMrSlA6d2dodEAzMDA7NDAwOzUwMCZkaXNwbGF5PXN3YXAiIHJlbD0ic3R5bGVzaGVldCI+Cgo8c3R5bGU+Cgoqe2JveC1zaXppbmc6Ym9yZGVyLWJveH0KCjpyb290ewogIC0tYmc6I2VlZWNlNTsKICAtLXBhcGVyOiNmYWY5ZjU7CiAgLS1pbms6IzVlNWU1MjsKICAtLWdyZWVuOiM5NjllODk7CiAgLS1tdXRlZDojODk4OTdkOwogIC0tbGluZTojZGVkZGQ1Owp9Cgpib2R5ewogIG1hcmdpbjowOwogIGJhY2tncm91bmQ6dmFyKC0tYmcpOwogIGNvbG9yOnZhcigtLWluayk7CiAgZm9udDoxNHB4LzEuOSAnTm90byBTYW5zIEpQJyxzYW5zLXNlcmlmOwp9CgpoZWFkZXJ7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgcGFkZGluZzoyNXB4OwogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGJvcmRlci1ib3R0b206MXB4IHNvbGlkIHZhcigtLWxpbmUpOwp9CgoubG9nb3sKICBmb250OjM4cHggR2VvcmdpYSxzZXJpZjsKICBsZXR0ZXItc3BhY2luZzo1cHg7Cn0KCi5sb2dvLXN1YnsKICBmb250LXNpemU6MTBweDsKICBsZXR0ZXItc3BhY2luZzo0cHg7Cn0KCm1haW57CiAgbWF4LXdpZHRoOjY1MHB4OwogIG1hcmdpbjphdXRvOwogIHBhZGRpbmc6MjBweCAyMHB4IDExMHB4Owp9CgouYmFja3sKICBkaXNwbGF5OmlubGluZS1ibG9jazsKICBjb2xvcjp2YXIoLS1tdXRlZCk7CiAgdGV4dC1kZWNvcmF0aW9uOm5vbmU7CiAgbWFyZ2luLWJvdHRvbToyMHB4OwogIGZvbnQtc2l6ZToxMnB4Owp9CgouaGVyb3sKICBoZWlnaHQ6MjAwcHg7CiAgYm9yZGVyLXJhZGl1czoyMnB4OwogIGJhY2tncm91bmQ6CiAgICBsaW5lYXItZ3JhZGllbnQoCiAgICAgIDkwZGVnLAogICAgICByZ2JhKDI1MCwyNDksMjQ1LC43KSwKICAgICAgcmdiYSgyNTAsMjQ5LDI0NSwuMDUpCiAgICApLAogICAgdXJsKCcuL2hlcm8uanBnJykgY2VudGVyL2NvdmVyOwogIGRpc3BsYXk6ZmxleDsKICBhbGlnbi1pdGVtczpmbGV4LWVuZDsKICBwYWRkaW5nOjI0cHg7Cn0KCi5oZXJvIGgxewogIGZvbnQ6bm9ybWFsIDMycHggR2VvcmdpYSxzZXJpZjsKICBtYXJnaW46MDsKfQoKLmVuZ2xpc2h7CiAgZm9udC1zaXplOjEwcHg7CiAgbGV0dGVyLXNwYWNpbmc6M3B4OwogIGNvbG9yOnZhcigtLW11dGVkKTsKfQoKLmhlYWRpbmd7CiAgZm9udC1mYW1pbHk6J1NoaXBwb3JpIE1pbmNobycsc2VyaWY7CiAgZm9udC1zaXplOjI1cHg7CiAgZm9udC13ZWlnaHQ6NTAwOwogIG1hcmdpbjoyNHB4IDA7Cn0KCi5jYXJkewogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGJvcmRlci1yYWRpdXM6MjJweDsKICBwYWRkaW5nOjI0cHg7CiAgbWFyZ2luLWJvdHRvbToyMHB4Owp9CgoubGVzc29uLXRpdGxlewogIGZvbnQtZmFtaWx5OidTaGlwcG9yaSBNaW5jaG8nLHNlcmlmOwogIGZvbnQtc2l6ZToyNHB4OwogIGZvbnQtd2VpZ2h0OjUwMDsKICBvdmVyZmxvdy13cmFwOmFueXdoZXJlOwogIG1hcmdpbjoxMnB4IDA7Cn0KCi5wcmljZXsKICBmb250OjMycHggR2VvcmdpYSxzZXJpZjsKICBjb2xvcjojNzI3YjY1Owp9CgoubXV0ZWR7CiAgY29sb3I6dmFyKC0tbXV0ZWQpOwogIGZvbnQtc2l6ZToxMnB4Owp9CgouZGl2aWRlcnsKICBoZWlnaHQ6MXB4OwogIGJhY2tncm91bmQ6dmFyKC0tbGluZSk7CiAgbWFyZ2luOjIycHggMDsKfQoKLnNlY3Rpb24tdGl0bGV7CiAgZm9udC1mYW1pbHk6J1NoaXBwb3JpIE1pbmNobycsc2VyaWY7CiAgZm9udC1zaXplOjE5cHg7CiAgZm9udC13ZWlnaHQ6NTAwOwogIG1hcmdpbjoxOHB4IDA7Cn0KCi5zbG90ewogIHdpZHRoOjEwMCU7CiAgYm9yZGVyOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKICBib3JkZXItcmFkaXVzOjEzcHg7CiAgYmFja2dyb3VuZDp2YXIoLS1wYXBlcik7CiAgY29sb3I6dmFyKC0taW5rKTsKICBkaXNwbGF5OmZsZXg7CiAgYWxpZ24taXRlbXM6Y2VudGVyOwogIGp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOwogIGdhcDoxMHB4OwogIHBhZGRpbmc6MTZweCAxMnB4OwogIG1hcmdpbi1ib3R0b206MTBweDsKICB0ZXh0LWFsaWduOmxlZnQ7CiAgZm9udDppbmhlcml0OwogIGN1cnNvcjpwb2ludGVyOwp9Cgouc2xvdC5zZWxlY3RlZHsKICBiYWNrZ3JvdW5kOiNlNmU5ZGQ7CiAgYm9yZGVyLWNvbG9yOiM5NjllODk7Cn0KCi5zbG90OmRpc2FibGVkewogIG9wYWNpdHk6LjU7CiAgY3Vyc29yOm5vdC1hbGxvd2VkOwp9Cgouc2xvdC1kYXRlewogIGZvbnQtc2l6ZToxM3B4Owp9CgoucmVtYWluaW5newogIGNvbG9yOiM3MjdiNjU7CiAgZm9udC1zaXplOjExcHg7CiAgd2hpdGUtc3BhY2U6bm93cmFwOwp9CgoudG90YWx7CiAgZGlzcGxheTpmbGV4OwogIGp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOwogIGFsaWduLWl0ZW1zOmNlbnRlcjsKfQoKLnRvdGFsIHN0cm9uZ3sKICBmb250OjI4cHggR2VvcmdpYSxzZXJpZjsKICBjb2xvcjojNzI3YjY1Owp9CgoucHJpbWFyeXsKICBkaXNwbGF5OmJsb2NrOwogIHdpZHRoOjEwMCU7CiAgcGFkZGluZzoxNnB4OwogIGJvcmRlcjowOwogIGJvcmRlci1yYWRpdXM6MTJweDsKICBiYWNrZ3JvdW5kOiM4NzkxNzc7CiAgY29sb3I6d2hpdGU7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgZm9udDppbmhlcml0OwogIHRleHQtZGVjb3JhdGlvbjpub25lOwogIGN1cnNvcjpwb2ludGVyOwogIG1hcmdpbi10b3A6MThweDsKfQoKLnByaW1hcnk6ZGlzYWJsZWR7CiAgb3BhY2l0eTouNTsKICBjdXJzb3I6bm90LWFsbG93ZWQ7Cn0KCi5zZWNvbmRhcnl7CiAgZGlzcGxheTpibG9jazsKICB3aWR0aDoxMDAlOwogIHBhZGRpbmc6MTNweDsKICBib3JkZXI6MXB4IHNvbGlkIHZhcigtLWxpbmUpOwogIGJvcmRlci1yYWRpdXM6MTJweDsKICBjb2xvcjp2YXIoLS1pbmspOwogIGJhY2tncm91bmQ6dHJhbnNwYXJlbnQ7CiAgdGV4dC1kZWNvcmF0aW9uOm5vbmU7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgZm9udDppbmhlcml0OwogIG1hcmdpbi10b3A6MTJweDsKfQoKLm5vdGljZXsKICBmb250LXNpemU6MTJweDsKICBjb2xvcjp2YXIoLS1tdXRlZCk7CiAgYmFja2dyb3VuZDojZWVlZWU1OwogIHBhZGRpbmc6MTRweDsKICBib3JkZXItcmFkaXVzOjEycHg7CiAgbWFyZ2luLXRvcDoxOHB4Owp9CgouZXJyb3J7CiAgY29sb3I6IzliNTU1MDsKICBmb250LXNpemU6MTNweDsKICB3aGl0ZS1zcGFjZTpwcmUtd3JhcDsKfQoKLnN1Y2Nlc3N7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgcGFkZGluZzozMHB4IDA7Cn0KCi5zdWNjZXNzLWljb257CiAgd2lkdGg6NjVweDsKICBoZWlnaHQ6NjVweDsKICBib3JkZXItcmFkaXVzOjUwJTsKICBiYWNrZ3JvdW5kOiNlNmU5ZGQ7CiAgY29sb3I6IzcyN2I2NTsKICBmb250LXNpemU6MzBweDsKICBkaXNwbGF5OmdyaWQ7CiAgcGxhY2UtaXRlbXM6Y2VudGVyOwogIG1hcmdpbjowIGF1dG8gMjBweDsKfQoKbmF2ewogIHBvc2l0aW9uOmZpeGVkOwogIGJvdHRvbTowOwogIGxlZnQ6MDsKICByaWdodDowOwogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGJvcmRlci10b3A6MXB4IHNvbGlkIHZhcigtLWxpbmUpOwogIHBhZGRpbmc6MTVweCAxMHB4IGNhbGMoCiAgICAxNXB4ICsgZW52KHNhZmUtYXJlYS1pbnNldC1ib3R0b20pCiAgKTsKfQoKLm5hdi1pbm5lcnsKICBtYXgtd2lkdGg6NjUwcHg7CiAgbWFyZ2luOmF1dG87CiAgZGlzcGxheTpncmlkOwogIGdyaWQtdGVtcGxhdGUtY29sdW1uczpyZXBlYXQoNCwxZnIpOwp9CgoubmF2LWlubmVyIGF7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgY29sb3I6dmFyKC0tbXV0ZWQpOwogIHRleHQtZGVjb3JhdGlvbjpub25lOwogIGZvbnQtc2l6ZToxMXB4Owp9CgoubmF2LWlubmVyIGEuYWN0aXZlewogIGNvbG9yOiM2ODc2NWI7Cn0KCltoaWRkZW5dewogIGRpc3BsYXk6bm9uZSFpbXBvcnRhbnQ7Cn0KCjwvc3R5bGU+CjwvaGVhZD4KCjxib2R5PgoKPGhlYWRlcj4KICA8ZGl2IGNsYXNzPSJsb2dvIj5saW5lbjwvZGl2PgogIDxkaXYgY2xhc3M9ImxvZ28tc3ViIj5ZT0dBICYgRElFVDwvZGl2Pgo8L2hlYWRlcj4KCjxtYWluPgoKPGEgY2xhc3M9ImJhY2siIGhyZWY9Ii4vbGVzc29ucy5odG1sIj4KICDigLkg44Os44OD44K544Oz5LiA6Kan44G45oi744KLCjwvYT4KCjxzZWN0aW9uIGNsYXNzPSJoZXJvIj4KICA8ZGl2PgogICAgPGRpdiBjbGFzcz0iZW5nbGlzaCI+CiAgICAgIFlPVVIgV0VMTE5FU1MgSk9VUk5FWQogICAgPC9kaXY+CiAgICA8aDE+UmVzZXJ2YXRpb24uPC9oMT4KICA8L2Rpdj4KPC9zZWN0aW9uPgoKPGgyIGNsYXNzPSJoZWFkaW5nIj7jg6zjg4Pjgrnjg7Pjga7jgZTkuojntIQ8L2gyPgoKPGRpdiBpZD0ibG9hZGluZyIgY2xhc3M9ImNhcmQiPgogIOS6iOe0hOaDheWgseOCkuiqreOBv+i+vOOCk+OBp+OBhOOBvuOBmeKApgo8L2Rpdj4KCjxkaXYgaWQ9ImJvb2tpbmdDYXJkIiBjbGFzcz0iY2FyZCIgaGlkZGVuPgoKICA8ZGl2IGNsYXNzPSJlbmdsaXNoIiBpZD0ibGVzc29uVHlwZSI+PC9kaXY+CgogIDxoMiBjbGFzcz0ibGVzc29uLXRpdGxlIiBpZD0ibGVzc29uVGl0bGUiPjwvaDI+CgogIDxwIGNsYXNzPSJtdXRlZCIgaWQ9Imluc3RydWN0b3IiPjwvcD4KCiAgPGRpdiBjbGFzcz0icHJpY2UiIGlkPSJsZXNzb25QcmljZSI+PC9kaXY+CgogIDxkaXYgY2xhc3M9ImRpdmlkZXIiPjwvZGl2PgoKICA8aDMgY2xhc3M9InNlY3Rpb24tdGl0bGUiPgogICAg44GU5biM5pyb44Gu5pel5pmC44KS6YG45oqeCiAgPC9oMz4KCiAgPGRpdiBpZD0ic2xvdHMiPjwvZGl2PgoKICA8YnV0dG9uIHR5cGU9ImJ1dHRvbiIKICAgIGNsYXNzPSJzZWNvbmRhcnkiCiAgICBpZD0icmVmcmVzaEJ1dHRvbiI+CiAgICDnqbrjgY3nirbms4HjgpLmm7TmlrDjgZnjgosKICA8L2J1dHRvbj4KCiAgPGRpdiBjbGFzcz0iZGl2aWRlciI+PC9kaXY+CgogIDxmaWVsZHNldCBpZD0icGF5bWVudE9wdGlvbnMiIGhpZGRlbj4KICAgIDxsZWdlbmQ+5LqI57SE5pa55rOV44KS6YG444G2PC9sZWdlbmQ+CiAgICA8ZGl2IGlkPSJwYXltZW50Q2hvaWNlcyI+PC9kaXY+CiAgPC9maWVsZHNldD4KCiAgPGRpdiBjbGFzcz0idG90YWwiPgogICAgPHNwYW4gaWQ9InRvdGFsTGFiZWwiPuOBiuaUr+aJleOBhOWQiOioiDwvc3Bhbj4KICAgIDxzdHJvbmcgaWQ9InRvdGFsUHJpY2UiPjwvc3Ryb25nPgogIDwvZGl2PgoKICA8ZGl2IGNsYXNzPSJub3RpY2UiIGlkPSJub3RpY2UiPjwvZGl2PgoKICA8ZGl2IGlkPSJwdXJjaGFzZUFzc2VudFBhbmVsIiBoaWRkZW4+PGxhYmVsIHN0eWxlPSJkaXNwbGF5OmJsb2NrO21hcmdpbjoxMnB4IDAiPjxpbnB1dCB0eXBlPSJjaGVja2JveCIgaWQ9InB1cmNoYXNlQXNzZW50IiByZXF1aXJlZCBzdHlsZT0id2lkdGg6YXV0bzttYXJnaW4tcmlnaHQ6OHB4Ij48YSBocmVmPSIvbGluZW5fdGVybXMuaHRtbCIgdGFyZ2V0PSJfYmxhbmsiIHJlbD0ibm9vcGVuZXIiPuWIqeeUqOimj+e0hDwvYT7jgag8YSBocmVmPSIvbGluZW5fcHJpdmFjeS5odG1sIiB0YXJnZXQ9Il9ibGFuayIgcmVsPSJub29wZW5lciI+44OX44Op44Kk44OQ44K344O844Od44Oq44K344O8PC9hPuOBq+WQjOaEj+OBl+OBvuOBmTwvbGFiZWw+PC9kaXY+CiAgPHAgY2xhc3M9ImVycm9yIiBpZD0iZXJyb3IiIHJvbGU9ImFsZXJ0Ij48L3A+CgogIDxidXR0b24gdHlwZT0iYnV0dG9uIgogICAgY2xhc3M9InByaW1hcnkiCiAgICBpZD0iYm9va0J1dHRvbiIKICAgIGRpc2FibGVkPgogICAg54Sh5paZ5L2T6aiT44KS5LqI57SE44GZ44KLCiAgPC9idXR0b24+CgogIDxhIGNsYXNzPSJzZWNvbmRhcnkiCiAgICBpZD0ibG9naW5MaW5rIgogICAgaHJlZj0iLi9hcHAuaHRtbCIKICAgIGhpZGRlbj4KICAgIOODreOCsOOCpOODs+ODu+S8muWToeeZu+mMsuOBuAogIDwvYT4KCjwvZGl2PgoKPGRpdiBpZD0ic3VjY2Vzc0NhcmQiIGNsYXNzPSJjYXJkIiBoaWRkZW4+CgogIDxkaXYgY2xhc3M9InN1Y2Nlc3MiPgoKICAgIDxkaXYgY2xhc3M9InN1Y2Nlc3MtaWNvbiI+4pyTPC9kaXY+CgogICAgPGRpdiBjbGFzcz0iZW5nbGlzaCI+CiAgICAgIFJFU0VSVkFUSU9OIENPTVBMRVRFCiAgICA8L2Rpdj4KCiAgICA8aDIgY2xhc3M9ImhlYWRpbmciPgogICAgICDjgZTkuojntITjgYzlrozkuobjgZfjgb7jgZfjgZ8KICAgIDwvaDI+CgogICAgPHA+CiAgICAgIOOBlOS6iOe0hOOBguOCiuOBjOOBqOOBhuOBlOOBluOBhOOBvuOBmeOAgjxicj4KICAgICAg5b+D44Go6Lqr5L2T44KS5pW044GI44KL44CB57Sg5pW144Gq44Gy44Go44Go44GN44KS44CCCiAgICA8L3A+CgogICAgPGRpdiBjbGFzcz0ibm90aWNlIiBpZD0ic3VjY2Vzc0luZm8iPjwvZGl2PgoKICAgIDxhIGNsYXNzPSJwcmltYXJ5IiBocmVmPSIuL2FwcC5odG1sIj4KICAgICAg44Oe44Kk44Oa44O844K444G4CiAgICA8L2E+CgogICAgPGEgY2xhc3M9InNlY29uZGFyeSIgaHJlZj0iLi9sZXNzb25zLmh0bWwiPgogICAgICDku5bjga7jg6zjg4Pjgrnjg7PjgpLmjqLjgZkKICAgIDwvYT4KCiAgPC9kaXY+Cgo8L2Rpdj4KCjwvbWFpbj4KCjxuYXY+CiAgPGRpdiBjbGFzcz0ibmF2LWlubmVyIj4KICAgIDxhIGhyZWY9Ii4vIj7jg5vjg7zjg6A8L2E+CiAgICA8YSBocmVmPSIuL2xlc3NvbnMuaHRtbCI+5o6i44GZPC9hPgogICAgPGEgaHJlZj0iLi9hcHAuaHRtbCIgY2xhc3M9ImFjdGl2ZSI+5LqI57SEPC9hPgogICAgPGEgaHJlZj0iLi9hcHAuaHRtbCI+44Oe44Kk44Oa44O844K4PC9hPgogIDwvZGl2Pgo8L25hdj4KCjxzY3JpcHQ+CiJ1c2Ugc3RyaWN0IjsKCmNvbnN0ICQ9aWQ9PmRvY3VtZW50LmdldEVsZW1lbnRCeUlkKGlkKTsKCmNvbnN0IGxlc3NvbklkPU51bWJlcigKICBuZXcgVVJMU2VhcmNoUGFyYW1zKGxvY2F0aW9uLnNlYXJjaCkuZ2V0KCJpZCIpCik7CgpsZXQgbGVzc29uPW51bGw7CmxldCBzZWxlY3RlZD1udWxsOwpsZXQgc2NoZWR1bGVzPVtdOwpsZXQgYnVzeT1mYWxzZTsKbGV0IHJlZnJlc2hpbmc9ZmFsc2U7CmxldCBlbGlnaWJsZT1mYWxzZTsKbGV0IG1ldGhvZD1udWxsOwpjb25zdCBhcmdzPW5ldyBVUkxTZWFyY2hQYXJhbXMobG9jYXRpb24uc2VhcmNoKTsKY29uc3QgcmV0dXJuT3JkZXI9YXJncy5nZXQoInNpbmdsZV9vcmRlciIpOwpjb25zdCByZXR1cm5DYW5jZWxsZWQ9YXJncy5nZXQoImNoZWNrb3V0Iik9PT0iY2FuY2VsbGVkIjsKY29uc3QgcmV0dXJuQ2FuY2VsVG9rZW49YXJncy5nZXQoImNhbmNlbF90b2tlbiIpOwpjb25zdCBsYWJlbHM9ewogIHRyaWFsOiLnhKHmlpnkvZPpqJPjgpLkuojntITjgZnjgosiLAogIG1vbnRobHk6IuaciOmhjeODl+ODqeODs+OBp+S6iOe0hOOBmeOCiyIsCiAgdW5saW1pdGVkOiLpgJrjgYTmlL7poYzjgafkuojntITjgZnjgosiLAogIHNpbmdsZToi5rG65riI44Gr6YCy44KAIgp9OwoKZnVuY3Rpb24gc2VsZWN0TWV0aG9kKHZhbHVlKXsKICBtZXRob2Q9dmFsdWU7CiAgZWxpZ2libGU9Qm9vbGVhbih2YWx1ZSk7CiAgJCgiYm9va0J1dHRvbiIpLnRleHRDb250ZW50PWxhYmVsc1t2YWx1ZV18fCLkuojntITlj5fku5jmupblgpnkuK0iOwogICQoInRvdGFsTGFiZWwiKS50ZXh0Q29udGVudD12YWx1ZT09PSJ1bmxpbWl0ZWQiPyLjgZTliKnnlKjjg5fjg6njg7MiOnZhbHVlPT09Im1vbnRobHkiPyLjgZTliKnnlKjlm57mlbAiOiLjgYrmlK/miZXjgYTlkIjoqIgiOwogICQoInRvdGFsUHJpY2UiKS50ZXh0Q29udGVudD12YWx1ZT09PSJ1bmxpbWl0ZWQiPyLpgJrjgYTmlL7poYzvvIjov73liqDjga7jgYrmlK/miZXjgYTjgarjgZfvvIkiOnZhbHVlPT09Im1vbnRobHkiPyIx5Zue5YiGIjp2YWx1ZT09PSJzaW5nbGUiP2xlc3NvblByaWNlVGV4dCgpOih2YWx1ZT09PSJ0cmlhbCI/IsKlMCI6IuacqumBuOaKniIpOwogIHVwZGF0ZUJ1dHRvbigpOwp9CgpmdW5jdGlvbiBsZXNzb25QcmljZVRleHQoKXsKICByZXR1cm4gIsKlIitOdW1iZXIobGVzc29uLnByaWNlKS50b0xvY2FsZVN0cmluZygiamEtSlAiKTsKfQoKZnVuY3Rpb24gcGF5bWVudENob2ljZSh2YWx1ZSx0ZXh0LGRpc2FibGVkKXsKICBjb25zdCBsYWJlbD1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJsYWJlbCIpOwogIGNvbnN0IGlucHV0PWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImlucHV0Iik7CiAgaW5wdXQudHlwZT0icmFkaW8iOwogIGlucHV0Lm5hbWU9InJlc2VydmF0aW9uLXBheW1lbnQiOwogIGlucHV0LnZhbHVlPXZhbHVlOwogIGlucHV0LmRpc2FibGVkPWRpc2FibGVkOwogIGlucHV0LmFkZEV2ZW50TGlzdGVuZXIoImNoYW5nZSIsKCk9PnNlbGVjdE1ldGhvZCh2YWx1ZSkpOwogIGxhYmVsLmFwcGVuZChpbnB1dCxkb2N1bWVudC5jcmVhdGVUZXh0Tm9kZSgiICIrdGV4dCkpOwogIGNvbnN0IHJvdz1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJwIik7CiAgcm93LmFwcGVuZChsYWJlbCk7CiAgJCgicGF5bWVudENob2ljZXMiKS5hcHBlbmQocm93KTsKfQoKZnVuY3Rpb24gcG9zdEpzb24ocGF0aCxib2R5KXsKICByZXR1cm4gYXBpKHBhdGgsewogICAgbWV0aG9kOiJQT1NUIiwKICAgIGhlYWRlcnM6eyJDb250ZW50LVR5cGUiOiJhcHBsaWNhdGlvbi9qc29uIn0sCiAgICBib2R5OkpTT04uc3RyaW5naWZ5KGJvZHkpCiAgfSk7Cn0KCmZ1bmN0aW9uIGZvbGxvd1N0cmlwZSh2YWx1ZSl7CiAgY29uc3QgdGFyZ2V0PW5ldyBVUkwodmFsdWUpOwogIGlmKHRhcmdldC5vcmlnaW4hPT0iaHR0cHM6Ly9jaGVja291dC5zdHJpcGUuY29tInx8dGFyZ2V0LnVzZXJuYW1lfHx0YXJnZXQucGFzc3dvcmQpewogICAgdGhyb3cgbmV3IEVycm9yKCLmsbrmuIjnlLvpnaLjga5VUkzjgpLnorroqo3jgafjgY3jgb7jgZvjgpPjgafjgZfjgZ/jgIIiKTsKICB9CiAgbG9jYXRpb24uYXNzaWduKHRhcmdldC5ocmVmKTsKfQoKY29uc3QgdHlwZXM9ewogIHBlcnNvbmFsOiJQRVJTT05BTCBZT0dBIiwKICBncm91cDoiR1JPVVAgWU9HQSIsCiAgZGlldDoiRElFVCBTVVBQT1JUIiwKICBtb250aGx5OiJNT05USExZIExFU1NPTiIKfTsKCmFzeW5jIGZ1bmN0aW9uIGFwaShwYXRoLG9wdGlvbnM9e30pewoKICBjb25zdCByZXNwb25zZT1hd2FpdCBmZXRjaCgKICAgICIvYXBpLyIrcGF0aCx7CiAgICAgIGNyZWRlbnRpYWxzOiJzYW1lLW9yaWdpbiIsCiAgICAgIGNhY2hlOiJuby1zdG9yZSIsCiAgICAgIC4uLm9wdGlvbnMKICAgIH0KICApOwoKICBjb25zdCBkYXRhPWF3YWl0IHJlc3BvbnNlLmpzb24oKTsKCiAgaWYoIXJlc3BvbnNlLm9rKXsKCiAgICBjb25zdCBlcnJvcj1uZXcgRXJyb3IoCiAgICAgIGRhdGEuZXJyb3J8fCLpgJrkv6HjgavlpLHmlZfjgZfjgb7jgZfjgZ8iCiAgICApOwoKICAgIGVycm9yLnN0YXR1cz1yZXNwb25zZS5zdGF0dXM7CgogICAgdGhyb3cgZXJyb3I7CgogIH0KCiAgcmV0dXJuIGRhdGE7Cgp9CgpmdW5jdGlvbiBmb3JtYXREYXRlKHZhbHVlKXsKCiAgcmV0dXJuIG5ldyBJbnRsLkRhdGVUaW1lRm9ybWF0KCJqYS1KUCIsewogICAgdGltZVpvbmU6IkFzaWEvVG9reW8iLAogICAgeWVhcjoibnVtZXJpYyIsCiAgICBtb250aDoibG9uZyIsCiAgICBkYXk6Im51bWVyaWMiLAogICAgd2Vla2RheToic2hvcnQiLAogICAgaG91cjoiMi1kaWdpdCIsCiAgICBtaW51dGU6IjItZGlnaXQiLAogICAgaG91ckN5Y2xlOiJoMjMiCiAgfSkuZm9ybWF0KG5ldyBEYXRlKHZhbHVlKSk7Cgp9CgpmdW5jdGlvbiB1cGRhdGVCdXR0b24oKXsKICAkKCJwdXJjaGFzZUFzc2VudFBhbmVsIikuaGlkZGVuPSFbInNpbmdsZSIsInRyaWFsIl0uaW5jbHVkZXMobWV0aG9kKTsKCiAgJCgiYm9va0J1dHRvbiIpLmRpc2FibGVkPQogICAgIWVsaWdpYmxlfHwKICAgICFzZWxlY3RlZHx8CiAgICBidXN5fHwKICAgIHJlZnJlc2hpbmc7CgogICQoInJlZnJlc2hCdXR0b24iKS5kaXNhYmxlZD0KICAgIGJ1c3l8fHJlZnJlc2hpbmc7Cgp9CgpmdW5jdGlvbiByZW5kZXJTbG90cygpewoKICBjb25zdCBsaXN0PSQoInNsb3RzIik7CgogIGxpc3QucmVwbGFjZUNoaWxkcmVuKCk7CgogIGlmKCFzY2hlZHVsZXMubGVuZ3RoKXsKCiAgICBsaXN0LnRleHRDb250ZW50PQogICAgICAi54++5Zyo44CB6ZaL5YKs5LqI5a6a44Gv44GC44KK44G+44Gb44KT44CCIjsKCiAgICBzZWxlY3RlZD1udWxsOwoKICAgIHVwZGF0ZUJ1dHRvbigpOwoKICAgIHJldHVybjsKCiAgfQoKICBmb3IoY29uc3Qgc2NoZWR1bGUgb2Ygc2NoZWR1bGVzKXsKCiAgICBjb25zdCBidXR0b249ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgiYnV0dG9uIik7CgogICAgYnV0dG9uLnR5cGU9ImJ1dHRvbiI7CgogICAgYnV0dG9uLmNsYXNzTmFtZT0ic2xvdCI7CgogICAgYnV0dG9uLmRpc2FibGVkPQogICAgICBOdW1iZXIoc2NoZWR1bGUucmVtYWluaW5nKTw9MHx8CiAgICAgIGJ1c3l8fHJlZnJlc2hpbmc7CgogICAgaWYoCiAgICAgIHNlbGVjdGVkJiYKICAgICAgc2VsZWN0ZWQuaWQ9PT1zY2hlZHVsZS5pZAogICAgKXsKICAgICAgYnV0dG9uLmNsYXNzTGlzdC5hZGQoInNlbGVjdGVkIik7CiAgICB9CgogICAgY29uc3QgZGF0ZT1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJzcGFuIik7CgogICAgZGF0ZS5jbGFzc05hbWU9InNsb3QtZGF0ZSI7CgogICAgZGF0ZS50ZXh0Q29udGVudD1mb3JtYXREYXRlKAogICAgICBzY2hlZHVsZS5zdGFydF9hdAogICAgKTsKCiAgICBjb25zdCByZW1haW5pbmc9ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgic3BhbiIpOwoKICAgIHJlbWFpbmluZy5jbGFzc05hbWU9InJlbWFpbmluZyI7CgogICAgcmVtYWluaW5nLnRleHRDb250ZW50PQogICAgICBOdW1iZXIoc2NoZWR1bGUucmVtYWluaW5nKT4wCiAgICAgID8i5q6L44KKICIrc2NoZWR1bGUucmVtYWluaW5nKyLluK0iCiAgICAgIDoi5rqA5bitIjsKCiAgICBidXR0b24uYXBwZW5kKGRhdGUscmVtYWluaW5nKTsKCiAgICBidXR0b24ub25jbGljaz0oKT0+ewoKICAgICAgaWYoYnVzeXx8cmVmcmVzaGluZylyZXR1cm47CgogICAgICBzZWxlY3RlZD1zY2hlZHVsZTsKCiAgICAgICQoImVycm9yIikudGV4dENvbnRlbnQ9IiI7CgogICAgICByZW5kZXJTbG90cygpOwoKICAgICAgdXBkYXRlQnV0dG9uKCk7CgogICAgfTsKCiAgICBsaXN0LmFwcGVuZChidXR0b24pOwoKICB9CgogIHVwZGF0ZUJ1dHRvbigpOwoKfQoKYXN5bmMgZnVuY3Rpb24gcmVmcmVzaFNsb3RzKCl7CgogIGlmKHJlZnJlc2hpbmcpcmV0dXJuOwoKICByZWZyZXNoaW5nPXRydWU7CgogIHVwZGF0ZUJ1dHRvbigpOwoKICB0cnl7CgogICAgY29uc3QgZGF0YT1hd2FpdCBhcGkoCiAgICAgICJhdmFpbGFiaWxpdHk/bGVzc29uX2lkPSIrbGVzc29uSWQKICAgICk7CgogICAgc2NoZWR1bGVzPWRhdGEuc2NoZWR1bGVzfHxbXTsKCiAgICBpZihzZWxlY3RlZCl7CgogICAgICBzZWxlY3RlZD1zY2hlZHVsZXMuZmluZCgKICAgICAgICBpdGVtPT4KICAgICAgICAgIGl0ZW0uaWQ9PT1zZWxlY3RlZC5pZCYmCiAgICAgICAgICBOdW1iZXIoaXRlbS5yZW1haW5pbmcpPjAKICAgICAgKXx8bnVsbDsKCiAgICB9CgogIH1jYXRjaChlcnJvcil7CgogICAgc2VsZWN0ZWQ9bnVsbDsKCiAgICBzY2hlZHVsZXM9W107CgogICAgdGhyb3cgZXJyb3I7CgogIH1maW5hbGx5ewoKICAgIHJlZnJlc2hpbmc9ZmFsc2U7CgogICAgcmVuZGVyU2xvdHMoKTsKCiAgfQoKfQoKYXN5bmMgZnVuY3Rpb24gaW5pdGlhbGl6ZSgpewoKICB0cnl7CgogICAgaWYoCiAgICAgICFOdW1iZXIuaXNJbnRlZ2VyKGxlc3NvbklkKXx8CiAgICAgIGxlc3NvbklkPDEKICAgICl7CgogICAgICB0aHJvdyBuZXcgRXJyb3IoCiAgICAgICAgIuODrOODg+OCueODs+S4gOimp+OBi+OCieODrOODg+OCueODs+OCkumBuOaKnuOBl+OBpuOBj+OBoOOBleOBhOOAgiIKICAgICAgKTsKCiAgICB9CgogICAgY29uc3QgZGF0YT1hd2FpdCBhcGkoCiAgICAgICJsZXNzb24tZGV0YWlsP2lkPSIrbGVzc29uSWQKICAgICk7CgogICAgbGVzc29uPWRhdGEubGVzc29uOwoKICAgICQoImxlc3NvblR5cGUiKS50ZXh0Q29udGVudD0KICAgICAgdHlwZXNbbGVzc29uLmxlc3Nvbl90eXBlXXx8IllPR0EiOwoKICAgICQoImxlc3NvblRpdGxlIikudGV4dENvbnRlbnQ9CiAgICAgIGxlc3Nvbi50aXRsZTsKCiAgICAkKCJpbnN0cnVjdG9yIikudGV4dENvbnRlbnQ9CiAgICAgICLorJvluKsgIitsZXNzb24uaW5zdHJ1Y3Rvcl9uYW1lKwogICAgICAiIO+9nCAiK2xlc3Nvbi5kdXJhdGlvbisi5YiGIjsKCiAgICBjb25zdCBwcmljZT0iwqUiKwogICAgICBOdW1iZXIobGVzc29uLnByaWNlKQogICAgICAudG9Mb2NhbGVTdHJpbmcoImphLUpQIik7CgogICAgJCgibGVzc29uUHJpY2UiKS50ZXh0Q29udGVudD0KICAgICAgcHJpY2U7CgogICAgJCgidG90YWxQcmljZSIpLnRleHRDb250ZW50PQogICAgICBwcmljZTsKCiAgICBjb25zdCBpc1RyaWFsPU51bWJlcihsZXNzb24ucHJpY2UpPT09MCYmTnVtYmVyKGxlc3Nvbi5pc190cmlhbCk9PT0xJiZsZXNzb24ubGVzc29uX3R5cGUhPT0ibW9udGhseSI7CiAgICBpZihpc1RyaWFsKXsKICAgICAgc2VsZWN0TWV0aG9kKCJ0cmlhbCIpOwogICAgICAkKCJub3RpY2UiKS50ZXh0Q29udGVudD0i54Sh5paZ5L2T6aiT44Gu44Gf44KB44CB44GK5pSv5omV44GE44Gv44GC44KK44G+44Gb44KT44CC6ZaL5aeL5YmN44G+44Gn44Kt44Oj44Oz44K744Or44Gn44GN44G+44GZ44CCIjsKICAgIH1lbHNlewogICAgICBzZWxlY3RNZXRob2QobnVsbCk7CiAgICAgIGxldCBvcHRpb25zOwogICAgICB0cnkgeyBvcHRpb25zPWF3YWl0IGFwaSgibGluZW4tb3B0aW9ucz9sZXNzb25faWQ9IitsZXNzb25JZCk7IH0gY2F0Y2gge30KICAgICAgaWYob3B0aW9ucz8uc2luZ2xlfHxvcHRpb25zPy5tb250aGx5fHxvcHRpb25zPy51bmxpbWl0ZWQpewogICAgICAgICQoInBheW1lbnRPcHRpb25zIikuaGlkZGVuPWZhbHNlOwogICAgICAgIGlmKG9wdGlvbnMuc2luZ2xlKSBwYXltZW50Q2hvaWNlKCJzaW5nbGUiLCLljZjnmbrjgafkuojntITjgZnjgovvvIgiK2xlc3NvblByaWNlVGV4dCgpKyLvvIkiLGZhbHNlKTsKICAgICAgICBpZihvcHRpb25zLm1vbnRobHkpIHBheW1lbnRDaG9pY2UoIm1vbnRobHkiLCLmnIjpoY3jga7mrovjgorlm57mlbDjgpLkvb/jgYbvvIjmrovjgoogIitOdW1iZXIob3B0aW9ucy5yZW1haW5pbmd8fDApKyIg5Zue77yJIiwhb3B0aW9ucy5yZW1haW5pbmcpOwogICAgICAgIGNvbnN0IGRlZmF1bHROb3RpY2U9IuS6iOe0hOaWueazleOCkumBuOaKnuOBl+OBpuOBj+OBoOOBleOBhOOAguWNmOeZuuaxuua4iOOBp+OBr+aUr+aJleOBhOOBjOeZuueUn+OBl+OBvuOBmeOAgiI7CiAgICAgICAgJCgibm90aWNlIikudGV4dENvbnRlbnQ9ZGVmYXVsdE5vdGljZTsKICAgICAgICAvLyBQYWlkLWdyYW50IG9wdGlvbnMgcmVtYWluIGF1dGhvcml0YXRpdmUuIFRoZSBTdHJpcGUtYmFja2VkIG1lc3NhZ2UKICAgICAgICAvLyBtdXN0IG5vdCBkZWxheSBvciBkaXNhYmxlIHRoZSBpbmRlcGVuZGVudGx5IGF2YWlsYWJsZSBzaW5nbGUgb3B0aW9uLgogICAgICAgIGlmKG9wdGlvbnMubW9udGhseSYmb3B0aW9ucy5zaWduZWRfaW4mJiFvcHRpb25zLnJlbWFpbmluZyYmIXJldHVybk9yZGVyKXsKICAgICAgICAgIHZvaWQgYXBpKCJsaW5lbi1zdWJzY3JpcHRpb24vc3RhdHVzIikudGhlbigoe3N0YXRlfSk9PnsKICAgICAgICAgICAgY29uc3QgcmVuZXdhbE1lc3NhZ2U9ewogICAgICAgICAgICAgIHJlbmV3YWxfZ3JhY2U6IuaciOS8muiyu+OBruabtOaWsOOBruOBiuaUr+aJleOBhOOCkueiuuiqjeOBp+OBjeOBpuOBhOOBquOBhOOBn+OCgeOAgeaciOmhjeOBruaWsOimj+S6iOe0hOOBr+OBp+OBjeOBvuOBm+OCk+OAguaUr+aJleOBhOOBqOWbnuaVsOOBruWPjeaYoOW+jOOBq+WGjemWi+OBp+OBjeOBvuOBmeOAgiIsCiAgICAgICAgICAgICAgcmVuZXdhbF9vdmVyZHVlOiLmnIjkvJrosrvjga7jgYrmlK/miZXjgYTnjLbkuojjgYzntYLkuobjgZfjgZ/jgZ/jgoHjgIHmnIjpoY3jg5fjg6njg7Pjga/nj77lnKjliKnnlKjjgafjgY3jgb7jgZvjgpPjgIIiLAogICAgICAgICAgICAgIHJlbmV3YWxfc3luY2luZzoi5pyI5Lya6LK744Gu44GK5pSv5omV44GE44Gv56K66KqN44Gn44GN44G+44GX44Gf44CC5Zue5pWw44GM5Y+N5pig44GV44KM44KL44G+44Gn44CB5pyI6aGN44Gu5paw6KaP5LqI57SE44Gv44Gn44GN44G+44Gb44KT44CCIgogICAgICAgICAgICB9W3N0YXRlXTsKICAgICAgICAgICAgaWYocmVuZXdhbE1lc3NhZ2UmJiQoIm5vdGljZSIpLnRleHRDb250ZW50PT09ZGVmYXVsdE5vdGljZSkkKCJub3RpY2UiKS50ZXh0Q29udGVudD1yZW5ld2FsTWVzc2FnZTsKICAgICAgICAgIH0pLmNhdGNoKCgpPT57fSk7IC8vIFVua25vd24gcGF5bWVudCBzdGF0dXMgbXVzdCBub3QgYmUgc2hvd24gYXMgdW5wYWlkLgogICAgICAgIH0KICAgICAgICBpZihvcHRpb25zLnVubGltaXRlZCkgcGF5bWVudENob2ljZSgidW5saW1pdGVkIiwi6YCa44GE5pS+6aGM44KS5L2/44GG77yI5pel5pys5pmC6ZaT44GnMeaXpTHlm57vvIkiLGZhbHNlKTsKICAgICAgICBpZighb3B0aW9ucy5zaWduZWRfaW4pICQoImxvZ2luTGluayIpLmhpZGRlbj1mYWxzZTsKICAgICAgfWVsc2V7CiAgICAgICAgJCgibm90aWNlIikudGV4dENvbnRlbnQ9IuacieaWmeODu+aciOmhjeODrOODg+OCueODs+OBruS6iOe0hOWPl+S7mOOBr+ePvuWcqOa6luWCmeS4reOBp+OBmeOAgiI7CiAgICAgIH0KICAgIH0KCiAgICAkKCJsb2FkaW5nIikuaGlkZGVuPXRydWU7CgogICAgJCgiYm9va2luZ0NhcmQiKS5oaWRkZW49ZmFsc2U7CgogICAgaWYocmV0dXJuT3JkZXIpewogICAgICB0cnl7CiAgICAgICAgbGV0IG9yZGVyOwogICAgICAgIGlmKHJldHVybkNhbmNlbGxlZCYmcmV0dXJuQ2FuY2VsVG9rZW4pewogICAgICAgICAgb3JkZXI9YXdhaXQgYXBpKCJsaW5lbi1zaW5nbGUvY2FuY2VsIix7CiAgICAgICAgICAgIG1ldGhvZDoiUE9TVCIsaGVhZGVyczp7IkNvbnRlbnQtVHlwZSI6ImFwcGxpY2F0aW9uL2pzb24ifSwKICAgICAgICAgICAgYm9keTpKU09OLnN0cmluZ2lmeSh7b3JkZXJfaWQ6cmV0dXJuT3JkZXIsY2FuY2VsX3Rva2VuOnJldHVybkNhbmNlbFRva2VufSkKICAgICAgICAgIH0pOwogICAgICAgICAgaWYoWyJleHBpcmVkIiwiYm9va2VkIiwiYXR0ZW50aW9uIiwicmVmdW5kZWQiLCJwYXltZW50X3BlbmRpbmciXS5pbmNsdWRlcyhvcmRlci5zdGF0dXMpKXsKICAgICAgICAgICAgY29uc3QgY2xlYW49bmV3IFVSTChsb2NhdGlvbi5ocmVmKTsKICAgICAgICAgICAgY2xlYW4uc2VhcmNoUGFyYW1zLmRlbGV0ZSgiY2FuY2VsX3Rva2VuIik7CiAgICAgICAgICAgIGNsZWFuLnNlYXJjaFBhcmFtcy5kZWxldGUoImNoZWNrb3V0Iik7CiAgICAgICAgICAgIGlmKG9yZGVyLnN0YXR1cz09PSJleHBpcmVkIiljbGVhbi5zZWFyY2hQYXJhbXMuZGVsZXRlKCJzaW5nbGVfb3JkZXIiKTsKICAgICAgICAgICAgaGlzdG9yeS5yZXBsYWNlU3RhdGUobnVsbCwiIixjbGVhbik7CiAgICAgICAgICB9CiAgICAgICAgfWVsc2V7CiAgICAgICAgICBvcmRlcj1hd2FpdCBhcGkoImxpbmVuLXNpbmdsZS9zdGF0dXM/b3JkZXI9IitlbmNvZGVVUklDb21wb25lbnQocmV0dXJuT3JkZXIpKTsKICAgICAgICB9CiAgICAgICAgaWYoKG9yZGVyLnN0YXR1c3x8b3JkZXIuc3RhdGUpPT09ImV4cGlyZWQiJiZyZXR1cm5DYW5jZWxsZWQpewogICAgICAgICAgJCgibm90aWNlIikudGV4dENvbnRlbnQ9cmV0dXJuQ2FuY2VsVG9rZW4KICAgICAgICAgICAgPyLmsbrmuIjjgpLntYLkuobjgZfjgIHku67mirzjgZXjgYjjgpLop6PpmaTjgZfjgb7jgZfjgZ/jgIIiOiLku67mirzjgZXjgYjjga7mnJ/pmZDjgYzliIfjgozjgb7jgZfjgZ/jgIIiOwogICAgICAgIH1lbHNlIGlmKChvcmRlci5zdGF0dXN8fG9yZGVyLnN0YXRlKT09PSJib29rZWQiJiZvcmRlci5ib29raW5nX2lkKXsKICAgICAgICAgICQoImJvb2tpbmdDYXJkIikuaGlkZGVuPXRydWU7CiAgICAgICAgICAkKCJzdWNjZXNzQ2FyZCIpLmhpZGRlbj1mYWxzZTsKICAgICAgICAgICQoInN1Y2Nlc3NJbmZvIikudGV4dENvbnRlbnQ9IuS6iOe0hOeVquWPt++8miIrb3JkZXIuYm9va2luZ19pZDsKICAgICAgICB9ZWxzZSBpZigob3JkZXIuc3RhdHVzfHxvcmRlci5zdGF0ZSk9PT0iYXR0ZW50aW9uIil7CiAgICAgICAgICAkKCJlcnJvciIpLnRleHRDb250ZW50PSLkuojntITjgpLnorroqo3jgafjgY3jgb7jgZvjgpPjgafjgZfjgZ/jgILlho3luqbmlK/miZXjgo/jgZrjgIHpgYvllrbjgbjjgYrllY/jgYTlkIjjgo/jgZvjgY/jgaDjgZXjgYTjgIIiOwogICAgICAgIH1lbHNlewogICAgICAgICAgJCgibm90aWNlIikudGV4dENvbnRlbnQ9IuS6iOe0hOOBrueiuuWumuOCkueiuuiqjeOBl+OBpuOBhOOBvuOBmeOAguaZgumWk+OCkuOBiuOBhOOBpuS6iOe0hOS4gOimp+OCkuOBlOeiuuiqjeOBj+OBoOOBleOBhOOAgiI7CiAgICAgICAgfQogICAgICB9Y2F0Y2goZXJyb3IpewogICAgICAgICQoImVycm9yIikudGV4dENvbnRlbnQ9cmV0dXJuQ2FuY2VsbGVkCiAgICAgICAgICA/Iuaxuua4iOOBrue1guS6huOCkueiuuiqjeOBp+OBjeOBvuOBm+OCk+OBp+OBl+OBn+OAguWGjeaxuua4iOOBm+OBmuOAgeWGjeiqreOBv+i+vOOBv+OBl+OBpuOBlOeiuuiqjeOBj+OBoOOBleOBhOOAgiIKICAgICAgICAgIDoi5rG65riI57WQ5p6c44Gv5pyq56K66KqN44Gn44GZ44CC5YaN5rG65riI44Gb44Ga44CB5LqI57SE5LiA6Kan44KS44GU56K66KqN44GP44Gg44GV44GE44CCIjsKICAgICAgICBpZihlcnJvci5zdGF0dXM9PT00MDEpICQoImxvZ2luTGluayIpLmhpZGRlbj1mYWxzZTsKICAgICAgfQogICAgfQogICAgaWYoISQoImJvb2tpbmdDYXJkIikuaGlkZGVuKWF3YWl0IHJlZnJlc2hTbG90cygpOwoKICB9Y2F0Y2goZXJyb3IpewoKICAgIGlmKCQoImJvb2tpbmdDYXJkIikuaGlkZGVuKXsKCiAgICAgICQoImxvYWRpbmciKS50ZXh0Q29udGVudD0KICAgICAgICBlcnJvci5tZXNzYWdlOwoKICAgIH1lbHNlewoKICAgICAgJCgiZXJyb3IiKS50ZXh0Q29udGVudD0KICAgICAgICBlcnJvci5tZXNzYWdlOwoKICAgIH0KCiAgfQoKfQoKJCgicmVmcmVzaEJ1dHRvbiIpLm9uY2xpY2s9YXN5bmMoKT0+ewoKICAkKCJlcnJvciIpLnRleHRDb250ZW50PSIiOwoKICB0cnl7CgogICAgYXdhaXQgcmVmcmVzaFNsb3RzKCk7CgogIH1jYXRjaChlcnJvcil7CgogICAgJCgiZXJyb3IiKS50ZXh0Q29udGVudD1lcnJvci5tZXNzYWdlOwoKICB9Cgp9OwoKJCgiYm9va0J1dHRvbiIpLm9uY2xpY2s9YXN5bmMoKT0+ewoKICBpZigKICAgICFzZWxlY3RlZHx8CiAgICAhZWxpZ2libGV8fAogICAgYnVzeXx8CiAgICByZWZyZXNoaW5nCiAgKXJldHVybjsKCiAgY29uc3QgY2hvc2VuPXNlbGVjdGVkOwogIGNvbnN0IGNob3Nlbk1ldGhvZD1tZXRob2Q7CiAgaWYoWyJzaW5nbGUiLCJ0cmlhbCJdLmluY2x1ZGVzKGNob3Nlbk1ldGhvZCkmJiEkKCJwdXJjaGFzZUFzc2VudCIpLmNoZWNrZWQpeyQoImVycm9yIikudGV4dENvbnRlbnQ9IuWIqeeUqOimj+e0hOODu+ODl+ODqeOCpOODkOOCt+ODvOODneODquOCt+ODvOOBuOOBruWQjOaEj+OBjOW/heimgeOBp+OBmeOAgiI7cmV0dXJuO30KICBjb25zdCBwdXJjaGFzZV9jb25zZW50PXthY2NlcHRlZDp0cnVlLC4uLnsidGVybXMiOnsidmVyc2lvbiI6IjIwMjYtMTItMjUtMDEiLCJzaGEyNTYiOiJlMjg4NDQ2NDg0MTIxYzQ3NGNlZDZlY2YxZjg5OGJkZDE0MGZmM2ZhMGU2MjUwOGZhN2NhZTEwMjIxYTVhMjBmIn0sInByaXZhY3kiOnsidmVyc2lvbiI6IjIwMjYtMTItMjUtMDEiLCJzaGEyNTYiOiIzNGIyY2JmOTViYTkyNjRjNzU3NDYwYjVhYTlkOWUxMDg1NWVjZDJmNjc5MTI2MmRiMjYyMWExNzMyZTZhZjg0In19fTsKCiAgY29uc3QgY29uZmlybWVkPXdpbmRvdy5jb25maXJtKAogICAgbGVzc29uLnRpdGxlKyJcbiIrCiAgICBmb3JtYXREYXRlKGNob3Nlbi5zdGFydF9hdCkrIlxuIisKICAgIChjaG9zZW5NZXRob2Q9PT0idW5saW1pdGVkIj8i6YCa44GE5pS+6aGM77yI44GT44Gu5pel44Gu5Yip55SoMeWbnuWIhu+8iSI6Y2hvc2VuTWV0aG9kPT09Im1vbnRobHkiPyLmnIjpoY3jga7mrovjgorlm57mlbDjgYvjgokx5ZueIjpjaG9zZW5NZXRob2Q9PT0ic2luZ2xlIj8i5rG65riI77yaIitsZXNzb25QcmljZVRleHQoKToi44GK5pSv5omV44GE77yawqUwIikrIlxuXG4iKwogICAgIuOBk+OBruWGheWuueOBp+S6iOe0hOOBl+OBvuOBmeOBi++8nyIKICApOwoKICBpZighY29uZmlybWVkKXJldHVybjsKCiAgYnVzeT10cnVlOwoKICAkKCJlcnJvciIpLnRleHRDb250ZW50PSIiOwoKICAkKCJib29rQnV0dG9uIikudGV4dENvbnRlbnQ9CiAgICAi5LqI57SE5Yem55CG5Lit4oCmIjsKCiAgcmVuZGVyU2xvdHMoKTsKCiAgdHJ5ewoKICAgIGxldCBkYXRhOwogICAgaWYoY2hvc2VuTWV0aG9kPT09InNpbmdsZSIpewogICAgICBjb25zdCBjaGVja291dD1hd2FpdCBwb3N0SnNvbigibGluZW4tc2luZ2xlL2NoZWNrb3V0Iix7c2NoZWR1bGVfaWQ6Y2hvc2VuLmlkLGV4cGVjdGVkX2Ftb3VudDpOdW1iZXIobGVzc29uLnByaWNlKSxwdXJjaGFzZV9jb25zZW50fSk7CiAgICAgIGZvbGxvd1N0cmlwZShjaGVja291dC5jaGVja291dF91cmx8fGNoZWNrb3V0LnVybCk7CiAgICAgIHJldHVybjsKICAgIH0KICAgIGlmKGNob3Nlbk1ldGhvZD09PSJtb250aGx5Inx8Y2hvc2VuTWV0aG9kPT09InVubGltaXRlZCIpewogICAgICBjb25zdCBrZXk9ImxpbmVuOiIrY2hvc2VuTWV0aG9kKyI6IitjaG9zZW4uaWQ7CiAgICAgIGxldCByZXF1ZXN0SWQ9c2Vzc2lvblN0b3JhZ2UuZ2V0SXRlbShrZXkpOwogICAgICBpZighcmVxdWVzdElkKXsKICAgICAgICByZXF1ZXN0SWQ9Y3J5cHRvLnJhbmRvbVVVSUQoKTsKICAgICAgICBzZXNzaW9uU3RvcmFnZS5zZXRJdGVtKGtleSxyZXF1ZXN0SWQpOwogICAgICB9CiAgICAgIGRhdGE9YXdhaXQgcG9zdEpzb24oY2hvc2VuTWV0aG9kPT09InVubGltaXRlZCI/ImxpbmVuLXVubGltaXRlZC9ib29rIjoibGluZW4tbW9udGhseS9ib29rIix7c2NoZWR1bGVfaWQ6Y2hvc2VuLmlkLHJlcXVlc3RfaWQ6cmVxdWVzdElkfSk7CiAgICAgIHNlc3Npb25TdG9yYWdlLnJlbW92ZUl0ZW0oa2V5KTsKICAgIH1lbHNlewogICAgICBkYXRhPWF3YWl0IHBvc3RKc29uKCJib29raW5ncyIse3NjaGVkdWxlX2lkOmNob3Nlbi5pZCxwdXJjaGFzZV9jb25zZW50fSk7CiAgICB9CgogICAgJCgiYm9va2luZ0NhcmQiKS5oaWRkZW49dHJ1ZTsKCiAgICAkKCJzdWNjZXNzQ2FyZCIpLmhpZGRlbj1mYWxzZTsKCiAgICAkKCJzdWNjZXNzSW5mbyIpLnRleHRDb250ZW50PQogICAgICAi5LqI57SE55Wq5Y+377yaIitkYXRhLmJvb2tpbmdfaWQrCiAgICAgICIg772cICIrbGVzc29uLnRpdGxlKwogICAgICAiIO+9nCAiK2Zvcm1hdERhdGUoY2hvc2VuLnN0YXJ0X2F0KTsKCiAgICB3aW5kb3cuc2Nyb2xsVG8oewogICAgICB0b3A6MCwKICAgICAgYmVoYXZpb3I6InNtb290aCIKICAgIH0pOwoKICB9Y2F0Y2goZXJyb3IpewoKICAgICQoImVycm9yIikudGV4dENvbnRlbnQ9CiAgICAgIGVycm9yLm1lc3NhZ2U7CgogICAgaWYoZXJyb3Iuc3RhdHVzPT09NDAxKXsKCiAgICAgICQoImxvZ2luTGluayIpLmhpZGRlbj1mYWxzZTsKCiAgICB9CgogICAgaWYoZXJyb3Iuc3RhdHVzPT09NDA5KXsKCiAgICAgIHRyeXsKICAgICAgICBhd2FpdCByZWZyZXNoU2xvdHMoKTsKICAgICAgfWNhdGNoe30KCiAgICB9CgogIH1maW5hbGx5ewoKICAgIGJ1c3k9ZmFsc2U7CgogICAgJCgiYm9va0J1dHRvbiIpLnRleHRDb250ZW50PWxhYmVsc1ttZXRob2RdfHwi5LqI57SE5Y+X5LuY5rqW5YKZ5LitIjsKCiAgICByZW5kZXJTbG90cygpOwoKICB9Cgp9OwoKaW5pdGlhbGl6ZSgpOwoKPC9zY3JpcHQ+Cgo8L2JvZHk+CjwvaHRtbD4K"],"/food.jpg":["image/jpeg","/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCACQAN0DASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD7g8UeO57mc6P4cfG5tkl0Op9k/wAaw7mO20S3LSnfcSDLO5ySaztMdLW9inIyEbJqz4uK300c0HK7ecV4zm+Vy6nucvvKPQ5fVNXlmYhCQPWsJ5nlclmJ+taN4IoSfNIHtWTJdIXIhiJ98V5VbFQg7Sep30qDa0RMelAPrUQW9l+6hAJpPsN6xy02Kw+st6xizf2KW7Jyy560x29Krtpl6M7bg5qKeLVIVyCGAqXiZL4osFRT2Zc84p1Gafb37JMpjY/7prD/ALZlhYx3EJXnr2rR0mNtVvI4bOMySOeAorWjioVXaL1FUoSgrvY7O6srbU9IW9SMCROtc3JpAdvuiu8m0+PRdFFjI4eeQc49T1rJjtRwAtenOO1zz4PQ5r+xF/uj8qP7FQc7K6v7KvoKjNuAeFqOQfMc0NFQc7BUqaVGp+4K6D7OOOKoahItpGZDwB1qWlFXY+a5nTaZHt4XmqkdpGhLyEALV7S9c0/UJmhWVdy8EZqhr0nlCVYvu4zmuOpiqcIqonoaKLehDHqllNcG2jZSQPrSLcNb3O1ZGRTyCrEfyrx6XxJLpOvyBGbZuPf867nStRu9Yt/tMQLIR1rycNmlSqnCS96/4F2ilc72DxlrGnyLFZ69epngATEgfnW9afEzxnaJn+1VnHpNErV5UtzbxzLHJJiT+6eprptKDXMfmNnbjjNb5fmlWtUdOZMqcbXPQLb436/CQt5o1hcAdSpaM/pxW/pvxv0OVlXVNHvbPPV0YSqPw4NeVS2iZ+Uc+lRzWjhc4zXvxrT7mLpx7H0hoXinw74hUHR9Xt7hjz5e7bIP+Ann8q1wpzjGPX2r5TW2ljZZYnKOvIZThh+IrvfB/wAV9f0V0tNbZtUsxxlj++jHs38X0NbwxKekjGVFrVHuoTAAOST2p+NoAwDVDRtd0rXtPTUtKu1mhfj0ZD/dYdj7U+a6O/5Sce1dV1ujCzZ4mkRDDjiqd9qklhceWw3RsPxFaRGMEVheIgX8tgO+K8jGSnCi5U90d+HUZVEpGbdWFpqN01wLphu/hzxTX0t4BiKJXHqKp3QKYKHBqGS+vYVO1nr4v+2acZv2lPXuj3VhpWXKy0zTQg/uH49qrteSj+Bs9uKptruoRkgSfmKhbxFqOfvr+Kitf7ZpS2k18l/mNYOXZGvDPcSHiFyf92rUVtczcPBgHuTXPHxFqpGBMB9FqrPqeqz8NdSY7gNirjndKO/M/uQngpvayOwbw3ouPN1bUY4kPLKGGTVu08V+GfDcLW/hnThJLjBlYcH6nqa85lMj53sSfc1Z0xXfCY74rXD5wqlTlowUX33ZnUwVo+/Jtduh6Jp15d6uTfX026Rz34AHoK1Fj244qnodlFHYxqxGcVpPZMqlonP0r6ympKKvqeJNxcrIiIwDgU3AC7mxTreQSblb7w4IqC6lh3eU8oUetW3pci2tjD8R+JbbQ1EkjYWuebxhpWt2rxrcqGII61o+MY9CnsmiuriM/U968V1rQkhlaTS747euzPWvGxmJrUZu1nH8TWETYhmk0zxC5gnLI/OQeK6WfWLuGMtNh4265PIryyLW7qybZcgu4+63rU0ut61cRBgjGLP3c84r5KanUk/ZN23t2OmNRR3KPiuRJ9eea3j+Vuw9a6XwZr1zZH7J8wV+2OhrKsLuxS9W/uoixC/dI6H1r0PRLzwvrtmWjt0juYhzgYI9wfSohUnFpRdpISipXYtj4a1PVNUF8sRaIjO7tXfrbw2FikWRkDk+9cdoXjF7BpbFFVyGIAPrWbrviLVo7whJF8uT5iM9K9DAZjhsJBzs3N7hKk299Dv7a4slBkmmAI9aYniXSRO1ruUlhjk81wJ1S4urdYLYlpW4J9K1PDvhSdrj7Vco2485bqa6sLmWNxs1GjHljfcUlBbnVytHJ80fCnpWTLfG1uirHIrZnh8iLaOwxXM6gu+fcDzmvfrzdOKfUxeux0nh7x7eeENRGoWcm+KTC3FuThZU/oR2Ne86H4g0/wASaXBrOmXIlt5xwe6sOqsOxB618a+ItRmt2VVOCTitfwV8TPFXg21uIdFvVSO6ZXkR13LuAIyM9M55+grDD5t7OfLUXukyp39T6B/sUxIGuHP06VU1KwtpbV0VAWxxxXTy2kkwJPNVv7Ld8/L7V7k6d00kc8Klnc8pvrRlJyOhzVOSFWXawrtNZ0h4rl1Ax1/KuZms3jdlCkge1fl+b4X6vWeh9RhqvtIJmBPbAsVZQRVRrDnk/lW7NbtnBQk1EbcYOV6CvJTsdnMZSWaAY4z702a2VecD8K0TCVwVXjrUUkbOCNtVdjUjMeLcdpXd6Vt6FpfmzoiJ0PIFQxWLbg23nsOprv8AwToij/SJ4+B0zX0fD+EeIrqT2RwZjXVKm7bjRA8IC4IxUyXTwg5bjFdLc2FvICABWDq+kyJCzQntX38ocuqPmVPm3Mq3maa+fy+hHNcz45sdceLfpzlO5I612Hh+zWIsX5c9c1rX8FuYSZEGB61zVKHtqbi3Y257PQ+QvFVzrqXLQX9xN9MkVzSajerciH7TIdxwBu/SvYfjJPoZmENtGpuB029vrXkNpYlL5b6YZRGyB6mvjsTQdOu6adzVvZo07jR7+EfbLgcEdT2qPR9ZmtXdroReQvUE8iqPizxtO9v9hsiBt+8/+Fed32v3hiMTTMefX+dZ08PLnvTdkKU0tz2iLVdG8XXa6Do7RreMQzPj7qjr9a3bPw3rfhm6dfLSRHXiQHg+9ePeBtP1LSriLxHDKYpxyAe6+hr0jUviPrVzAIysRIH3vf1rPGUff5b6nTRjzR5mjd0XVtDg1GaDWLhIZweSx6V1MHhvTNeha5tNaSTJ4C4JH1r5/YXeoaq1xcSlpJiST71u6X4l1TQJhbxzlY2/MVisMqcNuZlvR6nuXhzw1qWkzNMYIriJG+8O/vXa2M0dzyq7CO1eMaD8XL2xKWQnWWNiM7x0/GvQNL1u91WRJrSNMPySD0r0Mvx31ZKFK/mmvyZjOmp6m1rkotomCLuf0FcR5l5JI8kkeB2zXexPA7eVeR/vDxz3qDUNKjHKQcHvX0EY/W/fb+Rivd0Z5Nqul3OoXIbaQoNaNl4V3wAlT+Jrr5tOVRlY+fpSwrJEm3yj+VJYSmnqi20fRDMijGRTI7iBc5YVzE+sm4g86zmWQEZ4NZn9qXLBg5Za92VaMdWeeqTZua29jO5Icbx+tYF5pgkwypmqbStNcBfM5Jxkmu4sbWzjgjS8lVhjkntXz2PwFPN7yg7NHq0KzwiSkcBcaRIhzsbmqMmnA5GOfcV7FPoGnTQhoWyCOCDkVgX3hyHLEYOOlfN4vh7EUNY6o7qOPp1OtjzKXTJAMhRke9Vv7ObPzRk8+ld5PoixgkPj64rLktYhIFDgc9eleXHA1XNQa1Z2KtG17lLSNDluplVIz7nHQV6JY2EVnarEo6CneGYrFLYKiZY9TjrWhfJbqMmeGIdy7ha/TMswUcFQUVufMYvEOvUfYyboIgOOtULoSSr5YU4PU0uo+IPDthIftWvWCn0MwP8AKsa78deGCjLH4ltIzg4KoXNdkqkFuzCNOT1SL8dvDbzKgI3HtUGvqF02Zt2PlPNc3YeLvB1revc3fi57h3P/AD7sAPpUuu+L/Bmp2b28HirySwxk2zH+VY+1i4vVfejZU5J7P7j5z8TJE/iK6WeYum7OSe3pXJ+I9agUCysxkj+7Xp+o/DnQtTu557b4jWAklYn99byKKxJPgRq805l0zxV4evc9F+1eWx/76r5SWGxHPJxjv6G8keI3kNzPIyIh3se9SaD4On1LU4Uuj8m4EivUtQ+CnxK0i4kuR4Xa+j28PZzJOP0Oa5SSTxBoGrR/2pot5YhTg+fAyfqRirp0qkPji18jLRs6HXtP/s+3hs7UAFgP07VkLBJkBlOT61tLc/2rJG7tuGOuaW4tAuCDXlY5t12kevRV4JnPLA1veCQ9M8HPStMaal6/m53MB37Ut7ahoiUGD1471NojbXAk+6eKwm5RSuJx5nZmaLFopxtBHPFfS3wj8Pb9BjuXJYlepry2w8Kw67d20FuRlyCxHpX0r4R0CPQdHhs07KM17WQ4Z1qjqzWiODEr2Ssjn9S0KZX8yNTuU5FJFdo6CG5Taw4Oa9Fhs7WWA+aozjrXAeNdPaB/MtEOc44FfR1KCw96kDCnL2jsxy2umuMs61FNHpStgOn51i2vhTxVdxifYY4j3Zv6U+bwxcQttuL07vasHiZpX5DojQUn8RzFhrOtQN5ttcFAD07Gu60LxWl9CLXV7dUc8CQHg15rqd9eafuijtWQDuRVnwpeX18X89GaMHgkd6FUcXZFcqmrs769ntDctHBdgOD61MdQ1ERrG15vQdBurxvx8+pWfigSaffSQCSBGIB43VW03VvH+oXtvpek7r+5mbbHGiksff2HvXzmJjUlVlCnda9D1IU4uClI9/tfEmoW8AjQkBfR6t2Nx4n1o4sYJnXvIx2oPqaq+F/DMPhWwjv/AB7qSXl8y7lsbf8A1an0J6t/Ksjxn8RNXv4msbBhY2gyFjh+Xj3NdtDLa8YqWJqtLst/+AcM68HLloxT8+h0d7PoGihj4m8Uh5R1trT5j9C1cfrHxZ0XTmMfhrw3EWHSe7PmN+vFeeyySSSM0jliTySepqnPGOS3QDvXXH2VBfuopee7+9lKjKo/3jv+CN7Wfix401AFTqjwp02wgIB+VYR1vVLxS91fTSE/3nJrKuZVhXJOff1qpHqQ5HAH1qXXnLdnRGhCK0RoXUjyOCWP4nrSxzDafnrEvdVWNOZBVWPWlkXaJMY96lXepTsjcMp3ksTT5LpAmN9c0dXRZOZM8+tMuNbU5QMOO2a0ijOUkbkRJnyGyD71fDhc7j2rlbLVkZvvfrVyXVFVeZKpKxDaZsJqF9by77W8mhI6GOQr/KuitPG/iaKAQ3V+L6DoYr2NZ0I9CGFcFbakjOAGzn3rXhvFZQrHiri5LZkSUZbo7qyuPhxraFfEHgSG0lb/AJetJlMDg+uw5U1nax8ILPWUaX4f+MbW8kPK2Gpr9mn+gb7pNYkdwETCt1q1bTs2GD4YHg0VKVKqv3kU332ZnGLjrB2/I828R6P4v8K350nxHoV1p8/ZZ0IDj1VujD6GoLY3LJgxlSe9fQWheMrqWz/sTxJZW+u6S3ytaXy79o9Ub7yH3Bqprnwc0nWreTWvhncvMEBafR7lgbiEdzE3/LRR6da4amWRkrw1/MqNVxdp6HnPw7n1ew1hXMhdWIwPSvpvRtZlktY2lByQK8v+HvgaVZFluISHzggjke1eyWOgiKILt4Fetl1CVGmcmLnFysJe6sbCz+1y/LHjrXNy+LLa8USAKwHNbvi5vO0n+zGhAAH3q8qngexb7PCCc81z5hjJ0Z8qen6nVgsJCpDmluepx+MbabTPLhVVfGOa4bU9RknuSxnY498YqrYR3l5b7YIm3rwayrwypOySKwZTgj0rx8Xj6s0nNaHfQw1OnJqJ0N5osV9MXuVDBj0rRs9DiEYhtoQigdhituHTEOGbp6k1oSCO0snMK5bGM19WqS3kfPuq9keI+J9Gm1rxrHpWnQGe4k2QRoO7d/oB617npPhDRvhX4eVLWKO41m7jzPcEc/QeiD071Q+GvhKC01m98T3abpNpVWb+EdWx9a1fEF0+oTyTyNnd09h2FZ4fDRpc1aS96W3kjXEYh1HGjF+6t/NnD6lNczO9zcyM7Ockk1xGrz5dlJ7mu41cbY3xyBzXlfizV4NMjmu7h9sUQLMx9K48VO2514WnzbCS3EaDlqy7nUI5JCgbIHQVP4f/ALH8YWay2viiys5G+8l2jjA55Uj73TOKxvE3g3XvC3irSbmbxFYHTXlW5ivoCWikCnO1h1B46H1ryJ4iL1TPVVGUZKDWpl61rG64j0+1BkmmYRqq9dxOAKxdbbV/Dmpy6Tq9u9tcxdUfvnoQehFfQt1Bo+prN4ksvCkV/fqwF3LZKHATkksoHynHPar2peKPCdnaWlrr3h3S57W/i32aXdsjyqnOSzE7ht7j06VisTCKcpPT0Z2fVm4pJe9e1rr/ADPj6bUtY1uS4kttWitRbvtjhdCfO9eR0rpPAfgbx747W9/sm3EQs0OZZFYxtJ2jDDoTX0Nrv7PvgfWo11LwhaDTL5gJnt4ZGktLmM5JZGPMZPoTitHTtItNFtNYt9b0DV4LXTLU/ZZY7wQx27qOh2/LIzZyGJ9q7fbxnBezPMdGam+dfL+mfPHh34afEA6+2neJtGvI0jyxEOD5o9FbsP8Aa7V7ZpHgbRtTs5vDGq+FdJVduHeym3Xtj6SsQTuUHGc14n8Qvjxrt+8ekW1yI47ZipuUO2eX0UsDnA9K5/wn8T9Rsb8N9tli8xWidkk2syN1UnPIPvSi5OPM7n1mDyGnUoe+0pP1f49DQ8YeB/Fvgzxjc6Dq915FtBJ8k8a7hMh5Vh9R2rD1nWJdLu2giuTd2xG5JAMN7gr7V9ReFvEvgrWkh1PXdXsriePThb3Gm3kW9pnT/VtC3IHHXPPFR+KfhynjLwxPHY6v4cjhuwlxAtppixmCX+BPNX5huHXPFdWGcamvNr2Pj8xwlbB1XTlBpJ2vql8j48X4oypeiDTbNpyh+cudoH/167bwv8RLDXZDasxguYxlo3PUeo9a4P4hfCfxP4S+Ir+HPFcaWkkm2Z5LZg0bQHnzEI4IxXfeAfhp4P01jr2o+K5NDWfdHbG8RbpnToWYDGwHqPavQ9gpxvT3PJ+sOD9/Y6ddbjODHOrKDjg5ra0zVVkGC2a85v8ARPC2iS3suj/ERNSgB3sLWykbB+h/nXHW3xOu9H8RQ6cH+1Wsn+sfaVZB2OKmVCUdWVHFKTsj6b027jIyHHPrW1Z6zdaXdxXdncPFJEwZXU4Oa8u8P+J7fUoVnt51de+DXV2moicBSc+lZ7bG6lzbn014J1DTvG9k2owQxxavAubmNBgTj++B/e/nXQrFtBwK8E+HPiG50DXrW8hkIXeAwz1B6ivoTxTd22mWserKAsN1Hv8AYNjJr0qNXmpOT6bnnVqbhU5Y7PY5nUII9Xiltw4WaJiMe1YUHhqzTPnRgyKc/NWFB4hutQ1Ka502U7w+VAPX2rtNB12O8YW+rWgilPHzjg140K1HFT99a9+jPXlSq4en7u34nD+INWg0GZIkgwZDwB0rAlntL9zczEB25PvXXfFHw4Jbdby1jI8pt2AcjHtXD2OlXMsW4Pj6968TMqtaliHSkrx6HoYVU50lNPXqd9pl6tztDytK3oDxXXLYC6t4oguFHLVxnhVbSytvOuXVEjXJZjXVWHimyktzLB8y5IGO9fY05xS997nzdSDb9xGvo7Iuk30MYwybgcfWsC/y2VH41V8M+KYR4rvtEuiEW5O+PJ6hh0rQ1srpENxcXCkiFSQPX0pzqJ0+fogjTcZ8vVnJ3D6Y9+um6heLD5qsScjIFcLrPgbSNUub/TdQT+1tLkKl5ob1baWFASWwpzuPFafiHwXPr011qeh3V7BqcoyLa5lUW7tz0ft9BXm3iiXxD8KZEuPErWl3dzo3kRxyhwGGfvHPUZ+hzXyGJxNerJtR92+6PpqFClTilGXvW28zoPDnw7+GWta3ctpFzrAWyYv9hkuk3SRjdl42GPTleprp2+KPgmw1ebQ7AaYbZrc2b2t9Z7ouMgEo3zrISMZ6E96+YYfEniqTWbhLazkW7u2aXyZSYSM5+ZSSCBjofer+u6l4007w3ceKdXsdJ8Q2MIa2aaWUS3GnSnO0+chDqR2DZFFGhN25fdfe39WPeoYOliKDr4id1sk3Z/Lv+B7V4zvfHTW0el/DL7BcW1kpl+y6HOttdhvmObhWILhR1XPSp/Dvj2416201vHep6HbS24k+36bPsvZoblc4lVl/1Sv/AHSSBXx14bvviz4jvnl8MnUJGbcsl60nloVOchpGODmvrL9nb4Vjwtot1Pdan4Vh1bWkY3McjmRLuPn5HUg7cH+IEete3LCr2Ps4vV2/q10fJ4eoqld1KitFX9fyf5Ho1n8V7jT9PvLJNFs59EkDpO+jXS3E0UTZ3FkJyR3I49BXnd9ceHfDnie+EXjSS40C8iSa30i1lcQyq6k5cucqQSfk6+9cz8XPh3c+CbuTxBptrfaEVO5biym+1WO7nASVTvjz2VsivnzxB4o1fUp5b24uGMrtlmzjcR3471x0ab/h1Ve39eWh72YUsNQw/wBYwNT491+r1auu6PR/EkUupa1FDqng7THtDPNHa3OnADzY3H7tJVzwy9d9ei/DHRfhVo1tHYX/AIT0vVLtflnubxizs3fZzhcdAK+SbXxprGnam7fb5mYoyDLk4B/GvUvh74c8eeM1W88P2VzPH084uI493puYgZr0J1VStaJ81TWIq3jGo/k3/me7a18PfDHhbxXHrkEd3qWh6jbNPo9mjnLXHQxSMOfkPp1FdFpPiU2N5fa8bi1sjfGG3mtokMjl415EMSk7l6HJ965Sbxn4g+F3g1fDXxC8J38l4t59s0zcTHhNmHcSrn5c9h1rltV/aJ1/wy8C3mgQaK12q3ERjsvLFxA3Riz/ALwg+oINcccD+954PlW9rdfX8j2qnEVSphvYYmPPJLl5m+ia6bdFd73PZ/GWgGSyi8b6l8Jb/VreJPNlvY3Tz0j658oMSU74I6cV81eL/FngPVZLrT/FUsl/AgMum6lZSi2ligPP2dkXIIzxyMj6V3WifELwXr8dzrKTXOmMFaeWXT7+RZYpgPlCozYIJ5I5Brg5fgtrnxnuNT8T+G5LDTS8XnvBMWRLqXHztGQNoZsZI6Amvcg4xioxPj6jlObnI87lHwx1TS7ubwLJq+k69YETxx318syXkAwHjUgLtYdQOhq74f8ADNxot5/b+p+C7jXYbqLKrKkgiTOPmDKDuP8AKrPg3wjpnw5lOpeKNEg1HXJHPkW13kwWiKcbnTP7xz25wO+a9w+Hvxu8X3PimysZtUha1uP3D29y6wWu0jHYYTA6Ed646+MhGagj6PLuG8Ri8O8U7JbrXc8g0eCXQb641aDSb7T7O54MBV2jjPbBYDPtXafD7xpD4laeIRtBPbPtaNzyR2avd3n1uCS88OW+v6DqmmzbpminvYZ0mj4JCk4IZQcZzxXhOv6JpHhrxDPrOnwywTwShGhtz58MiHHIkH8PpmuKdZ09WjseSe45U53sr/I9h8OsfMjYn5iRX0F8R5ZD8JI5M4miWMp+WCPyNeCfDi0fxHfaZBZAv9rZW47L1JP0FexfGvW4LDRrDw5E4zIQ7D0RRxn8a9CM1HDVJPZq33nz0oOWJpx6p3+48V8Dazcwam8M7lHVsrn9K+iNEvNF8Q2AtdRQW92owrHjd7g18u3Wp21nqiSI4BJwea6q0+Jd5o6LDdKJoRjGeoHtXzeDxP1RuFTVHv4zDPEpShozt/iWnjHRLVo7LNxbZ4IGeKXwn4t8PnRoY9StxBcIMOGjzk+tVNJ+LmkajCLeW5OD/wAs5huH51bOqeELv95JbW4P+z0NdC5Z1fa0pp+T1OeUZKn7OrB+qPIb7x1feJbuHw9o7MIi/wC8demBXrvhmxkttOSBJSWA5ya4T4d/D/8AslRdzxDzHAJ46D0r1q2s4IlUEAL1J9a9ehSnJ889zzq04wXJA4HxtDc6frlpqdq5SQRcOPUGu0tdXsviR4eGk3k4h1K3w/ll9q3IHVG9jWb8QbMS6fbXcaDEUjIcdgRx/KvMZ7i7sJ1urSZo5IzkMpwaKiUeaEtYvcUP3ijJaNbHfT3jW15caFbeG2NwiEQ2zqQIOuSDnkehrkvGMN8Fsbi68ISa/e2LM20SYFt1wAoPzn/AV0Om/Ey21S1GneIXaC4MZijvYuJEB9+49qx4fhZq8moHV5/E3n6SFZxPalmkkznhhn5Tz17V4/1SpRqKUPfXyVvU9CVdVYcr91/PU4fxf4l8K+K5lXx94H1mC7kiMEdxImJAmCNqsOCR2BHUda8/8K+Cb/wZ4tvtPvNTe90DUoZLZbWSLbJcIfmQSocAMhwc96+h9a8S+FNC0hLF9QWa3jkWXbclZnjdSSCvfKnHA4rwf41/EuPxprtvceGre8F2sQtZbl2AN0V4VlQY2nHBr0J1Y8t4u8v66jy3L6+KxCo1bxg7/wDA0OW8Z6F8TPDZfVJZbPVdGgOJIrRhtijyesYwVIH8WDg9ak0X4sSaWVlm1K8u3eMKjySZdEA+UBwcgAcEd6zNU0v4haLpUuqapFeLEAQ7M+7g/wB7B4HqDXmkt1tDRqpG4lsD+lZv94rNWPZxmXQwFnCfMmfW3wx+Ieu+Obi48H6Rp0F1aalDJBffahmCONwcyvzjcOo7+ldtH8B/2b9G0BdG1xH1TU4xtuLv7Q6SuefmUDKqv515B8H9Y1bwf4VtrW08OXskl03nTyIhHnMc4GevFdvply+t666anot8LqYkx2it5e5znl26gfpXDHHOj7tr621uRDKIV6bqznZb2TV36ng3xt+Cvg34deILbWfD+qtquhagzJFBNJ+9t5ByUZh94Y6GsgeOLnzI4recJbwoEghThEUdgBx9TXvnxg+AOs/EHTLL+wPFVhHf2O43Vi4YRxse6EZyoHU18mah4O8X+HvFs/hHUrVvtts2GEXzK69QynuCOldCvi9ZO1uhvlONo5XUcKUea/XqfRHg/wCNmq32ht4S1vUp2to282xuRh5LGUf3d33oz3X8RWr420NPif4MuV8RF57m2O631ZQXkgmPRHAwAh4yRwc+teO/DvUYvDGufbb7TYbqa3JVYLpflVv9pT3FfVHgL4mab4qs57HVjBavcqbSZkjAjKHlTt6ZB4ziq9vKitWdOcZVSrL6zTp2vvb/ACPJfgn+zJe6e82o/FjRtXgjk2myggDCKRD/ABM6ZIz1H619KrpXgfRfD8Phm58GNGukbRZSPqbJIAwzuEin5TjPUDNPjv8AU/CNzC2l6rqsum7Qu8zYGf7qk5Uj/aqW71Pw9dwk6FqyaXqr5DXGBuYN95ZOocnsQMCuKeYVOZpys+zt+HRnzawEUk1G67q+nr1X4nlHxY8MS6ppd2mleFItR0u+s/OtLx5vOvLOROdzSDkjjGDXy+kt1afOodGQ4JwcA+mfWvu7TtDhtbtJYobn7Wm5vONwIoJ+PmVjyHb6YHtWTfWWmX+mt4WNtothpkrs1xZTWyq0j5yQzkfePYg5rm+sctnVe+39af1se9l2a/UY+yhG606/8P8Ap5nxxa+LNVCSQ3EwZG4AYDhuxz/nNdZ4ctdd1W3FroM17JJq4EEcNrgtO3AMbKDww+gAFel+Kf2WLjxP4otLr4fJBp+jzw7rwzSN5FpIOuxjy4I7V6l4Q0T4a/AaxMXh4/254kkTZPqMuPk45VOyD6cnua9Shh3XjzS0j3/yOzH8SYdUOWkuab6dv8XY6H4W+Covgf4Gt7zxheQz620GwohyIgefKU9z6tXEeIdauPFGpXerXknJ4Vc8KOwFVdf8Tav4rvvtd9OX5wq/wqPQCtvR/DSXOil5AQ8pJB+nSu+Vq1qMVaKPh9aKdabvN/1ZHh/jBXtZ2dW6cg1S0HxZZajKulavNs/hSTP3frXVfEjw3qFmCPszuD0KjOa8n8ReDPEGjJDqdxaSRRTYKPjj2H1ryauETk1Y9Klinypnr0/gLUo7b+0dKuBcREbgUPUVzst3rlk5i+0TIe4JrmvC3xK8ReGYlhaeRofQnIrp/wDhcWh3YD6hp8LyDuRiuKWGS+E644hvc+o4YorMGRMAH5R/te1SJcFXL5+VeoI6fSoZbiJUjjdcSMMqd3X1H1pnnMMMW3KvDD09xX2nofJblvW4E1DQrqDcGcpvXHHI5rwjV7jbcyRscBele3teKpKGXap4Axyx/wAa8X8Z6ebDV54yvyk5X6HpXNiVezOjCuzaOa1GQsm5T0qxofjnxH4ZkEmn30ir3Qn5SKoXROCM5HWs65YlBXHqndHY2rWZ6QfE/wAN/Hvlnxp4aNterjF5ZPsYn/aXo34iovFnwm0zxHpk83w/8Q6Kbx12p9qg8qUD0yOM15gjNHICGxVsandRDdDM6kdCGxTbU17y/Q1oYithpKdGVrfNfidR4e+AXiu1tlsfFPiy5igvo2huBbR+dGoOflyTz9a6Afs+fC3T/D62vhmK3udXsJxO17eZMs2M5Qj7oXA4AFcTovxN8Y6NOotNamwpxtf5x+RrrD8bdWVC2oaRp1wzj5nWLy2b64rmeHTTUXa/f+v0OvFZrisZJSrtO3ay/T9TvrWfRLvRY9F02ynWaFQ6zIQDHJ3I5xtpiWYtLO8v7O+W+1eJCZ5t43KmDwvPSuHtfjHokkP2eXw48CE5Jtrjbz+VTW/jjwFK7yPYalAZBh/LuMbgfXjmuP8As+ba5pJ/ev0MliopNJP8H+pGnj6HWJ006O2SKeJuLpODgdzg8kd60bfQE0vXNQ8bX1tbaxqN9AkFtc7MmBFHp2J9RzWGLv4SWl217ZR6vbzP1P2gMPyIre8P+PfBWkvKbW91bdOu1jvjOB7ZHFTTwNeEviXqmazxVFK9OL9Gc54l+Hngbx1qdvrWuz3elamF2XMloqgXKDoXzwD/ALXX1rY8M/C3wTpdhfWWh+K3vruZlkt/OKp5LAfdJBwQe5q9ceOvh9YwToljqF0tyD5omlU7s+4GR+FYmn/EPwPYT403wLbH0Mszk/zrdYWs7KrJNddzT+1anJyQclFbLSwzVfE3xG8CRtpt7Y3kVtdgogRTJFOP9gjIq54U0XXPG+ow6hLoWoaLHBFt3QwFY7hu25WPyn1Iq9e/HbU0tBbaToWmWaJnbtQuR78muI1D4q+MtUlYTazMin+GL5B+lEsuoLScnJdv+CarOazpuNOnGMnvL/gf53PoUaHFpdi8OteJrOxs5UXdAnzSIR/dYnj14Nc34m+Inw2014podNl1/ULaMRxzXBwnHTIHB/KvFZddvbqP/SLiSVj3ZiaokySOcnJNdap0or3IL56/meM4yk7yl92n5Hfaz8WfFPiQmCW6FradFgt/kQD096yVu5JACSSTxWJZ2r5G85NaiDYy1pzSlrJjSjHSKOp0K3890jUbixCj3Nev/wBg3GmWMUQjJCRgHHr3rz/4Y6cbzW4GdcxwfvW/Dp+tez3VxuQhiCK9DCUlKLkzzsZUakoI81vdPh1ZHtLmMHB71F4k8GQeLPAd54eWFPtcEe+3OOd68j8+ldNPDYy3LS28yeZ3APWpbR1hmzyCatUlqn10IlUas101PiTU9DeAuhjKuhKlSOhHBBrmrnRi8mSn5CvqP40eAreC/HiTTYAIL5v9IVRwk3976N/OvK/+EY3/ADAH8q8SpRlRm4M9qlUjWgpo/9k="],"/hero.jpg":["image/jpeg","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"],"/index.html":["text/html; charset=utf-8","CjwhZG9jdHlwZSBodG1sPgo8aHRtbCBsYW5nPSJqYSI+CjxoZWFkPgo8bWV0YSBjaGFyc2V0PSJ1dGYtOCI+CjxtZXRhIG5hbWU9InZpZXdwb3J0IiBjb250ZW50PSJ3aWR0aD1kZXZpY2Utd2lkdGgsaW5pdGlhbC1zY2FsZT0xIj4KPHRpdGxlPmxpbmVuIHwgWU9HQSAmIERJRVQ8L3RpdGxlPgo8bGluayByZWw9InN0eWxlc2hlZXQiIGhyZWY9InN0eWxlLmNzcyI+CjwvaGVhZD4KCjxib2R5Pgo8aGVhZGVyPgogIDxhIGNsYXNzPSJsb2dvIiBocmVmPSIuLyI+CiAgICA8c3Bhbj7inYs8L3NwYW4+CiAgICA8ZGl2PgogICAgICA8aT5saW5lbjwvaT4KICAgICAgPHNtYWxsPllPR0EgJiBESUVUPC9zbWFsbD4KICAgIDwvZGl2PgogIDwvYT4KCiAgPGEgY2xhc3M9InBpbGwiIGhyZWY9Ii9hcHAuaHRtbCI+5L2T6aiT5LqI57SEIC8g44Ot44Kw44Kk44OzPC9hPgoKICA8YnV0dG9uIGNsYXNzPSJtZW51IiBhcmlhLWxhYmVsPSLjg6Hjg4vjg6Xjg7wiIGFyaWEtZXhwYW5kZWQ9ImZhbHNlIj7imLA8L2J1dHRvbj4KCiAgPG5hdiBoaWRkZW4+CiAgICA8YSBocmVmPSIvbGVzc29ucyI+44Os44OD44K544OzPC9hPgogICAgPGEgaHJlZj0iL2luc3RydWN0b3IuaHRtbCI+6Kyb5bir55m76YyyPC9hPgogICAgPGEgaHJlZj0iL2FwcC5odG1sIj7jg63jgrDjgqTjg7M8L2E+CiAgPC9uYXY+CjwvaGVhZGVyPgoKPG1haW4+Cgo8c2VjdGlvbiBjbGFzcz0iaGVybyIgc3R5bGU9ImJhY2tncm91bmQtaW1hZ2U6dXJsKCcuL2hlcm8uanBnJyk7Ij4KICA8ZGl2IGNsYXNzPSJlZGl0aW9uIj4KICAgIElTU1VFIDAxIOKAlCBNSU5ERlVMIERJRVQgJiBNT1JOSU5HIFlPR0EKICA8L2Rpdj4KCiAgPHAgY2xhc3M9ImV5ZWJyb3ciPgogICAg6Ieq5a6F44GL44KJ44CB56eB44KJ44GX44GE44Oc44OH44Kj44Oh44Kk44Kv44KSCiAgPC9wPgoKICA8aDE+CiAgICDmr47mnJ3jgIHml6Xjga7lhYnjgpLmtbTjgbPjgabjgIE8YnI+CiAgICDlv4PlnLDjgojjgY/mlbTjgYbnp4HjgbjjgIIKICA8L2gxPgoKICA8cCBjbGFzcz0iaW50cm8iPgogICAgMeaXpTE15YiG44GL44KJ44Gu44Kq44Oz44Op44Kk44Oz44Oo44Ks44CCPGJyPgogICAg54Sh55CG44Gq6aOf5LqL5Yi26ZmQ44Gn44Gv44Gq44GP44CBPGJyPgogICAg5ZG85ZC444Go44KE44GV44GX44GE5YuV44GN44Gn44CBPGJyPgogICAg5b+D44Go5L2T44Gu44OQ44Op44Oz44K544KS6IKy44Gm44G+44GZ44CCCiAgPC9wPgo8L3NlY3Rpb24+Cgo8c2VjdGlvbiBjbGFzcz0iYmVuZWZpdHMiPgogIDxkaXY+CiAgICA8c3Bhbj7imac8L3NwYW4+CiAgICDjgqrjg7Pjg6njgqTjg7Pjgac8YnI+6Ieq5a6F44GL44KJCiAgPC9kaXY+CiAgPGRpdj4KICAgIDxzcGFuPuKYgDwvc3Bhbj4KICAgIDHml6UxNeWIhuOBi+OCiTxicj7ntprjgZHjgoTjgZnjgYQKICA8L2Rpdj4KICA8ZGl2PgogICAgPHNwYW4+4p2LPC9zcGFuPgogICAg6aOf5LqL44Go55Sf5rS744KCPGJyPuOChOOBleOBl+OBj+OCteODneODvOODiAogIDwvZGl2Pgo8L3NlY3Rpb24+Cgo8c2VjdGlvbiBjbGFzcz0id2VsbG5lc3MiPgogIDxwIGNsYXNzPSJlZGl0aW9uIj5ZT1VSIERBSUxZIFJJVFVBTDwvcD4KCiAgPGgyPgogICAg5b+D44KC44CB5L2T44KC44CB6Lu944KE44GL44Gr44CCPGJyPgogICAg54Sh55CG44Gq44GP57aa44GP44CB5pW044GG44Oo44Ks44CCCiAgPC9oMj4KCiAgPGRpdiBjbGFzcz0iY2FyZHMiPgoKICAgIDxhcnRpY2xlPgogICAgICA8aW1nIHNyYz0iLi9ib2R5LmpwZyIgYWx0PSLjg6jjgqzjgqbjgqfjgqIiPgogICAgICA8cD7jgoTjgZXjgZfjgY88YnI+44Oc44OH44Kj44Oh44Kk44KvPC9wPgogICAgPC9hcnRpY2xlPgoKICAgIDxhcnRpY2xlPgogICAgICA8aW1nIHNyYz0iLi9taW5kLmpwZyIgYWx0PSLmnJ3jga7jg6rjg6njg4Pjgq/jgrnjgr/jgqTjg6AiPgogICAgICA8cD7lv4PjgpLmlbTjgYjjgos8YnI+44Oq44Op44OD44Kv44K5PC9wPgogICAgPC9hcnRpY2xlPgoKICAgIDxhcnRpY2xlPgogICAgICA8aW1nIHNyYz0iLi9mb29kLmpwZyIgYWx0PSLjg5Xjg6vjg7zjg4Tjga7mnJ3po58iPgogICAgICA8cD7po5/nv5LmhaPjgoI8YnI+6Ieq54S244Gr5pW044GI44KLPC9wPgogICAgPC9hcnRpY2xlPgoKICA8L2Rpdj4KCiAgCiAgICA8YSBjbGFzcz0iY3RhIiBocmVmPSIvbGVzc29ucy5odG1sIj4KICAgIOS9k+mok+ODrOODg+OCueODs+OCkuaOouOBmSA8c3Bhbj7igLo8L3NwYW4+CiAgPC9hPgo8L3NlY3Rpb24+Cgo8cCBjbGFzcz0ibGluZW4tbGVnYWwtbGlua3MiIHN0eWxlPSJ0ZXh0LWFsaWduOmNlbnRlcjtmb250LXNpemU6MTJweDtsaW5lLWhlaWdodDoyIj48YSBocmVmPSIvbGluZW5fdGVybXMuaHRtbCI+5Yip55So6KaP57SEPC9hPiDvvZwgPGEgaHJlZj0iL2xpbmVuX3RlYWNoZXJfY29udHJhY3QuaHRtbCI+6Kyb5bir5aWR57SEPC9hPiDvvZwgPGEgaHJlZj0iL2xpbmVuX3Rva3VzaG9oby5odG1sIj7nibnllYbms5XooajoqJg8L2E+IO+9nCA8YSBocmVmPSIvbGluZW5fcHJpdmFjeS5odG1sIj7jg5fjg6njgqTjg5Djgrfjg7zjg53jg6rjgrfjg7w8L2E+PC9wPgo8L21haW4+Cgo8c2NyaXB0Pgpjb25zdCBiID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignLm1lbnUnKTsKY29uc3QgbiA9IGRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoJ25hdicpOwoKYi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHsKICBuLmhpZGRlbiA9ICFuLmhpZGRlbjsKICBiLnNldEF0dHJpYnV0ZSgnYXJpYS1leHBhbmRlZCcsIFN0cmluZyghbi5oaWRkZW4pKTsKfSk7Cjwvc2NyaXB0PgoKPC9ib2R5Pgo8L2h0bWw+Cg=="],"/instructor-bookings.html":["text/html; charset=utf-8","PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImphIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9IlVURi04Ij4KPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCxpbml0aWFsLXNjYWxlPTEsdmlld3BvcnQtZml0PWNvdmVyIj4KPG1ldGEgbmFtZT0iY29sb3Itc2NoZW1lIiBjb250ZW50PSJsaWdodCI+Cgo8dGl0bGU+6Kyb5bir5LqI57SE566h55CGIHwgbGluZW4gWU9HQSAmIERJRVQ8L3RpdGxlPgoKPGxpbmsgaHJlZj0iaHR0cHM6Ly9mb250cy5nb29nbGVhcGlzLmNvbS9jc3MyP2ZhbWlseT1TaGlwcG9yaStNaW5jaG86d2dodEA0MDA7NTAwOzYwMCZmYW1pbHk9Tm90bytTYW5zK0pQOndnaHRAMzAwOzQwMDs1MDAmZGlzcGxheT1zd2FwIiByZWw9InN0eWxlc2hlZXQiPgoKPHN0eWxlPgoKKntib3gtc2l6aW5nOmJvcmRlci1ib3h9Cgo6cm9vdHsKICAtLWJnOiNlZWVjZTU7CiAgLS1wYXBlcjojZmFmOWY1OwogIC0taW5rOiM1ZTVlNTI7CiAgLS1ncmVlbjojOTY5ZTg5OwogIC0tbXV0ZWQ6Izg5ODk3ZDsKICAtLWxpbmU6I2RlZGRkNTsKfQoKYm9keXsKICBtYXJnaW46MDsKICBiYWNrZ3JvdW5kOnZhcigtLWJnKTsKICBjb2xvcjp2YXIoLS1pbmspOwogIGZvbnQ6MTRweC8xLjkgJ05vdG8gU2FucyBKUCcsc2Fucy1zZXJpZjsKfQoKaGVhZGVyewogIHBhZGRpbmc6MjRweDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICBiYWNrZ3JvdW5kOnZhcigtLXBhcGVyKTsKICBib3JkZXItYm90dG9tOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKfQoKLmxvZ297CiAgZm9udDozOHB4IEdlb3JnaWEsc2VyaWY7CiAgbGV0dGVyLXNwYWNpbmc6NXB4Owp9CgoubG9nby1zdWJ7CiAgZm9udC1zaXplOjEwcHg7CiAgbGV0dGVyLXNwYWNpbmc6M3B4Owp9CgptYWluewogIG1heC13aWR0aDo2NTBweDsKICBtYXJnaW46YXV0bzsKICBwYWRkaW5nOjIwcHggMjBweCA2MHB4Owp9CgouaGVyb3sKICBtaW4taGVpZ2h0OjIyMHB4OwogIGJvcmRlci1yYWRpdXM6MjJweDsKICBwYWRkaW5nOjI1cHg7CiAgZGlzcGxheTpmbGV4OwogIGFsaWduLWl0ZW1zOmZsZXgtZW5kOwogIGJhY2tncm91bmQ6CiAgICBsaW5lYXItZ3JhZGllbnQoCiAgICAgIDkwZGVnLAogICAgICByZ2JhKDI1MCwyNDksMjQ1LC44NSksCiAgICAgIHJnYmEoMjUwLDI0OSwyNDUsLjEpCiAgICApLAogICAgdXJsKCcuL2hlcm8uanBnJykgY2VudGVyL2NvdmVyOwp9CgouaGVybyBoMXsKICBmb250Om5vcm1hbCAzNnB4IEdlb3JnaWEsc2VyaWY7CiAgbWFyZ2luOjVweCAwOwp9CgouaGVybyBwewogIGZvbnQtZmFtaWx5OidTaGlwcG9yaSBNaW5jaG8nLHNlcmlmOwogIG1hcmdpbjo1cHggMDsKfQoKLmVuZ2xpc2h7CiAgZm9udC1zaXplOjEwcHg7CiAgbGV0dGVyLXNwYWNpbmc6MnB4OwogIGNvbG9yOnZhcigtLW11dGVkKTsKfQoKLnN0YXRzewogIGRpc3BsYXk6Z3JpZDsKICBncmlkLXRlbXBsYXRlLWNvbHVtbnM6cmVwZWF0KDMsMWZyKTsKICBnYXA6MTBweDsKICBtYXJnaW46MjBweCAwOwp9Cgouc3RhdHsKICBiYWNrZ3JvdW5kOnZhcigtLXBhcGVyKTsKICBib3JkZXItcmFkaXVzOjE2cHg7CiAgcGFkZGluZzoxNnB4IDVweDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKfQoKLnN0YXQtbGFiZWx7CiAgZm9udC1zaXplOjExcHg7CiAgY29sb3I6dmFyKC0tbXV0ZWQpOwp9Cgouc3RhdC1udW1iZXJ7CiAgZm9udDozNHB4IEdlb3JnaWEsc2VyaWY7CiAgY29sb3I6IzcyN2I2NTsKICBtYXJnaW46OHB4IDA7Cn0KCi50YWJzewogIGRpc3BsYXk6ZmxleDsKICBnYXA6MTBweDsKICBtYXJnaW46MjVweCAwOwp9CgoudGFiewogIGZsZXg6MTsKICBwYWRkaW5nOjEycHg7CiAgYm9yZGVyOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKICBib3JkZXItcmFkaXVzOjMwcHg7CiAgYmFja2dyb3VuZDp2YXIoLS1wYXBlcik7CiAgY29sb3I6dmFyKC0taW5rKTsKICBmb250OmluaGVyaXQ7CiAgY3Vyc29yOnBvaW50ZXI7Cn0KCi50YWIuYWN0aXZlewogIGJhY2tncm91bmQ6dmFyKC0tZ3JlZW4pOwogIGNvbG9yOndoaXRlOwogIGJvcmRlci1jb2xvcjp2YXIoLS1ncmVlbik7Cn0KCi5jYXJkewogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIHBhZGRpbmc6MjNweDsKICBib3JkZXItcmFkaXVzOjIycHg7CiAgbWFyZ2luLWJvdHRvbToyMHB4Owp9CgoudG9wLXJvd3sKICBkaXNwbGF5OmZsZXg7CiAgYWxpZ24taXRlbXM6Y2VudGVyOwogIGp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOwogIGdhcDo4cHg7Cn0KCi5zdGF0dXN7CiAgZm9udC1zaXplOjExcHg7CiAgYm9yZGVyLXJhZGl1czozMHB4OwogIHBhZGRpbmc6NXB4IDEwcHg7CiAgYmFja2dyb3VuZDojZTZlOWRkOwogIGNvbG9yOiM3MjdiNjU7Cn0KCi5zdGF0dXMuY2FuY2VsbGVkewogIGJhY2tncm91bmQ6I2VlZTRlMTsKICBjb2xvcjojOTk3YjczOwp9Cgouc3RhdHVzLmNvbXBsZXRlZHsKICBiYWNrZ3JvdW5kOiNlOGU3ZTA7CiAgY29sb3I6Izc3Nzc2YjsKfQoKLmxlc3Nvbi10aXRsZXsKICBmb250LWZhbWlseTonU2hpcHBvcmkgTWluY2hvJyxzZXJpZjsKICBmb250LXNpemU6MjVweDsKICBmb250LXdlaWdodDo1MDA7CiAgbWFyZ2luOjEycHggMDsKICBvdmVyZmxvdy13cmFwOmFueXdoZXJlOwp9CgoubXV0ZWR7CiAgY29sb3I6dmFyKC0tbXV0ZWQpOwogIGZvbnQtc2l6ZToxMnB4Owp9CgouZGl2aWRlcnsKICBoZWlnaHQ6MXB4OwogIGJhY2tncm91bmQ6dmFyKC0tbGluZSk7CiAgbWFyZ2luOjE4cHggMDsKfQoKLmN1c3RvbWVyewogIGRpc3BsYXk6ZmxleDsKICBnYXA6MTNweDsKICBhbGlnbi1pdGVtczpjZW50ZXI7CiAgcGFkZGluZzoxNXB4IDA7Cn0KCi5hdmF0YXJ7CiAgd2lkdGg6NDZweDsKICBoZWlnaHQ6NDZweDsKICBmbGV4LXNocmluazowOwogIGJvcmRlci1yYWRpdXM6NTAlOwogIGJhY2tncm91bmQ6I2U5ZThkZjsKICBkaXNwbGF5OmZsZXg7CiAgYWxpZ24taXRlbXM6Y2VudGVyOwogIGp1c3RpZnktY29udGVudDpjZW50ZXI7CiAgZm9udDoyMnB4IEdlb3JnaWEsc2VyaWY7CiAgY29sb3I6Izg5ODk3ZDsKfQoKLmN1c3RvbWVyLW5hbWV7CiAgZm9udC1zaXplOjE2cHg7CiAgb3ZlcmZsb3ctd3JhcDphbnl3aGVyZTsKfQoKLmluZm97CiAgZGlzcGxheTpmbGV4OwogIGp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOwogIGdhcDoxMHB4OwogIG1hcmdpbjoxMHB4IDA7Cn0KCmxhYmVsewogIGRpc3BsYXk6YmxvY2s7CiAgZm9udC1zaXplOjEycHg7CiAgY29sb3I6dmFyKC0tbXV0ZWQpOwogIG1hcmdpbjoxOHB4IDAgNnB4Owp9CgppbnB1dHsKICB3aWR0aDoxMDAlOwogIGJvcmRlcjoxcHggc29saWQgdmFyKC0tbGluZSk7CiAgYm9yZGVyLXJhZGl1czoxMHB4OwogIGJhY2tncm91bmQ6I2ZmZjsKICBwYWRkaW5nOjEzcHg7CiAgY29sb3I6dmFyKC0taW5rKTsKICBmb250OjE2cHggJ05vdG8gU2FucyBKUCcsc2Fucy1zZXJpZjsKfQoKLnByaW1hcnl7CiAgZGlzcGxheTpibG9jazsKICB3aWR0aDoxMDAlOwogIGJvcmRlcjowOwogIGJvcmRlci1yYWRpdXM6MTJweDsKICBiYWNrZ3JvdW5kOiM4NzkxNzc7CiAgY29sb3I6d2hpdGU7CiAgcGFkZGluZzoxNHB4OwogIHRleHQtYWxpZ246Y2VudGVyOwogIHRleHQtZGVjb3JhdGlvbjpub25lOwogIGZvbnQ6aW5oZXJpdDsKICBtYXJnaW4tdG9wOjE0cHg7CiAgY3Vyc29yOnBvaW50ZXI7Cn0KCi5zZWNvbmRhcnl7CiAgZGlzcGxheTpibG9jazsKICB3aWR0aDoxMDAlOwogIGJvcmRlcjoxcHggc29saWQgdmFyKC0tbGluZSk7CiAgYm9yZGVyLXJhZGl1czoxMnB4OwogIGJhY2tncm91bmQ6dHJhbnNwYXJlbnQ7CiAgY29sb3I6dmFyKC0taW5rKTsKICBwYWRkaW5nOjEzcHg7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgdGV4dC1kZWNvcmF0aW9uOm5vbmU7CiAgZm9udDppbmhlcml0OwogIG1hcmdpbi10b3A6MTJweDsKICBjdXJzb3I6cG9pbnRlcjsKfQoKYnV0dG9uOmRpc2FibGVkewogIG9wYWNpdHk6LjU7CiAgY3Vyc29yOm5vdC1hbGxvd2VkOwp9Cgoubm90ZXsKICBmb250LXNpemU6MTFweDsKICBjb2xvcjp2YXIoLS1tdXRlZCk7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgbWFyZ2luOjEwcHggMDsKfQoKLm1lc3NhZ2V7CiAgY29sb3I6IzcyN2I2NTsKICBmb250LXNpemU6MTNweDsKICBtYXJnaW46MTVweCAwOwp9CgouZXJyb3J7CiAgY29sb3I6IzliNTU1MDsKfQoKLmVtcHR5ewogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGJvcmRlci1yYWRpdXM6MjBweDsKICBwYWRkaW5nOjM1cHggMjBweDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICBjb2xvcjp2YXIoLS1tdXRlZCk7Cn0KCmZvb3RlcnsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICBwYWRkaW5nOjMwcHg7CiAgZm9udDppdGFsaWMgMThweCBHZW9yZ2lhLHNlcmlmOwogIGNvbG9yOnZhcigtLW11dGVkKTsKfQoKPC9zdHlsZT4KPC9oZWFkPgoKPGJvZHk+Cgo8aGVhZGVyPgogIDxkaXYgY2xhc3M9ImxvZ28iPmxpbmVuPC9kaXY+CiAgPGRpdiBjbGFzcz0ibG9nby1zdWIiPgogICAgSU5TVFJVQ1RPUidTIFJPT00KICA8L2Rpdj4KPC9oZWFkZXI+Cgo8bWFpbj4KCjxzZWN0aW9uIGNsYXNzPSJoZXJvIj4KICA8ZGl2PgogICAgPGRpdiBjbGFzcz0iZW5nbGlzaCI+CiAgICAgIFlPVVIgTEVTU09OIE1BTkFHRU1FTlQKICAgIDwvZGl2PgogICAgPGgxPlJlc2VydmF0aW9ucy48L2gxPgogICAgPHA+44Os44OD44K544Oz5LqI57SE566h55CGPC9wPgogIDwvZGl2Pgo8L3NlY3Rpb24+Cgo8c2VjdGlvbiBjbGFzcz0ic3RhdHMiPgoKICA8ZGl2IGNsYXNzPSJzdGF0Ij4KICAgIDxkaXYgY2xhc3M9InN0YXQtbGFiZWwiPuacrOaXpeOBruS6iOe0hDwvZGl2PgogICAgPGRpdiBjbGFzcz0ic3RhdC1udW1iZXIiIGlkPSJ0b2RheUNvdW50Ij4KICAgICAg4oCUCiAgICA8L2Rpdj4KICAgIDxkaXYgY2xhc3M9Im11dGVkIj7ku7Y8L2Rpdj4KICA8L2Rpdj4KCiAgPGRpdiBjbGFzcz0ic3RhdCI+CiAgICA8ZGl2IGNsYXNzPSJzdGF0LWxhYmVsIj7ku4rlvozjga7kuojntIQ8L2Rpdj4KICAgIDxkaXYgY2xhc3M9InN0YXQtbnVtYmVyIiBpZD0idXBjb21pbmdDb3VudCI+CiAgICAgIOKAlAogICAgPC9kaXY+CiAgICA8ZGl2IGNsYXNzPSJtdXRlZCI+5Lu2PC9kaXY+CiAgPC9kaXY+CgogIDxkaXYgY2xhc3M9InN0YXQiPgogICAgPGRpdiBjbGFzcz0ic3RhdC1sYWJlbCI+5Y+X6Kyb5a6M5LqGPC9kaXY+CiAgICA8ZGl2IGNsYXNzPSJzdGF0LW51bWJlciIgaWQ9ImNvbXBsZXRlZENvdW50Ij4KICAgICAg4oCUCiAgICA8L2Rpdj4KICAgIDxkaXYgY2xhc3M9Im11dGVkIj7ku7Y8L2Rpdj4KICA8L2Rpdj4KCjwvc2VjdGlvbj4KCjxzZWN0aW9uIGlkPSJ1bmxpbWl0ZWRFYXJuaW5ncyIgaGlkZGVuIGNsYXNzPSJlYXJuaW5ncy1wYW5lbCIgYXJpYS1sYWJlbD0i6Kyb5bir5aCx6YWsIj4KICA8ZGl2IGNsYXNzPSJzdGF0Ij4KICAgIDxsYWJlbCBmb3I9ImVhcm5pbmdNb250aCI+6Kyb5bir5aCx6YWs77yI5pel5pys5pmC6ZaT77yJPC9sYWJlbD4KICAgIDxpbnB1dCBpZD0iZWFybmluZ01vbnRoIiB0eXBlPSJtb250aCI+CiAgICA8cCBpZD0iZWFybmluZ1Jlc3VsdCIgcm9sZT0ic3RhdHVzIj48L3A+CiAgICA8cCBjbGFzcz0ibXV0ZWQiPuWPl+ism+a4iOOBv+OBqOOBl+OBpueZu+mMsuOBleOCjOOBn+WIhuOBruOBv+OAgumAgemHkea4iOOBv+OBrumHkemhjeOBp+OBr+OBguOCiuOBvuOBm+OCk+OAgjwvcD4KICA8L2Rpdj4KPC9zZWN0aW9uPgo8ZGl2IGNsYXNzPSJ0YWJzIj4KCiAgPGJ1dHRvbiB0eXBlPSJidXR0b24iCiAgICBjbGFzcz0idGFiIGFjdGl2ZSIKICAgIGlkPSJ1cGNvbWluZ1RhYiI+CiAgICDku4rlvozjga7kuojntIQKICA8L2J1dHRvbj4KCiAgPGJ1dHRvbiB0eXBlPSJidXR0b24iCiAgICBjbGFzcz0idGFiIgogICAgaWQ9Imhpc3RvcnlUYWIiPgogICAg5LqI57SE5bGl5q20CiAgPC9idXR0b24+Cgo8L2Rpdj4KCjxkaXYgaWQ9Im1lc3NhZ2UiCiAgY2xhc3M9Im1lc3NhZ2UiCiAgcm9sZT0ic3RhdHVzIj48L2Rpdj4KCjxkaXYgaWQ9ImJvb2tpbmdMaXN0Ij4KICDkuojntITmg4XloLHjgpLoqq3jgb/ovrzjgpPjgafjgYTjgb7jgZnigKYKPC9kaXY+Cgo8YnV0dG9uIHR5cGU9ImJ1dHRvbiIKICBjbGFzcz0ic2Vjb25kYXJ5IgogIGlkPSJyZWZyZXNoQnV0dG9uIj4KICDkuojntITmg4XloLHjgpLmm7TmlrDjgZnjgosKPC9idXR0b24+Cgo8YSBjbGFzcz0ic2Vjb25kYXJ5IgogIGhyZWY9Ii4vc2NoZWR1bGUuaHRtbCI+CiAg44K544Kx44K444Ol44O844Or566h55CGCjwvYT4KCjxhIGNsYXNzPSJzZWNvbmRhcnkiCiAgaHJlZj0iLi9pbnN0cnVjdG9yLWRhc2hib2FyZC5odG1sIj4KICDorJvluKvjg57jgqTjg5rjg7zjgrjjgbjmiLvjgosKPC9hPgoKPC9tYWluPgoKPGZvb3Rlcj4KICBNYWtlIHRpbWUgZm9yIHlvdXJzZWxmLgo8L2Zvb3Rlcj4KCjxzY3JpcHQ+CgoidXNlIHN0cmljdCI7Cgpjb25zdCAkPWlkPT5kb2N1bWVudC5nZXRFbGVtZW50QnlJZChpZCk7CgpsZXQgYm9va2luZ3M9W107CmxldCBtb2RlPSJ1cGNvbWluZyI7CmxldCBidXN5PWZhbHNlOwpsZXQgbG9hZGVkPWZhbHNlOwoKY29uc3QgdHlwZXM9ewogIHBlcnNvbmFsOiJQRVJTT05BTCBZT0dBIiwKICBncm91cDoiR1JPVVAgWU9HQSIsCiAgZGlldDoiRElFVCBTVVBQT1JUIiwKICBtb250aGx5OiJNT05USExZIExFU1NPTiIKfTsKCmZ1bmN0aW9uIGVsZW1lbnQodGFnLGNsYXNzTmFtZSx0ZXh0KXsKCiAgY29uc3Qgbm9kZT1kb2N1bWVudC5jcmVhdGVFbGVtZW50KHRhZyk7CgogIGlmKGNsYXNzTmFtZSl7CiAgICBub2RlLmNsYXNzTmFtZT1jbGFzc05hbWU7CiAgfQoKICBpZih0ZXh0IT09dW5kZWZpbmVkKXsKICAgIG5vZGUudGV4dENvbnRlbnQ9dGV4dDsKICB9CgogIHJldHVybiBub2RlOwoKfQoKYXN5bmMgZnVuY3Rpb24gYXBpKHBhdGgsb3B0aW9ucz17fSl7CgogIGNvbnN0IHJlc3BvbnNlPWF3YWl0IGZldGNoKAogICAgKHBhdGguc3RhcnRzV2l0aCgiL2FwaS8iKT9wYXRoOiIvYXBpL2luc3RydWN0b3IvIitwYXRoKSx7CiAgICAgIGNyZWRlbnRpYWxzOiJzYW1lLW9yaWdpbiIsCiAgICAgIGNhY2hlOiJuby1zdG9yZSIsCiAgICAgIC4uLm9wdGlvbnMKICAgIH0KICApOwoKICBjb25zdCBkYXRhPWF3YWl0IHJlc3BvbnNlLmpzb24oKTsKCiAgaWYoIXJlc3BvbnNlLm9rKXsKCiAgICBjb25zdCBlcnJvcj1uZXcgRXJyb3IoCiAgICAgIGRhdGEuZXJyb3J8fCLpgJrkv6HjgavlpLHmlZfjgZfjgb7jgZfjgZ8iCiAgICApOwoKICAgIGVycm9yLnN0YXR1cz1yZXNwb25zZS5zdGF0dXM7CgogICAgdGhyb3cgZXJyb3I7CgogIH0KCiAgcmV0dXJuIGRhdGE7Cgp9CgpmdW5jdGlvbiBmb3JtYXREYXRlKHZhbHVlKXsKCiAgcmV0dXJuIG5ldyBJbnRsLkRhdGVUaW1lRm9ybWF0KCJqYS1KUCIsewogICAgdGltZVpvbmU6IkFzaWEvVG9reW8iLAogICAgeWVhcjoibnVtZXJpYyIsCiAgICBtb250aDoibG9uZyIsCiAgICBkYXk6Im51bWVyaWMiLAogICAgd2Vla2RheToic2hvcnQiLAogICAgaG91cjoiMi1kaWdpdCIsCiAgICBtaW51dGU6IjItZGlnaXQiLAogICAgaG91ckN5Y2xlOiJoMjMiCiAgfSkuZm9ybWF0KG5ldyBEYXRlKHZhbHVlKSk7Cgp9CgpmdW5jdGlvbiBkYXRlS2V5KHZhbHVlKXsKCiAgcmV0dXJuIG5ldyBJbnRsLkRhdGVUaW1lRm9ybWF0KCJqYS1KUCIsewogICAgdGltZVpvbmU6IkFzaWEvVG9reW8iLAogICAgeWVhcjoibnVtZXJpYyIsCiAgICBtb250aDoiMi1kaWdpdCIsCiAgICBkYXk6IjItZGlnaXQiCiAgfSkuZm9ybWF0KG5ldyBEYXRlKHZhbHVlKSk7Cgp9CgpmdW5jdGlvbiBlbmRUaW1lKGJvb2tpbmcpewoKICByZXR1cm4gbmV3IERhdGUoCiAgICBib29raW5nLnN0YXJ0X2F0CiAgKS5nZXRUaW1lKCkrCiAgTnVtYmVyKGJvb2tpbmcuZHVyYXRpb24pKjYwMDAwOwoKfQoKZnVuY3Rpb24gaXNVcGNvbWluZyhib29raW5nKXsKCiAgcmV0dXJuIGJvb2tpbmcuc3RhdHVzPT09ImNvbmZpcm1lZCImJgogICAgZW5kVGltZShib29raW5nKT5EYXRlLm5vdygpOwoKfQoKZnVuY3Rpb24gc2hvd01lc3NhZ2UodGV4dCxlcnJvcj1mYWxzZSl7CgogICQoIm1lc3NhZ2UiKS50ZXh0Q29udGVudD10ZXh0OwoKICAkKCJtZXNzYWdlIikuY2xhc3NOYW1lPQogICAgZXJyb3I/Im1lc3NhZ2UgZXJyb3IiOiJtZXNzYWdlIjsKCn0KCmZ1bmN0aW9uIHVwZGF0ZVN0YXRzKCl7CgogIGNvbnN0IHRvZGF5PWRhdGVLZXkoRGF0ZS5ub3coKSk7CgogICQoInRvZGF5Q291bnQiKS50ZXh0Q29udGVudD0KICAgIGJvb2tpbmdzLmZpbHRlcihiPT4KICAgICAgYi5zdGF0dXMhPT0iY2FuY2VsbGVkIiYmCiAgICAgIGRhdGVLZXkoYi5zdGFydF9hdCk9PT10b2RheQogICAgKS5sZW5ndGg7CgogICQoInVwY29taW5nQ291bnQiKS50ZXh0Q29udGVudD0KICAgIGJvb2tpbmdzLmZpbHRlcihpc1VwY29taW5nKS5sZW5ndGg7CgogICQoImNvbXBsZXRlZENvdW50IikudGV4dENvbnRlbnQ9CiAgICBib29raW5ncy5maWx0ZXIoYj0+CiAgICAgIGIuc3RhdHVzPT09ImNvbXBsZXRlZCIKICAgICkubGVuZ3RoOwoKfQoKZnVuY3Rpb24gbWFrZUluZm8obGFiZWwsdmFsdWUpewoKICBjb25zdCByb3c9ZWxlbWVudCgiZGl2IiwiaW5mbyIpOwoKICByb3cuYXBwZW5kKAogICAgZWxlbWVudCgic3BhbiIsIm11dGVkIixsYWJlbCksCiAgICBlbGVtZW50KCJzdHJvbmciLCIiLHZhbHVlKQogICk7CgogIHJldHVybiByb3c7Cgp9CgpmdW5jdGlvbiBtYWtlQ2FyZChib29raW5nKXsKCiAgY29uc3QgY2FyZD1lbGVtZW50KCJhcnRpY2xlIiwiY2FyZCIpOwoKICBjb25zdCB0b3A9ZWxlbWVudCgiZGl2IiwidG9wLXJvdyIpOwoKICBsZXQgc3RhdHVzVGV4dD0i5LqI57SE56K65a6aIjsKICBsZXQgc3RhdHVzQ2xhc3M9InN0YXR1cyI7CgogIGlmKGJvb2tpbmcuc3RhdHVzPT09ImNhbmNlbGxlZCIpewoKICAgIHN0YXR1c1RleHQ9IuOCreODo+ODs+OCu+ODq+a4iOOBvyI7CiAgICBzdGF0dXNDbGFzcys9IiBjYW5jZWxsZWQiOwoKICB9ZWxzZSBpZihib29raW5nLnN0YXR1cz09PSJjb21wbGV0ZWQiKXsKCiAgICBzdGF0dXNUZXh0PSLlj5forJvlrozkuoYiOwogICAgc3RhdHVzQ2xhc3MrPSIgY29tcGxldGVkIjsKCiAgfWVsc2UgaWYoIWlzVXBjb21pbmcoYm9va2luZykpewoKICAgIHN0YXR1c1RleHQ9IuWujOS6huWHpueQhuW+heOBoSI7CgogIH0KCiAgdG9wLmFwcGVuZCgKICAgIGVsZW1lbnQoCiAgICAgICJzcGFuIiwiZW5nbGlzaCIsCiAgICAgIHR5cGVzW2Jvb2tpbmcubGVzc29uX3R5cGVdfHwiWU9HQSIKICAgICksCiAgICBlbGVtZW50KAogICAgICAic3BhbiIsc3RhdHVzQ2xhc3Msc3RhdHVzVGV4dAogICAgKQogICk7CgogIGNhcmQuYXBwZW5kKAogICAgdG9wLAogICAgZWxlbWVudCgKICAgICAgImgyIiwibGVzc29uLXRpdGxlIixib29raW5nLnRpdGxlCiAgICApLAogICAgbWFrZUluZm8oCiAgICAgICLplovlgqzml6XmmYIiLAogICAgICBmb3JtYXREYXRlKGJvb2tpbmcuc3RhcnRfYXQpCiAgICApLAogICAgbWFrZUluZm8oCiAgICAgICLjg6zjg4Pjgrnjg7PmmYLplpMiLAogICAgICBib29raW5nLmR1cmF0aW9uKyLliIYiCiAgICApLAogICAgbWFrZUluZm8oCiAgICAgICLkuojntITkurrmlbAiLAogICAgICBib29raW5nLmJvb2tlZF9jb3VudCsKICAgICAgIiAvICIrYm9va2luZy5jYXBhY2l0eSsi5ZCNIgogICAgKSwKICAgIGVsZW1lbnQoImRpdiIsImRpdmlkZXIiKQogICk7CgogIGNvbnN0IGN1c3RvbWVyPWVsZW1lbnQoImRpdiIsImN1c3RvbWVyIik7CgogIGNvbnN0IGF2YXRhcj1lbGVtZW50KAogICAgImRpdiIsImF2YXRhciIsCiAgICBBcnJheS5mcm9tKAogICAgICBib29raW5nLmN1c3RvbWVyX25hbWV8fCI/IgogICAgKVswXQogICk7CgogIGNvbnN0IGRldGFpbHM9ZWxlbWVudCgiZGl2IiwiIik7CgogIGRldGFpbHMuYXBwZW5kKAogICAgZWxlbWVudCgKICAgICAgImRpdiIsImN1c3RvbWVyLW5hbWUiLAogICAgICBib29raW5nLmN1c3RvbWVyX25hbWUrIiDmp5giCiAgICApLAogICAgZWxlbWVudCgKICAgICAgImRpdiIsIm11dGVkIiwKICAgICAgTnVtYmVyKGJvb2tpbmcuaXNfdW5saW1pdGVkKT09PTEKICAgICAgICA/IumAmuOBhOaUvumhjCIKICAgICAgICA6TnVtYmVyKGJvb2tpbmcuaXNfdHJpYWwpPT09MQogICAgICAgICAgPyLkvZPpqJPjg6zjg4Pjgrnjg7MiCiAgICAgICAgICA6TnVtYmVyKGJvb2tpbmcuaXNfbW9udGhseTQpPT09MQogICAgICAgICAgPyLmnIg05ZueIgogICAgICAgICAgOmJvb2tpbmcuYm9va2VkX2Ftb3VudCE9bnVsbD8i5Y2Y55m677yI5rG65riI5riI44G/77yJIjoi6YCa5bi444Os44OD44K544OzIgogICAgKSwKICAgIGVsZW1lbnQoCiAgICAgICJkaXYiLCJtdXRlZCIsCiAgICAgICLkuojntITnlarlj7fvvJoiK2Jvb2tpbmcuYm9va2luZ19pZAogICAgKQogICk7CgogIGN1c3RvbWVyLmFwcGVuZChhdmF0YXIsZGV0YWlscyk7CgogIGNhcmQuYXBwZW5kKAogICAgY3VzdG9tZXIsCiAgICBtYWtlSW5mbygKICAgICAgTnVtYmVyKGJvb2tpbmcuaXNfdW5saW1pdGVkKT09PTE/Iuism+W4q+WgsemFrO+8iOWPl+ism+WujOS6huaZgu+8iSI6TnVtYmVyKGJvb2tpbmcuaXNfbW9udGhseTQpPT09MT8i5Yip55So44OX44Op44OzIjoi5paZ6YeRIiwKICAgICAgTnVtYmVyKGJvb2tpbmcuaXNfdW5saW1pdGVkKT09PTE/KE51bWJlcihib29raW5nLm9wZXJhdG9yX25vX2xlc3Nvbik9PT0xfHxib29raW5nLnN0YXR1cz09PSJjYW5jZWxsZWQiPyLlj5forJvjgarjgZfjg7vCpTAiOiLCpTM3MO+8iOi/veWKoOiri+axguOBquOBl++8iSIpCiAgICAgICAgOk51bWJlcihib29raW5nLmlzX21vbnRobHk0KT09PTE/IuaciDTlm57vvIjov73liqDoq4vmsYLjgarjgZfvvIkiCiAgICAgICAgOiLCpSIrTnVtYmVyKGJvb2tpbmcuYm9va2VkX2Ftb3VudD8/Ym9va2luZy5wcmljZSkudG9Mb2NhbGVTdHJpbmcoImphLUpQIikKICAgICkKICApOwoKICBpZihpc1VwY29taW5nKGJvb2tpbmcpKXsKCiAgICBjYXJkLmFwcGVuZCgKICAgICAgZWxlbWVudCgiZGl2IiwiZGl2aWRlciIpCiAgICApOwoKICAgIGNvbnN0IGxhYmVsPWVsZW1lbnQoCiAgICAgICJsYWJlbCIsIiIsCiAgICAgICLjgqrjg7Pjg6njgqTjg7Plj4LliqBVUkwiCiAgICApOwoKICAgIGNvbnN0IGlucHV0PWVsZW1lbnQoImlucHV0IiwiIik7CgogICAgaW5wdXQudHlwZT0idXJsIjsKICAgIGlucHV0LnBsYWNlaG9sZGVyPSJodHRwczovLy4uLiI7CiAgICBpbnB1dC52YWx1ZT1ib29raW5nLm1lZXRpbmdfdXJsfHwiIjsKICAgIGlucHV0Lm1heExlbmd0aD0yMDAwOwogICAgaW5wdXQuZGlzYWJsZWQ9YnVzeTsKCiAgICBpbnB1dC5pZD0ibWVldGluZy0iK2Jvb2tpbmcuYm9va2luZ19pZDsKCiAgICBsYWJlbC5odG1sRm9yPWlucHV0LmlkOwoKICAgIGNvbnN0IHNhdmU9ZWxlbWVudCgKICAgICAgImJ1dHRvbiIsInByaW1hcnkiLAogICAgICAi5Y+C5YqgVVJM44KS5L+d5a2Y44GZ44KLIgogICAgKTsKCiAgICBzYXZlLnR5cGU9ImJ1dHRvbiI7CiAgICBzYXZlLmRpc2FibGVkPWJ1c3k7CgogICAgc2F2ZS5vbmNsaWNrPSgpPT57CiAgICAgIHNhdmVNZWV0aW5nVXJsKAogICAgICAgIGJvb2tpbmcuc2NoZWR1bGVfaWQsCiAgICAgICAgaW5wdXQudmFsdWUKICAgICAgKTsKICAgIH07CgogICAgY2FyZC5hcHBlbmQoCiAgICAgIGxhYmVsLAogICAgICBpbnB1dCwKICAgICAgc2F2ZSwKICAgICAgZWxlbWVudCgKICAgICAgICAicCIsIm5vdGUiLAogICAgICAgICLlkIzjgZjplovlgqzmnqDjga7kuojntITogIXjgavjga/lhbHpgJrjga5VUkzjgYzoqK3lrprjgZXjgozjgb7jgZnjgIIiCiAgICAgICksCiAgICAgIGVsZW1lbnQoCiAgICAgICAgInAiLCJub3RlIiwKICAgICAgICAi44GK5a6i5qeY44Gr44Gv6ZaL5aeLMTXliIbliY3jgYvjgonlj4LliqBVUkzjgYzooajnpLrjgZXjgozjgb7jgZnjgIIiCiAgICAgICkKICAgICk7CgogIH0KCiAgaWYoTnVtYmVyKGJvb2tpbmcub3BlcmF0b3Jfbm9fbGVzc29uKT09PTEpY2FyZC5hcHBlbmQobWFrZUluZm8oIumBi+WWtuOBq+OCiOOCi+acquWun+aWveiomOmMsiIsIuism+W4q+WgsemFrCDCpTDvvIjnsr7nrpflr77osaHlpJbvvIkiKSk7CiAgaWYoTnVtYmVyKGJvb2tpbmcucGFpZF9jYW5jZWxsZWQpPT09MSl7CiAgICBjb25zdCBhbW91bnQ9Ym9va2luZy5jYW5jZWxfdGVhY2hlcl9odW5kcmVkdGhzOwogICAgY2FyZC5hcHBlbmQobWFrZUluZm8oIuOCreODo+ODs+OCu+ODq+aZguOBruism+W4q+WgsemFrCIsYW1vdW50PT09bnVsbHx8YW1vdW50PT09dW5kZWZpbmVkPyLpgYvllrbnorroqo3kuK0iOiLCpSIrKE51bWJlcihhbW91bnQpLzEwMCkudG9Mb2NhbGVTdHJpbmcoImphLUpQIix7bWF4aW11bUZyYWN0aW9uRGlnaXRzOjJ9KSkpOwogIH0KICBpZihOdW1iZXIoYm9va2luZy5wYWlkX2NhbmNlbCk9PT0xJiZpc1VwY29taW5nKGJvb2tpbmcpKXsKICAgIGNvbnN0IGNhbmNlbD1lbGVtZW50KCJidXR0b24iLCJzZWNvbmRhcnkiLCLorJvluKvpg73lkIjjgafjgq3jg6Pjg7Pjgrvjg6vjgZnjgosiKTsKICAgIGNhbmNlbC50eXBlPSJidXR0b24iO2NhbmNlbC5kaXNhYmxlZD1idXN5OwogICAgY2FuY2VsLm9uY2xpY2s9YXN5bmMoKT0+ewogICAgICBpZihidXN5KXJldHVybjtidXN5PXRydWU7CiAgICAgIHRyeXsKICAgICAgICBjb25zdCBxPWF3YWl0IGFwaSgiL2FwaS9saW5lbi1jYW5jZWxsYXRpb24vcXVvdGU/Ym9va2luZ19pZD0iK2Jvb2tpbmcuYm9va2luZ19pZCk7CiAgICAgICAgY29uc3QgZGV0YWlsPXEucGxhbj09PSJzaW5nbGUiPyLjgYrlrqLmp5jjgbjlhajpoY3ov5Tph5HkuojlrpoiOnEucGxhbj09PSJtb250aGx5NCI/IuOBiuWuouanmOOBuDHlm57ov5TljbQiOiLjgYrlrqLmp5jjga/lkIzml6Xjga7lho3kuojntITjgYzlj6/og70iOwogICAgICAgIGlmKCF3aW5kb3cuY29uZmlybShkZXRhaWwrIlxu6Kyb5bir6YO95ZCI44Gn44Kt44Oj44Oz44K744Or44GX44G+44GZ44GL77yfIikpcmV0dXJuOwogICAgICAgIGF3YWl0IGFwaSgiL2FwaS9saW5lbi1jYW5jZWxsYXRpb24vY29tbWl0Iix7bWV0aG9kOiJQT1NUIixoZWFkZXJzOnsiQ29udGVudC1UeXBlIjoiYXBwbGljYXRpb24vanNvbiJ9LGJvZHk6SlNPTi5zdHJpbmdpZnkoe2Jvb2tpbmdfaWQ6Ym9va2luZy5ib29raW5nX2lkLGV4cGVjdGVkOnF9KX0pOwogICAgICAgIGF3YWl0IGxvYWRCb29raW5ncygpOwogICAgICAgIHNob3dNZXNzYWdlKCLjgq3jg6Pjg7Pjgrvjg6vjgZfjgb7jgZfjgZ/jgIIiKTsKICAgICAgfWNhdGNoKGUpe3Nob3dNZXNzYWdlKGUubWVzc2FnZSx0cnVlKTt9ZmluYWxseXtidXN5PWZhbHNlO3JlbmRlcigpO30KICAgIH07CiAgICBjYXJkLmFwcGVuZChjYW5jZWwpOwogIH0KICBpZihib29raW5nLnN0YXR1cz09PSJjb25maXJtZWQiKXsKCiAgICBjb25zdCBjb21wbGV0ZT1lbGVtZW50KAogICAgICAiYnV0dG9uIiwic2Vjb25kYXJ5IiwKICAgICAgIuODrOODg+OCueODs+OCkuWujOS6huOBmeOCiyIKICAgICk7CgogICAgY29tcGxldGUudHlwZT0iYnV0dG9uIjsKCiAgICBjb21wbGV0ZS5kaXNhYmxlZD0KICAgICAgYnVzeXx8CiAgICAgIE51bWJlcihib29raW5nLmNhbl9jb21wbGV0ZSkhPT0xOwoKICAgIGNvbXBsZXRlLm9uY2xpY2s9KCk9PnsKICAgICAgY29tcGxldGVCb29raW5nKGJvb2tpbmcpOwogICAgfTsKCiAgICBjYXJkLmFwcGVuZChjb21wbGV0ZSk7CgogICAgaWYoTnVtYmVyKGJvb2tpbmcuY2FuX2NvbXBsZXRlKSE9PTEpewoKICAgICAgY2FyZC5hcHBlbmQoCiAgICAgICAgZWxlbWVudCgKICAgICAgICAgICJwIiwibm90ZSIsCiAgICAgICAgICAi6ZaL5YKs5pmC6ZaT57WC5LqG5b6M44Gr5a6M5LqG5Yem55CG44GM44Gn44GN44G+44GZ44CCIgogICAgICAgICkKICAgICAgKTsKCiAgICB9CgogIH0KCiAgcmV0dXJuIGNhcmQ7Cgp9CgpmdW5jdGlvbiByZW5kZXIoKXsKCiAgaWYoIWxvYWRlZClyZXR1cm47CgogIHVwZGF0ZVN0YXRzKCk7CgogIGNvbnN0IGxpc3Q9JCgiYm9va2luZ0xpc3QiKTsKCiAgbGlzdC5yZXBsYWNlQ2hpbGRyZW4oKTsKCiAgJCgidXBjb21pbmdUYWIiKS5jbGFzc0xpc3QudG9nZ2xlKAogICAgImFjdGl2ZSIsbW9kZT09PSJ1cGNvbWluZyIKICApOwoKICAkKCJoaXN0b3J5VGFiIikuY2xhc3NMaXN0LnRvZ2dsZSgKICAgICJhY3RpdmUiLG1vZGU9PT0iaGlzdG9yeSIKICApOwoKICBjb25zdCBpdGVtcz1ib29raW5ncy5maWx0ZXIoYj0+CiAgICBtb2RlPT09InVwY29taW5nIgogICAgICA/aXNVcGNvbWluZyhiKQogICAgICA6IWlzVXBjb21pbmcoYikKICApOwoKICBpZihtb2RlPT09InVwY29taW5nIil7CgogICAgaXRlbXMuc29ydCgoYSxiKT0+CiAgICAgIG5ldyBEYXRlKGEuc3RhcnRfYXQpLQogICAgICBuZXcgRGF0ZShiLnN0YXJ0X2F0KQogICAgKTsKCiAgfQoKICBpZighaXRlbXMubGVuZ3RoKXsKCiAgICBsaXN0LmFwcGVuZCgKICAgICAgZWxlbWVudCgKICAgICAgICAiZGl2IiwiZW1wdHkiLAogICAgICAgIG1vZGU9PT0idXBjb21pbmciCiAgICAgICAgICA/IuePvuWcqOOAgeS7iuW+jOOBruS6iOe0hOOBr+OBguOCiuOBvuOBm+OCk+OAgiIKICAgICAgICAgIDoi5LqI57SE5bGl5q2044Gv44GC44KK44G+44Gb44KT44CCIgogICAgICApCiAgICApOwoKICAgIHJldHVybjsKCiAgfQoKICBmb3IoY29uc3QgYm9va2luZyBvZiBpdGVtcyl7CgogICAgbGlzdC5hcHBlbmQobWFrZUNhcmQoYm9va2luZykpOwoKICB9Cgp9Cgpjb25zdCBqc3ROb3c9bmV3IERhdGUoRGF0ZS5ub3coKSs5KjYwKjYwKjEwMDApLnRvSVNPU3RyaW5nKCkuc2xpY2UoMCw3KTsKJCgiZWFybmluZ01vbnRoIikudmFsdWU9anN0Tm93OwpsZXQgZWFybmluZ3NSZXF1ZXN0PTA7CmFzeW5jIGZ1bmN0aW9uIGxvYWRFYXJuaW5ncygpewogIGNvbnN0IG1vbnRoPSQoImVhcm5pbmdNb250aCIpLnZhbHVlOwogIGlmKCEvXlswLTldezR9LSgwWzEtOV18MVswLTJdKSQvLnRlc3QobW9udGgpKXJldHVybjsKICBjb25zdCByZXF1ZXN0PSsrZWFybmluZ3NSZXF1ZXN0OwogIHRyeXsKICAgIGNvbnN0IGRhdGE9YXdhaXQgYXBpKCJsZXNzb24tZWFybmluZ3M/bW9udGg9IitlbmNvZGVVUklDb21wb25lbnQobW9udGgpKTsKICAgIGlmKHJlcXVlc3QhPT1lYXJuaW5nc1JlcXVlc3QpcmV0dXJuOwogICAgJCgidW5saW1pdGVkRWFybmluZ3MiKS5oaWRkZW49ZmFsc2U7CiAgICBjb25zdCBhbW91bnQ9bj0+IsKlIisoTnVtYmVyKG4pLzEwMCkudG9Mb2NhbGVTdHJpbmcoImphLUpQIix7bWF4aW11bUZyYWN0aW9uRGlnaXRzOjJ9KTsKICAgIGNvbnN0IGxhYmVscz17c2luZ2xlOiLljZjnmboiLG1vbnRobHk0OiLmnIg05ZueIix1bmxpbWl0ZWQ6IumAmuOBhOaUvumhjCJ9OwogICAgY29uc3QgYnlQbGFuPU9iamVjdC5mcm9tRW50cmllcyhkYXRhLnJvd3MubWFwKGl0ZW09PltpdGVtLnBsYW4saXRlbV0pKTsKICAgICQoImVhcm5pbmdSZXN1bHQiKS5yZXBsYWNlQ2hpbGRyZW4oCiAgICAgIC4uLk9iamVjdC5lbnRyaWVzKGxhYmVscykubWFwKChbcGxhbixsYWJlbF0pPT5lbGVtZW50KCJkaXYiLCIiLGxhYmVsKyLvvJoiKyhieVBsYW5bcGxhbl0/LmF0dGVuZGVkX2NvdW50fHwwKSsi5Lu2IO+8jyAiK2Ftb3VudChieVBsYW5bcGxhbl0/LmFtb3VudF9odW5kcmVkdGhzfHwwKSkpLAogICAgICAuLi4oYnlQbGFuLm1vbnRobHk0X2NhbmNlbD9bZWxlbWVudCgiZGl2IiwiIiwi5pyINOWbnuOCreODo+ODs+OCu+ODq+WgsemFrO+8miIrYnlQbGFuLm1vbnRobHk0X2NhbmNlbC5jYW5jZWxsYXRpb25fY291bnQrIuS7tiDvvI8gIithbW91bnQoYnlQbGFuLm1vbnRobHk0X2NhbmNlbC5hbW91bnRfaHVuZHJlZHRocykpXTpbXSksCiAgICAgIGVsZW1lbnQoInN0cm9uZyIsIiIsIuWQiOioiCAiK2Ftb3VudChkYXRhLnRvdGFsX2h1bmRyZWR0aHMpKSk7CiAgfWNhdGNoKGUpewogICAgaWYocmVxdWVzdCE9PWVhcm5pbmdzUmVxdWVzdClyZXR1cm47CiAgICBpZihlLnN0YXR1cz09PTQwNHx8ZS5zdGF0dXM9PT00MDF8fGUuc3RhdHVzPT09NDAzKSQoInVubGltaXRlZEVhcm5pbmdzIikuaGlkZGVuPXRydWU7CiAgICBlbHNlICQoImVhcm5pbmdSZXN1bHQiKS50ZXh0Q29udGVudD0i6ZuG6KiI44KS6Kqt44G/6L6844KB44G+44Gb44KT44Gn44GX44Gf44CCIjsKICB9Cn0KJCgiZWFybmluZ01vbnRoIikuYWRkRXZlbnRMaXN0ZW5lcigiY2hhbmdlIixsb2FkRWFybmluZ3MpOwphc3luYyBmdW5jdGlvbiBsb2FkQm9va2luZ3MoKXsKCiAgbG9hZGVkPWZhbHNlOwoKICB0cnl7CgogICAgY29uc3QgcmVzdWx0PWF3YWl0IGFwaSgiYm9va2luZ3MiKTsKCiAgICBib29raW5ncz1yZXN1bHQuYm9va2luZ3N8fFtdOwogICAgdm9pZCBsb2FkRWFybmluZ3MoKTsKCiAgICBsb2FkZWQ9dHJ1ZTsKCiAgICByZW5kZXIoKTsKCiAgfWNhdGNoKGVycm9yKXsKCiAgICAkKCJ0b2RheUNvdW50IikudGV4dENvbnRlbnQ9IuKAlCI7CiAgICAkKCJ1cGNvbWluZ0NvdW50IikudGV4dENvbnRlbnQ9IuKAlCI7CiAgICAkKCJjb21wbGV0ZWRDb3VudCIpLnRleHRDb250ZW50PSLigJQiOwoKICAgIGNvbnN0IGxpc3Q9JCgiYm9va2luZ0xpc3QiKTsKCiAgICBsaXN0LnJlcGxhY2VDaGlsZHJlbigpOwoKICAgIGNvbnN0IGVtcHR5PWVsZW1lbnQoCiAgICAgICJkaXYiLCJlbXB0eSIsZXJyb3IubWVzc2FnZQogICAgKTsKCiAgICBpZigKICAgICAgZXJyb3Iuc3RhdHVzPT09NDAxfHwKICAgICAgZXJyb3Iuc3RhdHVzPT09NDAzCiAgICApewoKICAgICAgY29uc3QgbGluaz1lbGVtZW50KAogICAgICAgICJhIiwicHJpbWFyeSIsCiAgICAgICAgIuODnuOCpOODmuODvOOCuOOBuOaIu+OCiyIKICAgICAgKTsKCiAgICAgIGxpbmsuaHJlZj0iLi9hcHAuaHRtbCI7CgogICAgICBlbXB0eS5hcHBlbmQobGluayk7CgogICAgfQoKICAgIGxpc3QuYXBwZW5kKGVtcHR5KTsKCiAgfQoKfQoKZnVuY3Rpb24gc2V0QnVzeSh2YWx1ZSl7CgogIGJ1c3k9dmFsdWU7CgogICQoInJlZnJlc2hCdXR0b24iKS5kaXNhYmxlZD12YWx1ZTsKCiAgcmVuZGVyKCk7Cgp9Cgphc3luYyBmdW5jdGlvbiBzYXZlTWVldGluZ1VybCgKICBzY2hlZHVsZUlkLHZhbHVlCil7CgogIGlmKGJ1c3kpcmV0dXJuOwoKICBjb25zdCBtZWV0aW5nVXJsPXZhbHVlLnRyaW0oKTsKCiAgdHJ5ewoKICAgIGNvbnN0IHBhcnNlZD1uZXcgVVJMKG1lZXRpbmdVcmwpOwoKICAgIGlmKAogICAgICBwYXJzZWQucHJvdG9jb2whPT0iaHR0cHM6Inx8CiAgICAgIHBhcnNlZC51c2VybmFtZXx8CiAgICAgIHBhcnNlZC5wYXNzd29yZHx8CiAgICAgIG1lZXRpbmdVcmwubGVuZ3RoPjIwMDAKICAgICl7CgogICAgICB0aHJvdyBuZXcgRXJyb3IoIkludmFsaWQgVVJMIik7CgogICAgfQoKICB9Y2F0Y2h7CgogICAgc2hvd01lc3NhZ2UoCiAgICAgICJodHRwc+OBi+OCieWni+OBvuOCi+ato+OBl+OBhFVSTOOCkuWFpeWKm+OBl+OBpuOBj+OBoOOBleOBhOOAgiIsCiAgICAgIHRydWUKICAgICk7CgogICAgcmV0dXJuOwoKICB9CgogIHNldEJ1c3kodHJ1ZSk7CgogIHNob3dNZXNzYWdlKCLkv53lrZjjgZfjgabjgYTjgb7jgZnigKYiKTsKCiAgdHJ5ewoKICAgIGF3YWl0IGFwaSgibWVldGluZy11cmwiLHsKCiAgICAgIG1ldGhvZDoiUE9TVCIsCgogICAgICBoZWFkZXJzOnsKICAgICAgICAiQ29udGVudC1UeXBlIjoiYXBwbGljYXRpb24vanNvbiIKICAgICAgfSwKCiAgICAgIGJvZHk6SlNPTi5zdHJpbmdpZnkoewogICAgICAgIHNjaGVkdWxlX2lkOnNjaGVkdWxlSWQsCiAgICAgICAgbWVldGluZ191cmw6bWVldGluZ1VybAogICAgICB9KQoKICAgIH0pOwoKICAgIHNob3dNZXNzYWdlKAogICAgICAi5Y+C5YqgVVJM44KS5L+d5a2Y44GX44G+44GX44Gf44CCIgogICAgKTsKCiAgICBhd2FpdCBsb2FkQm9va2luZ3MoKTsKCiAgfWNhdGNoKGVycm9yKXsKCiAgICBzaG93TWVzc2FnZShlcnJvci5tZXNzYWdlLHRydWUpOwoKICB9ZmluYWxseXsKCiAgICBzZXRCdXN5KGZhbHNlKTsKCiAgfQoKfQoKYXN5bmMgZnVuY3Rpb24gY29tcGxldGVCb29raW5nKGJvb2tpbmcpewoKICBpZihidXN5KXJldHVybjsKCiAgY29uc3QgY29uZmlybWVkPXdpbmRvdy5jb25maXJtKAogICAgYm9va2luZy5jdXN0b21lcl9uYW1lKyIg5qeYXG4iKwogICAgYm9va2luZy50aXRsZSsiXG5cbiIrCiAgICAi5Y+X6Kyb5riI44G/44Go44GX44Gm55m76Yyy44GX44G+44GZ44GL77yfIgogICk7CgogIGlmKCFjb25maXJtZWQpcmV0dXJuOwoKICBzZXRCdXN5KHRydWUpOwoKICBzaG93TWVzc2FnZSgi5a6M5LqG5Yem55CG5Lit4oCmIik7CgogIHRyeXsKCiAgICBhd2FpdCBhcGkoImJvb2tpbmctY29tcGxldGUiLHsKCiAgICAgIG1ldGhvZDoiUE9TVCIsCgogICAgICBoZWFkZXJzOnsKICAgICAgICAiQ29udGVudC1UeXBlIjoiYXBwbGljYXRpb24vanNvbiIKICAgICAgfSwKCiAgICAgIGJvZHk6SlNPTi5zdHJpbmdpZnkoewogICAgICAgIGJvb2tpbmdfaWQ6Ym9va2luZy5ib29raW5nX2lkCiAgICAgIH0pCgogICAgfSk7CgogICAgbW9kZT0iaGlzdG9yeSI7CgogICAgc2hvd01lc3NhZ2UoCiAgICAgICLjg6zjg4Pjgrnjg7PjgpLlrozkuobjgZfjgb7jgZfjgZ/jgIIiCiAgICApOwoKICAgIGF3YWl0IGxvYWRCb29raW5ncygpOwoKICB9Y2F0Y2goZXJyb3IpewoKICAgIHNob3dNZXNzYWdlKGVycm9yLm1lc3NhZ2UsdHJ1ZSk7CgogIH1maW5hbGx5ewoKICAgIHNldEJ1c3koZmFsc2UpOwoKICB9Cgp9CgokKCJ1cGNvbWluZ1RhYiIpLm9uY2xpY2s9KCk9PnsKCiAgaWYoYnVzeSlyZXR1cm47CgogIG1vZGU9InVwY29taW5nIjsKCiAgcmVuZGVyKCk7Cgp9OwoKJCgiaGlzdG9yeVRhYiIpLm9uY2xpY2s9KCk9PnsKCiAgaWYoYnVzeSlyZXR1cm47CgogIG1vZGU9Imhpc3RvcnkiOwoKICByZW5kZXIoKTsKCn07CgokKCJyZWZyZXNoQnV0dG9uIikub25jbGljaz1hc3luYygpPT57CgogIGlmKGJ1c3kpcmV0dXJuOwoKICBzZXRCdXN5KHRydWUpOwoKICBzaG93TWVzc2FnZSgiIik7CgogIHRyeXsKCiAgICBhd2FpdCBsb2FkQm9va2luZ3MoKTsKCiAgfWZpbmFsbHl7CgogICAgc2V0QnVzeShmYWxzZSk7CgogIH0KCn07Cgpsb2FkQm9va2luZ3MoKTsKCjwvc2NyaXB0PgoKPC9ib2R5Pgo8L2h0bWw+Cg=="],"/instructor-dashboard.html":["text/html; charset=utf-8","IDwhRE9DVFlQRSBodG1sPgo8aHRtbCBsYW5nPSJqYSI+CjxoZWFkPgo8bWV0YSBjaGFyc2V0PSJVVEYtOCI+CjxtZXRhIG5hbWU9InZpZXdwb3J0IiBjb250ZW50PSJ3aWR0aD1kZXZpY2Utd2lkdGgsaW5pdGlhbC1zY2FsZT0xIj4KPHRpdGxlPkluc3RydWN0b3IncyBSb29tIHwgbGluZW48L3RpdGxlPgo8bGluayBocmVmPSJodHRwczovL2ZvbnRzLmdvb2dsZWFwaXMuY29tL2NzczI/ZmFtaWx5PVNoaXBwb3JpK01pbmNobzp3Z2h0QDQwMDs1MDA7NjAwJmZhbWlseT1Ob3RvK1NhbnMrSlA6d2dodEA0MDA7NTAwJmRpc3BsYXk9c3dhcCIgcmVsPSJzdHlsZXNoZWV0Ij4KPHN0eWxlPgoqe2JveC1zaXppbmc6Ym9yZGVyLWJveH0KYm9keXttYXJnaW46MDtiYWNrZ3JvdW5kOiNlZmVkZTY7Y29sb3I6IzYyNWU1MDtmb250LWZhbWlseTonTm90byBTYW5zIEpQJyxzYW5zLXNlcmlmO2ZvbnQtc2l6ZToxNHB4O2xpbmUtaGVpZ2h0OjEuOX0KbWFpbnttYXgtd2lkdGg6NTQwcHg7bWFyZ2luOmF1dG87cGFkZGluZzoyNHB4IDIwcHggMTAwcHh9CmhlYWRlcnt0ZXh0LWFsaWduOmNlbnRlcjtwYWRkaW5nOjMwcHggMH0KLmxvZ297Zm9udC1mYW1pbHk6R2VvcmdpYSxzZXJpZjtmb250LXNpemU6NDJweDtsZXR0ZXItc3BhY2luZzo1cHh9Ci5zdWJ7Zm9udC1zaXplOjEwcHg7bGV0dGVyLXNwYWNpbmc6NHB4fQouaGVyb3twYWRkaW5nOjI4cHggMH0KaDEsaDJ7Zm9udC1mYW1pbHk6J1NoaXBwb3JpIE1pbmNobycsc2VyaWY7Zm9udC13ZWlnaHQ6NTAwfQpoMXtmb250LXNpemU6MzBweDttYXJnaW46MH0KaDJ7Zm9udC1zaXplOjIxcHh9Ci5jYXJke2JhY2tncm91bmQ6I2ZjZmFmNjtib3JkZXItcmFkaXVzOjI0cHg7cGFkZGluZzoyNXB4O21hcmdpbi1ib3R0b206MThweH0KLmNhcHRpb257Zm9udC1zaXplOjExcHg7bGV0dGVyLXNwYWNpbmc6MnB4O2NvbG9yOiM5MThjN2V9Ci5zdGF0c3tkaXNwbGF5OmdyaWQ7Z3JpZC10ZW1wbGF0ZS1jb2x1bW5zOjFmciAxZnI7Z2FwOjEycHh9Ci5zdGF0e2JhY2tncm91bmQ6I2U4ZTdkZDtib3JkZXItcmFkaXVzOjE2cHg7cGFkZGluZzoyMHB4O3RleHQtYWxpZ246Y2VudGVyfQoubnVtYmVye2ZvbnQtZmFtaWx5Okdlb3JnaWEsc2VyaWY7Zm9udC1zaXplOjI4cHh9CmJ1dHRvbiwuYnV0dG9ue2Rpc3BsYXk6YmxvY2s7d2lkdGg6MTAwJTtib3JkZXI6MDtib3JkZXItcmFkaXVzOjEycHg7cGFkZGluZzoxN3B4O2JhY2tncm91bmQ6IzkyOWI4NTtjb2xvcjp3aGl0ZTtmb250OmluaGVyaXQ7dGV4dC1hbGlnbjpjZW50ZXI7dGV4dC1kZWNvcmF0aW9uOm5vbmU7Y3Vyc29yOnBvaW50ZXJ9CmJ1dHRvbjpkaXNhYmxlZHtvcGFjaXR5Oi41NTtjdXJzb3I6ZGVmYXVsdH0KLm1lbnV7ZGlzcGxheTpmbGV4O2p1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuO2FsaWduLWl0ZW1zOmNlbnRlcjtwYWRkaW5nOjE5cHggMDtib3JkZXItYm90dG9tOjFweCBzb2xpZCAjZTdlM2RifQoubWVudTpsYXN0LWNoaWxke2JvcmRlci1ib3R0b206MH0KLm1lbnUgc21hbGx7Y29sb3I6Izk5OTQ4Nztmb250LXNpemU6MTFweH0KYXtjb2xvcjojODU4ZDc2fQpmb290ZXJ7dGV4dC1hbGlnbjpjZW50ZXI7cGFkZGluZzozMHB4IDA7bGV0dGVyLXNwYWNpbmc6M3B4O2ZvbnQtc2l6ZToxMXB4fQpbaGlkZGVuXXtkaXNwbGF5Om5vbmUhaW1wb3J0YW50fQo8L3N0eWxlPgo8L2hlYWQ+Cjxib2R5Pgo8bWFpbj4KPGhlYWRlcj4KPGRpdiBjbGFzcz0ibG9nbyI+bGluZW48L2Rpdj4KPGRpdiBjbGFzcz0ic3ViIj5ZT0dBICYgRElFVDwvZGl2Pgo8L2hlYWRlcj4KCjxzZWN0aW9uIGlkPSJub3RpY2UiIGNsYXNzPSJjYXJkIj4KPHAgaWQ9Im1lc3NhZ2UiPuODreOCsOOCpOODs+aDheWgseOCkueiuuiqjeOBl+OBpuOBhOOBvuOBmS4uLjwvcD4KPGEgaHJlZj0iLi9hcHAuaHRtbCI+5Lya5ZOh44Ot44Kw44Kk44Oz44G4PC9hPgo8YnI+CjxhIGhyZWY9Ii4vaW5zdHJ1Y3Rvci5odG1sIj7orJvluKvnmbvpjLLjg7vlr6nmn7vnirbms4Hjgbg8L2E+Cjwvc2VjdGlvbj4KCjxzZWN0aW9uIGlkPSJkYXNoYm9hcmQiIGhpZGRlbj4KPGRpdiBjbGFzcz0iaGVybyI+CjxkaXYgY2xhc3M9ImNhcHRpb24iPklOU1RSVUNUT1InUyBST09NPC9kaXY+CjxoMSBpZD0ibmFtZSI+PC9oMT4KPHA+44GC44Gq44Gf44KJ44GX44GE44Oo44Ks44KS44CB5bGK44GR44KL44CCPC9wPgo8L2Rpdj4KCjxkaXYgY2xhc3M9ImNhcmQiPgo8ZGl2IGNsYXNzPSJjYXB0aW9uIj5ZT1VSIEFDVElWSVRZPC9kaXY+CjxoMj7mtLvli5Xnirbms4E8L2gyPgo8ZGl2IGNsYXNzPSJzdGF0cyI+Cgo8ZGl2IGNsYXNzPSJzdGF0Ij4KPGRpdj7mnKzml6Xjga7kuojntIQ8L2Rpdj4KPGRpdiBjbGFzcz0ibnVtYmVyIiBpZD0idG9kYXlDb3VudCI+4oCVPC9kaXY+CjwvZGl2PgoKPGRpdiBjbGFzcz0ic3RhdCI+CjxkaXY+5LuK5b6M44Gu5LqI57SEPC9kaXY+CjxkaXYgY2xhc3M9Im51bWJlciIgaWQ9InVwY29taW5nQ291bnQiPuKAlTwvZGl2Pgo8L2Rpdj4KCjxkaXYgY2xhc3M9InN0YXQiPgo8ZGl2PuWPl+ism+WujOS6hjwvZGl2Pgo8ZGl2IGNsYXNzPSJudW1iZXIiIGlkPSJjb21wbGV0ZWRDb3VudCI+4oCVPC9kaXY+CjwvZGl2PgoKPGRpdiBjbGFzcz0ic3RhdCI+CjxkaXY+5LuK5pyI44Gu6Kyb5bir5aCx6YWs77yI5pqr5a6a77yJPC9kaXY+CjxkaXYgY2xhc3M9Im51bWJlciIgaWQ9InNldHRsZW1lbnRDdXJyZW50IiBzdHlsZT0iZm9udC1zaXplOjE2cHg7Ij7igJU8L2Rpdj4KPC9kaXY+Cgo8L2Rpdj4KPC9kaXY+Cgo8ZGl2IGNsYXNzPSJjYXJkIj4KPGRpdiBjbGFzcz0iY2FwdGlvbiI+TEVTU09OIE1BTkFHRU1FTlQ8L2Rpdj4KPGgyPuODrOODg+OCueODs+euoeeQhjwvaDI+CjxidXR0b24gdHlwZT0iYnV0dG9uIiBvbmNsaWNrPSJsb2NhdGlvbi5ocmVmPScuL2xlc3Nvbi1jcmVhdGUuaHRtbCciPu+8iyDmlrDjgZfjgYTjg6zjg4Pjgrnjg7PjgpLkvZzmiJA8L2J1dHRvbj4KPGRpdiBjbGFzcz0ibWVudSI+54Sh5paZ5L2T6aiT44Os44OD44K544OzIDxzbWFsbD7mupblgpnkuK08L3NtYWxsPjwvZGl2Pgo8ZGl2IGNsYXNzPSJtZW51Ij7jg5Hjg7zjgr3jg4rjg6vjg6jjgqwgPHNtYWxsPua6luWCmeS4rTwvc21hbGw+PC9kaXY+CjxkaXYgY2xhc3M9Im1lbnUiPuOCsOODq+ODvOODl+ODrOODg+OCueODsyA8c21hbGw+5rqW5YKZ5LitPC9zbWFsbD48L2Rpdj4KPGRpdiBjbGFzcz0ibWVudSI+44OA44Kk44Ko44OD44OI5oyH5bCOIDxzbWFsbD7mupblgpnkuK08L3NtYWxsPjwvZGl2Pgo8ZGl2IGNsYXNzPSJtZW51Ij7mnIjpoY3liLbjg6zjg4Pjgrnjg7MgPHNtYWxsPua6luWCmeS4rTwvc21hbGw+PC9kaXY+CjwvZGl2PgoKPGRpdiBjbGFzcz0iY2FyZCI+CjxkaXYgY2xhc3M9ImNhcHRpb24iPk1ZIFdPUks8L2Rpdj4KPGgyPuism+W4q+ODoeODi+ODpeODvDwvaDI+CjxkaXYgY2xhc3M9Im1lbnUiPjxhIGhyZWY9Ii4vc2NoZWR1bGUuaHRtbCIgc3R5bGU9ImRpc3BsYXk6ZmxleDtqdXN0aWZ5LWNvbnRlbnQ6c3BhY2UtYmV0d2VlbjthbGlnbi1pdGVtczpjZW50ZXI7d2lkdGg6MTAwJTt0ZXh0LWRlY29yYXRpb246bm9uZTtjb2xvcjppbmhlcml0OyI+44K544Kx44K444Ol44O844Or566h55CGIDxzcGFuPuKAujwvc3Bhbj48L2E+PC9kaXY+CgogPGRpdiBjbGFzcz0ibWVudSI+PGEgaHJlZj0iLi9pbnN0cnVjdG9yLWJvb2tpbmdzLmh0bWwiIHN0eWxlPSJkaXNwbGF5OmZsZXg7anVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47YWxpZ24taXRlbXM6Y2VudGVyO3dpZHRoOjEwMCU7dGV4dC1kZWNvcmF0aW9uOm5vbmU7Y29sb3I6aW5oZXJpdDsiPuS6iOe0hOODu+eUn+W+kueuoeeQhiA8c3Bhbj7igLo8L3NwYW4+PC9hPjwvZGl2Pgo8ZGl2IGNsYXNzPSJtZW51IiBpZD0ic2V0dGxlbWVudE1lbnUiIGhpZGRlbj48YSBocmVmPSIjc2V0dGxlbWVudENhcmQiIHN0eWxlPSJkaXNwbGF5OmZsZXg7anVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47d2lkdGg6MTAwJTtjb2xvcjppbmhlcml0O3RleHQtZGVjb3JhdGlvbjpub25lIj7mnIjmnKvloLHphazjg7vnsr7nrpfmmI7ntLAgPHNwYW4+4oC6PC9zcGFuPjwvYT48L2Rpdj4KPGRpdiBjbGFzcz0ibWVudSI+CjxhIGhyZWY9Ii4vaW5zdHJ1Y3Rvci5odG1sIj7orJvluKvjg5fjg63jg5XjgqPjg7zjg6vjg7vlr6nmn7vnirbms4E8L2E+CjxzcGFuPuKAujwvc3Bhbj4KPC9kaXY+CjwvZGl2PgoKPHNlY3Rpb24gY2xhc3M9ImNhcmQiIGlkPSJzZXR0bGVtZW50Q2FyZCIgaGlkZGVuPgo8ZGl2IGNsYXNzPSJjYXB0aW9uIj5NT05USExZIEVBUk5JTkdTPC9kaXY+PGgyPuaciOacq+WgsemFrOODu+eyvueul+aYjue0sDwvaDI+CjxsYWJlbCBmb3I9InNldHRsZW1lbnRNb250aCI+5a++6LGh5pyI77yI5pel5pys5pmC6ZaT77yJPC9sYWJlbD4KPGlucHV0IGlkPSJzZXR0bGVtZW50TW9udGgiIHR5cGU9Im1vbnRoIiBtaW49IjIwMDAtMDEiIG1heD0iMjA5OS0xMiI+CjxwIGlkPSJzZXR0bGVtZW50U3RhdHVzIiByb2xlPSJzdGF0dXMiPjwvcD4KPGRpdiBpZD0ic2V0dGxlbWVudFJvd3MiPjwvZGl2Pgo8cCBzdHlsZT0iZm9udC1zaXplOjEycHg7Y29sb3I6IzZiNzQ2MSI+5pyI5pyr57eg44KB44O757+M5pyIMTXml6XpgIHph5HkuojlrprjgILpgIHph5Hjga/pioDooYzlj6Pluqfjgbjjga7lhaXph5HjgajnlbDjgarjgorjgb7jgZnjgILmnKrnorrlrprjga7ph5HpoY3jga/mlK/miZXnorrlrprjgafjga/jgYLjgorjgb7jgZvjgpPjgII8L3A+Cjwvc2VjdGlvbj4KPHNjcmlwdD4KKGZ1bmN0aW9uKCl7CiBjb25zdCBnZXQ9aWQ9PmRvY3VtZW50LmdldEVsZW1lbnRCeUlkKGlkKSwgbW9udGg9Z2V0KCJzZXR0bGVtZW50TW9udGgiKSwgY2FyZD1nZXQoInNldHRsZW1lbnRDYXJkIiksIG1lbnU9Z2V0KCJzZXR0bGVtZW50TWVudSIpLCBzdGF0dXM9Z2V0KCJzZXR0bGVtZW50U3RhdHVzIiksIHJvd3M9Z2V0KCJzZXR0bGVtZW50Um93cyIpOwogY29uc3QgbGFiZWxzPXtzaW5nbGU6IuWNmOeZuuODrOODg+OCueODsyIsbW9udGhseTQ6IuaciDTlm57jg6zjg4Pjgrnjg7MiLHVubGltaXRlZDoi6YCa44GE5pS+6aGMIixtb250aGx5NF9jYW5jZWw6IuaciDTlm57jgq3jg6Pjg7Pjgrvjg6vloLHphawifTsKIGNvbnN0IHN0YXRlcz17cHJldmlldzoi5pqr5a6a6ZuG6KiI77yI5pyq56K65a6a77yJIixyZXZpZXc6IumBi+WWtueiuuiqjeS4reODu+mAgemHkeS/neeVmSIsZmluYWxpemVkOiLloLHphaznorrlrprjg7vmnKrpgIHph5EiLGFwcHJvdmVkOiLpgIHph5Hmib/oqo3muIjjgb/jg7vmnKrpgIHph5EiLHJlY29uY2lsaW5nOiLpgIHph5HntZDmnpzjga7nhaflkIjkuK0iLHNlbnQ6IlN0cmlwZemAgemHkea4iOOBv++8iOmKgOihjOWFpemHkeacqueiuuiqje+8iSIsc2VudF9yZXZpZXc6IumAgemHkea4iOOBv+ODu+mBi+WWtueiuuiqjeS4rSIsY2FycmllZDoi5YWo6aGN44KS5qyh5Zue44G457mw6LaKIn07CiBjb25zdCB5ZW49dj0+TnVtYmVyLmlzU2FmZUludGVnZXIodik/J8KlJysodi8xMDApLnRvTG9jYWxlU3RyaW5nKCJqYS1KUCIse21pbmltdW1GcmFjdGlvbkRpZ2l0czp2JTEwMD8yOjAsbWF4aW11bUZyYWN0aW9uRGlnaXRzOjJ9KTon5pyq56K65a6aJzsKIGNvbnN0IHJvdz0obGFiZWwsdmFsdWUpPT57Y29uc3QgZD1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJkaXYiKTtkLmNsYXNzTmFtZT0ibWVudSI7Y29uc3QgbD1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJzcGFuIiksIHI9ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgic3Ryb25nIik7bC50ZXh0Q29udGVudD1sYWJlbDtyLnRleHRDb250ZW50PXZhbHVlO2QuYXBwZW5kKGwscik7cm93cy5hcHBlbmQoZCk7fTsKIGxldCByZXE9MDsKIGNvbnN0IGN1cnJlbnQ9bmV3IEludGwuRGF0ZVRpbWVGb3JtYXQoInN2LVNFIix7eWVhcjoibnVtZXJpYyIsbW9udGg6IjItZGlnaXQiLHRpbWVab25lOiJBc2lhL1Rva3lvIn0pLmZvcm1hdChuZXcgRGF0ZSgpKTsKIG1vbnRoLnZhbHVlPWN1cnJlbnQ7CiBhc3luYyBmdW5jdGlvbiBsb2FkKCl7CiAgY29uc3Qgbj0rK3JlcTtyb3dzLnJlcGxhY2VDaGlsZHJlbigpO3N0YXR1cy50ZXh0Q29udGVudD0i6Kqt44G/6L6844G/5LitIjsKICB0cnl7CiAgIGNvbnN0IHJlc3BvbnNlPWF3YWl0IGZldGNoKCIvYXBpL2luc3RydWN0b3IvbW9udGhseS1zZXR0bGVtZW50P21vbnRoPSIrZW5jb2RlVVJJQ29tcG9uZW50KG1vbnRoLnZhbHVlKSx7Y3JlZGVudGlhbHM6InNhbWUtb3JpZ2luIixjYWNoZToibm8tc3RvcmUifSk7CiAgIGlmKG4hPT1yZXEpcmV0dXJuOwogICBpZighcmVzcG9uc2Uub2spe2lmKHJlc3BvbnNlLnN0YXR1cz09PTQwMXx8cmVzcG9uc2Uuc3RhdHVzPT09NDAzfHxyZXNwb25zZS5zdGF0dXM9PT00MDR8fHJlc3BvbnNlLnN0YXR1cz09PTUwMyl7Y2FyZC5oaWRkZW49dHJ1ZTttZW51LmhpZGRlbj10cnVlO3JldHVybjt9dGhyb3cgbmV3IEVycm9yKCk7fQogICBjb25zdCBkPWF3YWl0IHJlc3BvbnNlLmpzb24oKTtpZihuIT09cmVxKXJldHVybjsKICAgY2FyZC5oaWRkZW49ZmFsc2U7bWVudS5oaWRkZW49ZmFsc2U7c3RhdHVzLnRleHRDb250ZW50PXN0YXRlc1tkLnN0YXR1c118fCLpgYvllrbnorroqo3kuK0iOwogICByb3coIuW9k+aciOWgsemFrO+8iOmbhuioiO+8iSIseWVuKGQua25vd25faHVuZHJlZHRocykpOwogICByb3coIueiuuWumuWgsemFrCIseWVuKGQuZWFybmVkX2h1bmRyZWR0aHMpKTtyb3coIuWJjeWbnuOBi+OCieOBruerr+aVsCIseWVuKGQucHJpb3JfY2FycnlfaHVuZHJlZHRocykpOwogICByb3coIumAgemHkemhjSIsTnVtYmVyLmlzU2FmZUludGVnZXIoZC5wYXlvdXRfeWVuKT95ZW4oZC5wYXlvdXRfeWVuKjEwMCk6IuacqueiuuWumiIpOwogICByb3coIuasoeWbnuOBuOOBruerr+aVsCIseWVuKGQubmV4dF9jYXJyeV9odW5kcmVkdGhzKSk7cm93KCLpgIHph5Hkuojlrprml6UiLGQuZHVlX2pzdHx8IuacqueiuuWumiIpOwogICByb3coIumAgemHkeWFiOeZu+mMsiIsZC5kZXN0aW5hdGlvbl9zdGF0dXM9PT0ibWFwcGVkIj8i55m76Yyy5riI44G/77yI6YCB6YeR55u05YmN44Gr5YaN56K66KqN77yJIjoi5pyq56K66KqNIik7CiAgIGlmKGQucmV2aWV3X2NvdW50fHxkLmxhdGVfY291bnR8fGQucHJpb3JfcmV2aWV3X2NvdW50KXJvdygi6YGL5Za256K66KqNIiwi56K66KqN44GM5b+F6KaB44Gq6KiY6Yyy44GC44KKIik7CiAgIGZvcihjb25zdCBsaW5lIG9mIGQubGluZXN8fFtdKXJvdyhsaW5lLmRheSsiICIrKGxhYmVsc1tsaW5lLnNvdXJjZV18fCLloLHphawiKSx5ZW4obGluZS5hbW91bnRfaHVuZHJlZHRocykpOwogICBpZihtb250aC52YWx1ZT09PWN1cnJlbnQpZ2V0KCJzZXR0bGVtZW50Q3VycmVudCIpLnRleHRDb250ZW50PXllbihkLmtub3duX2h1bmRyZWR0aHMpOwogIH1jYXRjaHtpZihuPT09cmVxKXtzdGF0dXMudGV4dENvbnRlbnQ9IumbhuioiOaDheWgseOCkuWPluW+l+OBp+OBjeOBvuOBm+OCk+OBp+OBl+OBn+OAgiI7cm93cy5yZXBsYWNlQ2hpbGRyZW4oKTt9fQogfQogbW9udGguYWRkRXZlbnRMaXN0ZW5lcigiY2hhbmdlIixsb2FkKTsgbG9hZCgpOwp9KSgpOwo8L3NjcmlwdD4KCjxidXR0b24gaWQ9ImxvZ291dCI+44Ot44Kw44Ki44Km44OIPC9idXR0b24+Cjwvc2VjdGlvbj4KCjxmb290ZXI+Ck1ha2UgdGltZSBmb3IgeW91cnNlbGYuCjxicj48YnI+CjxhIGhyZWY9Ii4vIj7jg4jjg4Pjg5fjg5rjg7zjgrjjgbjmiLvjgos8L2E+CjwvZm9vdGVyPgo8L21haW4+Cgo8c2NyaXB0Pgpjb25zdCAkID0gaWQgPT4gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoaWQpOwoKYXN5bmMgZnVuY3Rpb24gaW5pdGlhbGl6ZSgpewogdHJ5ewogIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgZmV0Y2goJy9hcGkvaW5zdHJ1Y3Rvci9kYXNoYm9hcmQnLHsKICAgY3JlZGVudGlhbHM6J3NhbWUtb3JpZ2luJywKICAgY2FjaGU6J25vLXN0b3JlJwogIH0pOwogIGlmKCFyZXNwb25zZS5vayl7CiAgICQoJ21lc3NhZ2UnKS50ZXh0Q29udGVudCA9CiAgICByZXNwb25zZS5zdGF0dXM9PT00MDEKICAgID8gJ+ODreOCsOOCpOODs+OBl+OBpuOBj+OBoOOBleOBhOOAgicKICAgIDogcmVzcG9uc2Uuc3RhdHVzPT09NDAzCiAgICA/ICfmib/oqo3muIjjgb/jga7orJvluKvjga7jgb/jgZTliKnnlKjjgYTjgZ/jgaDjgZHjgb7jgZnjgIInCiAgICA6ICforJvluKvjg5rjg7zjgrjjga7mjqXntprmqZ/og73jga/mupblgpnkuK3jgafjgZnjgIInOwogICByZXR1cm47CiAgfQogIGNvbnN0IGRhdGEgPSBhd2FpdCByZXNwb25zZS5qc29uKCk7CiAgJCgnbmFtZScpLnRleHRDb250ZW50ID0gZGF0YS5uYW1lICsgJyDmp5gnOwogICQoJ25vdGljZScpLmhpZGRlbiA9IHRydWU7CiAgJCgnZGFzaGJvYXJkJykuaGlkZGVuID0gZmFsc2U7CiB9Y2F0Y2goZXJyb3IpewogICQoJ21lc3NhZ2UnKS50ZXh0Q29udGVudCA9ICfmjqXntprjgafjgY3jgb7jgZvjgpPjgafjgZfjgZ/jgIInOwogfQp9CgokKCdsb2dvdXQnKS5vbmNsaWNrID0gYXN5bmMgKCk9PnsKIHRyeXsKICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGZldGNoKCcvYXBpL2xvZ291dCcsewogICBtZXRob2Q6J1BPU1QnLAogICBjcmVkZW50aWFsczonc2FtZS1vcmlnaW4nLAogICBoZWFkZXJzOnsnQ29udGVudC1UeXBlJzonYXBwbGljYXRpb24vanNvbid9LAogICBib2R5Oid7fScKICB9KTsKICBpZighcmVzcG9uc2Uub2spdGhyb3cgbmV3IEVycm9yKCk7CiAgbG9jYXRpb24uaHJlZj0nLi9hcHAuaHRtbCc7CiB9Y2F0Y2goZXJyb3IpewogIGFsZXJ0KCfjg63jgrDjgqLjgqbjg4jjgafjgY3jgb7jgZvjgpPjgafjgZfjgZ/jgIInKTsKIH0KfTsKCmluaXRpYWxpemUoKTsKPC9zY3JpcHQ+CjxzY3JpcHQ+Cihhc3luYyBmdW5jdGlvbigpewoKICB0cnl7CgogICAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBmZXRjaCgKICAgICAgIi9hcGkvaW5zdHJ1Y3Rvci9ib29raW5ncyIsCiAgICAgIHsKICAgICAgICBjcmVkZW50aWFsczoic2FtZS1vcmlnaW4iLAogICAgICAgIGNhY2hlOiJuby1zdG9yZSIKICAgICAgfQogICAgKTsKCiAgICBpZighcmVzcG9uc2Uub2spcmV0dXJuOwoKICAgIGNvbnN0IGRhdGEgPSBhd2FpdCByZXNwb25zZS5qc29uKCk7CgogICAgY29uc3QgYm9va2luZ3MgPSBkYXRhLmJvb2tpbmdzIHx8IFtdOwoKICAgIGNvbnN0IGRhdGVLZXkgPSB2YWx1ZSA9PgogICAgICBuZXcgSW50bC5EYXRlVGltZUZvcm1hdCgiamEtSlAiLHsKICAgICAgICB0aW1lWm9uZToiQXNpYS9Ub2t5byIsCiAgICAgICAgeWVhcjoibnVtZXJpYyIsCiAgICAgICAgbW9udGg6IjItZGlnaXQiLAogICAgICAgIGRheToiMi1kaWdpdCIKICAgICAgfSkuZm9ybWF0KG5ldyBEYXRlKHZhbHVlKSk7CgogICAgY29uc3QgdG9kYXkgPSBkYXRlS2V5KERhdGUubm93KCkpOwoKICAgIGNvbnN0IHRvZGF5Q291bnQgPSBib29raW5ncy5maWx0ZXIoYiA9PgogICAgICBiLnN0YXR1cyAhPT0gImNhbmNlbGxlZCIgJiYKICAgICAgZGF0ZUtleShiLnN0YXJ0X2F0KSA9PT0gdG9kYXkKICAgICkubGVuZ3RoOwoKICAgIGNvbnN0IHVwY29taW5nQ291bnQgPSBib29raW5ncy5maWx0ZXIoYiA9PgogICAgICBiLnN0YXR1cyA9PT0gImNvbmZpcm1lZCIgJiYKICAgICAgbmV3IERhdGUoYi5zdGFydF9hdCkuZ2V0VGltZSgpICsKICAgICAgTnVtYmVyKGIuZHVyYXRpb24pKjYwMDAwID4gRGF0ZS5ub3coKQogICAgKS5sZW5ndGg7CgogICAgY29uc3QgY29tcGxldGVkQ291bnQgPSBib29raW5ncy5maWx0ZXIoYiA9PgogICAgICBiLnN0YXR1cyA9PT0gImNvbXBsZXRlZCIKICAgICkubGVuZ3RoOwoKICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCJ0b2RheUNvdW50IikKICAgICAgLnRleHRDb250ZW50ID0gdG9kYXlDb3VudCArICIg5Lu2IjsKCiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgidXBjb21pbmdDb3VudCIpCiAgICAgIC50ZXh0Q29udGVudCA9IHVwY29taW5nQ291bnQgKyAiIOS7tiI7CgogICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoImNvbXBsZXRlZENvdW50IikKICAgICAgLnRleHRDb250ZW50ID0gY29tcGxldGVkQ291bnQgKyAiIOS7tiI7CgogIH1jYXRjaChlcnJvcil7CgogICAgY29uc29sZS5lcnJvcihlcnJvcik7CgogIH0KCn0pKCk7Cjwvc2NyaXB0PjxzdHlsZT4KCi5saW5lbi1ub3RpZmljYXRpb24tYmVsbHsKICBwb3NpdGlvbjpmaXhlZDsKICB0b3A6Y2FsYygxOHB4ICsgZW52KHNhZmUtYXJlYS1pbnNldC10b3ApKTsKICByaWdodDoyMHB4OwogIHotaW5kZXg6MTAwOwogIHdpZHRoOjQ2cHg7CiAgaGVpZ2h0OjQ2cHg7CiAgYm9yZGVyLXJhZGl1czo1MCU7CiAgYmFja2dyb3VuZDojZmFmOWY1OwogIGJvcmRlcjoxcHggc29saWQgI2RlZGRkNTsKICBjb2xvcjojNzI3YjY1OwogIGRpc3BsYXk6ZmxleDsKICBhbGlnbi1pdGVtczpjZW50ZXI7CiAganVzdGlmeS1jb250ZW50OmNlbnRlcjsKICB0ZXh0LWRlY29yYXRpb246bm9uZTsKICBib3gtc2hhZG93OjAgM3B4IDEycHggcmdiYSgwLDAsMCwuMDYpOwp9CgoubGluZW4tbm90aWZpY2F0aW9uLWJhZGdlewogIHBvc2l0aW9uOmFic29sdXRlOwogIHRvcDotNXB4OwogIHJpZ2h0Oi01cHg7CiAgbWluLXdpZHRoOjIwcHg7CiAgaGVpZ2h0OjIwcHg7CiAgcGFkZGluZzowIDVweDsKICBib3JkZXItcmFkaXVzOjIwcHg7CiAgYmFja2dyb3VuZDojYTk3ZDczOwogIGNvbG9yOndoaXRlOwogIGZvbnQtc2l6ZToxMXB4OwogIGxpbmUtaGVpZ2h0OjIwcHg7CiAgdGV4dC1hbGlnbjpjZW50ZXI7Cn0KCi5saW5lbi1ub3RpZmljYXRpb24tYmFkZ2VbaGlkZGVuXXsKICBkaXNwbGF5Om5vbmU7Cn0KCi5saW5lbi1ub3RpZmljYXRpb24tbWVudXsKICBkaXNwbGF5OmZsZXg7CiAgYWxpZ24taXRlbXM6Y2VudGVyOwogIGp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOwogIGdhcDoxMnB4OwogIHBhZGRpbmc6MThweDsKICBtYXJnaW46MTRweCAwOwogIGJhY2tncm91bmQ6I2ZhZjlmNTsKICBib3JkZXI6MXB4IHNvbGlkICNkZWRkZDU7CiAgYm9yZGVyLXJhZGl1czoxNHB4OwogIGNvbG9yOiM2MjVlNTA7CiAgdGV4dC1kZWNvcmF0aW9uOm5vbmU7Cn0KCi5saW5lbi1ub3RpZmljYXRpb24tbGFiZWx7CiAgZGlzcGxheTpmbGV4OwogIGZsZXgtZGlyZWN0aW9uOmNvbHVtbjsKfQoKLmxpbmVuLW5vdGlmaWNhdGlvbi1sYWJlbCBzbWFsbHsKICBjb2xvcjojOTY5ZTg5OwogIGZvbnQtc2l6ZToxMHB4OwogIGxldHRlci1zcGFjaW5nOjJweDsKfQoKLmxpbmVuLW5vdGlmaWNhdGlvbi1udW1iZXJ7CiAgY29sb3I6Izg3OTE3NzsKICBmb250LXNpemU6MTJweDsKfQoKPC9zdHlsZT4KCjxhIGhyZWY9Ii4vbm90aWZpY2F0aW9ucy5odG1sIgogIGNsYXNzPSJsaW5lbi1ub3RpZmljYXRpb24tYmVsbCIKICBhcmlhLWxhYmVsPSLjgYrnn6XjgonjgZsiPgoKICA8c3ZnIHdpZHRoPSIyMyIgaGVpZ2h0PSIyMyIKICAgIHZpZXdCb3g9IjAgMCAyNCAyNCIKICAgIGZpbGw9Im5vbmUiCiAgICBzdHJva2U9ImN1cnJlbnRDb2xvciIKICAgIHN0cm9rZS13aWR0aD0iMS41IgogICAgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIgogICAgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+CgogICAgPHBhdGggZD0iTTE4IDhhNiA2IDAgMCAwLTEyIDBjMCA3LTMgNy0zIDloMThjMC0yLTMtMi0zLTkiLz4KCiAgICA8cGF0aCBkPSJNMTAgMjFoNCIvPgoKICA8L3N2Zz4KCiAgPHNwYW4KICAgIGlkPSJsaW5lbk5vdGlmaWNhdGlvbkJhZGdlIgogICAgY2xhc3M9ImxpbmVuLW5vdGlmaWNhdGlvbi1iYWRnZSIKICAgIGhpZGRlbj4KICA8L3NwYW4+Cgo8L2E+Cgo8c2NyaXB0PgoKKGZ1bmN0aW9uKCl7CgogIGNvbnN0IGJhZGdlPWRvY3VtZW50LmdldEVsZW1lbnRCeUlkKAogICAgImxpbmVuTm90aWZpY2F0aW9uQmFkZ2UiCiAgKTsKCiAgY29uc3QgYmVsbD1kb2N1bWVudC5xdWVyeVNlbGVjdG9yKAogICAgIi5saW5lbi1ub3RpZmljYXRpb24tYmVsbCIKICApOwoKICBjb25zdCBtZW51PWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImEiKTsKCiAgbWVudS5ocmVmPSIuL25vdGlmaWNhdGlvbnMuaHRtbCI7CgogIG1lbnUuY2xhc3NOYW1lPSJsaW5lbi1ub3RpZmljYXRpb24tbWVudSI7CgogIG1lbnUuaW5uZXJIVE1MPWAKICAgIDxzcGFuIGNsYXNzPSJsaW5lbi1ub3RpZmljYXRpb24tbGFiZWwiPgogICAgICA8c21hbGw+Tk9USUZJQ0FUSU9OUzwvc21hbGw+CiAgICAgIDxzcGFuPuOBiuefpeOCieOBmzwvc3Bhbj4KICAgIDwvc3Bhbj4KICAgIDxzcGFuIGNsYXNzPSJsaW5lbi1ub3RpZmljYXRpb24tbnVtYmVyIgogICAgICBpZD0ibGluZW5Ob3RpZmljYXRpb25OdW1iZXIiPgogICAgICDnorroqo3jgZnjgosg4oC6CiAgICA8L3NwYW4+CiAgYDsKCiAgY29uc3QgZmlyc3RNZW51PWRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoIi5tZW51Iik7CgogIGlmKGZpcnN0TWVudSl7CgogICAgZmlyc3RNZW51LmJlZm9yZShtZW51KTsKCiAgfWVsc2V7CgogICAgY29uc3QgbWFpbj1kb2N1bWVudC5xdWVyeVNlbGVjdG9yKCJtYWluIik7CgogICAgaWYobWFpbil7CgogICAgICBtYWluLmFwcGVuZChtZW51KTsKCiAgICB9CgogIH0KCiAgYXN5bmMgZnVuY3Rpb24gdXBkYXRlTm90aWZpY2F0aW9ucygpewoKICAgIHRyeXsKCiAgICAgIGNvbnN0IHJlc3BvbnNlPWF3YWl0IGZldGNoKAogICAgICAgICIvYXBpL25vdGlmaWNhdGlvbnMiLAogICAgICAgIHsKICAgICAgICAgIGNyZWRlbnRpYWxzOiJzYW1lLW9yaWdpbiIsCiAgICAgICAgICBjYWNoZToibm8tc3RvcmUiCiAgICAgICAgfQogICAgICApOwoKICAgICAgaWYoIXJlc3BvbnNlLm9rKXsKCiAgICAgICAgdGhyb3cgbmV3IEVycm9yKCLpgJrnn6Xlj5blvpflpLHmlZciKTsKCiAgICAgIH0KCiAgICAgIGNvbnN0IGRhdGE9YXdhaXQgcmVzcG9uc2UuanNvbigpOwoKICAgICAgY29uc3QgY291bnQ9TnVtYmVyKAogICAgICAgIGRhdGEudW5yZWFkX2NvdW50fHwwCiAgICAgICk7CgogICAgICBiYWRnZS5oaWRkZW49Y291bnQ9PT0wOwoKICAgICAgYmFkZ2UudGV4dENvbnRlbnQ9CiAgICAgICAgY291bnQ+OTk/Ijk5KyI6U3RyaW5nKGNvdW50KTsKCiAgICAgIGJlbGwuc2V0QXR0cmlidXRlKAogICAgICAgICJhcmlhLWxhYmVsIiwKICAgICAgICAi44GK55+l44KJ44GbIOacquiqrSIrY291bnQrIuS7tiIKICAgICAgKTsKCiAgICAgIGNvbnN0IG51bWJlcj1kb2N1bWVudC5nZXRFbGVtZW50QnlJZCgKICAgICAgICAibGluZW5Ob3RpZmljYXRpb25OdW1iZXIiCiAgICAgICk7CgogICAgICBpZihudW1iZXIpewoKICAgICAgICBudW1iZXIudGV4dENvbnRlbnQ9CiAgICAgICAgICBjb3VudD4wCiAgICAgICAgICA/IuacquiqrSAiK2NvdW50KyLku7Yg4oC6IgogICAgICAgICAgOiLnorroqo3jgZnjgosg4oC6IjsKCiAgICAgIH0KCiAgICB9Y2F0Y2goZXJyb3IpewoKICAgICAgYmFkZ2UuaGlkZGVuPXRydWU7CgogICAgICBiZWxsLnNldEF0dHJpYnV0ZSgKICAgICAgICAiYXJpYS1sYWJlbCIsCiAgICAgICAgIuOBiuefpeOCieOBmyIKICAgICAgKTsKCiAgICAgIGNvbnN0IG51bWJlcj1kb2N1bWVudC5nZXRFbGVtZW50QnlJZCgKICAgICAgICAibGluZW5Ob3RpZmljYXRpb25OdW1iZXIiCiAgICAgICk7CgogICAgICBpZihudW1iZXIpewoKICAgICAgICBudW1iZXIudGV4dENvbnRlbnQ9IueiuuiqjeOBmeOCiyDigLoiOwoKICAgICAgfQoKICAgIH0KCiAgfQoKICB1cGRhdGVOb3RpZmljYXRpb25zKCk7CgogIHNldEludGVydmFsKAogICAgdXBkYXRlTm90aWZpY2F0aW9ucywKICAgIDMwMDAwCiAgKTsKCiAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoCiAgICAicGFnZXNob3ciLAogICAgdXBkYXRlTm90aWZpY2F0aW9ucwogICk7CgogIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoCiAgICAidmlzaWJpbGl0eWNoYW5nZSIsCiAgICBmdW5jdGlvbigpewoKICAgICAgaWYoIWRvY3VtZW50LmhpZGRlbil7CgogICAgICAgIHVwZGF0ZU5vdGlmaWNhdGlvbnMoKTsKCiAgICAgIH0KCiAgICB9CiAgKTsKCn0pKCk7Cgo8L3NjcmlwdD4KIDxzdHlsZT4KCi5saW5lbi1ub3RpZmljYXRpb24tYmVsbHsKICBwb3NpdGlvbjpmaXhlZDsKICB0b3A6Y2FsYygxOHB4ICsgZW52KHNhZmUtYXJlYS1pbnNldC10b3ApKTsKICByaWdodDoyMHB4OwogIHotaW5kZXg6MTAwOwogIHdpZHRoOjQ2cHg7CiAgaGVpZ2h0OjQ2cHg7CiAgYm9yZGVyLXJhZGl1czo1MCU7CiAgYmFja2dyb3VuZDojZmFmOWY1OwogIGJvcmRlcjoxcHggc29saWQgI2RlZGRkNTsKICBjb2xvcjojNzI3YjY1OwogIGRpc3BsYXk6ZmxleDsKICBhbGlnbi1pdGVtczpjZW50ZXI7CiAganVzdGlmeS1jb250ZW50OmNlbnRlcjsKICB0ZXh0LWRlY29yYXRpb246bm9uZTsKICBib3gtc2hhZG93OjAgM3B4IDEycHggcmdiYSgwLDAsMCwuMDYpOwp9CgoubGluZW4tbm90aWZpY2F0aW9uLWJhZGdlewogIHBvc2l0aW9uOmFic29sdXRlOwogIHRvcDotNXB4OwogIHJpZ2h0Oi01cHg7CiAgbWluLXdpZHRoOjIwcHg7CiAgaGVpZ2h0OjIwcHg7CiAgcGFkZGluZzowIDVweDsKICBib3JkZXItcmFkaXVzOjIwcHg7CiAgYmFja2dyb3VuZDojYTk3ZDczOwogIGNvbG9yOndoaXRlOwogIGZvbnQtc2l6ZToxMXB4OwogIGxpbmUtaGVpZ2h0OjIwcHg7CiAgdGV4dC1hbGlnbjpjZW50ZXI7Cn0KCi5saW5lbi1ub3RpZmljYXRpb24tYmFkZ2VbaGlkZGVuXXsKICBkaXNwbGF5Om5vbmU7Cn0KCi5saW5lbi1ub3RpZmljYXRpb24tbWVudXsKICBkaXNwbGF5OmZsZXg7CiAgYWxpZ24taXRlbXM6Y2VudGVyOwogIGp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOwogIGdhcDoxMnB4OwogIHBhZGRpbmc6MThweDsKICBtYXJnaW46MTRweCAwOwogIGJhY2tncm91bmQ6I2ZhZjlmNTsKICBib3JkZXI6MXB4IHNvbGlkICNkZWRkZDU7CiAgYm9yZGVyLXJhZGl1czoxNHB4OwogIGNvbG9yOiM2MjVlNTA7CiAgdGV4dC1kZWNvcmF0aW9uOm5vbmU7Cn0KCi5saW5lbi1ub3RpZmljYXRpb24tbGFiZWx7CiAgZGlzcGxheTpmbGV4OwogIGZsZXgtZGlyZWN0aW9uOmNvbHVtbjsKfQoKLmxpbmVuLW5vdGlmaWNhdGlvbi1sYWJlbCBzbWFsbHsKICBjb2xvcjojOTY5ZTg5OwogIGZvbnQtc2l6ZToxMHB4OwogIGxldHRlci1zcGFjaW5nOjJweDsKfQoKLmxpbmVuLW5vdGlmaWNhdGlvbi1udW1iZXJ7CiAgY29sb3I6Izg3OTE3NzsKICBmb250LXNpemU6MTJweDsKfQoKPC9zdHlsZT4KCjxhIGhyZWY9Ii4vbm90aWZpY2F0aW9ucy5odG1sIgogIGNsYXNzPSJsaW5lbi1ub3RpZmljYXRpb24tYmVsbCIKICBhcmlhLWxhYmVsPSLjgYrnn6XjgonjgZsiPgoKICA8c3ZnIHdpZHRoPSIyMyIgaGVpZ2h0PSIyMyIKICAgIHZpZXdCb3g9IjAgMCAyNCAyNCIKICAgIGZpbGw9Im5vbmUiCiAgICBzdHJva2U9ImN1cnJlbnRDb2xvciIKICAgIHN0cm9rZS13aWR0aD0iMS41IgogICAgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIgogICAgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+CgogICAgPHBhdGggZD0iTTE4IDhhNiA2IDAgMCAwLTEyIDBjMCA3LTMgNy0zIDloMThjMC0yLTMtMi0zLTkiLz4KCiAgICA8cGF0aCBkPSJNMTAgMjFoNCIvPgoKICA8L3N2Zz4KCiAgPHNwYW4KICAgIGlkPSJsaW5lbk5vdGlmaWNhdGlvbkJhZGdlIgogICAgY2xhc3M9ImxpbmVuLW5vdGlmaWNhdGlvbi1iYWRnZSIKICAgIGhpZGRlbj4KICA8L3NwYW4+Cgo8L2E+Cgo8c2NyaXB0PgoKKGZ1bmN0aW9uKCl7CgogIGNvbnN0IGJhZGdlPWRvY3VtZW50LmdldEVsZW1lbnRCeUlkKAogICAgImxpbmVuTm90aWZpY2F0aW9uQmFkZ2UiCiAgKTsKCiAgY29uc3QgYmVsbD1kb2N1bWVudC5xdWVyeVNlbGVjdG9yKAogICAgIi5saW5lbi1ub3RpZmljYXRpb24tYmVsbCIKICApOwoKICBjb25zdCBtZW51PWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImEiKTsKCiAgbWVudS5ocmVmPSIuL25vdGlmaWNhdGlvbnMuaHRtbCI7CgogIG1lbnUuY2xhc3NOYW1lPSJsaW5lbi1ub3RpZmljYXRpb24tbWVudSI7CgogIG1lbnUuaW5uZXJIVE1MPWAKICAgIDxzcGFuIGNsYXNzPSJsaW5lbi1ub3RpZmljYXRpb24tbGFiZWwiPgogICAgICA8c21hbGw+Tk9USUZJQ0FUSU9OUzwvc21hbGw+CiAgICAgIDxzcGFuPuOBiuefpeOCieOBmzwvc3Bhbj4KICAgIDwvc3Bhbj4KICAgIDxzcGFuIGNsYXNzPSJsaW5lbi1ub3RpZmljYXRpb24tbnVtYmVyIgogICAgICBpZD0ibGluZW5Ob3RpZmljYXRpb25OdW1iZXIiPgogICAgICDnorroqo3jgZnjgosg4oC6CiAgICA8L3NwYW4+CiAgYDsKCiAgY29uc3QgZmlyc3RNZW51PWRvY3VtZW50LnF1ZXJ5U2VsZWN0b3IoIi5tZW51Iik7CgogIGlmKGZpcnN0TWVudSl7CgogICAgZmlyc3RNZW51LmJlZm9yZShtZW51KTsKCiAgfWVsc2V7CgogICAgY29uc3QgbWFpbj1kb2N1bWVudC5xdWVyeVNlbGVjdG9yKCJtYWluIik7CgogICAgaWYobWFpbil7CgogICAgICBtYWluLmFwcGVuZChtZW51KTsKCiAgICB9CgogIH0KCiAgYXN5bmMgZnVuY3Rpb24gdXBkYXRlTm90aWZpY2F0aW9ucygpewoKICAgIHRyeXsKCiAgICAgIGNvbnN0IHJlc3BvbnNlPWF3YWl0IGZldGNoKAogICAgICAgICIvYXBpL25vdGlmaWNhdGlvbnMiLAogICAgICAgIHsKICAgICAgICAgIGNyZWRlbnRpYWxzOiJzYW1lLW9yaWdpbiIsCiAgICAgICAgICBjYWNoZToibm8tc3RvcmUiCiAgICAgICAgfQogICAgICApOwoKICAgICAgaWYoIXJlc3BvbnNlLm9rKXsKCiAgICAgICAgdGhyb3cgbmV3IEVycm9yKCLpgJrnn6Xlj5blvpflpLHmlZciKTsKCiAgICAgIH0KCiAgICAgIGNvbnN0IGRhdGE9YXdhaXQgcmVzcG9uc2UuanNvbigpOwoKICAgICAgY29uc3QgY291bnQ9TnVtYmVyKAogICAgICAgIGRhdGEudW5yZWFkX2NvdW50fHwwCiAgICAgICk7CgogICAgICBiYWRnZS5oaWRkZW49Y291bnQ9PT0wOwoKICAgICAgYmFkZ2UudGV4dENvbnRlbnQ9CiAgICAgICAgY291bnQ+OTk/Ijk5KyI6U3RyaW5nKGNvdW50KTsKCiAgICAgIGJlbGwuc2V0QXR0cmlidXRlKAogICAgICAgICJhcmlhLWxhYmVsIiwKICAgICAgICAi44GK55+l44KJ44GbIOacquiqrSIrY291bnQrIuS7tiIKICAgICAgKTsKCiAgICAgIGNvbnN0IG51bWJlcj1kb2N1bWVudC5nZXRFbGVtZW50QnlJZCgKICAgICAgICAibGluZW5Ob3RpZmljYXRpb25OdW1iZXIiCiAgICAgICk7CgogICAgICBpZihudW1iZXIpewoKICAgICAgICBudW1iZXIudGV4dENvbnRlbnQ9CiAgICAgICAgICBjb3VudD4wCiAgICAgICAgICA/IuacquiqrSAiK2NvdW50KyLku7Yg4oC6IgogICAgICAgICAgOiLnorroqo3jgZnjgosg4oC6IjsKCiAgICAgIH0KCiAgICB9Y2F0Y2goZXJyb3IpewoKICAgICAgYmFkZ2UuaGlkZGVuPXRydWU7CgogICAgICBiZWxsLnNldEF0dHJpYnV0ZSgKICAgICAgICAiYXJpYS1sYWJlbCIsCiAgICAgICAgIuOBiuefpeOCieOBmyIKICAgICAgKTsKCiAgICAgIGNvbnN0IG51bWJlcj1kb2N1bWVudC5nZXRFbGVtZW50QnlJZCgKICAgICAgICAibGluZW5Ob3RpZmljYXRpb25OdW1iZXIiCiAgICAgICk7CgogICAgICBpZihudW1iZXIpewoKICAgICAgICBudW1iZXIudGV4dENvbnRlbnQ9IueiuuiqjeOBmeOCiyDigLoiOwoKICAgICAgfQoKICAgIH0KCiAgfQoKICB1cGRhdGVOb3RpZmljYXRpb25zKCk7CgogIHNldEludGVydmFsKAogICAgdXBkYXRlTm90aWZpY2F0aW9ucywKICAgIDMwMDAwCiAgKTsKCiAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoCiAgICAicGFnZXNob3ciLAogICAgdXBkYXRlTm90aWZpY2F0aW9ucwogICk7CgogIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoCiAgICAidmlzaWJpbGl0eWNoYW5nZSIsCiAgICBmdW5jdGlvbigpewoKICAgICAgaWYoIWRvY3VtZW50LmhpZGRlbil7CgogICAgICAgIHVwZGF0ZU5vdGlmaWNhdGlvbnMoKTsKCiAgICAgIH0KCiAgICB9CiAgKTsKCn0pKCk7Cgo8L3NjcmlwdD4KIDwvYm9keT4KPC9odG1sPgo="],"/instructor-profile.html":["text/html; charset=utf-8","PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImphIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9IlVURi04Ij4KPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCxpbml0aWFsLXNjYWxlPTEsdmlld3BvcnQtZml0PWNvdmVyIj4KPG1ldGEgbmFtZT0iY29sb3Itc2NoZW1lIiBjb250ZW50PSJsaWdodCI+CjxtZXRhIG5hbWU9InJlZmVycmVyIiBjb250ZW50PSJuby1yZWZlcnJlciI+Cjx0aXRsZT5JbnN0cnVjdG9yIHwgbGluZW4gWU9HQSAmIERJRVQ8L3RpdGxlPgoKPGxpbmsgaHJlZj0iaHR0cHM6Ly9mb250cy5nb29nbGVhcGlzLmNvbS9jc3MyP2ZhbWlseT1TaGlwcG9yaStNaW5jaG86d2dodEA0MDA7NTAwOzYwMCZmYW1pbHk9Tm90bytTYW5zK0pQOndnaHRAMzAwOzQwMDs1MDAmZGlzcGxheT1zd2FwIiByZWw9InN0eWxlc2hlZXQiPgoKPHN0eWxlPgoqe2JveC1zaXppbmc6Ym9yZGVyLWJveH0KCjpyb290ewogIC0tYmc6I2VlZWNlNTsKICAtLXBhcGVyOiNmYWY5ZjU7CiAgLS1pbms6IzYyNWU1MDsKICAtLWdyZWVuOiM4NzkxNzc7CiAgLS1tdXRlZDojODk4OTdkOwogIC0tbGluZTojZGVkZGQ1Owp9Cgpib2R5ewogIG1hcmdpbjowOwogIGJhY2tncm91bmQ6dmFyKC0tYmcpOwogIGNvbG9yOnZhcigtLWluayk7CiAgZm9udDoxNHB4LzEuOSAnTm90byBTYW5zIEpQJyxzYW5zLXNlcmlmOwp9CgpoZWFkZXJ7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgYmFja2dyb3VuZDp2YXIoLS1wYXBlcik7CiAgcGFkZGluZzoyNHB4OwogIGJvcmRlci1ib3R0b206MXB4IHNvbGlkIHZhcigtLWxpbmUpOwp9CgoubG9nb3sKICBmb250OjM4cHggR2VvcmdpYSxzZXJpZjsKICBsZXR0ZXItc3BhY2luZzo1cHg7Cn0KCi5zdWJ0aXRsZXsKICBmb250LXNpemU6MTBweDsKICBsZXR0ZXItc3BhY2luZzozcHg7Cn0KCm1haW57CiAgbWF4LXdpZHRoOjY1MHB4OwogIG1hcmdpbjphdXRvOwogIHBhZGRpbmc6MjBweCAyMHB4IDQ1cHg7Cn0KCi5oZXJvewogIG1pbi1oZWlnaHQ6MjMwcHg7CiAgcGFkZGluZzoyNnB4OwogIGJvcmRlci1yYWRpdXM6MjJweDsKICBkaXNwbGF5OmZsZXg7CiAgYWxpZ24taXRlbXM6ZmxleC1lbmQ7CiAgYmFja2dyb3VuZDoKICAgIGxpbmVhci1ncmFkaWVudCg5MGRlZywKICAgIHJnYmEoMjUwLDI0OSwyNDUsLjkyKSwKICAgIHJnYmEoMjUwLDI0OSwyNDUsLjEyKSksCiAgICB1cmwoJy4vaGVyby5qcGcnKSBjZW50ZXIvY292ZXI7Cn0KCmgxewogIGZvbnQ6bm9ybWFsIDM0cHggR2VvcmdpYSxzZXJpZjsKICBtYXJnaW46NXB4IDA7Cn0KCmgyewogIGZvbnQ6NTAwIDIzcHggJ1NoaXBwb3JpIE1pbmNobycsc2VyaWY7CiAgbWFyZ2luOjEycHggMDsKfQoKaDN7CiAgZm9udC1zaXplOjE2cHg7CiAgZm9udC13ZWlnaHQ6NTAwOwp9CgouZW5nbGlzaHsKICBmb250LXNpemU6MTBweDsKICBsZXR0ZXItc3BhY2luZzoycHg7CiAgY29sb3I6dmFyKC0tbXV0ZWQpOwp9CgouY2FyZHsKICBiYWNrZ3JvdW5kOnZhcigtLXBhcGVyKTsKICBib3JkZXItcmFkaXVzOjIwcHg7CiAgcGFkZGluZzoyMnB4OwogIG1hcmdpbjoxOHB4IDA7CiAgb3ZlcmZsb3c6aGlkZGVuOwp9CgoucGhvdG97CiAgd2lkdGg6MTAwJTsKICBhc3BlY3QtcmF0aW86NC8zOwogIG9iamVjdC1maXQ6Y292ZXI7CiAgYm9yZGVyLXJhZGl1czoxNHB4OwogIGJhY2tncm91bmQ6I2UyZTNkYTsKICBkaXNwbGF5OmJsb2NrOwp9CgoucGxhY2Vob2xkZXJ7CiAgd2lkdGg6MTAwJTsKICBhc3BlY3QtcmF0aW86NC8zOwogIGRpc3BsYXk6ZmxleDsKICBhbGlnbi1pdGVtczpjZW50ZXI7CiAganVzdGlmeS1jb250ZW50OmNlbnRlcjsKICBib3JkZXItcmFkaXVzOjE0cHg7CiAgYmFja2dyb3VuZDojZTJlM2RhOwogIGNvbG9yOiM4NzkxNzc7CiAgZm9udDo0MHB4IEdlb3JnaWEsc2VyaWY7Cn0KCi5wcm9maWxlLXRleHR7CiAgd2hpdGUtc3BhY2U6cHJlLXdyYXA7CiAgb3ZlcmZsb3ctd3JhcDphbnl3aGVyZTsKfQoKLnRhZ3N7CiAgZGlzcGxheTpmbGV4OwogIGZsZXgtd3JhcDp3cmFwOwogIGdhcDo3cHg7CiAgbWFyZ2luOjE0cHggMDsKfQoKLnRhZ3sKICBiYWNrZ3JvdW5kOiNlM2U3ZGI7CiAgY29sb3I6IzcyN2I2NTsKICBib3JkZXItcmFkaXVzOjMwcHg7CiAgcGFkZGluZzo1cHggMTJweDsKICBmb250LXNpemU6MTFweDsKICBvdmVyZmxvdy13cmFwOmFueXdoZXJlOwogIG1heC13aWR0aDoxMDAlOwp9CgpsYWJlbHsKICBkaXNwbGF5OmJsb2NrOwogIGZvbnQtc2l6ZToxM3B4OwogIG1hcmdpbjoxOHB4IDAgNnB4Owp9CgppbnB1dCx0ZXh0YXJlYXsKICB3aWR0aDoxMDAlOwogIGJvcmRlcjoxcHggc29saWQgdmFyKC0tbGluZSk7CiAgYm9yZGVyLXJhZGl1czoxMHB4OwogIHBhZGRpbmc6MTNweDsKICBiYWNrZ3JvdW5kOndoaXRlOwogIGNvbG9yOnZhcigtLWluayk7CiAgZm9udDoxNnB4ICdOb3RvIFNhbnMgSlAnLHNhbnMtc2VyaWY7Cn0KCnRleHRhcmVhewogIG1pbi1oZWlnaHQ6MTIwcHg7CiAgcmVzaXplOnZlcnRpY2FsOwp9CgoucHJpbWFyeSwuc2Vjb25kYXJ5ewogIGRpc3BsYXk6YmxvY2s7CiAgd2lkdGg6MTAwJTsKICBwYWRkaW5nOjE0cHg7CiAgYm9yZGVyLXJhZGl1czoxMnB4OwogIHRleHQtYWxpZ246Y2VudGVyOwogIHRleHQtZGVjb3JhdGlvbjpub25lOwogIGZvbnQ6aW5oZXJpdDsKICBjdXJzb3I6cG9pbnRlcjsKICBtYXJnaW4tdG9wOjE0cHg7Cn0KCi5wcmltYXJ5ewogIGJhY2tncm91bmQ6dmFyKC0tZ3JlZW4pOwogIGNvbG9yOndoaXRlOwogIGJvcmRlcjowOwp9Cgouc2Vjb25kYXJ5ewogIGJhY2tncm91bmQ6dHJhbnNwYXJlbnQ7CiAgYm9yZGVyOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKICBjb2xvcjp2YXIoLS1pbmspOwp9CgpidXR0b246ZGlzYWJsZWR7CiAgb3BhY2l0eTouNTsKICBjdXJzb3I6bm90LWFsbG93ZWQ7Cn0KCi5saW5lewogIGhlaWdodDoxcHg7CiAgYmFja2dyb3VuZDp2YXIoLS1saW5lKTsKICBtYXJnaW46MjJweCAwOwp9Cgoubm90ZXsKICBmb250LXNpemU6MTFweDsKICBjb2xvcjp2YXIoLS1tdXRlZCk7Cn0KCi5tZXNzYWdlewogIHBhZGRpbmc6MTJweCAwOwogIGNvbG9yOiM3MjdiNjU7Cn0KCi5lcnJvcnsKICBjb2xvcjojYTM1YzU1Owp9CgoucHJpY2V7CiAgZm9udDoyNXB4IEdlb3JnaWEsc2VyaWY7CiAgY29sb3I6IzcyN2I2NTsKfQoKZm9vdGVyewogIHBhZGRpbmc6MjVweDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICBjb2xvcjp2YXIoLS1tdXRlZCk7CiAgZm9udDppdGFsaWMgMThweCBHZW9yZ2lhLHNlcmlmOwp9Cgo8L3N0eWxlPgo8L2hlYWQ+Cgo8Ym9keT4KCjxoZWFkZXI+CiAgPGRpdiBjbGFzcz0ibG9nbyI+bGluZW48L2Rpdj4KICA8ZGl2IGNsYXNzPSJzdWJ0aXRsZSI+WU9HQSAmYW1wOyBESUVUPC9kaXY+CjwvaGVhZGVyPgoKPG1haW4+Cgo8c2VjdGlvbiBjbGFzcz0iaGVybyI+CiAgPGRpdj4KICAgIDxkaXYgY2xhc3M9ImVuZ2xpc2giIGlkPSJoZXJvTGFiZWwiPgogICAgICBGSU5EIFlPVVIgSU5TVFJVQ1RPUgogICAgPC9kaXY+CiAgICA8aDEgaWQ9Imhlcm9UaXRsZSI+SW5zdHJ1Y3RvcnMuPC9oMT4KICAgIDxkaXYgaWQ9Imhlcm9UZXh0Ij4KICAgICAg44GC44Gq44Gf44Gr5ZCI44Gj44Gf6Kyb5bir44Go5Ye65Lya44GGCiAgICA8L2Rpdj4KICA8L2Rpdj4KPC9zZWN0aW9uPgoKPGRpdiBpZD0ibWVzc2FnZSIgY2xhc3M9Im1lc3NhZ2UiCiAgcm9sZT0ic3RhdHVzIj48L2Rpdj4KCjxkaXYgaWQ9ImNvbnRlbnQiPgogIOiqreOBv+i+vOOCk+OBp+OBhOOBvuOBmeKApgo8L2Rpdj4KCjwvbWFpbj4KCjxmb290ZXI+CiAgTWFrZSB0aW1lIGZvciB5b3Vyc2VsZi4KPC9mb290ZXI+Cgo8c2NyaXB0PgoidXNlIHN0cmljdCI7Cgpjb25zdCAkPWlkPT5kb2N1bWVudC5nZXRFbGVtZW50QnlJZChpZCk7Cgpjb25zdCBwYXJhbXM9bmV3IFVSTFNlYXJjaFBhcmFtcygKICBsb2NhdGlvbi5zZWFyY2gKKTsKCmNvbnN0IG1vZGU9cGFyYW1zLmdldCgibW9kZSIpOwpjb25zdCBpbnN0cnVjdG9ySWQ9cGFyYW1zLmdldCgiaWQiKTsKCmNvbnN0IGNvbnRlbnQ9JCgiY29udGVudCIpOwoKZnVuY3Rpb24gZWwodGFnLGNsYXNzTmFtZSx0ZXh0KXsKCiAgY29uc3Qgbm9kZT1kb2N1bWVudC5jcmVhdGVFbGVtZW50KHRhZyk7CgogIGlmKGNsYXNzTmFtZSl7CiAgICBub2RlLmNsYXNzTmFtZT1jbGFzc05hbWU7CiAgfQoKICBpZih0ZXh0IT09dW5kZWZpbmVkKXsKICAgIG5vZGUudGV4dENvbnRlbnQ9dGV4dDsKICB9CgogIHJldHVybiBub2RlOwoKfQoKZnVuY3Rpb24gbGluayh0ZXh0LGhyZWYsY2xhc3NOYW1lPSJwcmltYXJ5Iil7CgogIGNvbnN0IG5vZGU9ZWwoImEiLGNsYXNzTmFtZSx0ZXh0KTsKCiAgbm9kZS5ocmVmPWhyZWY7CgogIHJldHVybiBub2RlOwoKfQoKZnVuY3Rpb24gbWVzc2FnZSh0ZXh0LGVycm9yPWZhbHNlKXsKCiAgJCgibWVzc2FnZSIpLnRleHRDb250ZW50PXRleHQ7CgogICQoIm1lc3NhZ2UiKS5jbGFzc05hbWU9CiAgICBlcnJvcj8ibWVzc2FnZSBlcnJvciI6Im1lc3NhZ2UiOwoKfQoKYXN5bmMgZnVuY3Rpb24gYXBpKHBhdGgsb3B0aW9ucz17fSl7CgogIGNvbnN0IHJlc3BvbnNlPWF3YWl0IGZldGNoKHBhdGgsewogICAgY3JlZGVudGlhbHM6InNhbWUtb3JpZ2luIiwKICAgIGNhY2hlOiJuby1zdG9yZSIsCiAgICAuLi5vcHRpb25zCiAgfSk7CgogIGNvbnN0IGRhdGE9YXdhaXQgcmVzcG9uc2UuanNvbigpOwoKICBpZighcmVzcG9uc2Uub2spewoKICAgIGNvbnN0IGVycm9yPW5ldyBFcnJvcigKICAgICAgZGF0YS5lcnJvcnx8IumAmuS/oeOBq+WkseaVl+OBl+OBvuOBl+OBnyIKICAgICk7CgogICAgZXJyb3Iuc3RhdHVzPXJlc3BvbnNlLnN0YXR1czsKCiAgICB0aHJvdyBlcnJvcjsKCiAgfQoKICByZXR1cm4gZGF0YTsKCn0KCmZ1bmN0aW9uIHNhZmVQaG90byh2YWx1ZSl7CgogIHRyeXsKCiAgICBjb25zdCB1cmw9bmV3IFVSTCh2YWx1ZSk7CgogICAgaWYoCiAgICAgIHVybC5wcm90b2NvbD09PSJodHRwczoiICYmCiAgICAgICF1cmwudXNlcm5hbWUgJiYKICAgICAgIXVybC5wYXNzd29yZAogICAgKXsKICAgICAgcmV0dXJuIHVybC5ocmVmOwogICAgfQoKICB9Y2F0Y2h7fQoKICByZXR1cm4gIiI7Cgp9CgpmdW5jdGlvbiBwaG90byh2YWx1ZSl7CgogIGNvbnN0IHdyYXBwZXI9ZWwoImRpdiIpOwoKICBjb25zdCBwbGFjZWhvbGRlcj1lbCgKICAgICJkaXYiLCJwbGFjZWhvbGRlciIsImxpbmVuIgogICk7CgogIGNvbnN0IHVybD1zYWZlUGhvdG8odmFsdWUpOwoKICBpZighdXJsKXsKCiAgICB3cmFwcGVyLmFwcGVuZChwbGFjZWhvbGRlcik7CgogICAgcmV0dXJuIHdyYXBwZXI7CgogIH0KCiAgY29uc3QgaW1hZ2U9ZWwoImltZyIsInBob3RvIik7CgogIGltYWdlLmFsdD0i6Kyb5bir44OX44Ot44OV44Kj44O844Or5YaZ55yfIjsKCiAgaW1hZ2UubG9hZGluZz0ibGF6eSI7CgogIGltYWdlLnJlZmVycmVyUG9saWN5PSJuby1yZWZlcnJlciI7CgogIGltYWdlLm9uZXJyb3I9KCk9PnsKICAgIHdyYXBwZXIucmVwbGFjZUNoaWxkcmVuKHBsYWNlaG9sZGVyKTsKICB9OwoKICB3cmFwcGVyLmFwcGVuZChpbWFnZSk7CgogIGltYWdlLnNyYz11cmw7CgogIHJldHVybiB3cmFwcGVyOwoKfQoKZnVuY3Rpb24gdGFncyh2YWx1ZSl7CgogIGNvbnN0IGJveD1lbCgiZGl2IiwidGFncyIpOwoKICBTdHJpbmcodmFsdWV8fCIiKQogICAgLnNwbGl0KC9b44CBLFxuXSsvKQogICAgLm1hcCh2PT52LnRyaW0oKSkKICAgIC5maWx0ZXIoQm9vbGVhbikKICAgIC5zbGljZSgwLDIwKQogICAgLmZvckVhY2godj0+ewoKICAgICAgYm94LmFwcGVuZChlbCgic3BhbiIsInRhZyIsdikpOwoKICAgIH0pOwoKICByZXR1cm4gYm94OwoKfQoKZnVuY3Rpb24gaGVybyhsYWJlbCx0aXRsZSx0ZXh0KXsKCiAgJCgiaGVyb0xhYmVsIikudGV4dENvbnRlbnQ9bGFiZWw7CiAgJCgiaGVyb1RpdGxlIikudGV4dENvbnRlbnQ9dGl0bGU7CiAgJCgiaGVyb1RleHQiKS50ZXh0Q29udGVudD10ZXh0OwoKfQoKZnVuY3Rpb24gZmllbGQoZm9ybSxsYWJlbFRleHQsbmFtZSx2YWx1ZSxtYXgsCiAgbXVsdGlsaW5lPWZhbHNlKXsKCiAgY29uc3QgbGFiZWw9ZWwoImxhYmVsIiwiIixsYWJlbFRleHQpOwoKICBsYWJlbC5odG1sRm9yPW5hbWU7CgogIGNvbnN0IGlucHV0PWVsKAogICAgbXVsdGlsaW5lPyJ0ZXh0YXJlYSI6ImlucHV0IgogICk7CgogIGlucHV0LmlkPW5hbWU7CiAgaW5wdXQubmFtZT1uYW1lOwogIGlucHV0LnZhbHVlPXZhbHVlfHwiIjsKICBpbnB1dC5tYXhMZW5ndGg9bWF4OwoKICBmb3JtLmFwcGVuZChsYWJlbCxpbnB1dCk7CgogIHJldHVybiBpbnB1dDsKCn0KCgovLyDorJvluKvjg5fjg63jg5XjgqPjg7zjg6vnt6jpm4YKCmFzeW5jIGZ1bmN0aW9uIGVkaXRQcm9maWxlKCl7CgogIGhlcm8oCiAgICAiSU5TVFJVQ1RPUidTIFJPT00iLAogICAgIk15IFByb2ZpbGUuIiwKICAgICLjgYLjgarjgZ/jgonjgZfjgYTjg5fjg63jg5XjgqPjg7zjg6vjgpIiCiAgKTsKCiAgY29uc3QgZGF0YT1hd2FpdCBhcGkoCiAgICAiL2FwaS9pbnN0cnVjdG9yL3Byb2ZpbGUiCiAgKTsKCiAgY29uc3QgaT1kYXRhLmluc3RydWN0b3I7CgogIGNvbnRlbnQucmVwbGFjZUNoaWxkcmVuKCk7CgogIGNvbnN0IGZvcm09ZWwoImZvcm0iLCJjYXJkIik7CgogIGZvcm0uYXBwZW5kKAogICAgZWwoImgyIiwiIiwi44OX44Ot44OV44Kj44O844Or57eo6ZuGIikKICApOwoKICBjb25zdCBwcmV2aWV3PWVsKCJkaXYiKTsKCiAgcHJldmlldy5hcHBlbmQocGhvdG8oaS5waG90b191cmwpKTsKCiAgZm9ybS5hcHBlbmQocHJldmlldyk7CgogIGNvbnN0IG5hbWU9ZmllbGQoCiAgICBmb3JtLCLorJvluKvlkI0iLAogICAgImRpc3BsYXlfbmFtZSIsaS5kaXNwbGF5X25hbWUsODAKICApOwoKICBuYW1lLnJlcXVpcmVkPXRydWU7CgogIGNvbnN0IHByb2ZpbGU9ZmllbGQoCiAgICBmb3JtLCLoh6rlt7HntLnku4siLAogICAgInByb2ZpbGUiLGkucHJvZmlsZSwzMDAwLHRydWUKICApOwoKICBjb25zdCBxdWFsaWZpY2F0aW9uPWZpZWxkKAogICAgZm9ybSwi5L+d5pyJ6LOH5qC8IiwKICAgICJxdWFsaWZpY2F0aW9uIixpLnF1YWxpZmljYXRpb24sCiAgICAxMDAwLHRydWUKICApOwoKICBjb25zdCBzcGVjaWFsdGllcz1maWVsZCgKICAgIGZvcm0sIuW+l+aEj+OBquODrOODg+OCueODsyIsCiAgICAic3BlY2lhbHRpZXMiLGkuc3BlY2lhbHRpZXMsCiAgICA1MDAsdHJ1ZQogICk7CgogIHNwZWNpYWx0aWVzLnBsYWNlaG9sZGVyPQogICAgIuWIneW/g+iAheatk+i/juOAgeODkeODvOOCveODiuODq+ODqOOCrOOAgeODgOOCpOOCqOODg+ODiCI7CgogIGNvbnN0IHBob3RvVXJsPWZpZWxkKAogICAgZm9ybSwi44OX44Ot44OV44Kj44O844Or5YaZ55yfVVJMIiwKICAgICJwaG90b191cmwiLGkucGhvdG9fdXJsLDIwMDAKICApOwoKICBwaG90b1VybC50eXBlPSJ1cmwiOwoKICBwaG90b1VybC5wbGFjZWhvbGRlcj0KICAgICJodHRwczovLy4uLiI7CgogIGZvcm0uYXBwZW5kKAogICAgZWwoInAiLCJub3RlIiwKICAgICAgIuWFrOmWi+OBl+OBpuOCiOOBhEhUVFBT55S75YOPVVJM44KS5YWl5Yqb44GX44Gm44GP44Gg44GV44GE44CC5YaZ55yf44Gq44GX44Gn44KC5L+d5a2Y44Gn44GN44G+44GZ44CCIikKICApOwoKICBjb25zdCBwcmV2aWV3QnV0dG9uPWVsKAogICAgImJ1dHRvbiIsInNlY29uZGFyeSIsIuWGmeecn+OCkueiuuiqjeOBmeOCiyIKICApOwoKICBwcmV2aWV3QnV0dG9uLnR5cGU9ImJ1dHRvbiI7CgogIHByZXZpZXdCdXR0b24ub25jbGljaz0oKT0+ewoKICAgIHByZXZpZXcucmVwbGFjZUNoaWxkcmVuKAogICAgICBwaG90byhwaG90b1VybC52YWx1ZS50cmltKCkpCiAgICApOwoKICB9OwoKICBjb25zdCBzYXZlPWVsKAogICAgImJ1dHRvbiIsInByaW1hcnkiLAogICAgIuODl+ODreODleOCo+ODvOODq+OCkuS/neWtmOOBmeOCiyIKICApOwoKICBzYXZlLnR5cGU9InN1Ym1pdCI7CgogIGZvcm0uYXBwZW5kKHByZXZpZXdCdXR0b24sc2F2ZSk7CgogIGZvcm0ub25zdWJtaXQ9YXN5bmMgZXZlbnQ9PnsKCiAgICBldmVudC5wcmV2ZW50RGVmYXVsdCgpOwoKICAgIHNhdmUuZGlzYWJsZWQ9dHJ1ZTsKCiAgICBtZXNzYWdlKCIiKTsKCiAgICB0cnl7CgogICAgICBhd2FpdCBhcGkoCiAgICAgICAgIi9hcGkvaW5zdHJ1Y3Rvci9wcm9maWxlIix7CgogICAgICAgICAgbWV0aG9kOiJQT1NUIiwKCiAgICAgICAgICBoZWFkZXJzOnsKICAgICAgICAgICAgIkNvbnRlbnQtVHlwZSI6ImFwcGxpY2F0aW9uL2pzb24iCiAgICAgICAgICB9LAoKICAgICAgICAgIGJvZHk6SlNPTi5zdHJpbmdpZnkoewoKICAgICAgICAgICAgZGlzcGxheV9uYW1lOm5hbWUudmFsdWUsCiAgICAgICAgICAgIHByb2ZpbGU6cHJvZmlsZS52YWx1ZSwKICAgICAgICAgICAgcXVhbGlmaWNhdGlvbjpxdWFsaWZpY2F0aW9uLnZhbHVlLAogICAgICAgICAgICBzcGVjaWFsdGllczpzcGVjaWFsdGllcy52YWx1ZSwKICAgICAgICAgICAgcGhvdG9fdXJsOnBob3RvVXJsLnZhbHVlCgogICAgICAgICAgfSkKCiAgICAgICAgfQogICAgICApOwoKICAgICAgbWVzc2FnZSgKICAgICAgICAi44OX44Ot44OV44Kj44O844Or44KS5L+d5a2Y44GX44G+44GX44Gf44CCIgogICAgICApOwoKICAgICAgcHJldmlldy5yZXBsYWNlQ2hpbGRyZW4oCiAgICAgICAgcGhvdG8ocGhvdG9VcmwudmFsdWUudHJpbSgpKQogICAgICApOwoKICAgIH1jYXRjaChlcnJvcil7CgogICAgICBtZXNzYWdlKGVycm9yLm1lc3NhZ2UsdHJ1ZSk7CgogICAgfWZpbmFsbHl7CgogICAgICBzYXZlLmRpc2FibGVkPWZhbHNlOwoKICAgIH0KCiAgfTsKCiAgY29udGVudC5hcHBlbmQoCgogICAgZm9ybSwKCiAgICBsaW5rKAogICAgICAi44GK5a6i5qeY5ZCR44GR44OX44Ot44OV44Kj44O844Or44KS6KaL44KLIiwKICAgICAgIi4vaW5zdHJ1Y3Rvci1wcm9maWxlLmh0bWw/aWQ9IisKICAgICAgZW5jb2RlVVJJQ29tcG9uZW50KGkuaWQpCiAgICApLAoKICAgIGxpbmsoCiAgICAgICLorJvluKvjg57jgqTjg5rjg7zjgrjjgbjmiLvjgosiLAogICAgICAiLi9pbnN0cnVjdG9yLWRhc2hib2FyZC5odG1sIiwKICAgICAgInNlY29uZGFyeSIKICAgICkKCiAgKTsKCn0KCgovLyDjgYrlrqLmp5jlkJHjgZHorJvluKvkuIDopqcKCmFzeW5jIGZ1bmN0aW9uIGluc3RydWN0b3JMaXN0KCl7CgogIGNvbnN0IGRhdGE9YXdhaXQgYXBpKCIvYXBpL2luc3RydWN0b3JzIik7CgogIGNvbnRlbnQucmVwbGFjZUNoaWxkcmVuKCk7CgogIGlmKCFkYXRhLmluc3RydWN0b3JzLmxlbmd0aCl7CgogICAgY29udGVudC5hcHBlbmQoCiAgICAgIGVsKCJkaXYiLCJjYXJkIiwKICAgICAgICAi54++5Zyo44CB5YWs6ZaL5Lit44Gu6Kyb5bir44Gv44GE44G+44Gb44KT44CCIikKICAgICk7CgogIH0KCiAgZm9yKGNvbnN0IGkgb2YgZGF0YS5pbnN0cnVjdG9ycyl7CgogICAgY29uc3QgY2FyZD1lbCgiYXJ0aWNsZSIsImNhcmQiKTsKCiAgICBjYXJkLmFwcGVuZCgKCiAgICAgIHBob3RvKGkucGhvdG9fdXJsKSwKCiAgICAgIGVsKCJwIiwiZW5nbGlzaCIsIllPR0EgSU5TVFJVQ1RPUiIpLAoKICAgICAgZWwoImgyIiwiIixpLmRpc3BsYXlfbmFtZSksCgogICAgICB0YWdzKGkuc3BlY2lhbHRpZXMpLAoKICAgICAgZWwoCiAgICAgICAgInAiLCJwcm9maWxlLXRleHQiLAogICAgICAgIFN0cmluZyhpLnByb2ZpbGV8fCIiKS5zbGljZSgwLDE1MCkKICAgICAgKSwKCiAgICAgIGVsKAogICAgICAgICJwIiwibm90ZSIsCiAgICAgICAgIuWFrOmWi+ODrOODg+OCueODsyAiKwogICAgICAgIE51bWJlcihpLmxlc3Nvbl9jb3VudHx8MCkrIuS7tiIKICAgICAgKSwKCiAgICAgIGxpbmsoCiAgICAgICAgIuODl+ODreODleOCo+ODvOODq+OCkuimi+OCiyIsCiAgICAgICAgIi4vaW5zdHJ1Y3Rvci1wcm9maWxlLmh0bWw/aWQ9IisKICAgICAgICBlbmNvZGVVUklDb21wb25lbnQoaS5pZCkKICAgICAgKQoKICAgICk7CgogICAgY29udGVudC5hcHBlbmQoY2FyZCk7CgogIH0KCiAgY29udGVudC5hcHBlbmQoCgogICAgbGluaygKICAgICAgIuODrOODg+OCueODs+OCkuaOouOBmSIsCiAgICAgICIuL2xlc3NvbnMuaHRtbCIKICAgICksCgogICAgbGluaygKICAgICAgIuODm+ODvOODoOOBuOaIu+OCiyIsCiAgICAgICIuL2luZGV4Lmh0bWwiLCJzZWNvbmRhcnkiCiAgICApCgogICk7Cgp9CgoKLy8g44GK5a6i5qeY5ZCR44GR6Kyb5bir6Kmz57SwCgphc3luYyBmdW5jdGlvbiBpbnN0cnVjdG9yRGV0YWlsKCl7CgogIGNvbnN0IGRhdGE9YXdhaXQgYXBpKAogICAgIi9hcGkvaW5zdHJ1Y3Rvci1kZXRhaWw/aWQ9IisKICAgIGVuY29kZVVSSUNvbXBvbmVudChpbnN0cnVjdG9ySWQpCiAgKTsKCiAgY29uc3QgaT1kYXRhLmluc3RydWN0b3I7CgogIGhlcm8oCiAgICAiWU9VUiBJTlNUUlVDVE9SIiwKICAgICJNZWV0IHlvdXIgaW5zdHJ1Y3Rvci4iLAogICAgIuW/g+OBqOi6q+S9k+OCkuaVtOOBiOOCi+OBsuOBqOOBqOOBjSIKICApOwoKICBjb250ZW50LnJlcGxhY2VDaGlsZHJlbigpOwoKICBjb25zdCBjYXJkPWVsKCJhcnRpY2xlIiwiY2FyZCIpOwoKICBjYXJkLmFwcGVuZCgKCiAgICBwaG90byhpLnBob3RvX3VybCksCgogICAgZWwoInAiLCJlbmdsaXNoIiwKICAgICAgIllPR0EgJiBXRUxMTkVTUyBJTlNUUlVDVE9SIiksCgogICAgZWwoImgyIiwiIixpLmRpc3BsYXlfbmFtZSksCgogICAgdGFncyhpLnNwZWNpYWx0aWVzKSwKCiAgICBlbCgiZGl2IiwibGluZSIpLAoKICAgIGVsKCJoMyIsIiIsIuiHquW3see0ueS7iyIpLAoKICAgIGVsKCJwIiwicHJvZmlsZS10ZXh0IiwKICAgICAgaS5wcm9maWxlfHwi5rqW5YKZ5Lit44Gn44GZ44CCIiksCgogICAgZWwoImgzIiwiIiwi5L+d5pyJ6LOH5qC8IiksCgogICAgZWwoInAiLCJwcm9maWxlLXRleHQiLAogICAgICBpLnF1YWxpZmljYXRpb258fCLmnKrnmbvpjLIiKQoKICApOwoKICBjb250ZW50LmFwcGVuZChjYXJkKTsKCiAgY29udGVudC5hcHBlbmQoCiAgICBlbCgiaDIiLCIiLCLmi4XlvZPjg6zjg4Pjgrnjg7MiKQogICk7CgogIGlmKCFkYXRhLmxlc3NvbnMubGVuZ3RoKXsKCiAgICBjb250ZW50LmFwcGVuZCgKICAgICAgZWwoImRpdiIsImNhcmQiLAogICAgICAgICLnj77lnKjjgIHlhazplovkuK3jga7jg6zjg4Pjgrnjg7Pjga/jgYLjgorjgb7jgZvjgpPjgIIiKQogICAgKTsKCiAgfQoKICBjb25zdCB0eXBlcz17CgogICAgcGVyc29uYWw6IuODkeODvOOCveODiuODqyIsCiAgICBncm91cDoi44Kw44Or44O844OXIiwKICAgIGRpZXQ6IuODgOOCpOOCqOODg+ODiCIsCiAgICBtb250aGx5OiLmnIjpoY3jg6zjg4Pjgrnjg7MiCgogIH07CgogIGZvcihjb25zdCBsZXNzb24gb2YgZGF0YS5sZXNzb25zKXsKCiAgICBjb25zdCBpdGVtPWVsKCJhcnRpY2xlIiwiY2FyZCIpOwoKICAgIGNvbnN0IHRyaWFsPQogICAgICBOdW1iZXIobGVzc29uLmlzX3RyaWFsKT09PTEgJiYKICAgICAgTnVtYmVyKGxlc3Nvbi5wcmljZSk9PT0wICYmCiAgICAgIGxlc3Nvbi5sZXNzb25fdHlwZSE9PSJtb250aGx5IjsKCiAgICBpdGVtLmFwcGVuZCgKCiAgICAgIGVsKCJwIiwiZW5nbGlzaCIsCiAgICAgICAgdHlwZXNbbGVzc29uLmxlc3Nvbl90eXBlXXx8CiAgICAgICAgIkxFU1NPTiIpLAoKICAgICAgZWwoImgyIiwiIixsZXNzb24udGl0bGUpLAoKICAgICAgZWwoInAiLCJwcm9maWxlLXRleHQiLAogICAgICAgIGxlc3Nvbi5kZXNjcmlwdGlvbnx8IiIpLAoKICAgICAgZWwoInAiLCJub3RlIiwKICAgICAgICBsZXNzb24uZHVyYXRpb24rIuWIhiIpLAoKICAgICAgZWwoImRpdiIsInByaWNlIiwKICAgICAgICB0cmlhbAogICAgICAgICAgPyLnhKHmlpnkvZPpqJMiCiAgICAgICAgICA6IsKlIitOdW1iZXIobGVzc29uLnByaWNlKQogICAgICAgICAgICAudG9Mb2NhbGVTdHJpbmcoImphLUpQIikpCgogICAgKTsKCiAgICBpZih0cmlhbCl7CgogICAgICBpdGVtLmFwcGVuZCgKICAgICAgICBsaW5rKAogICAgICAgICAgIueEoeaWmeS9k+mok+OCkuS6iOe0hOOBmeOCiyIsCiAgICAgICAgICAiLi9ib29raW5nLmh0bWw/aWQ9IisKICAgICAgICAgIGVuY29kZVVSSUNvbXBvbmVudChsZXNzb24uaWQpCiAgICAgICAgKQogICAgICApOwoKICAgIH1lbHNlewoKICAgICAgaXRlbS5hcHBlbmQoCiAgICAgICAgZWwoInAiLCJub3RlIiwKICAgICAgICAgICLmnInmlpnkuojntITjga7lj5fku5jjga/mupblgpnkuK3jgafjgZnjgIIiKQogICAgICApOwoKICAgIH0KCiAgICBjb250ZW50LmFwcGVuZChpdGVtKTsKCiAgfQoKICBjb250ZW50LmFwcGVuZCgKCiAgICBsaW5rKAogICAgICAi6Kyb5bir5LiA6Kan44G45oi744KLIiwKICAgICAgIi4vaW5zdHJ1Y3Rvci1wcm9maWxlLmh0bWwiLAogICAgICAic2Vjb25kYXJ5IgogICAgKSwKCiAgICBsaW5rKAogICAgICAi44Os44OD44K544Oz44KS5o6i44GZIiwKICAgICAgIi4vbGVzc29ucy5odG1sIiwKICAgICAgInNlY29uZGFyeSIKICAgICkKCiAgKTsKCn0KCgphc3luYyBmdW5jdGlvbiBzdGFydCgpewoKICB0cnl7CgogICAgaWYobW9kZT09PSJlZGl0Iil7CgogICAgICBhd2FpdCBlZGl0UHJvZmlsZSgpOwoKICAgIH1lbHNlIGlmKGluc3RydWN0b3JJZCE9PW51bGwpewoKICAgICAgYXdhaXQgaW5zdHJ1Y3RvckRldGFpbCgpOwoKICAgIH1lbHNlewoKICAgICAgYXdhaXQgaW5zdHJ1Y3Rvckxpc3QoKTsKCiAgICB9CgogIH1jYXRjaChlcnJvcil7CgogICAgY29udGVudC5yZXBsYWNlQ2hpbGRyZW4oCiAgICAgIGVsKCJkaXYiLCJjYXJkIGVycm9yIixlcnJvci5tZXNzYWdlKQogICAgKTsKCiAgICBpZihlcnJvci5zdGF0dXM9PT00MDEpewoKICAgICAgY29udGVudC5hcHBlbmQoCiAgICAgICAgbGluaygi44Ot44Kw44Kk44Oz44GZ44KLIiwiLi9hcHAuaHRtbCIpCiAgICAgICk7CgogICAgfQoKICAgIGNvbnRlbnQuYXBwZW5kKAogICAgICBsaW5rKAogICAgICAgICLjg5vjg7zjg6DjgbjmiLvjgosiLAogICAgICAgICIuL2luZGV4Lmh0bWwiLCJzZWNvbmRhcnkiCiAgICAgICkKICAgICk7CgogIH0KCn0KCnN0YXJ0KCk7Cgo8L3NjcmlwdD4KPC9ib2R5Pgo8L2h0bWw+Cg=="],"/instructor.html":["text/html; charset=utf-8","PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImphIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9IlVURi04Ij4KPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCwgaW5pdGlhbC1zY2FsZT0xIj4KPHRpdGxlPmxpbmVuIHwgSW5zdHJ1Y3RvcjwvdGl0bGU+Cgo8bGluayBocmVmPSJodHRwczovL2ZvbnRzLmdvb2dsZWFwaXMuY29tL2NzczI/ZmFtaWx5PVNoaXBwb3JpK01pbmNobzp3Z2h0QDQwMDs1MDA7NjAwJmZhbWlseT1Ob3RvK1NhbnMrSlA6d2dodEAzMDA7NDAwOzUwMCZkaXNwbGF5PXN3YXAiIHJlbD0ic3R5bGVzaGVldCI+Cgo8c3R5bGU+Cip7Ym94LXNpemluZzpib3JkZXItYm94fQpib2R5ewogbWFyZ2luOjA7CiBiYWNrZ3JvdW5kOiNmMGVkZTc7CiBjb2xvcjojNjI1YjRmOwogZm9udC1mYW1pbHk6J05vdG8gU2FucyBKUCcsc2Fucy1zZXJpZjsKfQpoZWFkZXJ7CiBiYWNrZ3JvdW5kOiNmY2ZhZjc7CiBwYWRkaW5nOjI4cHggMjRweDsKIGJvcmRlci1ib3R0b206MXB4IHNvbGlkICNkZWQ4Y2U7Cn0KLmxvZ297CiBmb250LWZhbWlseTpHZW9yZ2lhLHNlcmlmOwogZm9udC1zaXplOjQ4cHg7CiBsZXR0ZXItc3BhY2luZzo4cHg7Cn0KLnN1YnsKIGZvbnQtc2l6ZToxMXB4OwogbGV0dGVyLXNwYWNpbmc6NHB4OwogY29sb3I6Izk1OGI3YzsKfQptYWluewogbWF4LXdpZHRoOjU0MHB4OwogbWFyZ2luOmF1dG87CiBwYWRkaW5nOjMwcHggMjBweDsKfQpoMXsKIGZvbnQtZmFtaWx5Okdlb3JnaWEsc2VyaWY7CiBmb250LXNpemU6MzZweDsKIGZvbnQtd2VpZ2h0OjQwMDsKIG1hcmdpbi1ib3R0b206MTBweDsKfQpoMnsKIGZvbnQtZmFtaWx5OidTaGlwcG9yaSBNaW5jaG8nLHNlcmlmOwogZm9udC1zaXplOjIycHg7CiBmb250LXdlaWdodDo1MDA7Cn0KcHsKIGZvbnQtc2l6ZToxM3B4OwogbGluZS1oZWlnaHQ6MjsKfQouY2FyZHsKIGJhY2tncm91bmQ6I2ZjZmFmNzsKIGJvcmRlci1yYWRpdXM6MjJweDsKIHBhZGRpbmc6MjVweDsKIG1hcmdpbjoyNHB4IDA7Cn0KbGFiZWx7CiBkaXNwbGF5OmJsb2NrOwogZm9udC1zaXplOjEzcHg7CiBtYXJnaW46MjBweCAwIDhweDsKfQppbnB1dCx0ZXh0YXJlYXsKIHdpZHRoOjEwMCU7CiBwYWRkaW5nOjE0cHg7CiBib3JkZXI6MXB4IHNvbGlkICNkZWQ4Y2U7CiBiYWNrZ3JvdW5kOiNmZmY7CiBib3JkZXItcmFkaXVzOjEwcHg7CiBmb250OmluaGVyaXQ7CiBjb2xvcjojNjI1YjRmOwp9CnRleHRhcmVhewogbWluLWhlaWdodDoxMzBweDsKIHJlc2l6ZTp2ZXJ0aWNhbDsKfQpidXR0b257CiB3aWR0aDoxMDAlOwogcGFkZGluZzoxNnB4OwogbWFyZ2luLXRvcDoyMnB4OwogYm9yZGVyOjA7CiBib3JkZXItcmFkaXVzOjEycHg7CiBiYWNrZ3JvdW5kOiM5MjliODc7CiBjb2xvcjp3aGl0ZTsKIGZvbnQ6aW5oZXJpdDsKfQpidXR0b246ZGlzYWJsZWR7CiBvcGFjaXR5Oi41NTsKfQoubm90aWNlewogYmFja2dyb3VuZDojZTllOWRmOwogcGFkZGluZzoxNnB4OwogYm9yZGVyLXJhZGl1czoxMnB4OwogZm9udC1zaXplOjEycHg7CiBsaW5lLWhlaWdodDoxLjk7Cn0KYXtjb2xvcjojN2M4NzZlfQpmb290ZXJ7CiB0ZXh0LWFsaWduOmNlbnRlcjsKIHBhZGRpbmc6MzBweDsKIGZvbnQtc2l6ZToxMnB4OwogbGV0dGVyLXNwYWNpbmc6MnB4Owp9Cjwvc3R5bGU+CjwvaGVhZD4KCjxib2R5PgoKPGhlYWRlcj4KPGRpdiBjbGFzcz0ibG9nbyI+bGluZW48L2Rpdj4KPGRpdiBjbGFzcz0ic3ViIj5JTlNUUlVDVE9SPC9kaXY+CjwvaGVhZGVyPgoKPG1haW4+Cgo8aDE+VGVhY2ggd2l0aCBsaW5lbi48L2gxPgoKPGgyPuOBguOBquOBn+OCieOBl+OBhOODqOOCrOOCkuOAgeWxiuOBkeOCi+OAgjwvaDI+Cgo8cD4K5b+D44Go6Lqr5L2T44KS5pW044GI44KL5pmC6ZaT44KS44CB44KC44Gj44Go6Lqr6L+R44Gr44CCCuOBguOBquOBn+OBrue1jOmok+OChOaDs+OBhOOCkuOAgeW/heimgeOBqOOBl+OBpuOBhOOCi+aWueOBuOOAggpsaW5lbuOBp+ism+W4q+OBqOOBl+OBpua0u+WLleOCkuWni+OCgeOBvuOBm+OCk+OBi+OAggo8L3A+Cgo8c2VjdGlvbiBjbGFzcz0iY2FyZCI+Cgo8aDI+6Kyb5bir44OX44Ot44OV44Kj44O844Or55m76YyyPC9oMj4KCjxwPgrkvJrlk6HnmbvpjLLjgYzjgYrmuIjjgb/jgafjgarjgYTmlrnjga/jgIEK5YWI44Gr5Lya5ZOh55m76Yyy44KS44GK6aGY44GE44GE44Gf44GX44G+44GZ44CCCjwvcD4KCjxhIGhyZWY9ImFwcC5odG1sIj7kvJrlk6HnmbvpjLLjg7vjg63jgrDjgqTjg7Pjga/jgZPjgaHjgok8L2E+Cgo8Zm9ybSBpZD0iaW5zdHJ1Y3RvckZvcm0iPgoKPGxhYmVsIGZvcj0iZGlzcGxheU5hbWUiPuism+W4q+WQjeODu+a0u+WLleWQjTwvbGFiZWw+CjxpbnB1dCBpZD0iZGlzcGxheU5hbWUiIG1heGxlbmd0aD0iODAiCiBwbGFjZWhvbGRlcj0i44GK5a6i5qeY44Gr6KGo56S644GZ44KL44GK5ZCN5YmNIiByZXF1aXJlZD4KCjxsYWJlbCBmb3I9InF1YWxpZmljYXRpb24iPuS/neacieizh+agvDwvbGFiZWw+Cjx0ZXh0YXJlYSBpZD0icXVhbGlmaWNhdGlvbiIgbWF4bGVuZ3RoPSIxMDAwIgogcGxhY2Vob2xkZXI9IlJZVDIwMOOAgeODqOOCrOaMh+Wwjuizh+agvOOBquOBqSI+PC90ZXh0YXJlYT4KCjxsYWJlbCBmb3I9InByb2ZpbGUiPuiHquW3see0ueS7i+ODu+e1jOattDwvbGFiZWw+Cjx0ZXh0YXJlYSBpZD0icHJvZmlsZSIgbWF4bGVuZ3RoPSIzMDAwIgogcGxhY2Vob2xkZXI9IuODqOOCrOOBrue1jOmok+OChOW+l+aEj+OBquODrOODg+OCueODs+OBquOBqSIgcmVxdWlyZWQ+PC90ZXh0YXJlYT4KCjxsYWJlbCBmb3I9InBob3RvVXJsIj7jg5fjg63jg5XjgqPjg7zjg6vlhpnnnJ9VUkw8L2xhYmVsPgo8aW5wdXQgaWQ9InBob3RvVXJsIiB0eXBlPSJ1cmwiCiBwbGFjZWhvbGRlcj0iaHR0cHM6Ly8iPgoKPHA+5YaZ55yf44Gu55u05o6l44Ki44OD44OX44Ot44O844OJ5qmf6IO944Gv5rqW5YKZ5Lit44Gn44GZ44CCPC9wPgoKPGRpdiBjbGFzcz0ibm90aWNlIj4K55m76Yyy5b6M44CB6YGL5Za25LqL5YuZ5bGA44Gr44KI44KL5a+p5p+744KS6KGM44GE44G+44GZ44CCCuaJv+iqjeOBleOCjOOCi+OBvuOBp+OBr+OAgeOBiuWuouanmOOBq+ODl+ODreODleOCo+ODvOODq+OBr+WFrOmWi+OBleOCjOOBvuOBm+OCk+OAggrorJvluKvnmbvpjLLjga7nlLPoq4vlvozjgIHjgZTmnKzkurrjgavjgojjgovlpZHntITjga7pm7vlrZDnvbLlkI3jgpLooYzjgaPjgabjgY/jgaDjgZXjgYTjgILjg6zjg4Pjgrnjg7Pjga7nlLPovrzjgb/lj5fku5jjgajjga/liKXjgavnvbLlkI3jgafjgY3jgb7jgZnjgIIKPGEgaHJlZj0iL2xpbmVuX3RlYWNoZXJfY29udHJhY3QuaHRtbCI+6Kyb5bir5aWR57SE44Gu5YaF5a6577yI6Zay6Kan44Gu44G/77yJPC9hPuOCkuOBlOeiuuiqjeOBj+OBoOOBleOBhOOAggo8L2Rpdj4KCjxsYWJlbCBzdHlsZT0iZGlzcGxheTpibG9jayI+PGlucHV0IHR5cGU9ImNoZWNrYm94IiByZXF1aXJlZCBzdHlsZT0id2lkdGg6YXV0bzttYXJnaW4tcmlnaHQ6OHB4IiBpZD0iY29udHJhY3RSZWFkIiBkYXRhLXZlcnNpb249IjIwMjYtMTItMjUtMDEiIGRhdGEtc2hhPSIzNjM1ZjZjMWRlMTUzNTkxYmU0ZDY2NGI4NDE0MWM0YzYyYzg4NjQ3ZTA4ZTE5MWRkMWNjMWE2YjZmNTFjNjM5Ij48YSBocmVmPSIvbGluZW5fdGVhY2hlcl9jb250cmFjdC5odG1sIiB0YXJnZXQ9Il9ibGFuayI+6Kyb5bir5aWR57SE44Gu5YaF5a65PC9hPuOCkuiqreOBv+OBvuOBl+OBnzwvbGFiZWw+CjxidXR0b24gaWQ9ImFwcGx5QnV0dG9uIiB0eXBlPSJzdWJtaXQiIGRpc2FibGVkPgrjg63jgrDjgqTjg7PnirbmhYvjgpLnorroqo3kuK3igKYKPC9idXR0b24+Cgo8cCBpZD0ibWVzc2FnZSIgcm9sZT0ic3RhdHVzIj48L3A+CjxwIGlkPSJjb250cmFjdEFjdGlvbiIgaGlkZGVuPjxhIGhyZWY9Ii9sZWdhbC1jb250cmFjdC5odG1sP2tpbmQ9Y29udHJhY3QtaW5zdHJ1Y3RvciI+6Kyb5bir5aWR57SE44Gu6Zu75a2Q572y5ZCN44O75o6n44GI44Gv44GT44Gh44KJPC9hPjwvcD4KCjwvZm9ybT4KCjwvc2VjdGlvbj4KCjxzZWN0aW9uIGNsYXNzPSJjYXJkIj4KPGgyPuS7iuW+jOOBruODrOODg+OCueODs++8iOaPkOS+m+ODu+eUs+i+vOOBv+OBr+a6luWCmeS4re+8iTwvaDI+Cgo8cD4wMeOAgOeEoeaWmeS9k+mok+ODrOODg+OCueODszwvcD4KPHA+MDLjgIDjg5Hjg7zjgr3jg4rjg6vjg6jjgqw8L3A+CjxwPjAz44CA44Kw44Or44O844OX44Os44OD44K544OzPC9wPgo8cD4wNOOAgOOCquODs+ODqeOCpOODs+ODgOOCpOOCqOODg+ODiOaMh+WwjjwvcD4KPHA+MDXjgIDmnIjpoY3liLbjg6zjg4Pjgrnjg7M8L3A+Cgo8L3NlY3Rpb24+Cgo8L21haW4+Cgo8Zm9vdGVyPgpNYWtlIHRpbWUgZm9yIHlvdXJzZWxmLgo8cD48YSBocmVmPSJpbmRleC5odG1sIj7jg4jjg4Pjg5fjg5rjg7zjgrjjgbjmiLvjgos8L2E+PC9wPgo8cCBjbGFzcz0ibGluZW4tbGVnYWwtbGlua3MiIHN0eWxlPSJ0ZXh0LWFsaWduOmNlbnRlcjtmb250LXNpemU6MTJweDtsaW5lLWhlaWdodDoyIj4KICA8YSBocmVmPSIvbGluZW5fdGVybXMuaHRtbCI+5Yip55So6KaP57SEPC9hPiDvvZwgPGEgaHJlZj0iL2xpbmVuX3RlYWNoZXJfY29udHJhY3QuaHRtbCI+6Kyb5bir5aWR57SEPC9hPiDvvZwgPGEgaHJlZj0iL2xpbmVuX3Rva3VzaG9oby5odG1sIj7nibnllYbms5XooajoqJg8L2E+IO+9nCA8YSBocmVmPSIvbGluZW5fcHJpdmFjeS5odG1sIj7jg5fjg6njgqTjg5Djgrfjg7zjg53jg6rjgrfjg7w8L2E+CjwvcD4KPC9mb290ZXI+Cgo8c2NyaXB0IHNyYz0iLi9pbnN0cnVjdG9yLmpzIiBkZWZlcj48L3NjcmlwdD4KCjwvYm9keT4KPC9odG1sPgo="],"/instructor.js":["text/javascript; charset=utf-8","InVzZSBzdHJpY3QiOwoKY29uc3QgJCA9IGlkID0+IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKGlkKTsKCmFzeW5jIGZ1bmN0aW9uIGFwaShwYXRoLCBkYXRhKSB7CiAgY29uc3QgcmVzcG9uc2UgPSBhd2FpdCBmZXRjaCgiL2FwaS8iICsgcGF0aCwgewogICAgbWV0aG9kOiBkYXRhID09PSB1bmRlZmluZWQgPyAiR0VUIiA6ICJQT1NUIiwKICAgIGNyZWRlbnRpYWxzOiAic2FtZS1vcmlnaW4iLAogICAgY2FjaGU6ICJuby1zdG9yZSIsCiAgICBoZWFkZXJzOiB7CiAgICAgICJDb250ZW50LVR5cGUiOiAiYXBwbGljYXRpb24vanNvbiIKICAgIH0sCiAgICBib2R5OiBkYXRhID09PSB1bmRlZmluZWQKICAgICAgPyB1bmRlZmluZWQKICAgICAgOiBKU09OLnN0cmluZ2lmeShkYXRhKQogIH0pOwoKICBjb25zdCByZXN1bHQgPSBhd2FpdCByZXNwb25zZS5qc29uKCk7CgogIGlmICghcmVzcG9uc2Uub2spIHsKICAgIGNvbnN0IGVycm9yID0gbmV3IEVycm9yKAogICAgICByZXN1bHQuZXJyb3IgfHwgIuWHpueQhuOBq+WkseaVl+OBl+OBvuOBl+OBn+OAgiIKICAgICk7CiAgICBlcnJvci5zdGF0dXMgPSByZXNwb25zZS5zdGF0dXM7CiAgICB0aHJvdyBlcnJvcjsKICB9CgogIHJldHVybiByZXN1bHQ7Cn0KCmZ1bmN0aW9uIG1lc3NhZ2UodGV4dCkgewogICQoIm1lc3NhZ2UiKS50ZXh0Q29udGVudCA9IHRleHQ7Cn0KCmZ1bmN0aW9uIGxvY2tGb3JtKHRleHQpIHsKICAkKCJhcHBseUJ1dHRvbiIpLmRpc2FibGVkID0gdHJ1ZTsKICAkKCJhcHBseUJ1dHRvbiIpLnRleHRDb250ZW50ID0gdGV4dDsKfQoKZnVuY3Rpb24gc2hvd1Byb2ZpbGUoZGF0YSwgYWNjb3VudCkgewogICQoImNvbnRyYWN0QWN0aW9uIikuaGlkZGVuID0gIVswLDFdLmluY2x1ZGVzKE51bWJlcihkYXRhLmFwcHJvdmVkKSk7CiAgJCgiZGlzcGxheU5hbWUiKS52YWx1ZSA9IGRhdGEuZGlzcGxheV9uYW1lIHx8ICIiOwogICQoInF1YWxpZmljYXRpb24iKS52YWx1ZSA9IGRhdGEucXVhbGlmaWNhdGlvbiB8fCAiIjsKICAkKCJwcm9maWxlIikudmFsdWUgPSBkYXRhLnByb2ZpbGUgfHwgIiI7CiAgJCgicGhvdG9VcmwiKS52YWx1ZSA9IGRhdGEucGhvdG9fdXJsIHx8ICIiOwoKICBpZiAoTnVtYmVyKGRhdGEuYXBwcm92ZWQpID09PSAxKSB7CiAgICBsb2NrRm9ybSgi5om/6KqN5riI44G/Iik7CiAgICBtZXNzYWdlKGFjY291bnQucm9sZSA9PT0gImluc3RydWN0b3IiID8gIuism+W4q+eZu+mMsuOBjOaJv+iqjeOBleOCjOOBvuOBl+OBn+OAgiIgOiAi6Kyb5bir55m76Yyy44Gv5om/6KqN5riI44G/44Gn44GZ44CC5aWR57SE44Gr6Zu75a2Q572y5ZCN44GZ44KL44Go6Kyb5bir44Ki44Kr44Km44Oz44OI44Gr44Gq44KK44G+44GZ44CCIik7CiAgfSBlbHNlIGlmIChOdW1iZXIoZGF0YS5hcHByb3ZlZCkgPT09IC0xKSB7CiAgICBsb2NrRm9ybSgi5a+p5p+757WQ5p6c44KS44GU56K66KqN44GP44Gg44GV44GEIik7CiAgICBtZXNzYWdlKCLpgYvllrbkuovli5nlsYDjgbjjgYrllY/jgYTlkIjjgo/jgZvjgY/jgaDjgZXjgYTjgIIiKTsKICB9IGVsc2UgewogICAgbG9ja0Zvcm0oIuWvqeafu+S4rSIpOwogICAgbWVzc2FnZSgi6Kyb5bir55m76Yyy44Gu55Sz6KuL44KS5Y+X44GR5LuY44GR44G+44GX44Gf44CC5aWR57SE44Gr6Zu75a2Q572y5ZCN44GX44Gm5om/6KqN44KS44GK5b6F44Gh44GP44Gg44GV44GE44CCIik7CiAgfQoKICAkKCJpbnN0cnVjdG9yRm9ybSIpCiAgICAucXVlcnlTZWxlY3RvckFsbCgiaW5wdXQsIHRleHRhcmVhIikKICAgIC5mb3JFYWNoKGVsZW1lbnQgPT4gewogICAgICBlbGVtZW50LnJlYWRPbmx5ID0gdHJ1ZTsKICAgIH0pOwp9Cgphc3luYyBmdW5jdGlvbiBpbml0aWFsaXplKCkgewogIGxvY2tGb3JtKCLnorroqo3kuK3igKYiKTsKICAkKCJjb250cmFjdEFjdGlvbiIpLmhpZGRlbiA9IHRydWU7CgogIHRyeSB7CiAgICBjb25zdCBhY2NvdW50ID0gYXdhaXQgYXBpKCJtZSIpOwoKICAgIGlmICghYWNjb3VudC51c2VyKSB7CiAgICAgIGxvY2tGb3JtKCLjg63jgrDjgqTjg7PjgZfjgabjgY/jgaDjgZXjgYQiKTsKICAgICAgbWVzc2FnZSgi5YWI44Gr5Lya5ZOh55m76Yyy44G+44Gf44Gv44Ot44Kw44Kk44Oz44KS44GX44Gm44GP44Gg44GV44GE44CCIik7CiAgICAgIHJldHVybjsKICAgIH0KCiAgICBpZiAoYWNjb3VudC51c2VyLnJvbGUgPT09ICJhZG1pbiIpIHsKICAgICAgbG9ja0Zvcm0oIuism+W4q+eUqOOCouOCq+OCpuODs+ODiOOBjOW/heimgeOBp+OBmSIpOwogICAgICBtZXNzYWdlKCLnrqHnkIbogIXku6XlpJbjga7kvJrlk6HjgqLjgqvjgqbjg7Pjg4jjgafnlLPoq4vjgZfjgabjgY/jgaDjgZXjgYTjgIIiKTsKICAgICAgcmV0dXJuOwogICAgfQoKICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IGFwaSgiaW5zdHJ1Y3Rvci9tZSIpOwoKICAgIGlmIChyZXN1bHQuaW5zdHJ1Y3RvcikgewogICAgICBzaG93UHJvZmlsZShyZXN1bHQuaW5zdHJ1Y3RvciwgYWNjb3VudC51c2VyKTsKICAgICAgcmV0dXJuOwogICAgfQoKICAgICQoImRpc3BsYXlOYW1lIikudmFsdWUgPSBhY2NvdW50LnVzZXIubmFtZSB8fCAiIjsKICAgICQoImFwcGx5QnV0dG9uIikuZGlzYWJsZWQgPSBmYWxzZTsKICAgICQoImFwcGx5QnV0dG9uIikudGV4dENvbnRlbnQgPSAi6Kyb5bir55m76Yyy44KS55Sz6KuL44GZ44KLIjsKICAgIG1lc3NhZ2UoIiIpOwoKICB9IGNhdGNoIChlcnJvcikgewogICAgaWYgKGVycm9yLnN0YXR1cyA9PT0gNDAxKSB7CiAgICAgIGxvY2tGb3JtKCLjg63jgrDjgqTjg7PjgZfjgabjgY/jgaDjgZXjgYQiKTsKICAgICAgbWVzc2FnZSgi5YWI44Gr5Lya5ZOh44Oa44O844K444GL44KJ44Ot44Kw44Kk44Oz44GX44Gm44GP44Gg44GV44GE44CCIik7CiAgICB9IGVsc2UgewogICAgICBsb2NrRm9ybSgi55m76Yyy5qmf6IO944Gv5rqW5YKZ5Lit44Gn44GZIik7CiAgICAgIG1lc3NhZ2UoIuePvuWcqOOAgeism+W4q+eZu+mMsuapn+iDveOCkua6luWCmeOBl+OBpuOBhOOBvuOBmeOAgiIpOwogICAgfQogIH0KfQoKJCgiaW5zdHJ1Y3RvckZvcm0iKS5hZGRFdmVudExpc3RlbmVyKAogICJzdWJtaXQiLAogIGFzeW5jIGV2ZW50ID0+IHsKICAgIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7CgogICAgbG9ja0Zvcm0oIueUs+iri+OBl+OBpuOBhOOBvuOBmeKApiIpOwogICAgbWVzc2FnZSgiIik7CgogICAgdHJ5IHsKICAgICAgY29uc3QgcmVhZCA9ICQoImNvbnRyYWN0UmVhZCIpOwogICAgICBpZiAoIXJlYWQ/LmNoZWNrZWQpIHRocm93IG5ldyBFcnJvcigi6Kyb5bir5aWR57SE44Gu5YaF5a6544KS44GU56K66KqN44GP44Gg44GV44GE44CC55S76Z2i44KS5YaN6Kqt44G/6L6844G/44GX44Gm44GP44Gg44GV44GE44CCIik7CiAgICAgIGF3YWl0IGFwaSgiaW5zdHJ1Y3Rvci9hcHBseSIsIHsKICAgICAgICBjb250cmFjdF9yZWFkOiB7IGFja25vd2xlZGdlZDogdHJ1ZSwKICAgICAgICAgIHZlcnNpb246IHJlYWQuZGF0YXNldC52ZXJzaW9uLCBzaGEyNTY6IHJlYWQuZGF0YXNldC5zaGEKICAgICAgICB9LAogICAgICAgIGRpc3BsYXlfbmFtZTogJCgiZGlzcGxheU5hbWUiKS52YWx1ZS50cmltKCksCiAgICAgICAgcXVhbGlmaWNhdGlvbjogJCgicXVhbGlmaWNhdGlvbiIpLnZhbHVlLnRyaW0oKSwKICAgICAgICBwcm9maWxlOiAkKCJwcm9maWxlIikudmFsdWUudHJpbSgpLAogICAgICAgIHBob3RvX3VybDogJCgicGhvdG9VcmwiKS52YWx1ZS50cmltKCkKICAgICAgfSk7CgogICAgICBhd2FpdCBpbml0aWFsaXplKCk7CgogICAgfSBjYXRjaCAoZXJyb3IpIHsKICAgICAgbWVzc2FnZShlcnJvci5tZXNzYWdlKTsKCiAgICAgIGlmIChlcnJvci5zdGF0dXMgPT09IDQwOSkgewogICAgICAgIGF3YWl0IGluaXRpYWxpemUoKTsKICAgICAgfSBlbHNlIGlmICgKICAgICAgICBlcnJvci5zdGF0dXMgPT09IDQwMSB8fAogICAgICAgIGVycm9yLnN0YXR1cyA9PT0gNDAzCiAgICAgICkgewogICAgICAgIGxvY2tGb3JtKCLjg63jgrDjgqTjg7PnirbmhYvjgpLjgZTnorroqo3jgY/jgaDjgZXjgYQiKTsKICAgICAgfSBlbHNlIHsKICAgICAgICAkKCJhcHBseUJ1dHRvbiIpLmRpc2FibGVkID0gZmFsc2U7CiAgICAgICAgJCgiYXBwbHlCdXR0b24iKS50ZXh0Q29udGVudCA9CiAgICAgICAgICAi6Kyb5bir55m76Yyy44KS55Sz6KuL44GZ44KLIjsKICAgICAgfQogICAgfQogIH0KKTsKCmluaXRpYWxpemUoKTsK"],"/lesson-create.html":["text/html; charset=utf-8","PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImphIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9IlVURi04Ij4KPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCwgaW5pdGlhbC1zY2FsZT0xIj4KPG1ldGEgbmFtZT0iY29sb3Itc2NoZW1lIiBjb250ZW50PSJsaWdodCI+Cjx0aXRsZT7jg6zjg4Pjgrnjg7PnrqHnkIYgfCBsaW5lbjwvdGl0bGU+Cgo8bGluayBocmVmPSJodHRwczovL2ZvbnRzLmdvb2dsZWFwaXMuY29tL2NzczI/ZmFtaWx5PVNoaXBwb3JpK01pbmNobzp3Z2h0QDQwMDs1MDA7NjAwJmZhbWlseT1Ob3RvK1NhbnMrSlA6d2dodEAzMDA7NDAwOzUwMCZkaXNwbGF5PXN3YXAiIHJlbD0ic3R5bGVzaGVldCI+Cgo8c3R5bGU+Cip7Ym94LXNpemluZzpib3JkZXItYm94fQoKYm9keXsKICBtYXJnaW46MDsKICBiYWNrZ3JvdW5kOiNlZWVjZTU7CiAgY29sb3I6IzVlNWU1MjsKICBmb250OjE0cHgvMS45ICdOb3RvIFNhbnMgSlAnLHNhbnMtc2VyaWY7Cn0KCmhlYWRlcnsKICBwYWRkaW5nOjI0cHg7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgYmFja2dyb3VuZDojZmFmOWY1OwogIGJvcmRlci1ib3R0b206MXB4IHNvbGlkICNkZWRkZDU7Cn0KCi5sb2dvewogIGZvbnQ6MzZweCBHZW9yZ2lhLHNlcmlmOwogIGxldHRlci1zcGFjaW5nOjVweDsKfQoKLmxvZ28tc3ViewogIGZvbnQtc2l6ZToxMHB4OwogIGxldHRlci1zcGFjaW5nOjRweDsKfQoKbWFpbnsKICBtYXgtd2lkdGg6NjAwcHg7CiAgbWFyZ2luOmF1dG87CiAgcGFkZGluZzoyOHB4IDIwcHg7Cn0KCi5oZXJvewogIHBhZGRpbmc6MjBweCAwIDI4cHg7Cn0KCi5oZXJvIGgxewogIGZvbnQ6bm9ybWFsIDM4cHggR2VvcmdpYSxzZXJpZjsKICBtYXJnaW46MTJweCAwOwp9CgouZW5nbGlzaHsKICBmb250LXNpemU6MTFweDsKICBsZXR0ZXItc3BhY2luZzozcHg7CiAgY29sb3I6IzkyOTI4NzsKfQoKLmNhcmR7CiAgYmFja2dyb3VuZDojZmFmOWY1OwogIGJvcmRlci1yYWRpdXM6MjRweDsKICBwYWRkaW5nOjI0cHg7CiAgbWFyZ2luLWJvdHRvbToyMnB4Owp9CgpoMnsKICBmb250OjUwMCAyM3B4ICdTaGlwcG9yaSBNaW5jaG8nLHNlcmlmOwogIG1hcmdpbjoxMHB4IDAgMjJweDsKfQoKbGFiZWx7CiAgZGlzcGxheTpibG9jazsKICBtYXJnaW46MThweCAwIDdweDsKICBmb250LXNpemU6MTNweDsKfQoKaW5wdXQsc2VsZWN0LHRleHRhcmVhewogIHdpZHRoOjEwMCU7CiAgcGFkZGluZzoxNHB4OwogIGJvcmRlcjoxcHggc29saWQgI2Q5ZDljZjsKICBib3JkZXItcmFkaXVzOjEwcHg7CiAgYmFja2dyb3VuZDp3aGl0ZTsKICBjb2xvcjojNWU1ZTUyOwogIGZvbnQ6aW5oZXJpdDsKICBmb250LXNpemU6MTZweDsKfQoKdGV4dGFyZWF7CiAgbWluLWhlaWdodDoxMzBweDsKICByZXNpemU6dmVydGljYWw7Cn0KCi5jaGVja3sKICBkaXNwbGF5OmZsZXg7CiAgYWxpZ24taXRlbXM6Y2VudGVyOwogIGdhcDoxMnB4OwogIGJhY2tncm91bmQ6I2VlZWVlNTsKICBwYWRkaW5nOjE0cHg7CiAgYm9yZGVyLXJhZGl1czoxMnB4Owp9CgouY2hlY2sgaW5wdXR7CiAgd2lkdGg6MjBweDsKICBoZWlnaHQ6MjBweDsKICBhY2NlbnQtY29sb3I6Izk2OWU4OTsKfQoKYnV0dG9uewogIGZvbnQ6aW5oZXJpdDsKICBjdXJzb3I6cG9pbnRlcjsKICBib3JkZXI6MDsKICBib3JkZXItcmFkaXVzOjEwcHg7Cn0KCi5wcmltYXJ5ewogIHdpZHRoOjEwMCU7CiAgYmFja2dyb3VuZDojOTY5ZTg5OwogIGNvbG9yOndoaXRlOwogIHBhZGRpbmc6MTZweDsKICBtYXJnaW4tdG9wOjIwcHg7Cn0KCi5zZWNvbmRhcnl7CiAgYmFja2dyb3VuZDojZTllOWRmOwogIGNvbG9yOiM2MjY5NTc7CiAgcGFkZGluZzoxMnB4Owp9Cgoub3V0bGluZXsKICBiYWNrZ3JvdW5kOnRyYW5zcGFyZW50OwogIGJvcmRlcjoxcHggc29saWQgIzk2OWU4OTsKICBjb2xvcjojNzQ3ZDY1OwogIHBhZGRpbmc6MTJweDsKfQoKYnV0dG9uOmRpc2FibGVkewogIG9wYWNpdHk6LjU7CiAgY3Vyc29yOmRlZmF1bHQ7Cn0KCi5ub3RlewogIGZvbnQtc2l6ZToxMnB4OwogIGNvbG9yOiM4OTg5N2Q7Cn0KCi5sZXNzb257CiAgcGFkZGluZzoyMnB4IDA7CiAgYm9yZGVyLWJvdHRvbToxcHggc29saWQgI2RlZGRkNTsKfQoKLmxlc3NvbjpsYXN0LWNoaWxkewogIGJvcmRlci1ib3R0b206MDsKfQoKLmxlc3Nvbi10aXRsZXsKICBmb250LXNpemU6MThweDsKICBmb250LXdlaWdodDo1MDA7Cn0KCi5sZXNzb24taW5mb3sKICBmb250LXNpemU6MTJweDsKICBjb2xvcjojODE4MTc0Owp9CgouZGVzY3JpcHRpb257CiAgZm9udC1zaXplOjEzcHg7CiAgd2hpdGUtc3BhY2U6cHJlLXdyYXA7CiAgb3ZlcmZsb3ctd3JhcDphbnl3aGVyZTsKfQoKLnN0YXR1c3sKICBkaXNwbGF5OmlubGluZS1ibG9jazsKICBiYWNrZ3JvdW5kOiNlN2U4ZGQ7CiAgYm9yZGVyLXJhZGl1czoyMHB4OwogIHBhZGRpbmc6M3B4IDEycHg7CiAgZm9udC1zaXplOjExcHg7CiAgbWFyZ2luOjEwcHggNXB4IDEwcHggMDsKfQoKLnB1Ymxpc2hlZHsKICBiYWNrZ3JvdW5kOiM5NjllODk7CiAgY29sb3I6d2hpdGU7Cn0KCi5hY3Rpb25zewogIGRpc3BsYXk6ZmxleDsKICBnYXA6MTBweDsKICBtYXJnaW4tdG9wOjE0cHg7Cn0KCi5hY3Rpb25zIGJ1dHRvbnsKICBmbGV4OjE7CiAgbWFyZ2luOjA7CiAgd2lkdGg6YXV0bzsKfQoKLnNjaGVkdWxlLWxpbmt7CiAgZGlzcGxheTpibG9jazsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICB0ZXh0LWRlY29yYXRpb246bm9uZTsKICBiYWNrZ3JvdW5kOiNlZWVlZTU7CiAgY29sb3I6IzYyNjk1NzsKICBib3JkZXItcmFkaXVzOjEwcHg7CiAgcGFkZGluZzoxMnB4OwogIG1hcmdpbi10b3A6MTBweDsKfQoKLmFyY2hpdmV7CiAgZGlzcGxheTpibG9jazsKICBtYXJnaW46MTRweCBhdXRvIDA7CiAgY29sb3I6I2E1Nzk3MDsKICBiYWNrZ3JvdW5kOnRyYW5zcGFyZW50OwogIGZvbnQtc2l6ZToxMnB4Owp9CgoubWVzc2FnZXsKICBtYXJnaW4tdG9wOjE1cHg7CiAgd2hpdGUtc3BhY2U6cHJlLXdyYXA7CiAgb3ZlcmZsb3ctd3JhcDphbnl3aGVyZTsKfQoKYXsKICBjb2xvcjojN2Q4NTZlOwp9Cgpmb290ZXJ7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgcGFkZGluZzoyNXB4IDEwcHggNTBweDsKICBmb250LXNpemU6MTJweDsKICBsZXR0ZXItc3BhY2luZzoycHg7Cn0KCltoaWRkZW5dewogIGRpc3BsYXk6bm9uZSFpbXBvcnRhbnQ7Cn0KPC9zdHlsZT4KPC9oZWFkPgoKPGJvZHk+Cgo8aGVhZGVyPgogIDxkaXYgY2xhc3M9ImxvZ28iPmxpbmVuPC9kaXY+CiAgPGRpdiBjbGFzcz0ibG9nby1zdWIiPllPR0EgJiBESUVUPC9kaXY+CjwvaGVhZGVyPgoKPG1haW4+Cgo8c2VjdGlvbiBjbGFzcz0iaGVybyI+CiAgPGRpdiBjbGFzcz0iZW5nbGlzaCI+SU5TVFJVQ1RPUidTIFJPT008L2Rpdj4KICA8aDE+TXkgTGVzc29ucy48L2gxPgogIDxwPuOBguOBquOBn+OCieOBl+OBhOODrOODg+OCueODs+OCkuOAgeWxiuOBkeOCi+OAgjwvcD4KPC9zZWN0aW9uPgoKPGRpdiBpZD0iYWNjZXNzTWVzc2FnZSIgY2xhc3M9ImNhcmQiPgogIOism+W4q+aDheWgseOCkueiuuiqjeOBl+OBpuOBhOOBvuOBmeKApgo8L2Rpdj4KCjxkaXYgaWQ9InBhbmVsIiBoaWRkZW4+Cgo8c2VjdGlvbiBjbGFzcz0iY2FyZCIgaWQ9ImZvcm1DYXJkIj4KCiAgPGRpdiBjbGFzcz0iZW5nbGlzaCIgaWQ9ImZvcm1FbmdsaXNoIj4KICAgIE5FVyBMRVNTT04KICA8L2Rpdj4KCiAgPGgyIGlkPSJmb3JtVGl0bGUiPgogICAg5paw44GX44GE44Os44OD44K544Oz44KS5L2c5oiQCiAgPC9oMj4KCiAgPGZvcm0gaWQ9Imxlc3NvbkZvcm0iPgoKICAgIDxsYWJlbCBmb3I9InRpdGxlIj7jg6zjg4Pjgrnjg7PlkI08L2xhYmVsPgogICAgPGlucHV0IGlkPSJ0aXRsZSIKICAgICAgbWF4bGVuZ3RoPSIxMDAiCiAgICAgIHBsYWNlaG9sZGVyPSLmnJ3jga7jg6rjg6njg4Pjgq/jgrnjg6jjgqwiCiAgICAgIHJlcXVpcmVkPgoKICAgIDxsYWJlbCBmb3I9Imxlc3NvblR5cGUiPuODrOODg+OCueODs+OBrueorumhnjwvbGFiZWw+CgogICAgPHNlbGVjdCBpZD0ibGVzc29uVHlwZSI+CiAgICAgIDxvcHRpb24gdmFsdWU9InBlcnNvbmFsIj4KICAgICAgICDjg5Hjg7zjgr3jg4rjg6vjg6jjgqwKICAgICAgPC9vcHRpb24+CiAgICAgIDxvcHRpb24gdmFsdWU9Imdyb3VwIj4KICAgICAgICDjgrDjg6vjg7zjg5fjg6jjgqwKICAgICAgPC9vcHRpb24+CiAgICAgIDxvcHRpb24gdmFsdWU9ImRpZXQiPgogICAgICAgIOODgOOCpOOCqOODg+ODiOaMh+WwjgogICAgICA8L29wdGlvbj4KICAgICAgPG9wdGlvbiB2YWx1ZT0ibW9udGhseSI+CiAgICAgICAg5pyI6aGN5Yi244Os44OD44K544OzCiAgICAgIDwvb3B0aW9uPgogICAgPC9zZWxlY3Q+CgogICAgPGxhYmVsIGZvcj0iZGVzY3JpcHRpb24iPue0ueS7i+aWhzwvbGFiZWw+CgogICAgPHRleHRhcmVhIGlkPSJkZXNjcmlwdGlvbiIKICAgICAgbWF4bGVuZ3RoPSIzMDAwIgogICAgICBwbGFjZWhvbGRlcj0i44Os44OD44K544Oz44Gu5YaF5a6544KS44GU6KiY5YWl44GP44Gg44GV44GE44CCIj4KICAgIDwvdGV4dGFyZWE+CgogICAgPGxhYmVsIGZvcj0iZHVyYXRpb24iPuODrOODg+OCueODs+aZgumWkzwvbGFiZWw+CgogICAgPHNlbGVjdCBpZD0iZHVyYXRpb24iPgogICAgICA8b3B0aW9uIHZhbHVlPSIxNSI+MTXliIY8L29wdGlvbj4KICAgICAgPG9wdGlvbiB2YWx1ZT0iMzAiIHNlbGVjdGVkPjMw5YiGPC9vcHRpb24+CiAgICAgIDxvcHRpb24gdmFsdWU9IjQ1Ij40NeWIhjwvb3B0aW9uPgogICAgICA8b3B0aW9uIHZhbHVlPSI2MCI+NjDliIY8L29wdGlvbj4KICAgICAgPG9wdGlvbiB2YWx1ZT0iOTAiPjkw5YiGPC9vcHRpb24+CiAgICAgIDxvcHRpb24gdmFsdWU9IjEyMCI+MTIw5YiGPC9vcHRpb24+CiAgICA8L3NlbGVjdD4KCiAgICA8bGFiZWwgZm9yPSJwcmljZSI+5paZ6YeR77yI5YaG77yJPC9sYWJlbD4KCiAgICA8aW5wdXQgaWQ9InByaWNlIgogICAgICB0eXBlPSJudW1iZXIiCiAgICAgIG1pbj0iMCIKICAgICAgbWF4PSIxMDAwMDAwIgogICAgICBzdGVwPSIxIgogICAgICB2YWx1ZT0iMjAwMCIKICAgICAgcmVxdWlyZWQ+CgogICAgPGxhYmVsIGNsYXNzPSJjaGVjayI+CiAgICAgIDxpbnB1dCBpZD0iaXNUcmlhbCIgdHlwZT0iY2hlY2tib3giPgogICAgICDnhKHmlpnkvZPpqJPjg6zjg4Pjgrnjg7PjgavjgZnjgosKICAgIDwvbGFiZWw+CgogICAgPHAgY2xhc3M9Im5vdGUiIGlkPSJmb3JtTm90ZSI+CiAgICAgIOeZu+mMsuebtOW+jOOBruODrOODg+OCueODs+OBr+mdnuWFrOmWi+OBp+OBmeOAggogICAgICDplovlgqzml6XmmYLjgpLoqK3lrprjgZnjgovjgajlhazplovjgafjgY3jgb7jgZnjgIIKICAgIDwvcD4KCiAgICA8YnV0dG9uIHR5cGU9InN1Ym1pdCIKICAgICAgY2xhc3M9InByaW1hcnkiCiAgICAgIGlkPSJzYXZlQnV0dG9uIj4KICAgICAg44Os44OD44K544Oz44KS55m76Yyy44GZ44KLCiAgICA8L2J1dHRvbj4KCiAgICA8YnV0dG9uIHR5cGU9ImJ1dHRvbiIKICAgICAgY2xhc3M9InNlY29uZGFyeSIKICAgICAgaWQ9ImNhbmNlbEVkaXQiCiAgICAgIHN0eWxlPSJ3aWR0aDoxMDAlO21hcmdpbi10b3A6MTBweCIKICAgICAgaGlkZGVuPgogICAgICDnt6jpm4bjgpLjgq3jg6Pjg7Pjgrvjg6sKICAgIDwvYnV0dG9uPgoKICAgIDxkaXYgaWQ9Im1lc3NhZ2UiCiAgICAgIGNsYXNzPSJtZXNzYWdlIgogICAgICByb2xlPSJzdGF0dXMiPjwvZGl2PgoKICA8L2Zvcm0+Cgo8L3NlY3Rpb24+Cgo8c2VjdGlvbiBjbGFzcz0iY2FyZCI+CgogIDxkaXYgY2xhc3M9ImVuZ2xpc2giPk1ZIExFU1NPTlM8L2Rpdj4KICA8aDI+55m76Yyy5riI44G/44Os44OD44K544OzPC9oMj4KCiAgPGRpdiBpZD0ibGlzdE1lc3NhZ2UiCiAgICBjbGFzcz0ibWVzc2FnZSIKICAgIHJvbGU9InN0YXR1cyI+PC9kaXY+CgogIDxkaXYgaWQ9Imxlc3Nvbkxpc3QiPgogICAg6Kqt44G/6L6844G/5Lit4oCmCiAgPC9kaXY+Cgo8L3NlY3Rpb24+Cgo8cCBzdHlsZT0idGV4dC1hbGlnbjpjZW50ZXIiPgogIDxhIGhyZWY9Ii4vc2NoZWR1bGUuaHRtbCI+CiAgICDjgrnjgrHjgrjjg6Xjg7zjg6vnrqHnkIbjgbgKICA8L2E+CjwvcD4KCjwvZGl2PgoKPHAgc3R5bGU9InRleHQtYWxpZ246Y2VudGVyIj4KICA8YSBocmVmPSIuL2luc3RydWN0b3ItZGFzaGJvYXJkLmh0bWwiPgogICAg6Kyb5bir44Oe44Kk44Oa44O844K444Gr5oi744KLCiAgPC9hPgo8L3A+Cgo8L21haW4+Cgo8Zm9vdGVyPgogIE1ha2UgdGltZSBmb3IgeW91cnNlbGYuCjwvZm9vdGVyPgoKPHNjcmlwdD4KInVzZSBzdHJpY3QiOwoKY29uc3QgJCA9IGlkID0+IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKGlkKTsKCmxldCBlZGl0aW5nSWQgPSBudWxsOwpsZXQgbGVzc29ucyA9IFtdOwpsZXQgYnVzeSA9IGZhbHNlOwoKY29uc3QgdHlwZU5hbWVzID0gewogIHBlcnNvbmFsOiLjg5Hjg7zjgr3jg4rjg6vjg6jjgqwiLAogIGdyb3VwOiLjgrDjg6vjg7zjg5fjg6jjgqwiLAogIGRpZXQ6IuODgOOCpOOCqOODg+ODiOaMh+WwjiIsCiAgbW9udGhseToi5pyI6aGN5Yi244Os44OD44K544OzIgp9OwoKYXN5bmMgZnVuY3Rpb24gYXBpKHBhdGgsZGF0YSl7CgogIGNvbnN0IG9wdGlvbnM9ewogICAgbWV0aG9kOmRhdGE9PT11bmRlZmluZWQ/IkdFVCI6IlBPU1QiLAogICAgY3JlZGVudGlhbHM6InNhbWUtb3JpZ2luIiwKICAgIGNhY2hlOiJuby1zdG9yZSIsCiAgICBoZWFkZXJzOnsKICAgICAgIkNvbnRlbnQtVHlwZSI6ImFwcGxpY2F0aW9uL2pzb24iCiAgICB9CiAgfTsKCiAgaWYoZGF0YSE9PXVuZGVmaW5lZCl7CiAgICBvcHRpb25zLmJvZHk9SlNPTi5zdHJpbmdpZnkoZGF0YSk7CiAgfQoKICBjb25zdCByZXNwb25zZT1hd2FpdCBmZXRjaCgKICAgICIvYXBpLyIrcGF0aCxvcHRpb25zCiAgKTsKCiAgY29uc3QgcmVzdWx0PWF3YWl0IHJlc3BvbnNlLmpzb24oKTsKCiAgaWYoIXJlc3BvbnNlLm9rKXsKICAgIHRocm93IG5ldyBFcnJvcigKICAgICAgcmVzdWx0LmVycm9yfHwi5Yem55CG44Gr5aSx5pWX44GX44G+44GX44GfIgogICAgKTsKICB9CgogIHJldHVybiByZXN1bHQ7Cgp9CgpmdW5jdGlvbiB1cGRhdGVQcmljZSgpewoKICBpZigkKCJpc1RyaWFsIikuY2hlY2tlZCl7CiAgICAkKCJwcmljZSIpLnZhbHVlPTA7CiAgICAkKCJwcmljZSIpLmRpc2FibGVkPXRydWU7CiAgfWVsc2V7CiAgICAkKCJwcmljZSIpLmRpc2FibGVkPWZhbHNlOwogIH0KCn0KCiQoImlzVHJpYWwiKS5vbmNoYW5nZT11cGRhdGVQcmljZTsKCmZ1bmN0aW9uIHJlc2V0Rm9ybSgpewoKICBlZGl0aW5nSWQ9bnVsbDsKCiAgJCgibGVzc29uRm9ybSIpLnJlc2V0KCk7CgogICQoImRlc2NyaXB0aW9uIikudmFsdWU9IiI7CgogICQoInByaWNlIikuZGlzYWJsZWQ9ZmFsc2U7CgogICQoImxlc3NvblR5cGUiKS5kaXNhYmxlZD1mYWxzZTsKCiAgJCgiZHVyYXRpb24iKS5kaXNhYmxlZD1mYWxzZTsKCiAgJCgiZm9ybUVuZ2xpc2giKS50ZXh0Q29udGVudD0iTkVXIExFU1NPTiI7CgogICQoImZvcm1UaXRsZSIpLnRleHRDb250ZW50PQogICAgIuaWsOOBl+OBhOODrOODg+OCueODs+OCkuS9nOaIkCI7CgogICQoInNhdmVCdXR0b24iKS50ZXh0Q29udGVudD0KICAgICLjg6zjg4Pjgrnjg7PjgpLnmbvpjLLjgZnjgosiOwoKICAkKCJmb3JtTm90ZSIpLnRleHRDb250ZW50PQogICAgIueZu+mMsuebtOW+jOOBruODrOODg+OCueODs+OBr+mdnuWFrOmWi+OBp+OBmeOAgumWi+WCrOaXpeaZguOCkuioreWumuOBmeOCi+OBqOWFrOmWi+OBp+OBjeOBvuOBmeOAgiI7CgogICQoImNhbmNlbEVkaXQiKS5oaWRkZW49dHJ1ZTsKCiAgJCgibWVzc2FnZSIpLnRleHRDb250ZW50PSIiOwoKfQoKJCgiY2FuY2VsRWRpdCIpLm9uY2xpY2s9KCk9PnsKCiAgaWYoIWJ1c3kpewogICAgcmVzZXRGb3JtKCk7CiAgfQoKfTsKCmZ1bmN0aW9uIHN0YXJ0RWRpdChsZXNzb24pewoKICBpZihidXN5KXJldHVybjsKCiAgaWYoTnVtYmVyKGxlc3Nvbi5hY3RpdmUpPT09MSl7CgogICAgJCgibGlzdE1lc3NhZ2UiKS50ZXh0Q29udGVudD0KICAgICAgIue3qOmbhuOBmeOCi+WJjeOBq+mdnuWFrOmWi+OBq+OBl+OBpuOBj+OBoOOBleOBhOOAgiI7CgogICAgcmV0dXJuOwoKICB9CgogIGVkaXRpbmdJZD1sZXNzb24uaWQ7CgogICQoInRpdGxlIikudmFsdWU9bGVzc29uLnRpdGxlOwoKICAkKCJkZXNjcmlwdGlvbiIpLnZhbHVlPQogICAgbGVzc29uLmRlc2NyaXB0aW9ufHwiIjsKCiAgJCgibGVzc29uVHlwZSIpLnZhbHVlPQogICAgbGVzc29uLmxlc3Nvbl90eXBlOwoKICAkKCJkdXJhdGlvbiIpLnZhbHVlPQogICAgbGVzc29uLmR1cmF0aW9uOwoKICAkKCJwcmljZSIpLnZhbHVlPWxlc3Nvbi5wcmljZTsKCiAgJCgiaXNUcmlhbCIpLmNoZWNrZWQ9CiAgICBOdW1iZXIobGVzc29uLmlzX3RyaWFsKT09PTE7CgogICQoImxlc3NvblR5cGUiKS5kaXNhYmxlZD10cnVlOwoKICAkKCJkdXJhdGlvbiIpLmRpc2FibGVkPXRydWU7CgogICQoImZvcm1FbmdsaXNoIikudGV4dENvbnRlbnQ9CiAgICAiRURJVCBMRVNTT04iOwoKICAkKCJmb3JtVGl0bGUiKS50ZXh0Q29udGVudD0KICAgICLjg6zjg4Pjgrnjg7PlhoXlrrnjgpLnt6jpm4YiOwoKICAkKCJzYXZlQnV0dG9uIikudGV4dENvbnRlbnQ9CiAgICAi5aSJ5pu044KS5L+d5a2Y44GZ44KLIjsKCiAgJCgiZm9ybU5vdGUiKS50ZXh0Q29udGVudD0KICAgICLplovlgqzmnqDjgYznmbvpjLLmuIjjgb/jga7loLTlkIjjga/mlpnph5HjgpLlpInmm7TjgafjgY3jgb7jgZvjgpPjgILnqK7poZ7jg7vmmYLplpPjga7lpInmm7Tjga/mlrDjgZfjgYTjg6zjg4Pjgrnjg7PjgpLkvZzmiJDjgZfjgabjgY/jgaDjgZXjgYTjgIIiOwoKICAkKCJjYW5jZWxFZGl0IikuaGlkZGVuPWZhbHNlOwoKICAkKCJtZXNzYWdlIikudGV4dENvbnRlbnQ9IiI7CgogICQoImxpc3RNZXNzYWdlIikudGV4dENvbnRlbnQ9IiI7CgogIHVwZGF0ZVByaWNlKCk7CgogICQoImZvcm1DYXJkIikuc2Nyb2xsSW50b1ZpZXcoewogICAgYmVoYXZpb3I6InNtb290aCIKICB9KTsKCn0KCmFzeW5jIGZ1bmN0aW9uIG1hbmFnZUxlc3NvbihsZXNzb24sYWN0aW9uKXsKCiAgaWYoYnVzeSlyZXR1cm47CgogIGNvbnN0IG1lc3NhZ2VzPXsKICAgIHB1Ymxpc2g6IuOBk+OBruODrOODg+OCueODs+OCkuWFrOmWi+OBl+OBvuOBmeOBi++8nyIsCiAgICB1bnB1Ymxpc2g6IumdnuWFrOmWi+OBq+WkieabtOOBl+OBvuOBmeOBi++8nyIsCiAgICBhcmNoaXZlOiLmjrLovInjgpLlgZzmraLjgZfjgb7jgZnjgYvvvJ/nmbvpjLLlsaXmrbTjga/mrovjgorjgb7jgZnjgIIiCiAgfTsKCiAgaWYoIWNvbmZpcm0obWVzc2FnZXNbYWN0aW9uXSkpewogICAgcmV0dXJuOwogIH0KCiAgYnVzeT10cnVlOwoKICAkKCJzYXZlQnV0dG9uIikuZGlzYWJsZWQ9dHJ1ZTsKCiAgJCgibGlzdE1lc3NhZ2UiKS50ZXh0Q29udGVudD0KICAgICLlh6bnkIbjgZfjgabjgYTjgb7jgZnigKYiOwoKICB0cnl7CgogICAgY29uc3QgcmVzdWx0PWF3YWl0IGFwaSgKICAgICAgImluc3RydWN0b3IvbGVzc29uLW1hbmFnZSIsewogICAgICAgIGxlc3Nvbl9pZDpsZXNzb24uaWQsCiAgICAgICAgYWN0aW9uOmFjdGlvbgogICAgICB9CiAgICApOwoKICAgICQoImxpc3RNZXNzYWdlIikudGV4dENvbnRlbnQ9CiAgICAgIHJlc3VsdC5tZXNzYWdlOwoKICAgIGlmKFN0cmluZyhlZGl0aW5nSWQpPT09U3RyaW5nKGxlc3Nvbi5pZCkpewogICAgICByZXNldEZvcm0oKTsKICAgIH0KCiAgICB0cnl7CiAgICAgIGF3YWl0IGxvYWRMZXNzb25zKCk7CiAgICB9Y2F0Y2h7CiAgICAgICQoImxpc3RNZXNzYWdlIikudGV4dENvbnRlbnQ9CiAgICAgICAgIuWkieabtOOBr+S/neWtmOOBleOCjOOBvuOBl+OBn+OAguODmuODvOOCuOOCkuWGjeiqreOBv+i+vOOBv+OBl+OBpuOBj+OBoOOBleOBhOOAgiI7CiAgICB9CgogIH1jYXRjaChlcnJvcil7CgogICAgJCgibGlzdE1lc3NhZ2UiKS50ZXh0Q29udGVudD0KICAgICAgZXJyb3IubWVzc2FnZTsKCiAgfWZpbmFsbHl7CgogICAgYnVzeT1mYWxzZTsKCiAgICAkKCJzYXZlQnV0dG9uIikuZGlzYWJsZWQ9ZmFsc2U7CgogIH0KCn0KCmZ1bmN0aW9uIG1ha2VCdXR0b24odGV4dCxjbGFzc05hbWUsaGFuZGxlcil7CgogIGNvbnN0IGJ1dHRvbj1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJidXR0b24iKTsKCiAgYnV0dG9uLnR5cGU9ImJ1dHRvbiI7CgogIGJ1dHRvbi5jbGFzc05hbWU9Y2xhc3NOYW1lOwoKICBidXR0b24udGV4dENvbnRlbnQ9dGV4dDsKCiAgYnV0dG9uLm9uY2xpY2s9aGFuZGxlcjsKCiAgcmV0dXJuIGJ1dHRvbjsKCn0KCmFzeW5jIGZ1bmN0aW9uIGxvYWRMZXNzb25zKCl7CgogIGNvbnN0IHJlc3VsdD1hd2FpdCBhcGkoCiAgICAiaW5zdHJ1Y3Rvci9sZXNzb25zIgogICk7CgogIGxlc3NvbnM9cmVzdWx0Lmxlc3NvbnM7CgogIGNvbnN0IGxpc3Q9JCgibGVzc29uTGlzdCIpOwoKICBsaXN0LnJlcGxhY2VDaGlsZHJlbigpOwoKICBpZighbGVzc29ucy5sZW5ndGgpewoKICAgIGxpc3QudGV4dENvbnRlbnQ9CiAgICAgICLjgb7jgaDjg6zjg4Pjgrnjg7Pjga/nmbvpjLLjgZXjgozjgabjgYTjgb7jgZvjgpPjgIIiOwoKICAgIHJldHVybjsKCiAgfQoKICBmb3IoY29uc3QgbGVzc29uIG9mIGxlc3NvbnMpewoKICAgIGNvbnN0IGFjdGl2ZT1OdW1iZXIobGVzc29uLmFjdGl2ZSk9PT0xOwoKICAgIGNvbnN0IGl0ZW09ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgiZGl2Iik7CgogICAgaXRlbS5jbGFzc05hbWU9Imxlc3NvbiI7CgogICAgY29uc3QgdGl0bGU9ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgiZGl2Iik7CgogICAgdGl0bGUuY2xhc3NOYW1lPSJsZXNzb24tdGl0bGUiOwoKICAgIHRpdGxlLnRleHRDb250ZW50PWxlc3Nvbi50aXRsZTsKCiAgICBjb25zdCBpbmZvPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImRpdiIpOwoKICAgIGluZm8uY2xhc3NOYW1lPSJsZXNzb24taW5mbyI7CgogICAgaW5mby50ZXh0Q29udGVudD0KICAgICAgKHR5cGVOYW1lc1tsZXNzb24ubGVzc29uX3R5cGVdfHwKICAgICAgbGVzc29uLmxlc3Nvbl90eXBlKSsKICAgICAgIiAvICIrbGVzc29uLmR1cmF0aW9uKyLliIYgLyDCpSIrCiAgICAgIE51bWJlcihsZXNzb24ucHJpY2UpLnRvTG9jYWxlU3RyaW5nKCJqYS1KUCIpOwoKICAgIGNvbnN0IGRlc2NyaXB0aW9uPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoInAiKTsKCiAgICBkZXNjcmlwdGlvbi5jbGFzc05hbWU9ImRlc2NyaXB0aW9uIjsKCiAgICBkZXNjcmlwdGlvbi50ZXh0Q29udGVudD0KICAgICAgbGVzc29uLmRlc2NyaXB0aW9ufHwiIjsKCiAgICBjb25zdCBzdGF0dXM9ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgic3BhbiIpOwoKICAgIHN0YXR1cy5jbGFzc05hbWU9CiAgICAgIGFjdGl2ZT8ic3RhdHVzIHB1Ymxpc2hlZCI6InN0YXR1cyI7CgogICAgc3RhdHVzLnRleHRDb250ZW50PQogICAgICBhY3RpdmU/IuWFrOmWi+S4rSI6IumdnuWFrOmWiyI7CgogICAgaXRlbS5hcHBlbmQodGl0bGUsaW5mbyxkZXNjcmlwdGlvbixzdGF0dXMpOwoKICAgIGlmKE51bWJlcihsZXNzb24uaXNfdHJpYWwpPT09MSl7CgogICAgICBjb25zdCB0cmlhbD1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJzcGFuIik7CgogICAgICB0cmlhbC5jbGFzc05hbWU9InN0YXR1cyI7CgogICAgICB0cmlhbC50ZXh0Q29udGVudD0i54Sh5paZ5L2T6aiTIjsKCiAgICAgIGl0ZW0uYXBwZW5kKHRyaWFsKTsKCiAgICB9CgogICAgY29uc3QgYWN0aW9ucz1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJkaXYiKTsKCiAgICBhY3Rpb25zLmNsYXNzTmFtZT0iYWN0aW9ucyI7CgogICAgY29uc3QgZWRpdD1tYWtlQnV0dG9uKAogICAgICAi57eo6ZuG44GZ44KLIiwKICAgICAgIm91dGxpbmUiLAogICAgICAoKT0+c3RhcnRFZGl0KGxlc3NvbikKICAgICk7CgogICAgY29uc3QgcHVibGlzaD1tYWtlQnV0dG9uKAogICAgICBhY3RpdmU/IumdnuWFrOmWi+OBq+OBmeOCiyI6IuWFrOmWi+OBmeOCiyIsCiAgICAgICJwcmltYXJ5IiwKICAgICAgKCk9Pm1hbmFnZUxlc3NvbigKICAgICAgICBsZXNzb24sCiAgICAgICAgYWN0aXZlPyJ1bnB1Ymxpc2giOiJwdWJsaXNoIgogICAgICApCiAgICApOwoKICAgIGFjdGlvbnMuYXBwZW5kKGVkaXQscHVibGlzaCk7CgogICAgaXRlbS5hcHBlbmQoYWN0aW9ucyk7CgogICAgY29uc3Qgc2NoZWR1bGU9ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgiYSIpOwoKICAgIHNjaGVkdWxlLmNsYXNzTmFtZT0ic2NoZWR1bGUtbGluayI7CgogICAgc2NoZWR1bGUuaHJlZj0iLi9zY2hlZHVsZS5odG1sIjsKCiAgICBzY2hlZHVsZS50ZXh0Q29udGVudD0KICAgICAgIumWi+WCrOOCueOCseOCuOODpeODvOODq+euoeeQhiDigLoiOwoKICAgIGl0ZW0uYXBwZW5kKHNjaGVkdWxlKTsKCiAgICBpZihhY3RpdmUpewoKICAgICAgY29uc3QgYXJjaGl2ZT1tYWtlQnV0dG9uKAogICAgICAgICLmjrLovInjgpLlgZzmraLjgZnjgosiLAogICAgICAgICJhcmNoaXZlIiwKICAgICAgICAoKT0+bWFuYWdlTGVzc29uKGxlc3NvbiwiYXJjaGl2ZSIpCiAgICAgICk7CgogICAgICBpdGVtLmFwcGVuZChhcmNoaXZlKTsKCiAgICB9CgogICAgbGlzdC5hcHBlbmQoaXRlbSk7CgogIH0KCn0KCiQoImxlc3NvbkZvcm0iKS5vbnN1Ym1pdD1hc3luYyBldmVudD0+ewoKICBldmVudC5wcmV2ZW50RGVmYXVsdCgpOwoKICBpZihidXN5KXJldHVybjsKCiAgYnVzeT10cnVlOwoKICAkKCJzYXZlQnV0dG9uIikuZGlzYWJsZWQ9dHJ1ZTsKCiAgJCgibWVzc2FnZSIpLnRleHRDb250ZW50PSLkv53lrZjjgZfjgabjgYTjgb7jgZnigKYiOwoKICBjb25zdCBkYXRhPXsKCiAgICB0aXRsZTokKCJ0aXRsZSIpLnZhbHVlLnRyaW0oKSwKCiAgICBkZXNjcmlwdGlvbjokKCJkZXNjcmlwdGlvbiIpLnZhbHVlLnRyaW0oKSwKCiAgICBsZXNzb25fdHlwZTokKCJsZXNzb25UeXBlIikudmFsdWUsCgogICAgZHVyYXRpb246TnVtYmVyKCQoImR1cmF0aW9uIikudmFsdWUpLAoKICAgIHByaWNlOk51bWJlcigkKCJwcmljZSIpLnZhbHVlKSwKCiAgICBpc190cmlhbDokKCJpc1RyaWFsIikuY2hlY2tlZAoKICB9OwoKICB0cnl7CgogICAgbGV0IHJlc3VsdDsKCiAgICBpZihlZGl0aW5nSWQhPT1udWxsKXsKCiAgICAgIHJlc3VsdD1hd2FpdCBhcGkoCiAgICAgICAgImluc3RydWN0b3IvbGVzc29uLW1hbmFnZSIsewoKICAgICAgICAgIC4uLmRhdGEsCgogICAgICAgICAgbGVzc29uX2lkOmVkaXRpbmdJZCwKCiAgICAgICAgICBhY3Rpb246ImVkaXQiCgogICAgICAgIH0KICAgICAgKTsKCiAgICB9ZWxzZXsKCiAgICAgIHJlc3VsdD1hd2FpdCBhcGkoCiAgICAgICAgImluc3RydWN0b3IvbGVzc29ucyIsZGF0YQogICAgICApOwoKICAgIH0KCiAgICByZXNldEZvcm0oKTsKCiAgICAkKCJtZXNzYWdlIikudGV4dENvbnRlbnQ9CiAgICAgIHJlc3VsdC5tZXNzYWdlfHwi5L+d5a2Y44GX44G+44GX44Gf44CCIjsKCiAgICB0cnl7CgogICAgICBhd2FpdCBsb2FkTGVzc29ucygpOwoKICAgIH1jYXRjaHsKCiAgICAgICQoIm1lc3NhZ2UiKS50ZXh0Q29udGVudD0KICAgICAgICAi5L+d5a2Y44Gv5a6M5LqG44GX44G+44GX44Gf44CC44Oa44O844K444KS5YaN6Kqt44G/6L6844G/44GX44Gm44GP44Gg44GV44GE44CCIjsKCiAgICB9CgogIH1jYXRjaChlcnJvcil7CgogICAgJCgibWVzc2FnZSIpLnRleHRDb250ZW50PQogICAgICBlcnJvci5tZXNzYWdlOwoKICB9ZmluYWxseXsKCiAgICBidXN5PWZhbHNlOwoKICAgICQoInNhdmVCdXR0b24iKS5kaXNhYmxlZD1mYWxzZTsKCiAgfQoKfTsKCmFzeW5jIGZ1bmN0aW9uIGluaXRpYWxpemUoKXsKCiAgdHJ5ewoKICAgIGF3YWl0IGFwaSgiaW5zdHJ1Y3Rvci9kYXNoYm9hcmQiKTsKCiAgICAkKCJhY2Nlc3NNZXNzYWdlIikuaGlkZGVuPXRydWU7CgogICAgJCgicGFuZWwiKS5oaWRkZW49ZmFsc2U7CgogICAgcmVzZXRGb3JtKCk7CgogICAgdHJ5ewoKICAgICAgYXdhaXQgbG9hZExlc3NvbnMoKTsKCiAgICB9Y2F0Y2goZXJyb3IpewoKICAgICAgJCgibGVzc29uTGlzdCIpLnRleHRDb250ZW50PQogICAgICAgIGVycm9yLm1lc3NhZ2U7CgogICAgfQoKICB9Y2F0Y2goZXJyb3IpewoKICAgICQoImFjY2Vzc01lc3NhZ2UiKS50ZXh0Q29udGVudD0KICAgICAgZXJyb3IubWVzc2FnZTsKCiAgfQoKfQoKaW5pdGlhbGl6ZSgpOwoKPC9zY3JpcHQ+Cgo8L2JvZHk+CjwvaHRtbD4K"],"/lessons.html":["text/html; charset=utf-8","PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImphIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9IlVURi04Ij4KPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCwgaW5pdGlhbC1zY2FsZT0xLCB2aWV3cG9ydC1maXQ9Y292ZXIiPgo8bWV0YSBuYW1lPSJjb2xvci1zY2hlbWUiIGNvbnRlbnQ9ImxpZ2h0Ij4KPHRpdGxlPuODrOODg+OCueODs+OCkuaOouOBmSB8IGxpbmVuIFlPR0EgJiBESUVUPC90aXRsZT4KCjxsaW5rIGhyZWY9Imh0dHBzOi8vZm9udHMuZ29vZ2xlYXBpcy5jb20vY3NzMj9mYW1pbHk9U2hpcHBvcmkrTWluY2hvOndnaHRANDAwOzUwMDs2MDAmZmFtaWx5PU5vdG8rU2FucytKUDp3Z2h0QDMwMDs0MDA7NTAwJmRpc3BsYXk9c3dhcCIgcmVsPSJzdHlsZXNoZWV0Ij4KCjxzdHlsZT4KKntib3gtc2l6aW5nOmJvcmRlci1ib3h9Cgo6cm9vdHsKICAtLWJnOiNlZWVjZTU7CiAgLS1wYXBlcjojZmFmOWY1OwogIC0taW5rOiM1ZTVlNTI7CiAgLS1ncmVlbjojOTY5ZTg5OwogIC0tbXV0ZWQ6Izg5ODk3ZDsKICAtLWxpbmU6I2RlZGRkNTsKfQoKYm9keXsKICBtYXJnaW46MDsKICBiYWNrZ3JvdW5kOnZhcigtLWJnKTsKICBjb2xvcjp2YXIoLS1pbmspOwogIGZvbnQ6MTRweC8xLjkgJ05vdG8gU2FucyBKUCcsc2Fucy1zZXJpZjsKfQoKaGVhZGVyewogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIHBhZGRpbmc6MjRweDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICBib3JkZXItYm90dG9tOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKfQoKLmxvZ297CiAgZm9udDozOHB4IEdlb3JnaWEsc2VyaWY7CiAgbGV0dGVyLXNwYWNpbmc6NXB4Owp9CgoubG9nby1zdWJ7CiAgZm9udC1zaXplOjEwcHg7CiAgbGV0dGVyLXNwYWNpbmc6NHB4Owp9CgptYWluewogIG1heC13aWR0aDo2NTBweDsKICBtYXJnaW46YXV0bzsKICBwYWRkaW5nOjIwcHggMjBweCAxMjBweDsKfQoKLmhlcm97CiAgcG9zaXRpb246cmVsYXRpdmU7CiAgbWluLWhlaWdodDoyODBweDsKICBib3JkZXItcmFkaXVzOjI0cHg7CiAgb3ZlcmZsb3c6aGlkZGVuOwogIGJhY2tncm91bmQ6bGluZWFyLWdyYWRpZW50KAogICAgMTM1ZGVnLCNkZWRkZDAsI2JmYzViMgogICk7CiAgZGlzcGxheTpmbGV4OwogIGFsaWduLWl0ZW1zOmZsZXgtZW5kOwogIHBhZGRpbmc6MjhweDsKfQoKLmhlcm8tY29udGVudHsKICBwb3NpdGlvbjpyZWxhdGl2ZTsKICB6LWluZGV4OjE7Cn0KCi5oZXJvIGgxewogIGZvbnQ6bm9ybWFsIDQycHgvMS4xNSBHZW9yZ2lhLHNlcmlmOwogIG1hcmdpbjoxMnB4IDA7Cn0KCi5oZXJvIHB7CiAgZm9udC1mYW1pbHk6J1NoaXBwb3JpIE1pbmNobycsc2VyaWY7CiAgZm9udC1zaXplOjE2cHg7Cn0KCi5lbmdsaXNoewogIGZvbnQtc2l6ZToxMHB4OwogIGxldHRlci1zcGFjaW5nOjNweDsKICBjb2xvcjojODU4NTc4Owp9Cgouc2VhcmNoLWFyZWF7CiAgbWFyZ2luOjI0cHggMDsKfQoKLnNlYXJjaHsKICBkaXNwbGF5OmZsZXg7CiAgYWxpZ24taXRlbXM6Y2VudGVyOwogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGJvcmRlci1yYWRpdXM6MTRweDsKICBwYWRkaW5nOjhweCAxMnB4OwogIGdhcDo4cHg7CiAgYm9yZGVyOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKfQoKLnNlYXJjaCBpbnB1dHsKICBib3JkZXI6MDsKICBiYWNrZ3JvdW5kOnRyYW5zcGFyZW50OwogIG91dGxpbmU6bm9uZTsKICBmbGV4OjE7CiAgbWluLXdpZHRoOjA7CiAgcGFkZGluZzoxMHB4IDA7CiAgY29sb3I6dmFyKC0taW5rKTsKICBmb250OmluaGVyaXQ7CiAgZm9udC1zaXplOjE2cHg7Cn0KCi5zZWFyY2ggYnV0dG9uewogIGJvcmRlcjowOwogIGJhY2tncm91bmQ6dHJhbnNwYXJlbnQ7CiAgY29sb3I6dmFyKC0taW5rKTsKICBwYWRkaW5nOjhweDsKICBjdXJzb3I6cG9pbnRlcjsKfQoKLmNhdGVnb3JpZXN7CiAgZGlzcGxheTpmbGV4OwogIGdhcDo4cHg7CiAgb3ZlcmZsb3cteDphdXRvOwogIHBhZGRpbmc6MThweCAwIDVweDsKICBzY3JvbGxiYXItd2lkdGg6bm9uZTsKfQoKLmNhdGVnb3JpZXM6Oi13ZWJraXQtc2Nyb2xsYmFyewogIGRpc3BsYXk6bm9uZTsKfQoKLmNhdGVnb3J5ewogIGZsZXgtc2hyaW5rOjA7CiAgYm9yZGVyOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKICBib3JkZXItcmFkaXVzOjMwcHg7CiAgcGFkZGluZzoxMHB4IDE2cHg7CiAgYmFja2dyb3VuZDp2YXIoLS1wYXBlcik7CiAgY29sb3I6dmFyKC0taW5rKTsKICBmb250OmluaGVyaXQ7CiAgZm9udC1zaXplOjEycHg7CiAgY3Vyc29yOnBvaW50ZXI7Cn0KCi5jYXRlZ29yeS5hY3RpdmV7CiAgYmFja2dyb3VuZDp2YXIoLS1ncmVlbik7CiAgY29sb3I6d2hpdGU7CiAgYm9yZGVyLWNvbG9yOnZhcigtLWdyZWVuKTsKfQoKLnNlY3Rpb24taGVhZGluZ3sKICBtYXJnaW46MjhweCAwIDIwcHg7Cn0KCi5zZWN0aW9uLWhlYWRpbmcgaDJ7CiAgZm9udDpub3JtYWwgMzBweCBHZW9yZ2lhLHNlcmlmOwogIG1hcmdpbjo4cHggMDsKfQoKLmNvdW50ewogIGZvbnQtc2l6ZToxMnB4OwogIGNvbG9yOnZhcigtLW11dGVkKTsKfQoKLmxlc3Nvbi1jYXJkewogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGJvcmRlci1yYWRpdXM6MjJweDsKICBvdmVyZmxvdzpoaWRkZW47CiAgbWFyZ2luLWJvdHRvbToyMnB4Owp9CgoubGVzc29uLWNvdmVyewogIGhlaWdodDoxODBweDsKICBiYWNrZ3JvdW5kOmxpbmVhci1ncmFkaWVudCgKICAgIDE0NWRlZywjZTdlM2Q4LCNiZmM2YjMKICApOwogIGRpc3BsYXk6ZmxleDsKICBhbGlnbi1pdGVtczpjZW50ZXI7CiAganVzdGlmeS1jb250ZW50OmNlbnRlcjsKICBjb2xvcjojNzI3YjY1Owp9CgoubGVzc29uLWNvdmVyIHN2Z3sKICB3aWR0aDo3MHB4OwogIGhlaWdodDo3MHB4OwogIHN0cm9rZS13aWR0aDouODsKfQoKLmxlc3Nvbi1jb250ZW50ewogIHBhZGRpbmc6MjJweDsKfQoKLmxlc3Nvbi10aXRsZXsKICBmb250LWZhbWlseTonU2hpcHBvcmkgTWluY2hvJyxzZXJpZjsKICBmb250LXNpemU6MjNweDsKICBmb250LXdlaWdodDo1MDA7CiAgbWFyZ2luOjEwcHggMDsKICBvdmVyZmxvdy13cmFwOmFueXdoZXJlOwp9CgouaW5zdHJ1Y3RvcnsKICBkaXNwbGF5OmZsZXg7CiAgYWxpZ24taXRlbXM6Y2VudGVyOwogIGdhcDoxMHB4OwogIG1hcmdpbjoxNHB4IDA7Cn0KCi5hdmF0YXJ7CiAgd2lkdGg6NDJweDsKICBoZWlnaHQ6NDJweDsKICBib3JkZXItcmFkaXVzOjUwJTsKICBiYWNrZ3JvdW5kOiNlNGU2ZGM7CiAgZGlzcGxheTpmbGV4OwogIGFsaWduLWl0ZW1zOmNlbnRlcjsKICBqdXN0aWZ5LWNvbnRlbnQ6Y2VudGVyOwogIG92ZXJmbG93OmhpZGRlbjsKICBmbGV4LXNocmluazowOwp9CgouYXZhdGFyIGltZ3sKICB3aWR0aDoxMDAlOwogIGhlaWdodDoxMDAlOwogIG9iamVjdC1maXQ6Y292ZXI7Cn0KCi5pbnN0cnVjdG9yLW5hbWV7CiAgZm9udC1zaXplOjEzcHg7CiAgb3ZlcmZsb3ctd3JhcDphbnl3aGVyZTsKfQoKLmRlc2NyaXB0aW9uewogIGZvbnQtc2l6ZToxM3B4OwogIGNvbG9yOnZhcigtLW11dGVkKTsKICB3aGl0ZS1zcGFjZTpwcmUtd3JhcDsKICBvdmVyZmxvdy13cmFwOmFueXdoZXJlOwp9CgoucHJpY2Utcm93ewogIGRpc3BsYXk6ZmxleDsKICBqdXN0aWZ5LWNvbnRlbnQ6c3BhY2UtYmV0d2VlbjsKICBhbGlnbi1pdGVtczpjZW50ZXI7CiAgZ2FwOjEwcHg7CiAgbWFyZ2luOjE4cHggMDsKfQoKLnByaWNlewogIGZvbnQ6MjZweCBHZW9yZ2lhLHNlcmlmOwogIGNvbG9yOiM3MjdiNjU7Cn0KCi50cmlhbHsKICBiYWNrZ3JvdW5kOiNlNmU5ZGQ7CiAgY29sb3I6IzcyN2I2NTsKICBmb250LXNpemU6MTFweDsKICBib3JkZXItcmFkaXVzOjIwcHg7CiAgcGFkZGluZzo1cHggMTJweDsKfQoKLnNjaGVkdWxlewogIHBhZGRpbmc6MTJweDsKICBiYWNrZ3JvdW5kOiNlZWVlZTU7CiAgYm9yZGVyLXJhZGl1czoxMHB4OwogIGZvbnQtc2l6ZToxMnB4OwogIG1hcmdpbjoxMnB4IDA7Cn0KCi5wcmltYXJ5ewogIGRpc3BsYXk6YmxvY2s7CiAgd2lkdGg6MTAwJTsKICBib3JkZXI6MDsKICBib3JkZXItcmFkaXVzOjEycHg7CiAgcGFkZGluZzoxNXB4OwogIGJhY2tncm91bmQ6dmFyKC0tZ3JlZW4pOwogIGNvbG9yOndoaXRlOwogIGZvbnQ6aW5oZXJpdDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICB0ZXh0LWRlY29yYXRpb246bm9uZTsKICBjdXJzb3I6cG9pbnRlcjsKICBtYXJnaW4tdG9wOjE2cHg7Cn0KCi5lbXB0eXsKICBiYWNrZ3JvdW5kOnZhcigtLXBhcGVyKTsKICBib3JkZXItcmFkaXVzOjE4cHg7CiAgcGFkZGluZzozNXB4IDIwcHg7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgY29sb3I6dmFyKC0tbXV0ZWQpOwp9CgpuYXZ7CiAgcG9zaXRpb246Zml4ZWQ7CiAgYm90dG9tOjA7CiAgbGVmdDowOwogIHJpZ2h0OjA7CiAgei1pbmRleDoxMDsKICBiYWNrZ3JvdW5kOiNmYWY5ZjU7CiAgYm9yZGVyLXRvcDoxcHggc29saWQgdmFyKC0tbGluZSk7CiAgcGFkZGluZzoxMnB4IDAgY2FsYygKICAgIDEycHggKyBlbnYoc2FmZS1hcmVhLWluc2V0LWJvdHRvbSkKICApOwp9CgoubmF2LWlubmVyewogIG1heC13aWR0aDo2NTBweDsKICBtYXJnaW46YXV0bzsKICBkaXNwbGF5OmdyaWQ7CiAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOnJlcGVhdCg0LDFmcik7Cn0KCi5uYXYtaXRlbXsKICBkaXNwbGF5OmZsZXg7CiAgZmxleC1kaXJlY3Rpb246Y29sdW1uOwogIGFsaWduLWl0ZW1zOmNlbnRlcjsKICBnYXA6NXB4OwogIHRleHQtZGVjb3JhdGlvbjpub25lOwogIGNvbG9yOiM4OTg5N2Q7CiAgZm9udC1zaXplOjEwcHg7Cn0KCi5uYXYtaXRlbSBzdmd7CiAgd2lkdGg6MjNweDsKICBoZWlnaHQ6MjNweDsKfQoKLm5hdi1pdGVtLmFjdGl2ZXsKICBjb2xvcjojNjg3NjViOwp9CgpkaWFsb2d7CiAgYm9yZGVyOjA7CiAgYm9yZGVyLXJhZGl1czoyNHB4OwogIHBhZGRpbmc6MjVweDsKICB3aWR0aDpjYWxjKDEwMCUgLSAzMnB4KTsKICBtYXgtd2lkdGg6NTAwcHg7CiAgbWF4LWhlaWdodDo4NWR2aDsKICBvdmVyZmxvdzphdXRvOwogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGNvbG9yOnZhcigtLWluayk7Cn0KCmRpYWxvZzo6YmFja2Ryb3B7CiAgYmFja2dyb3VuZDpyZ2JhKDQ1LDQ1LDM4LC40NSk7Cn0KCi5jbG9zZXsKICBkaXNwbGF5OmJsb2NrOwogIG1hcmdpbi1sZWZ0OmF1dG87CiAgYm9yZGVyOjA7CiAgYmFja2dyb3VuZDojZWVlZWU1OwogIGNvbG9yOnZhcigtLWluayk7CiAgYm9yZGVyLXJhZGl1czo1MCU7CiAgd2lkdGg6MzVweDsKICBoZWlnaHQ6MzVweDsKICBmb250LXNpemU6MjBweDsKICBjdXJzb3I6cG9pbnRlcjsKfQoKLmRldGFpbC1zY2hlZHVsZXsKICBib3JkZXItYm90dG9tOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKICBwYWRkaW5nOjE0cHggMDsKfQoKLmRldGFpbC1oZWFkaW5newogIGZvbnQtZmFtaWx5OidTaGlwcG9yaSBNaW5jaG8nLHNlcmlmOwogIGZvbnQtc2l6ZToyMXB4OwogIGZvbnQtd2VpZ2h0OjUwMDsKfQoKLm5vdGV7CiAgY29sb3I6dmFyKC0tbXV0ZWQpOwogIGZvbnQtc2l6ZToxMnB4Owp9Cgpzdmd7CiAgZmlsbDpub25lOwogIHN0cm9rZTpjdXJyZW50Q29sb3I7CiAgc3Ryb2tlLXdpZHRoOjEuNTsKICBzdHJva2UtbGluZWNhcDpyb3VuZDsKICBzdHJva2UtbGluZWpvaW46cm91bmQ7Cn0vKiDlhpnnnJ/jga7ov73liqAgKi8KCi5oZXJvewogIGJhY2tncm91bmQtaW1hZ2U6CiAgICBsaW5lYXItZ3JhZGllbnQoCiAgICAgIDkwZGVnLAogICAgICByZ2JhKDI1MCwyNDksMjQ1LC44NSksCiAgICAgIHJnYmEoMjUwLDI0OSwyNDUsLjA1KQogICAgKSwKICAgIHVybCgnLi9oZXJvLmpwZycpOwogIGJhY2tncm91bmQtc2l6ZTpjb3ZlcjsKICBiYWNrZ3JvdW5kLXBvc2l0aW9uOmNlbnRlcjsKICBtaW4taGVpZ2h0OjMyMHB4Owp9CgoubGVzc29uLWNvdmVyewogIGJhY2tncm91bmQtaW1hZ2U6dXJsKCcuL2JvZHkuanBnJyk7CiAgYmFja2dyb3VuZC1zaXplOmNvdmVyOwogIGJhY2tncm91bmQtcG9zaXRpb246Y2VudGVyOwogIGhlaWdodDoyMjBweDsKfQoKLmxlc3Nvbi1jb3ZlciBzdmd7CiAgZGlzcGxheTpub25lOwp9CgoubGVzc29uLWNhcmQ6aGFzKC5lbmdsaXNoOmZpcnN0LWNoaWxkKXsKICBvdmVyZmxvdzpoaWRkZW47Cn0KCi5sZXNzb24tY292ZXJbZGF0YS10eXBlPSJwZXJzb25hbCJdewogIGJhY2tncm91bmQtaW1hZ2U6dXJsKCcuL2JvZHkuanBnJyk7Cn0KCi5sZXNzb24tY292ZXJbZGF0YS10eXBlPSJncm91cCJdewogIGJhY2tncm91bmQtaW1hZ2U6dXJsKCcuL21pbmQuanBnJyk7Cn0KCi5sZXNzb24tY292ZXJbZGF0YS10eXBlPSJkaWV0Il17CiAgYmFja2dyb3VuZC1pbWFnZTp1cmwoJy4vZm9vZC5qcGcnKTsKfQoKLmxlc3Nvbi1jb3ZlcltkYXRhLXR5cGU9Im1vbnRobHkiXXsKICBiYWNrZ3JvdW5kLWltYWdlOnVybCgnLi9ib2R5LmpwZycpOwp9Cjwvc3R5bGU+CjwvaGVhZD4KCjxib2R5PgoKPGhlYWRlcj4KICA8ZGl2IGNsYXNzPSJsb2dvIj5saW5lbjwvZGl2PgogIDxkaXYgY2xhc3M9ImxvZ28tc3ViIj5ZT0dBICYgRElFVDwvZGl2Pgo8L2hlYWRlcj4KCjxtYWluPgoKPHNlY3Rpb24gY2xhc3M9Imhlcm8iPgoKICA8ZGl2IGNsYXNzPSJoZXJvLWNvbnRlbnQiPgoKICAgIDxkaXYgY2xhc3M9ImVuZ2xpc2giPgogICAgICBZT1VSIFdFTExORVNTIEpPVVJORVkKICAgIDwvZGl2PgoKICAgIDxoMT5GaW5kIHlvdXI8YnI+YmFsYW5jZS48L2gxPgoKICAgIDxwPuiHquWIhuOCkuWkp+WIh+OBq+OBmeOCi+OAgeOBsuOBqOOBqOOBjeOAgjwvcD4KCiAgPC9kaXY+Cgo8L3NlY3Rpb24+Cgo8c2VjdGlvbiBjbGFzcz0ic2VhcmNoLWFyZWEiPgoKICA8Zm9ybSBjbGFzcz0ic2VhcmNoIiBpZD0ic2VhcmNoRm9ybSI+CgogICAgPHN2ZyB3aWR0aD0iMjIiIGhlaWdodD0iMjIiCiAgICAgIHZpZXdCb3g9IjAgMCAyNCAyNCI+CiAgICAgIDxjaXJjbGUgY3g9IjEwLjUiIGN5PSIxMC41IiByPSI2LjUiLz4KICAgICAgPHBhdGggZD0ibTE2IDE2IDUgNSIvPgogICAgPC9zdmc+CgogICAgPGlucHV0IGlkPSJrZXl3b3JkIgogICAgICBtYXhsZW5ndGg9IjEwMCIKICAgICAgYXJpYS1sYWJlbD0i6Kyb5bir44O744Os44OD44K544Oz44KS5o6i44GZIgogICAgICBwbGFjZWhvbGRlcj0i6Kyb5bir44O744Os44OD44K544Oz44KS5o6i44GZIj4KCiAgICA8YnV0dG9uIHR5cGU9InN1Ym1pdCI+5qSc57SiPC9idXR0b24+CgogIDwvZm9ybT4KCiAgPGRpdiBjbGFzcz0iY2F0ZWdvcmllcyIgaWQ9ImNhdGVnb3JpZXMiPgoKICAgIDxidXR0b24gY2xhc3M9ImNhdGVnb3J5IGFjdGl2ZSIKICAgICAgZGF0YS1jYXRlZ29yeT0iYWxsIj7jgZnjgbnjgaY8L2J1dHRvbj4KCiAgICA8YnV0dG9uIGNsYXNzPSJjYXRlZ29yeSIKICAgICAgZGF0YS1jYXRlZ29yeT0idHJpYWwiPueEoeaWmeS9k+mokzwvYnV0dG9uPgoKICAgIDxidXR0b24gY2xhc3M9ImNhdGVnb3J5IgogICAgICBkYXRhLWNhdGVnb3J5PSJwZXJzb25hbCI+44OR44O844K944OK44OrPC9idXR0b24+CgogICAgPGJ1dHRvbiBjbGFzcz0iY2F0ZWdvcnkiCiAgICAgIGRhdGEtY2F0ZWdvcnk9Imdyb3VwIj7jgrDjg6vjg7zjg5c8L2J1dHRvbj4KCiAgICA8YnV0dG9uIGNsYXNzPSJjYXRlZ29yeSIKICAgICAgZGF0YS1jYXRlZ29yeT0iZGlldCI+44OA44Kk44Ko44OD44OIPC9idXR0b24+CgogICAgPGJ1dHRvbiBjbGFzcz0iY2F0ZWdvcnkiCiAgICAgIGRhdGEtY2F0ZWdvcnk9Im1vbnRobHkiPuaciOmhjeWItjwvYnV0dG9uPgoKICA8L2Rpdj4KCjwvc2VjdGlvbj4KCjxzZWN0aW9uIGNsYXNzPSJzZWN0aW9uLWhlYWRpbmciPgoKICA8ZGl2IGNsYXNzPSJlbmdsaXNoIj4KICAgIERJU0NPVkVSIFlPVVIgV0VMTE5FU1MKICA8L2Rpdj4KCiAgPGgyPkZpbmQgeW91ciBsZXNzb24uPC9oMj4KCiAgPGRpdiBjbGFzcz0iY291bnQiIGlkPSJjb3VudCI+PC9kaXY+Cgo8L3NlY3Rpb24+Cgo8ZGl2IGlkPSJsZXNzb25MaXN0Ij4KICDjg6zjg4Pjgrnjg7PjgpLoqq3jgb/ovrzjgpPjgafjgYTjgb7jgZnigKYKPC9kaXY+Cgo8L21haW4+Cgo8bmF2PgoKPGRpdiBjbGFzcz0ibmF2LWlubmVyIj4KCiAgPGEgY2xhc3M9Im5hdi1pdGVtIiBocmVmPSIuLyI+CgogICAgPHN2ZyB2aWV3Qm94PSIwIDAgMjQgMjQiPgogICAgICA8cGF0aCBkPSJtMyAxMCA5LTcgOSA3djExSDN6Ii8+CiAgICAgIDxwYXRoIGQ9Ik05IDIxdi04aDZ2OCIvPgogICAgPC9zdmc+CgogICAg44Ob44O844OgCgogIDwvYT4KCiAgPGEgY2xhc3M9Im5hdi1pdGVtIGFjdGl2ZSIKICAgIGhyZWY9Ii4vbGVzc29ucy5odG1sIj4KCiAgICA8c3ZnIHZpZXdCb3g9IjAgMCAyNCAyNCI+CiAgICAgIDxjaXJjbGUgY3g9IjEwLjUiIGN5PSIxMC41IiByPSI2LjUiLz4KICAgICAgPHBhdGggZD0ibTE2IDE2IDUgNSIvPgogICAgPC9zdmc+CgogICAg5o6i44GZCgogIDwvYT4KCiAgPGEgY2xhc3M9Im5hdi1pdGVtIiBocmVmPSIuL2FwcC5odG1sIj4KCiAgICA8c3ZnIHZpZXdCb3g9IjAgMCAyNCAyNCI+CiAgICAgIDxyZWN0IHg9IjMiIHk9IjUiIHdpZHRoPSIxOCIKICAgICAgICBoZWlnaHQ9IjE2IiByeD0iMiIvPgogICAgICA8cGF0aCBkPSJNNyAzdjRNMTcgM3Y0TTMgMTBoMTgiLz4KICAgIDwvc3ZnPgoKICAgIOS6iOe0hAoKICA8L2E+CgogIDxhIGNsYXNzPSJuYXYtaXRlbSIgaHJlZj0iLi9hcHAuaHRtbCI+CgogICAgPHN2ZyB2aWV3Qm94PSIwIDAgMjQgMjQiPgogICAgICA8Y2lyY2xlIGN4PSIxMiIgY3k9IjciIHI9IjQiLz4KICAgICAgPHBhdGggZD0iTTQgMjF2LTJhOCA4IDAgMCAxIDE2IDB2MiIvPgogICAgPC9zdmc+CgogICAg44Oe44Kk44Oa44O844K4CgogIDwvYT4KCjwvZGl2PgoKPC9uYXY+Cgo8ZGlhbG9nIGlkPSJkZXRhaWxEaWFsb2ciPgoKICA8YnV0dG9uIGNsYXNzPSJjbG9zZSIgaWQ9ImNsb3NlRGV0YWlsIgogICAgYXJpYS1sYWJlbD0i6ZaJ44GY44KLIj7DlzwvYnV0dG9uPgoKICA8ZGl2IGlkPSJkZXRhaWxDb250ZW50Ij48L2Rpdj4KCjwvZGlhbG9nPgoKPHNjcmlwdD4KInVzZSBzdHJpY3QiOwoKY29uc3QgJD1pZD0+ZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoaWQpOwoKbGV0IGNhdGVnb3J5PSJhbGwiOwpsZXQgc2VhcmNoVmVyc2lvbj0wOwpsZXQgZGV0YWlsVmVyc2lvbj0wOwoKY29uc3QgdHlwZXM9ewogIHBlcnNvbmFsOiJQRVJTT05BTCBZT0dBIiwKICBncm91cDoiR1JPVVAgWU9HQSIsCiAgZGlldDoiRElFVCBTVVBQT1JUIiwKICBtb250aGx5OiJNT05USExZIExFU1NPTiIKfTsKCmZ1bmN0aW9uIGVsZW1lbnQodGFnLGNsYXNzTmFtZSx0ZXh0KXsKCiAgY29uc3Qgbm9kZT1kb2N1bWVudC5jcmVhdGVFbGVtZW50KHRhZyk7CgogIGlmKGNsYXNzTmFtZSl7CiAgICBub2RlLmNsYXNzTmFtZT1jbGFzc05hbWU7CiAgfQoKICBpZih0ZXh0IT09dW5kZWZpbmVkKXsKICAgIG5vZGUudGV4dENvbnRlbnQ9dGV4dDsKICB9CgogIHJldHVybiBub2RlOwoKfQoKYXN5bmMgZnVuY3Rpb24gYXBpKHBhdGgpewoKICBjb25zdCByZXNwb25zZT1hd2FpdCBmZXRjaCgKICAgICIvYXBpLyIrcGF0aCx7CiAgICAgIGNyZWRlbnRpYWxzOiJzYW1lLW9yaWdpbiIsCiAgICAgIGNhY2hlOiJuby1zdG9yZSIKICAgIH0KICApOwoKICBjb25zdCByZXN1bHQ9YXdhaXQgcmVzcG9uc2UuanNvbigpOwoKICBpZighcmVzcG9uc2Uub2spewogICAgdGhyb3cgbmV3IEVycm9yKAogICAgICByZXN1bHQuZXJyb3J8fCLoqq3jgb/ovrzjgb/jgavlpLHmlZfjgZfjgb7jgZfjgZ8iCiAgICApOwogIH0KCiAgcmV0dXJuIHJlc3VsdDsKCn0KCmZ1bmN0aW9uIGZvcm1hdERhdGUodmFsdWUpewoKICByZXR1cm4gbmV3IEludGwuRGF0ZVRpbWVGb3JtYXQoImphLUpQIix7CiAgICB0aW1lWm9uZToiQXNpYS9Ub2t5byIsCiAgICBtb250aDoibG9uZyIsCiAgICBkYXk6Im51bWVyaWMiLAogICAgd2Vla2RheToic2hvcnQiLAogICAgaG91cjoiMi1kaWdpdCIsCiAgICBtaW51dGU6IjItZGlnaXQiLAogICAgaG91ckN5Y2xlOiJoMjMiCiAgfSkuZm9ybWF0KG5ldyBEYXRlKHZhbHVlKSk7Cgp9CgpmdW5jdGlvbiBmb3JtYXRQcmljZShsZXNzb24pewoKICByZXR1cm4gIsKlIisKICAgIE51bWJlcihsZXNzb24ucHJpY2UpLnRvTG9jYWxlU3RyaW5nKCJqYS1KUCIpKwogICAgKGxlc3Nvbi5sZXNzb25fdHlwZT09PSJtb250aGx5IiAmJgogICAgTnVtYmVyKGxlc3Nvbi5pc190cmlhbCkhPT0xID8gIiAvIOaciCIgOiAiIik7Cgp9CgpmdW5jdGlvbiBtYWtlQXZhdGFyKGxlc3Nvbil7CgogIGNvbnN0IGF2YXRhcj1lbGVtZW50KCJkaXYiLCJhdmF0YXIiKTsKCiAgY29uc3QgZmFsbGJhY2s9U3RyaW5nKAogICAgbGVzc29uLmluc3RydWN0b3JfbmFtZXx8IkwiCiAgKS5zbGljZSgwLDEpOwoKICBhdmF0YXIudGV4dENvbnRlbnQ9ZmFsbGJhY2s7CgogIGlmKGxlc3Nvbi5pbnN0cnVjdG9yX3Bob3RvKXsKCiAgICB0cnl7CgogICAgICBjb25zdCB1cmw9bmV3IFVSTCgKICAgICAgICBsZXNzb24uaW5zdHJ1Y3Rvcl9waG90bywKICAgICAgICBsb2NhdGlvbi5vcmlnaW4KICAgICAgKTsKCiAgICAgIGlmKHVybC5wcm90b2NvbD09PSJodHRwczoiKXsKCiAgICAgICAgY29uc3QgaW1nPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImltZyIpOwoKICAgICAgICBpbWcuYWx0PSLorJvluKvjg5fjg63jg5XjgqPjg7zjg6vlhpnnnJ8iOwoKICAgICAgICBpbWcubG9hZGluZz0ibGF6eSI7CgogICAgICAgIGltZy5yZWZlcnJlclBvbGljeT0ibm8tcmVmZXJyZXIiOwoKICAgICAgICBpbWcub25lcnJvcj0oKT0+ewogICAgICAgICAgYXZhdGFyLnRleHRDb250ZW50PWZhbGxiYWNrOwogICAgICAgIH07CgogICAgICAgIGF2YXRhci5yZXBsYWNlQ2hpbGRyZW4oaW1nKTsKCiAgICAgICAgaW1nLnNyYz11cmwuaHJlZjsKCiAgICAgIH0KCiAgICB9Y2F0Y2h7fQoKICB9CgogIHJldHVybiBhdmF0YXI7Cgp9CgpmdW5jdGlvbiBtYWtlQ292ZXIoKXsKCiAgY29uc3QgY292ZXI9ZWxlbWVudCgiZGl2IiwibGVzc29uLWNvdmVyIik7CgogIGNvdmVyLmlubmVySFRNTD0KICAgICc8c3ZnIHZpZXdCb3g9IjAgMCA4MCA4MCIgYXJpYS1oaWRkZW49InRydWUiPicrCiAgICAnPGNpcmNsZSBjeD0iNDAiIGN5PSIxNiIgcj0iNyIvPicrCiAgICAnPHBhdGggZD0iTTQwIDI0djIzTTQwIDI5IDIzIDM5IDEyIDMwJysKICAgICdNNDAgMjkgNTcgMzkgNjggMzAnKwogICAgJ000MCA0NyAyMSA1OSA4IDU5IDggNjYgNzIgNjYnKwogICAgJyA3MiA1OSA1OSA1OSA0MCA0NyIvPicrCiAgICAnPC9zdmc+JzsKCiAgcmV0dXJuIGNvdmVyOwoKfQoKZnVuY3Rpb24gbWFrZUNhcmQobGVzc29uKXsKCiAgY29uc3QgY2FyZD1lbGVtZW50KCJhcnRpY2xlIiwibGVzc29uLWNhcmQiKTsKCiAgY29uc3QgY29udGVudD1lbGVtZW50KCJkaXYiLCJsZXNzb24tY29udGVudCIpOwoKICBjb25zdCB0eXBlPWVsZW1lbnQoCiAgICAiZGl2IiwiZW5nbGlzaCIsCiAgICB0eXBlc1tsZXNzb24ubGVzc29uX3R5cGVdfHwiWU9HQSIKICApOwoKICBjb25zdCB0aXRsZT1lbGVtZW50KAogICAgImgzIiwibGVzc29uLXRpdGxlIixsZXNzb24udGl0bGUKICApOwoKICBjb25zdCBpbnN0cnVjdG9yPWVsZW1lbnQoImRpdiIsImluc3RydWN0b3IiKTsKCiAgaW5zdHJ1Y3Rvci5hcHBlbmQoCiAgICBtYWtlQXZhdGFyKGxlc3NvbiksCiAgICBlbGVtZW50KAogICAgICAiZGl2IiwiaW5zdHJ1Y3Rvci1uYW1lIiwKICAgICAgIuism+W4qyAiKyhsZXNzb24uaW5zdHJ1Y3Rvcl9uYW1lfHwiIikrCiAgICAgICIg772cICIrbGVzc29uLmR1cmF0aW9uKyLliIYiCiAgICApCiAgKTsKCiAgY29uc3QgZGVzY3JpcHRpb249ZWxlbWVudCgKICAgICJwIiwiZGVzY3JpcHRpb24iLAogICAgU3RyaW5nKGxlc3Nvbi5kZXNjcmlwdGlvbnx8IiIpLnNsaWNlKDAsMTAwKQogICk7CgogIGNvbnN0IHByaWNlUm93PWVsZW1lbnQoImRpdiIsInByaWNlLXJvdyIpOwoKICBwcmljZVJvdy5hcHBlbmQoCiAgICBlbGVtZW50KCJzcGFuIiwicHJpY2UiLGZvcm1hdFByaWNlKGxlc3NvbikpCiAgKTsKCiAgaWYoTnVtYmVyKGxlc3Nvbi5pc190cmlhbCk9PT0xKXsKCiAgICBwcmljZVJvdy5hcHBlbmQoCiAgICAgIGVsZW1lbnQoInNwYW4iLCJ0cmlhbCIsIueEoeaWmeS9k+mokyIpCiAgICApOwoKICB9CgogIGNvbnN0IHNjaGVkdWxlPWVsZW1lbnQoCiAgICAiZGl2Iiwic2NoZWR1bGUiLAogICAgIuasoeWbnumWi+WCrCDvvZwgIitmb3JtYXREYXRlKAogICAgICBsZXNzb24ubmV4dF9zdGFydF9hdAogICAgKQogICk7CgogIGNvbnN0IGJ1dHRvbj1lbGVtZW50KAogICAgImJ1dHRvbiIsInByaW1hcnkiLAogICAgIuODrOODg+OCueODs+ips+e0sOOCkuimi+OCiyIKICApOwoKICBidXR0b24udHlwZT0iYnV0dG9uIjsKCiAgYnV0dG9uLm9uY2xpY2s9KCk9Pm9wZW5EZXRhaWwobGVzc29uLmlkKTsKCiAgY29udGVudC5hcHBlbmQoCiAgICB0eXBlLHRpdGxlLGluc3RydWN0b3IsZGVzY3JpcHRpb24sCiAgICBwcmljZVJvdyxzY2hlZHVsZSxidXR0b24KICApOwoKICBjYXJkLmFwcGVuZChtYWtlQ292ZXIoKSxjb250ZW50KTsKCiAgcmV0dXJuIGNhcmQ7Cgp9Cgphc3luYyBmdW5jdGlvbiBsb2FkTGVzc29ucygpewoKICBjb25zdCB2ZXJzaW9uPSsrc2VhcmNoVmVyc2lvbjsKCiAgY29uc3QgbGlzdD0kKCJsZXNzb25MaXN0Iik7CgogIGxpc3QudGV4dENvbnRlbnQ9IuiqreOBv+i+vOOBv+S4reKApiI7CgogICQoImNvdW50IikudGV4dENvbnRlbnQ9IiI7CgogIHRyeXsKCiAgICBjb25zdCBwYXJhbXM9bmV3IFVSTFNlYXJjaFBhcmFtcyh7CiAgICAgIHE6JCgia2V5d29yZCIpLnZhbHVlLnRyaW0oKSwKICAgICAgY2F0ZWdvcnk6Y2F0ZWdvcnkKICAgIH0pOwoKICAgIGNvbnN0IHJlc3VsdD1hd2FpdCBhcGkoCiAgICAgICJsZXNzb25zPyIrcGFyYW1zLnRvU3RyaW5nKCkKICAgICk7CgogICAgaWYodmVyc2lvbiE9PXNlYXJjaFZlcnNpb24pcmV0dXJuOwoKICAgIGxpc3QucmVwbGFjZUNoaWxkcmVuKCk7CgogICAgJCgiY291bnQiKS50ZXh0Q29udGVudD0KICAgICAgcmVzdWx0Lmxlc3NvbnMubGVuZ3RoKyLku7bjga7jg6zjg4Pjgrnjg7MiOwoKICAgIGlmKCFyZXN1bHQubGVzc29ucy5sZW5ndGgpewoKICAgICAgbGlzdC5hcHBlbmQoCiAgICAgICAgZWxlbWVudCgKICAgICAgICAgICJkaXYiLCJlbXB0eSIsCiAgICAgICAgICAi6Kmy5b2T44GZ44KL44Os44OD44K544Oz44GM44GC44KK44G+44Gb44KT44CCIgogICAgICAgICkKICAgICAgKTsKCiAgICAgIHJldHVybjsKCiAgICB9CgogICAgZm9yKGNvbnN0IGxlc3NvbiBvZiByZXN1bHQubGVzc29ucyl7CgogICAgICBsaXN0LmFwcGVuZChtYWtlQ2FyZChsZXNzb24pKTsKCiAgICB9CgogIH1jYXRjaChlcnJvcil7CgogICAgaWYodmVyc2lvbiE9PXNlYXJjaFZlcnNpb24pcmV0dXJuOwoKICAgIGxpc3QudGV4dENvbnRlbnQ9ZXJyb3IubWVzc2FnZTsKCiAgfQoKfQoKYXN5bmMgZnVuY3Rpb24gb3BlbkRldGFpbChpZCl7CgogIGNvbnN0IHZlcnNpb249KytkZXRhaWxWZXJzaW9uOwoKICBjb25zdCBjb250ZW50PSQoImRldGFpbENvbnRlbnQiKTsKCiAgY29udGVudC50ZXh0Q29udGVudD0i6Kqt44G/6L6844G/5Lit4oCmIjsKCiAgaWYoISQoImRldGFpbERpYWxvZyIpLm9wZW4pewoKICAgICQoImRldGFpbERpYWxvZyIpLnNob3dNb2RhbCgpOwoKICB9CgogIHRyeXsKCiAgICBjb25zdCByZXN1bHQ9YXdhaXQgYXBpKAogICAgICAibGVzc29uLWRldGFpbD9pZD0iK2VuY29kZVVSSUNvbXBvbmVudChpZCkKICAgICk7CgogICAgaWYodmVyc2lvbiE9PWRldGFpbFZlcnNpb24pcmV0dXJuOwoKICAgIGNvbnN0IGxlc3Nvbj1yZXN1bHQubGVzc29uOwoKICAgIGNvbnRlbnQucmVwbGFjZUNoaWxkcmVuKCk7CgogICAgY29udGVudC5hcHBlbmQoCiAgICAgIGVsZW1lbnQoCiAgICAgICAgImRpdiIsImVuZ2xpc2giLAogICAgICAgIHR5cGVzW2xlc3Nvbi5sZXNzb25fdHlwZV18fCJZT0dBIgogICAgICApLAogICAgICBlbGVtZW50KAogICAgICAgICJoMiIsImxlc3Nvbi10aXRsZSIsbGVzc29uLnRpdGxlCiAgICAgICksCiAgICAgIGVsZW1lbnQoCiAgICAgICAgImRpdiIsInByaWNlIixmb3JtYXRQcmljZShsZXNzb24pCiAgICAgICksCiAgICAgIGVsZW1lbnQoCiAgICAgICAgInAiLCJub3RlIixsZXNzb24uZHVyYXRpb24rIuWIhiIKICAgICAgKSwKICAgICAgZWxlbWVudCgKICAgICAgICAicCIsImRlc2NyaXB0aW9uIixsZXNzb24uZGVzY3JpcHRpb258fCIiCiAgICAgICkKICAgICk7CgogICAgY29uc3QgaW5zdHJ1Y3Rvcj1lbGVtZW50KCJkaXYiLCJpbnN0cnVjdG9yIik7CgogICAgaW5zdHJ1Y3Rvci5hcHBlbmQoCiAgICAgIG1ha2VBdmF0YXIobGVzc29uKSwKICAgICAgZWxlbWVudCgKICAgICAgICAic3Ryb25nIiwiaW5zdHJ1Y3Rvci1uYW1lIiwKICAgICAgICBsZXNzb24uaW5zdHJ1Y3Rvcl9uYW1lfHwiIgogICAgICApCiAgICApOwoKICAgIGNvbnRlbnQuYXBwZW5kKAogICAgICBlbGVtZW50KCJoMyIsImRldGFpbC1oZWFkaW5nIiwi6Kyb5bir57S55LuLIiksCiAgICAgIGluc3RydWN0b3IsCiAgICAgIGVsZW1lbnQoCiAgICAgICAgInAiLCJkZXNjcmlwdGlvbiIsCiAgICAgICAgbGVzc29uLmluc3RydWN0b3JfcHJvZmlsZXx8IiIKICAgICAgKSwKICAgICAgZWxlbWVudCgKICAgICAgICAicCIsIm5vdGUiLGxlc3Nvbi5xdWFsaWZpY2F0aW9ufHwiIgogICAgICApLAogICAgICBlbGVtZW50KAogICAgICAgICJoMyIsImRldGFpbC1oZWFkaW5nIiwi6ZaL5YKs44K544Kx44K444Ol44O844OrIgogICAgICApCiAgICApOwoKICAgIGlmKCFyZXN1bHQuc2NoZWR1bGVzLmxlbmd0aCl7CgogICAgICBjb250ZW50LmFwcGVuZCgKICAgICAgICBlbGVtZW50KAogICAgICAgICAgInAiLCJub3RlIiwi54++5Zyo44CB6ZaL5YKs5LqI5a6a44Gv44GC44KK44G+44Gb44KT44CCIgogICAgICAgICkKICAgICAgKTsKCiAgICB9CgogICAgZm9yKGNvbnN0IHNjaGVkdWxlIG9mIHJlc3VsdC5zY2hlZHVsZXMpewoKICAgICAgY29uc3QgaXRlbT1lbGVtZW50KAogICAgICAgICJkaXYiLCJkZXRhaWwtc2NoZWR1bGUiCiAgICAgICk7CgogICAgICBpdGVtLmFwcGVuZCgKICAgICAgICBlbGVtZW50KAogICAgICAgICAgInN0cm9uZyIsIiIsCiAgICAgICAgICBmb3JtYXREYXRlKHNjaGVkdWxlLnN0YXJ0X2F0KQogICAgICAgICksCiAgICAgICAgZWxlbWVudCgKICAgICAgICAgICJkaXYiLCJub3RlIiwKICAgICAgICAgICLlrprlk6EgIitzY2hlZHVsZS5jYXBhY2l0eSsi5ZCNIgogICAgICAgICkKICAgICAgKTsKCiAgICAgIGNvbnRlbnQuYXBwZW5kKGl0ZW0pOwoKICAgIH0KCiAgICBjb25zdCByZXNlcnZlTGluaz1lbGVtZW50KAogICJhIiwicHJpbWFyeSIsCiAgTnVtYmVyKGxlc3Nvbi5pc190cmlhbCk9PT0xCiAgICA/ICLnhKHmlpnkvZPpqJPjgpLkuojntITjgZnjgosiCiAgICA6ICLplovlgqzml6XmmYLjg7vmlpnph5HjgpLnorroqo3jgZnjgosiCik7CgpyZXNlcnZlTGluay5ocmVmPQogICIuL2Jvb2tpbmcuaHRtbD9pZD0iKwogIGVuY29kZVVSSUNvbXBvbmVudChsZXNzb24uaWQpOwoKY29udGVudC5hcHBlbmQocmVzZXJ2ZUxpbmspOwoKICB9Y2F0Y2goZXJyb3IpewoKICAgIGlmKHZlcnNpb24hPT1kZXRhaWxWZXJzaW9uKXJldHVybjsKCiAgICBjb250ZW50LnRleHRDb250ZW50PWVycm9yLm1lc3NhZ2U7CgogIH0KCn0KCiQoImNsb3NlRGV0YWlsIikub25jbGljaz0oKT0+ewoKICBkZXRhaWxWZXJzaW9uKys7CgogICQoImRldGFpbERpYWxvZyIpLmNsb3NlKCk7Cgp9OwoKJCgic2VhcmNoRm9ybSIpLm9uc3VibWl0PWV2ZW50PT57CgogIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7CgogIGxvYWRMZXNzb25zKCk7Cgp9OwoKZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgiLmNhdGVnb3J5IikKLmZvckVhY2goYnV0dG9uPT57CgogIGJ1dHRvbi5vbmNsaWNrPSgpPT57CgogICAgY2F0ZWdvcnk9YnV0dG9uLmRhdGFzZXQuY2F0ZWdvcnk7CgogICAgZG9jdW1lbnQucXVlcnlTZWxlY3RvckFsbCgiLmNhdGVnb3J5IikKICAgIC5mb3JFYWNoKGl0ZW09PnsKCiAgICAgIGl0ZW0uY2xhc3NMaXN0LnRvZ2dsZSgKICAgICAgICAiYWN0aXZlIixpdGVtPT09YnV0dG9uCiAgICAgICk7CgogICAgfSk7CgogICAgbG9hZExlc3NvbnMoKTsKCiAgfTsKCn0pOwoKbG9hZExlc3NvbnMoKTsKCjwvc2NyaXB0PgoKPC9ib2R5Pgo8L2h0bWw+Cg=="],"/mind.jpg":["image/jpeg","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"],"/my-bookings.html":["text/html; charset=utf-8","PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImphIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9IlVURi04Ij4KPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCxpbml0aWFsLXNjYWxlPTEsdmlld3BvcnQtZml0PWNvdmVyIj4KPG1ldGEgbmFtZT0iY29sb3Itc2NoZW1lIiBjb250ZW50PSJsaWdodCI+Cjx0aXRsZT7kuojntITkuIDopqcgfCBsaW5lbiBZT0dBICYgRElFVDwvdGl0bGU+Cgo8bGluayBocmVmPSJodHRwczovL2ZvbnRzLmdvb2dsZWFwaXMuY29tL2NzczI/ZmFtaWx5PVNoaXBwb3JpK01pbmNobzp3Z2h0QDQwMDs1MDA7NjAwJmZhbWlseT1Ob3RvK1NhbnMrSlA6d2dodEAzMDA7NDAwOzUwMCZkaXNwbGF5PXN3YXAiIHJlbD0ic3R5bGVzaGVldCI+Cgo8c3R5bGU+Cgoqe2JveC1zaXppbmc6Ym9yZGVyLWJveH0KCjpyb290ewogIC0tYmc6I2VlZWNlNTsKICAtLXBhcGVyOiNmYWY5ZjU7CiAgLS1pbms6IzVlNWU1MjsKICAtLWdyZWVuOiM5NjllODk7CiAgLS1tdXRlZDojODk4OTdkOwogIC0tbGluZTojZGVkZGQ1Owp9Cgpib2R5ewogIG1hcmdpbjowOwogIGJhY2tncm91bmQ6dmFyKC0tYmcpOwogIGNvbG9yOnZhcigtLWluayk7CiAgZm9udDoxNHB4LzEuOSAnTm90byBTYW5zIEpQJyxzYW5zLXNlcmlmOwp9CgpoZWFkZXJ7CiAgYmFja2dyb3VuZDp2YXIoLS1wYXBlcik7CiAgcGFkZGluZzoyNHB4OwogIHRleHQtYWxpZ246Y2VudGVyOwogIGJvcmRlci1ib3R0b206MXB4IHNvbGlkIHZhcigtLWxpbmUpOwp9CgoubG9nb3sKICBmb250OjM4cHggR2VvcmdpYSxzZXJpZjsKICBsZXR0ZXItc3BhY2luZzo1cHg7Cn0KCi5sb2dvLXN1YnsKICBmb250LXNpemU6MTBweDsKICBsZXR0ZXItc3BhY2luZzo0cHg7Cn0KCm1haW57CiAgbWF4LXdpZHRoOjY1MHB4OwogIG1hcmdpbjphdXRvOwogIHBhZGRpbmc6MjBweCAyMHB4IDEyMHB4Owp9CgouaGVyb3sKICBtaW4taGVpZ2h0OjIxMHB4OwogIGJvcmRlci1yYWRpdXM6MjJweDsKICBiYWNrZ3JvdW5kOgogICAgbGluZWFyLWdyYWRpZW50KAogICAgICA5MGRlZywKICAgICAgcmdiYSgyNTAsMjQ5LDI0NSwuODUpLAogICAgICByZ2JhKDI1MCwyNDksMjQ1LC4wNSkKICAgICksCiAgICB1cmwoJy4vaGVyby5qcGcnKSBjZW50ZXIvY292ZXI7CiAgcGFkZGluZzoyNXB4OwogIGRpc3BsYXk6ZmxleDsKICBhbGlnbi1pdGVtczpmbGV4LWVuZDsKfQoKLmhlcm8gaDF7CiAgZm9udDpub3JtYWwgMzRweCBHZW9yZ2lhLHNlcmlmOwogIG1hcmdpbjo4cHggMDsKfQoKLmhlcm8gcHsKICBmb250LWZhbWlseTonU2hpcHBvcmkgTWluY2hvJyxzZXJpZjsKICBtYXJnaW46NXB4IDA7Cn0KCi5lbmdsaXNoewogIGZvbnQtc2l6ZToxMHB4OwogIGxldHRlci1zcGFjaW5nOjJweDsKICBjb2xvcjp2YXIoLS1tdXRlZCk7Cn0KCi50YWJzewogIGRpc3BsYXk6ZmxleDsKICBnYXA6MTBweDsKICBtYXJnaW46MjVweCAwOwp9CgoudGFiewogIGZsZXg6MTsKICBwYWRkaW5nOjEzcHg7CiAgYm9yZGVyOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKICBib3JkZXItcmFkaXVzOjMwcHg7CiAgYmFja2dyb3VuZDp2YXIoLS1wYXBlcik7CiAgY29sb3I6dmFyKC0taW5rKTsKICBmb250OmluaGVyaXQ7CiAgY3Vyc29yOnBvaW50ZXI7Cn0KCi50YWIuYWN0aXZlewogIGJhY2tncm91bmQ6dmFyKC0tZ3JlZW4pOwogIGJvcmRlci1jb2xvcjp2YXIoLS1ncmVlbik7CiAgY29sb3I6d2hpdGU7Cn0KCi5jYXJkewogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGJvcmRlci1yYWRpdXM6MjJweDsKICBvdmVyZmxvdzpoaWRkZW47CiAgbWFyZ2luLWJvdHRvbToyMnB4Owp9CgouY292ZXJ7CiAgaGVpZ2h0OjE2MHB4OwogIGJhY2tncm91bmQ6dXJsKCcuL2JvZHkuanBnJykgY2VudGVyL2NvdmVyOwp9CgouY292ZXJbZGF0YS10eXBlPSJncm91cCJdewogIGJhY2tncm91bmQtaW1hZ2U6dXJsKCcuL21pbmQuanBnJyk7Cn0KCi5jb3ZlcltkYXRhLXR5cGU9ImRpZXQiXXsKICBiYWNrZ3JvdW5kLWltYWdlOnVybCgnLi9mb29kLmpwZycpOwp9CgouY29udGVudHsKICBwYWRkaW5nOjIzcHg7Cn0KCi50b3Atcm93ewogIGRpc3BsYXk6ZmxleDsKICBqdXN0aWZ5LWNvbnRlbnQ6c3BhY2UtYmV0d2VlbjsKICBhbGlnbi1pdGVtczpjZW50ZXI7CiAgZ2FwOjEwcHg7Cn0KCi5zdGF0dXN7CiAgcGFkZGluZzo1cHggMTJweDsKICBib3JkZXItcmFkaXVzOjMwcHg7CiAgYmFja2dyb3VuZDojZTZlOWRkOwogIGNvbG9yOiM3MjdiNjU7CiAgZm9udC1zaXplOjExcHg7Cn0KCi5zdGF0dXMuY2FuY2VsbGVkewogIGJhY2tncm91bmQ6I2VlZTRlMTsKICBjb2xvcjojOTk3YjczOwp9Cgouc3RhdHVzLnBhc3R7CiAgYmFja2dyb3VuZDojZTllN2UwOwogIGNvbG9yOiM4OTg5N2Q7Cn0KCi5sZXNzb24tdGl0bGV7CiAgZm9udC1mYW1pbHk6J1NoaXBwb3JpIE1pbmNobycsc2VyaWY7CiAgZm9udC1zaXplOjI1cHg7CiAgZm9udC13ZWlnaHQ6NTAwOwogIG1hcmdpbjoxMnB4IDA7CiAgb3ZlcmZsb3ctd3JhcDphbnl3aGVyZTsKfQoKLm11dGVkewogIGZvbnQtc2l6ZToxMnB4OwogIGNvbG9yOnZhcigtLW11dGVkKTsKICBvdmVyZmxvdy13cmFwOmFueXdoZXJlOwp9CgouZGl2aWRlcnsKICBoZWlnaHQ6MXB4OwogIGJhY2tncm91bmQ6dmFyKC0tbGluZSk7CiAgbWFyZ2luOjE4cHggMDsKfQoKLmluZm97CiAgZGlzcGxheTpmbGV4OwogIGp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOwogIGFsaWduLWl0ZW1zOmNlbnRlcjsKICBnYXA6MTBweDsKICBtYXJnaW46MTJweCAwOwp9CgoucHJpY2V7CiAgZm9udDoyNnB4IEdlb3JnaWEsc2VyaWY7CiAgY29sb3I6IzcyN2I2NTsKfQoKLnByaW1hcnl7CiAgZGlzcGxheTpibG9jazsKICB3aWR0aDoxMDAlOwogIGJvcmRlcjowOwogIGJvcmRlci1yYWRpdXM6MTJweDsKICBwYWRkaW5nOjE1cHg7CiAgYmFja2dyb3VuZDojODc5MTc3OwogIGNvbG9yOndoaXRlOwogIHRleHQtZGVjb3JhdGlvbjpub25lOwogIHRleHQtYWxpZ246Y2VudGVyOwogIGZvbnQ6aW5oZXJpdDsKICBtYXJnaW4tdG9wOjE4cHg7CiAgY3Vyc29yOnBvaW50ZXI7Cn0KCi5wcmltYXJ5OmRpc2FibGVkewogIG9wYWNpdHk6LjU7CiAgY3Vyc29yOm5vdC1hbGxvd2VkOwp9Cgouc2Vjb25kYXJ5ewogIGRpc3BsYXk6YmxvY2s7CiAgd2lkdGg6MTAwJTsKICBwYWRkaW5nOjEzcHg7CiAgYm9yZGVyOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKICBib3JkZXItcmFkaXVzOjEycHg7CiAgYmFja2dyb3VuZDp0cmFuc3BhcmVudDsKICBjb2xvcjp2YXIoLS1tdXRlZCk7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgdGV4dC1kZWNvcmF0aW9uOm5vbmU7CiAgZm9udDppbmhlcml0OwogIG1hcmdpbi10b3A6MTJweDsKICBjdXJzb3I6cG9pbnRlcjsKfQoKLnNlY29uZGFyeTpkaXNhYmxlZHsKICBvcGFjaXR5Oi41Owp9Cgoubm90ZXsKICBiYWNrZ3JvdW5kOiNlZWVlZTU7CiAgcGFkZGluZzoxMnB4OwogIGJvcmRlci1yYWRpdXM6MTBweDsKICBmb250LXNpemU6MTFweDsKICBjb2xvcjp2YXIoLS1tdXRlZCk7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgbWFyZ2luLXRvcDoxMnB4Owp9CgouZW1wdHl7CiAgcGFkZGluZzozNXB4IDI0cHg7CiAgYm9yZGVyLXJhZGl1czoyMHB4OwogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIHRleHQtYWxpZ246Y2VudGVyOwogIGNvbG9yOnZhcigtLW11dGVkKTsKfQoKLm1lc3NhZ2V7CiAgY29sb3I6IzcyN2I2NTsKICBmb250LXNpemU6MTNweDsKICBtYXJnaW46MTVweCAwOwp9CgouZXJyb3J7CiAgY29sb3I6IzliNTU1MDsKfQoKbmF2ewogIHBvc2l0aW9uOmZpeGVkOwogIGJvdHRvbTowOwogIGxlZnQ6MDsKICByaWdodDowOwogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGJvcmRlci10b3A6MXB4IHNvbGlkIHZhcigtLWxpbmUpOwogIHBhZGRpbmc6MTJweCAwIGNhbGMoCiAgICAxMnB4ICsgZW52KHNhZmUtYXJlYS1pbnNldC1ib3R0b20pCiAgKTsKfQoKLm5hdi1pbm5lcnsKICBtYXgtd2lkdGg6NjUwcHg7CiAgbWFyZ2luOmF1dG87CiAgZGlzcGxheTpncmlkOwogIGdyaWQtdGVtcGxhdGUtY29sdW1uczpyZXBlYXQoNCwxZnIpOwp9CgoubmF2LWl0ZW17CiAgZGlzcGxheTpmbGV4OwogIGZsZXgtZGlyZWN0aW9uOmNvbHVtbjsKICBhbGlnbi1pdGVtczpjZW50ZXI7CiAgZ2FwOjVweDsKICBjb2xvcjp2YXIoLS1tdXRlZCk7CiAgZm9udC1zaXplOjEwcHg7CiAgdGV4dC1kZWNvcmF0aW9uOm5vbmU7Cn0KCi5uYXYtaXRlbS5hY3RpdmV7CiAgY29sb3I6IzY4NzY1YjsKfQoKc3ZnewogIHdpZHRoOjIzcHg7CiAgaGVpZ2h0OjIzcHg7CiAgZmlsbDpub25lOwogIHN0cm9rZTpjdXJyZW50Q29sb3I7CiAgc3Ryb2tlLXdpZHRoOjEuNTsKICBzdHJva2UtbGluZWNhcDpyb3VuZDsKICBzdHJva2UtbGluZWpvaW46cm91bmQ7Cn0KCjwvc3R5bGU+CjwvaGVhZD4KCjxib2R5PgoKPGhlYWRlcj4KICA8ZGl2IGNsYXNzPSJsb2dvIj5saW5lbjwvZGl2PgogIDxkaXYgY2xhc3M9ImxvZ28tc3ViIj5ZT0dBICYgRElFVDwvZGl2Pgo8L2hlYWRlcj4KCjxtYWluPgoKPHNlY3Rpb24gY2xhc3M9Imhlcm8iPgogIDxkaXY+CiAgICA8ZGl2IGNsYXNzPSJlbmdsaXNoIj4KICAgICAgWU9VUiBXRUxMTkVTUyBKT1VSTkVZCiAgICA8L2Rpdj4KICAgIDxoMT5NeSByZXNlcnZhdGlvbnMuPC9oMT4KICAgIDxwPuengeOBruODrOODg+OCueODs+S6iOe0hDwvcD4KICA8L2Rpdj4KPC9zZWN0aW9uPgoKPGRpdiBjbGFzcz0idGFicyI+CgogIDxidXR0b24gdHlwZT0iYnV0dG9uIgogICAgY2xhc3M9InRhYiBhY3RpdmUiCiAgICBpZD0idXBjb21pbmdUYWIiPgogICAg5LqI57SE5LitCiAgPC9idXR0b24+CgogIDxidXR0b24gdHlwZT0iYnV0dG9uIgogICAgY2xhc3M9InRhYiIKICAgIGlkPSJoaXN0b3J5VGFiIj4KICAgIOS6iOe0hOWxpeattAogIDwvYnV0dG9uPgoKPC9kaXY+Cgo8ZGl2IGlkPSJtZXNzYWdlIgogIGNsYXNzPSJtZXNzYWdlIgogIHJvbGU9InN0YXR1cyI+PC9kaXY+Cgo8ZGl2IGlkPSJib29raW5nTGlzdCI+CiAg44GU5LqI57SE44KS6Kqt44G/6L6844KT44Gn44GE44G+44GZ4oCmCjwvZGl2PgoKPGJ1dHRvbiB0eXBlPSJidXR0b24iCiAgY2xhc3M9InNlY29uZGFyeSIKICBpZD0icmVmcmVzaEJ1dHRvbiI+CiAg5LqI57SE5oOF5aCx44KS5pu05paw44GZ44KLCjwvYnV0dG9uPgoKPC9tYWluPgoKPG5hdj4KPGRpdiBjbGFzcz0ibmF2LWlubmVyIj4KCiAgPGEgY2xhc3M9Im5hdi1pdGVtIiBocmVmPSIuLyI+CiAgICA8c3ZnIHZpZXdCb3g9IjAgMCAyNCAyNCI+CiAgICAgIDxwYXRoIGQ9Im0zIDEwIDktNyA5IDd2MTFIM3oiLz4KICAgICAgPHBhdGggZD0iTTkgMjF2LThoNnY4Ii8+CiAgICA8L3N2Zz4KICAgIOODm+ODvOODoAogIDwvYT4KCiAgPGEgY2xhc3M9Im5hdi1pdGVtIgogICAgaHJlZj0iLi9sZXNzb25zLmh0bWwiPgogICAgPHN2ZyB2aWV3Qm94PSIwIDAgMjQgMjQiPgogICAgICA8Y2lyY2xlIGN4PSIxMC41IiBjeT0iMTAuNSIgcj0iNi41Ii8+CiAgICAgIDxwYXRoIGQ9Im0xNiAxNiA1IDUiLz4KICAgIDwvc3ZnPgogICAg5o6i44GZCiAgPC9hPgoKICA8YSBjbGFzcz0ibmF2LWl0ZW0gYWN0aXZlIgogICAgaHJlZj0iLi9teS1ib29raW5ncy5odG1sIj4KICAgIDxzdmcgdmlld0JveD0iMCAwIDI0IDI0Ij4KICAgICAgPHJlY3QgeD0iMyIgeT0iNSIgd2lkdGg9IjE4IgogICAgICAgIGhlaWdodD0iMTYiIHJ4PSIyIi8+CiAgICAgIDxwYXRoIGQ9Ik03IDN2NE0xNyAzdjRNMyAxMGgxOCIvPgogICAgPC9zdmc+CiAgICDkuojntIQKICA8L2E+CgogIDxhIGNsYXNzPSJuYXYtaXRlbSIgaHJlZj0iLi9hcHAuaHRtbCI+CiAgICA8c3ZnIHZpZXdCb3g9IjAgMCAyNCAyNCI+CiAgICAgIDxjaXJjbGUgY3g9IjEyIiBjeT0iNyIgcj0iNCIvPgogICAgICA8cGF0aCBkPSJNNCAyMXYtMmE4IDggMCAwIDEgMTYgMHYyIi8+CiAgICA8L3N2Zz4KICAgIOODnuOCpOODmuODvOOCuAogIDwvYT4KCjwvZGl2Pgo8L25hdj4KCjxzY3JpcHQ+CgoidXNlIHN0cmljdCI7Cgpjb25zdCAkPWlkPT5kb2N1bWVudC5nZXRFbGVtZW50QnlJZChpZCk7CgpsZXQgYm9va2luZ3M9W107CmxldCBtb2RlPSJ1cGNvbWluZyI7CmxldCBidXN5PWZhbHNlOwpsZXQgbG9hZGVkPWZhbHNlOwoKY29uc3QgdHlwZXM9ewogIHBlcnNvbmFsOiJQRVJTT05BTCBZT0dBIiwKICBncm91cDoiR1JPVVAgWU9HQSIsCiAgZGlldDoiRElFVCBTVVBQT1JUIiwKICBtb250aGx5OiJNT05USExZIExFU1NPTiIKfTsKCmZ1bmN0aW9uIGVsZW1lbnQodGFnLGNsYXNzTmFtZSx0ZXh0KXsKCiAgY29uc3Qgbm9kZT1kb2N1bWVudC5jcmVhdGVFbGVtZW50KHRhZyk7CgogIGlmKGNsYXNzTmFtZSl7CiAgICBub2RlLmNsYXNzTmFtZT1jbGFzc05hbWU7CiAgfQoKICBpZih0ZXh0IT09dW5kZWZpbmVkKXsKICAgIG5vZGUudGV4dENvbnRlbnQ9dGV4dDsKICB9CgogIHJldHVybiBub2RlOwoKfQoKYXN5bmMgZnVuY3Rpb24gYXBpKHBhdGgsb3B0aW9ucz17fSl7CgogIGNvbnN0IHJlc3BvbnNlPWF3YWl0IGZldGNoKAogICAgIi9hcGkvIitwYXRoLHsKICAgICAgY3JlZGVudGlhbHM6InNhbWUtb3JpZ2luIiwKICAgICAgY2FjaGU6Im5vLXN0b3JlIiwKICAgICAgLi4ub3B0aW9ucwogICAgfQogICk7CgogIGNvbnN0IGRhdGE9YXdhaXQgcmVzcG9uc2UuanNvbigpOwoKICBpZighcmVzcG9uc2Uub2spewoKICAgIGNvbnN0IGVycm9yPW5ldyBFcnJvcigKICAgICAgZGF0YS5lcnJvcnx8IumAmuS/oeOBq+WkseaVl+OBl+OBvuOBl+OBnyIKICAgICk7CgogICAgZXJyb3Iuc3RhdHVzPXJlc3BvbnNlLnN0YXR1czsKCiAgICB0aHJvdyBlcnJvcjsKCiAgfQoKICByZXR1cm4gZGF0YTsKCn0KCmZ1bmN0aW9uIGZvcm1hdERhdGUodmFsdWUpewoKICByZXR1cm4gbmV3IEludGwuRGF0ZVRpbWVGb3JtYXQoImphLUpQIix7CiAgICB0aW1lWm9uZToiQXNpYS9Ub2t5byIsCiAgICB5ZWFyOiJudW1lcmljIiwKICAgIG1vbnRoOiJsb25nIiwKICAgIGRheToibnVtZXJpYyIsCiAgICB3ZWVrZGF5OiJzaG9ydCIsCiAgICBob3VyOiIyLWRpZ2l0IiwKICAgIG1pbnV0ZToiMi1kaWdpdCIsCiAgICBob3VyQ3ljbGU6ImgyMyIKICB9KS5mb3JtYXQobmV3IERhdGUodmFsdWUpKTsKCn0KCmZ1bmN0aW9uIGVuZFRpbWUoYm9va2luZyl7CgogIHJldHVybiBuZXcgRGF0ZSgKICAgIGJvb2tpbmcuc3RhcnRfYXQKICApLmdldFRpbWUoKSsKICBOdW1iZXIoYm9va2luZy5kdXJhdGlvbikqNjAwMDA7Cgp9CgpmdW5jdGlvbiBpc1VwY29taW5nKGJvb2tpbmcpewoKICByZXR1cm4gYm9va2luZy5zdGF0dXM9PT0iY29uZmlybWVkIiYmCiAgICBlbmRUaW1lKGJvb2tpbmcpPkRhdGUubm93KCk7Cgp9CgpmdW5jdGlvbiBzaG93TWVzc2FnZSh0ZXh0LGVycm9yPWZhbHNlKXsKCiAgJCgibWVzc2FnZSIpLnRleHRDb250ZW50PXRleHQ7CgogICQoIm1lc3NhZ2UiKS5jbGFzc05hbWU9CiAgICBlcnJvcj8ibWVzc2FnZSBlcnJvciI6Im1lc3NhZ2UiOwoKfQoKZnVuY3Rpb24gc2FmZU1lZXRpbmdVcmwodmFsdWUpewoKICBpZighdmFsdWUpcmV0dXJuIG51bGw7CgogIHRyeXsKCiAgICBjb25zdCB1cmw9bmV3IFVSTCh2YWx1ZSk7CgogICAgaWYoCiAgICAgIHVybC5wcm90b2NvbD09PSJodHRwczoiJiYKICAgICAgIXVybC51c2VybmFtZSYmCiAgICAgICF1cmwucGFzc3dvcmQKICAgICl7CiAgICAgIHJldHVybiB1cmwuaHJlZjsKICAgIH0KCiAgfWNhdGNoe30KCiAgcmV0dXJuIG51bGw7Cgp9CgpmdW5jdGlvbiBtYWtlQ2FyZChib29raW5nKXsKCiAgY29uc3QgY2FyZD1lbGVtZW50KCJhcnRpY2xlIiwiY2FyZCIpOwoKICBjb25zdCBjb3Zlcj1lbGVtZW50KCJkaXYiLCJjb3ZlciIpOwoKICBjb3Zlci5kYXRhc2V0LnR5cGU9Ym9va2luZy5sZXNzb25fdHlwZTsKCiAgY29uc3QgY29udGVudD1lbGVtZW50KCJkaXYiLCJjb250ZW50Iik7CgogIGNvbnN0IHRvcD1lbGVtZW50KCJkaXYiLCJ0b3Atcm93Iik7CgogIGNvbnN0IHR5cGU9ZWxlbWVudCgKICAgICJkaXYiLCJlbmdsaXNoIiwKICAgIHR5cGVzW2Jvb2tpbmcubGVzc29uX3R5cGVdfHwiWU9HQSIKICApOwoKICBsZXQgc3RhdHVzVGV4dD0i5LqI57SE56K65a6aIjsKICBsZXQgc3RhdHVzQ2xhc3M9InN0YXR1cyI7CgogIGlmKGJvb2tpbmcuc3RhdHVzPT09ImNhbmNlbGxlZCIpewoKICAgIHN0YXR1c1RleHQ9IuOCreODo+ODs+OCu+ODq+a4iOOBvyI7CiAgICBzdGF0dXNDbGFzcys9IiBjYW5jZWxsZWQiOwoKICB9ZWxzZSBpZihib29raW5nLnN0YXR1cz09PSJjb21wbGV0ZWQiKXsKCiAgICBzdGF0dXNUZXh0PSLlj5forJvlrozkuoYiOwogICAgc3RhdHVzQ2xhc3MrPSIgcGFzdCI7CgogIH1lbHNlIGlmKCFpc1VwY29taW5nKGJvb2tpbmcpKXsKCiAgICBzdGF0dXNUZXh0PSLplovlgqzml6XmmYLntYLkuoYiOwogICAgc3RhdHVzQ2xhc3MrPSIgcGFzdCI7CgogIH0KCiAgdG9wLmFwcGVuZCgKICAgIHR5cGUsCiAgICBlbGVtZW50KCJzcGFuIixzdGF0dXNDbGFzcyxzdGF0dXNUZXh0KQogICk7CgogIGNvbnRlbnQuYXBwZW5kKAogICAgdG9wLAogICAgZWxlbWVudCgKICAgICAgImgyIiwibGVzc29uLXRpdGxlIixib29raW5nLnRpdGxlCiAgICApLAogICAgZWxlbWVudCgKICAgICAgInAiLCJtdXRlZCIsCiAgICAgICLmi4XlvZPorJvluKvvvJoiK2Jvb2tpbmcuaW5zdHJ1Y3Rvcl9uYW1lCiAgICApLAogICAgZWxlbWVudCgKICAgICAgImRpdiIsIm11dGVkIiwKICAgICAgIuS6iOe0hOeVquWPt++8miIrYm9va2luZy5pZAogICAgKSwKICAgIGVsZW1lbnQoImRpdiIsImRpdmlkZXIiKQogICk7CgogIGNvbnN0IGRhdGU9ZWxlbWVudCgiZGl2IiwiaW5mbyIpOwoKICBkYXRlLmFwcGVuZCgKICAgIGVsZW1lbnQoInNwYW4iLCIiLCLplovlgqzml6XmmYIiKSwKICAgIGVsZW1lbnQoCiAgICAgICJzdHJvbmciLCIiLAogICAgICBmb3JtYXREYXRlKGJvb2tpbmcuc3RhcnRfYXQpCiAgICApCiAgKTsKCiAgY29uc3QgZHVyYXRpb249ZWxlbWVudCgiZGl2IiwiaW5mbyIpOwoKICBkdXJhdGlvbi5hcHBlbmQoCiAgICBlbGVtZW50KCJzcGFuIiwiIiwi44Os44OD44K544Oz5pmC6ZaTIiksCiAgICBlbGVtZW50KAogICAgICAic3BhbiIsIiIsYm9va2luZy5kdXJhdGlvbisi5YiGIgogICAgKQogICk7CgogIGNvbnN0IHByaWNlPWVsZW1lbnQoImRpdiIsImluZm8iKTsKCiAgY29uc3QgY292ZXJlZD1ib29raW5nLmJvb2tpbmdfcGxhbj09PSJtb250aGx5NCJ8fGJvb2tpbmcuYm9va2luZ19wbGFuPT09InVubGltaXRlZCI7CiAgcHJpY2UuYXBwZW5kKAogICAgZWxlbWVudCgic3BhbiIsIiIsY292ZXJlZD8i5Yip55So44OX44Op44OzIjoi5paZ6YeRIiksCiAgICBlbGVtZW50KCJzcGFuIiwicHJpY2UiLGNvdmVyZWQKICAgICAgPyhib29raW5nLmJvb2tpbmdfcGxhbj09PSJtb250aGx5NCI/IuaciDTlm54iOiLpgJrjgYTmlL7poYwiKSsi77yI6L+95Yqg6KuL5rGC44Gq44GX77yJIgogICAgICA6IsKlIitOdW1iZXIoYm9va2luZy5ib29rZWRfYW1vdW50Pz9ib29raW5nLnByaWNlKS50b0xvY2FsZVN0cmluZygiamEtSlAiKSkKICApOwoKICBjb250ZW50LmFwcGVuZChkYXRlLGR1cmF0aW9uLHByaWNlKTsKCiAgaWYoaXNVcGNvbWluZyhib29raW5nKSl7CgogICAgY29uc3QgbWVldGluZ1VybD1zYWZlTWVldGluZ1VybCgKICAgICAgYm9va2luZy5tZWV0aW5nX3VybAogICAgKTsKCiAgICBpZihtZWV0aW5nVXJsKXsKCiAgICAgIGNvbnN0IGpvaW49ZWxlbWVudCgKICAgICAgICAiYSIsInByaW1hcnkiLAogICAgICAgICLjgqrjg7Pjg6njgqTjg7Pjg6zjg4Pjgrnjg7Pjgavlj4LliqAiCiAgICAgICk7CgogICAgICBqb2luLmhyZWY9bWVldGluZ1VybDsKICAgICAgam9pbi50YXJnZXQ9Il9ibGFuayI7CiAgICAgIGpvaW4ucmVsPSJub29wZW5lciBub3JlZmVycmVyIjsKCiAgICAgIGNvbnRlbnQuYXBwZW5kKGpvaW4pOwoKICAgIH1lbHNlewoKICAgICAgY29uc3Qgam9pbj1lbGVtZW50KAogICAgICAgICJidXR0b24iLCJwcmltYXJ5IiwKICAgICAgICAi44Kq44Oz44Op44Kk44Oz44Os44OD44K544Oz44Gr5Y+C5YqgIgogICAgICApOwoKICAgICAgam9pbi5kaXNhYmxlZD10cnVlOwoKICAgICAgY29udGVudC5hcHBlbmQoCiAgICAgICAgam9pbiwKICAgICAgICBlbGVtZW50KAogICAgICAgICAgImRpdiIsIm5vdGUiLAogICAgICAgICAgIumWi+WnizE15YiG5YmN44GL44KJ5Y+C5Yqg44Gn44GN44G+44GZ44CC5Y+C5YqgVVJM44GM6KGo56S644GV44KM44Gq44GE5aC05ZCI44Gv5LqI57SE5oOF5aCx44KS5pu05paw44GX44Gm44GP44Gg44GV44GE44CCIgogICAgICAgICkKICAgICAgKTsKCiAgICB9CgogICAgaWYoCiAgICAgIE51bWJlcihib29raW5nLnBhaWRfY2FuY2VsKT09PTEgfHwgKE51bWJlcihib29raW5nLmNhbl9jYW5jZWwpPT09MSYmTnVtYmVyKGJvb2tpbmcucHJpY2UpPT09MCYmTnVtYmVyKGJvb2tpbmcuaXNfdHJpYWwpPT09MSYmYm9va2luZy5sZXNzb25fdHlwZSE9PSJtb250aGx5IikKICAgICl7CgogICAgICBjb25zdCBjYW5jZWw9ZWxlbWVudCgKICAgICAgICAiYnV0dG9uIiwic2Vjb25kYXJ5IiwKICAgICAgICAi5LqI57SE44KS44Kt44Oj44Oz44K744Or44GZ44KLIgogICAgICApOwoKICAgICAgY2FuY2VsLnR5cGU9ImJ1dHRvbiI7CiAgICAgIGNhbmNlbC5kaXNhYmxlZD1idXN5OwoKICAgICAgY2FuY2VsLm9uY2xpY2s9KCk9PnsKICAgICAgICBjYW5jZWxCb29raW5nKGJvb2tpbmcpOwogICAgICB9OwoKICAgICAgY29udGVudC5hcHBlbmQoY2FuY2VsKTsKCiAgICB9CgogIH0KCiAgaWYoYm9va2luZy5zdGF0dXM9PT0iY2FuY2VsbGVkIiYmTnVtYmVyKGJvb2tpbmcucmVmdW5kX3llbik+MCl7CiAgICBjb25zdCBwaGFzZT1ib29raW5nLnJlZnVuZF9waGFzZTsKICAgIGNvbnRlbnQuYXBwZW5kKGVsZW1lbnQoImRpdiIsIm5vdGUiLCLov5Tph5HvvJrCpSIrTnVtYmVyKGJvb2tpbmcucmVmdW5kX3llbikudG9Mb2NhbGVTdHJpbmcoImphLUpQIikrIu+8jyIrKHBoYXNlPT09InN1Y2NlZWRlZCI/Iui/lOmHkea4iOOBvyI6cGhhc2U9PT0iZmFpbGVkInx8cGhhc2U9PT0icmV2aWV3Ij8i6YGL5Za256K66KqN5LitIjoi6L+U6YeR5omL57aa44GN5b6F44GhIikpKTsKICB9CiAgY2FyZC5hcHBlbmQoY292ZXIsY29udGVudCk7CgogIHJldHVybiBjYXJkOwoKfQoKZnVuY3Rpb24gcmVuZGVyKCl7CgogIGlmKCFsb2FkZWQpcmV0dXJuOwoKICBjb25zdCBsaXN0PSQoImJvb2tpbmdMaXN0Iik7CgogIGxpc3QucmVwbGFjZUNoaWxkcmVuKCk7CgogICQoInVwY29taW5nVGFiIikuY2xhc3NMaXN0LnRvZ2dsZSgKICAgICJhY3RpdmUiLG1vZGU9PT0idXBjb21pbmciCiAgKTsKCiAgJCgiaGlzdG9yeVRhYiIpLmNsYXNzTGlzdC50b2dnbGUoCiAgICAiYWN0aXZlIixtb2RlPT09Imhpc3RvcnkiCiAgKTsKCiAgY29uc3QgaXRlbXM9Ym9va2luZ3MuZmlsdGVyKAogICAgYm9va2luZz0+bW9kZT09PSJ1cGNvbWluZyIKICAgICAgP2lzVXBjb21pbmcoYm9va2luZykKICAgICAgOiFpc1VwY29taW5nKGJvb2tpbmcpCiAgKTsKCiAgaWYobW9kZT09PSJ1cGNvbWluZyIpewoKICAgIGl0ZW1zLnNvcnQoCiAgICAgIChhLGIpPT4KICAgICAgbmV3IERhdGUoYS5zdGFydF9hdCktCiAgICAgIG5ldyBEYXRlKGIuc3RhcnRfYXQpCiAgICApOwoKICB9CgogIGlmKCFpdGVtcy5sZW5ndGgpewoKICAgIGNvbnN0IGVtcHR5PWVsZW1lbnQoImRpdiIsImVtcHR5Iik7CgogICAgZW1wdHkuYXBwZW5kKAogICAgICBlbGVtZW50KAogICAgICAgICJwIiwiIiwKICAgICAgICBtb2RlPT09InVwY29taW5nIgogICAgICAgICAgPyLnj77lnKjjgIHjgZTkuojntITjga/jgYLjgorjgb7jgZvjgpPjgIIiCiAgICAgICAgICA6IuS6iOe0hOWxpeattOOBr+OBguOCiuOBvuOBm+OCk+OAgiIKICAgICAgKQogICAgKTsKCiAgICBjb25zdCBsaW5rPWVsZW1lbnQoCiAgICAgICJhIiwicHJpbWFyeSIsCiAgICAgICLjg6zjg4Pjgrnjg7PjgpLmjqLjgZkiCiAgICApOwoKICAgIGxpbmsuaHJlZj0iLi9sZXNzb25zLmh0bWwiOwoKICAgIGVtcHR5LmFwcGVuZChsaW5rKTsKCiAgICBsaXN0LmFwcGVuZChlbXB0eSk7CgogICAgcmV0dXJuOwoKICB9CgogIGZvcihjb25zdCBib29raW5nIG9mIGl0ZW1zKXsKCiAgICBsaXN0LmFwcGVuZChtYWtlQ2FyZChib29raW5nKSk7CgogIH0KCn0KCmFzeW5jIGZ1bmN0aW9uIGxvYWRCb29raW5ncygpewoKICBsb2FkZWQ9ZmFsc2U7CgogIHRyeXsKCiAgICBjb25zdCByZXN1bHQ9YXdhaXQgYXBpKCJteS1ib29raW5ncyIpOwoKICAgIGJvb2tpbmdzPXJlc3VsdC5ib29raW5nc3x8W107CgogICAgbG9hZGVkPXRydWU7CgogICAgcmVuZGVyKCk7CgogIH1jYXRjaChlcnJvcil7CgogICAgY29uc3QgbGlzdD0kKCJib29raW5nTGlzdCIpOwoKICAgIGxpc3QucmVwbGFjZUNoaWxkcmVuKCk7CgogICAgY29uc3QgZW1wdHk9ZWxlbWVudCgKICAgICAgImRpdiIsImVtcHR5IixlcnJvci5tZXNzYWdlCiAgICApOwoKICAgIGlmKGVycm9yLnN0YXR1cz09PTQwMSl7CgogICAgICBjb25zdCBsaW5rPWVsZW1lbnQoCiAgICAgICAgImEiLCJwcmltYXJ5Iiwi44Ot44Kw44Kk44Oz44GZ44KLIgogICAgICApOwoKICAgICAgbGluay5ocmVmPSIuL2FwcC5odG1sIjsKCiAgICAgIGVtcHR5LmFwcGVuZChsaW5rKTsKCiAgICB9CgogICAgbGlzdC5hcHBlbmQoZW1wdHkpOwoKICB9Cgp9Cgphc3luYyBmdW5jdGlvbiBjYW5jZWxCb29raW5nKGJvb2tpbmcpewoKICBpZihidXN5KXJldHVybjsKCiAgaWYoTnVtYmVyKGJvb2tpbmcucGFpZF9jYW5jZWwpPT09MSl7CiAgICBidXN5PXRydWU7CiAgICB0cnl7CiAgICAgIGNvbnN0IHE9YXdhaXQgYXBpKCJsaW5lbi1jYW5jZWxsYXRpb24vcXVvdGU/Ym9va2luZ19pZD0iK2Jvb2tpbmcuaWQpOwogICAgICBjb25zdCBkZXRhaWw9cS5wbGFuPT09InNpbmdsZSI/Iui/lOmHkeS6iOWumu+8msKlIitxLnJlZnVuZF95ZW4udG9Mb2NhbGVTdHJpbmcoImphLUpQIikKICAgICAgICA6cS5wbGFuPT09Im1vbnRobHk0Ij8i6L+U5Y205Zue5pWw77yaIitxLmNyZWRpdF9yZXR1cm4rIuWbniIKICAgICAgICA6cS5yZWxlYXNlX2RheT8i5ZCM5pel44Gu5YaN5LqI57SE44GM5Y+v6IO944Gn44GZIjoi5ZCM5pel44Gu5YaN5LqI57SE44Gv44Gn44GN44G+44Gb44KTIjsKICAgICAgaWYoIXdpbmRvdy5jb25maXJtKGJvb2tpbmcudGl0bGUrIlxuIitkZXRhaWwrIlxu5LqI57SE44KS44Kt44Oj44Oz44K744Or44GX44G+44GZ44GL77yfIikpcmV0dXJuOwogICAgICBjb25zdCByPWF3YWl0IGFwaSgibGluZW4tY2FuY2VsbGF0aW9uL2NvbW1pdCIse21ldGhvZDoiUE9TVCIsaGVhZGVyczp7IkNvbnRlbnQtVHlwZSI6ImFwcGxpY2F0aW9uL2pzb24ifSwKICAgICAgICBib2R5OkpTT04uc3RyaW5naWZ5KHtib29raW5nX2lkOmJvb2tpbmcuaWQsZXhwZWN0ZWQ6cX0pfSk7CiAgICAgIG1vZGU9Imhpc3RvcnkiOwogICAgICBzaG93TWVzc2FnZShyLnJlZnVuZF95ZW4+MD8i44Kt44Oj44Oz44K744Or5riI44G/44O76L+U6YeR5omL57aa44GN5b6F44GhIjoi5LqI57SE44KS44Kt44Oj44Oz44K744Or44GX44G+44GX44Gf44CCIik7CiAgICAgIGF3YWl0IGxvYWRCb29raW5ncygpOwogICAgfWNhdGNoKGUpe3Nob3dNZXNzYWdlKGUubWVzc2FnZSx0cnVlKTt9ZmluYWxseXtidXN5PWZhbHNlO3JlbmRlcigpO30KICAgIHJldHVybjsKICB9CiAgY29uc3QgY29uZmlybWVkPXdpbmRvdy5jb25maXJtKAogICAgYm9va2luZy50aXRsZSsiXG4iKwogICAgZm9ybWF0RGF0ZShib29raW5nLnN0YXJ0X2F0KSsiXG5cbiIrCiAgICAi44GT44Gu5LqI57SE44KS44Kt44Oj44Oz44K744Or44GX44G+44GZ44GL77yfIgogICk7CgogIGlmKCFjb25maXJtZWQpcmV0dXJuOwoKICBidXN5PXRydWU7CgogICQoInJlZnJlc2hCdXR0b24iKS5kaXNhYmxlZD10cnVlOwoKICByZW5kZXIoKTsKCiAgc2hvd01lc3NhZ2UoIuOCreODo+ODs+OCu+ODq+WHpueQhuS4reKApiIpOwoKICB0cnl7CgogICAgYXdhaXQgYXBpKCJteS1ib29raW5ncy9jYW5jZWwiLHsKCiAgICAgIG1ldGhvZDoiUE9TVCIsCgogICAgICBoZWFkZXJzOnsKICAgICAgICAiQ29udGVudC1UeXBlIjoiYXBwbGljYXRpb24vanNvbiIKICAgICAgfSwKCiAgICAgIGJvZHk6SlNPTi5zdHJpbmdpZnkoewogICAgICAgIGJvb2tpbmdfaWQ6Ym9va2luZy5pZAogICAgICB9KQoKICAgIH0pOwoKICAgIG1vZGU9Imhpc3RvcnkiOwoKICAgIHNob3dNZXNzYWdlKAogICAgICAi5LqI57SE44KS44Kt44Oj44Oz44K744Or44GX44G+44GX44Gf44CCIgogICAgKTsKCiAgICBhd2FpdCBsb2FkQm9va2luZ3MoKTsKCiAgfWNhdGNoKGVycm9yKXsKCiAgICBzaG93TWVzc2FnZShlcnJvci5tZXNzYWdlLHRydWUpOwoKICB9ZmluYWxseXsKCiAgICBidXN5PWZhbHNlOwoKICAgICQoInJlZnJlc2hCdXR0b24iKS5kaXNhYmxlZD1mYWxzZTsKCiAgICByZW5kZXIoKTsKCiAgfQoKfQoKJCgidXBjb21pbmdUYWIiKS5vbmNsaWNrPSgpPT57CgogIGlmKGJ1c3kpcmV0dXJuOwoKICBtb2RlPSJ1cGNvbWluZyI7CgogIHJlbmRlcigpOwoKfTsKCiQoImhpc3RvcnlUYWIiKS5vbmNsaWNrPSgpPT57CgogIGlmKGJ1c3kpcmV0dXJuOwoKICBtb2RlPSJoaXN0b3J5IjsKCiAgcmVuZGVyKCk7Cgp9OwoKJCgicmVmcmVzaEJ1dHRvbiIpLm9uY2xpY2s9YXN5bmMoKT0+ewoKICBpZihidXN5KXJldHVybjsKCiAgYnVzeT10cnVlOwoKICAkKCJyZWZyZXNoQnV0dG9uIikuZGlzYWJsZWQ9dHJ1ZTsKCiAgc2hvd01lc3NhZ2UoIiIpOwoKICB0cnl7CgogICAgYXdhaXQgbG9hZEJvb2tpbmdzKCk7CgogIH1maW5hbGx5ewoKICAgIGJ1c3k9ZmFsc2U7CgogICAgJCgicmVmcmVzaEJ1dHRvbiIpLmRpc2FibGVkPWZhbHNlOwoKICAgIHJlbmRlcigpOwoKICB9Cgp9OwoKbG9hZEJvb2tpbmdzKCk7Cgo8L3NjcmlwdD4KCjwvYm9keT4KPC9odG1sPgo="],"/notifications.html":["text/html; charset=utf-8","PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImphIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9IlVURi04Ij4KPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCxpbml0aWFsLXNjYWxlPTEsdmlld3BvcnQtZml0PWNvdmVyIj4KPG1ldGEgbmFtZT0iY29sb3Itc2NoZW1lIiBjb250ZW50PSJsaWdodCI+Cgo8dGl0bGU+44GK55+l44KJ44GbIHwgbGluZW4gWU9HQSAmIERJRVQ8L3RpdGxlPgoKPGxpbmsgaHJlZj0iaHR0cHM6Ly9mb250cy5nb29nbGVhcGlzLmNvbS9jc3MyP2ZhbWlseT1TaGlwcG9yaStNaW5jaG86d2dodEA0MDA7NTAwOzYwMCZmYW1pbHk9Tm90bytTYW5zK0pQOndnaHRAMzAwOzQwMDs1MDAmZGlzcGxheT1zd2FwIiByZWw9InN0eWxlc2hlZXQiPgoKPHN0eWxlPgoKKntib3gtc2l6aW5nOmJvcmRlci1ib3h9Cgo6cm9vdHsKICAtLWJnOiNlZWVjZTU7CiAgLS1wYXBlcjojZmFmOWY1OwogIC0taW5rOiM1ZTVlNTI7CiAgLS1ncmVlbjojOTY5ZTg5OwogIC0tbXV0ZWQ6Izg5ODk3ZDsKICAtLWxpbmU6I2RlZGRkNTsKfQoKYm9keXsKICBtYXJnaW46MDsKICBiYWNrZ3JvdW5kOnZhcigtLWJnKTsKICBjb2xvcjp2YXIoLS1pbmspOwogIGZvbnQ6MTRweC8xLjkgJ05vdG8gU2FucyBKUCcsc2Fucy1zZXJpZjsKfQoKaGVhZGVyewogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIHBhZGRpbmc6MjRweDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICBib3JkZXItYm90dG9tOjFweCBzb2xpZCB2YXIoLS1saW5lKTsKfQoKLmxvZ297CiAgZm9udDozOHB4IEdlb3JnaWEsc2VyaWY7CiAgbGV0dGVyLXNwYWNpbmc6NXB4Owp9CgoubG9nby1zdWJ7CiAgZm9udC1zaXplOjEwcHg7CiAgbGV0dGVyLXNwYWNpbmc6M3B4Owp9CgptYWluewogIG1heC13aWR0aDo2NTBweDsKICBtYXJnaW46YXV0bzsKICBwYWRkaW5nOjI1cHggMjBweCA1MHB4Owp9CgouaGVyb3sKICBtaW4taGVpZ2h0OjIwMHB4OwogIGJvcmRlci1yYWRpdXM6MjJweDsKICBwYWRkaW5nOjI1cHg7CiAgZGlzcGxheTpmbGV4OwogIGFsaWduLWl0ZW1zOmZsZXgtZW5kOwogIGJhY2tncm91bmQ6CiAgICBsaW5lYXItZ3JhZGllbnQoCiAgICAgIDkwZGVnLAogICAgICByZ2JhKDI1MCwyNDksMjQ1LC45KSwKICAgICAgcmdiYSgyNTAsMjQ5LDI0NSwuMSkKICAgICksCiAgICB1cmwoJy4vaGVyby5qcGcnKSBjZW50ZXIvY292ZXI7Cn0KCi5oZXJvIGgxewogIGZvbnQ6bm9ybWFsIDM1cHggR2VvcmdpYSxzZXJpZjsKICBtYXJnaW46NXB4IDA7Cn0KCi5oZXJvIHB7CiAgZm9udC1mYW1pbHk6J1NoaXBwb3JpIE1pbmNobycsc2VyaWY7CiAgbWFyZ2luOjVweCAwOwp9CgouZW5nbGlzaHsKICBmb250LXNpemU6MTBweDsKICBsZXR0ZXItc3BhY2luZzoycHg7CiAgY29sb3I6dmFyKC0tbXV0ZWQpOwp9Cgouc3VtbWFyeXsKICBkaXNwbGF5OmZsZXg7CiAgYWxpZ24taXRlbXM6Y2VudGVyOwogIGp1c3RpZnktY29udGVudDpzcGFjZS1iZXR3ZWVuOwogIGdhcDoxMHB4OwogIG1hcmdpbjoyNHB4IDAgMTVweDsKfQoKLnVucmVhZC1jb3VudHsKICBjb2xvcjojNzI3YjY1OwogIGZvbnQtc2l6ZToxNXB4Owp9CgoudGV4dC1idXR0b257CiAgYm9yZGVyOjA7CiAgYmFja2dyb3VuZDp0cmFuc3BhcmVudDsKICBjb2xvcjojNzI3YjY1OwogIGZvbnQ6MTJweCAnTm90byBTYW5zIEpQJyxzYW5zLXNlcmlmOwogIGN1cnNvcjpwb2ludGVyOwogIHRleHQtZGVjb3JhdGlvbjp1bmRlcmxpbmU7Cn0KCi50YWJzewogIGRpc3BsYXk6ZmxleDsKICBnYXA6MTBweDsKICBtYXJnaW46MjBweCAwOwp9CgoudGFiewogIGZsZXg6MTsKICBib3JkZXI6MXB4IHNvbGlkIHZhcigtLWxpbmUpOwogIGJvcmRlci1yYWRpdXM6MzBweDsKICBwYWRkaW5nOjEycHg7CiAgYmFja2dyb3VuZDp2YXIoLS1wYXBlcik7CiAgY29sb3I6dmFyKC0taW5rKTsKICBmb250OmluaGVyaXQ7CiAgY3Vyc29yOnBvaW50ZXI7Cn0KCi50YWIuYWN0aXZlewogIGJhY2tncm91bmQ6dmFyKC0tZ3JlZW4pOwogIGJvcmRlci1jb2xvcjp2YXIoLS1ncmVlbik7CiAgY29sb3I6d2hpdGU7Cn0KCi5jYXJkewogIHBvc2l0aW9uOnJlbGF0aXZlOwogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGJvcmRlci1yYWRpdXM6MjBweDsKICBwYWRkaW5nOjIycHg7CiAgbWFyZ2luLWJvdHRvbToxNnB4OwogIGJvcmRlcjoxcHggc29saWQgdHJhbnNwYXJlbnQ7Cn0KCi5jYXJkLnVucmVhZHsKICBib3JkZXItY29sb3I6I2I3YmZhYTsKfQoKLnRvcC1yb3d7CiAgZGlzcGxheTpmbGV4OwogIGFsaWduLWl0ZW1zOmNlbnRlcjsKICBnYXA6MTBweDsKfQoKLm5vdGlmaWNhdGlvbi1pY29uewogIHdpZHRoOjQwcHg7CiAgaGVpZ2h0OjQwcHg7CiAgYm9yZGVyLXJhZGl1czo1MCU7CiAgYmFja2dyb3VuZDojZTZlOWRkOwogIGNvbG9yOiM3MjdiNjU7CiAgZGlzcGxheTpmbGV4OwogIGFsaWduLWl0ZW1zOmNlbnRlcjsKICBqdXN0aWZ5LWNvbnRlbnQ6Y2VudGVyOwogIGZvbnQtc2l6ZToyMHB4OwogIGZsZXgtc2hyaW5rOjA7Cn0KCi5ub3RpZmljYXRpb24taWNvbi5jYW5jZWxsZWR7CiAgYmFja2dyb3VuZDojZWVlNGUxOwogIGNvbG9yOiM5OTdiNzM7Cn0KCi5iYWRnZXsKICBtYXJnaW4tbGVmdDphdXRvOwogIGJvcmRlci1yYWRpdXM6MjBweDsKICBiYWNrZ3JvdW5kOiM5NjllODk7CiAgY29sb3I6d2hpdGU7CiAgZm9udC1zaXplOjEwcHg7CiAgcGFkZGluZzozcHggMTBweDsKICB3aGl0ZS1zcGFjZTpub3dyYXA7Cn0KCi5ub3RpZmljYXRpb24tdGl0bGV7CiAgZm9udC1mYW1pbHk6J1NoaXBwb3JpIE1pbmNobycsc2VyaWY7CiAgZm9udC1zaXplOjIwcHg7CiAgZm9udC13ZWlnaHQ6NjAwOwogIG1hcmdpbjoxNXB4IDAgOHB4OwogIG92ZXJmbG93LXdyYXA6YW55d2hlcmU7Cn0KCi5ub3RpZmljYXRpb24tbWVzc2FnZXsKICBmb250LXNpemU6MTNweDsKICBjb2xvcjp2YXIoLS1pbmspOwogIG92ZXJmbG93LXdyYXA6YW55d2hlcmU7CiAgd2hpdGUtc3BhY2U6cHJlLXdyYXA7Cn0KCi5kaXZpZGVyewogIGhlaWdodDoxcHg7CiAgYmFja2dyb3VuZDp2YXIoLS1saW5lKTsKICBtYXJnaW46MThweCAwIDEycHg7Cn0KCi5ib3R0b20tcm93ewogIGRpc3BsYXk6ZmxleDsKICBqdXN0aWZ5LWNvbnRlbnQ6c3BhY2UtYmV0d2VlbjsKICBhbGlnbi1pdGVtczpjZW50ZXI7CiAgZ2FwOjEwcHg7Cn0KCi5kYXRlewogIGZvbnQtc2l6ZToxMXB4OwogIGNvbG9yOnZhcigtLW11dGVkKTsKfQoKLnByaW1hcnl7CiAgZGlzcGxheTpibG9jazsKICB3aWR0aDoxMDAlOwogIGJvcmRlcjowOwogIGJvcmRlci1yYWRpdXM6MTJweDsKICBiYWNrZ3JvdW5kOiM4NzkxNzc7CiAgY29sb3I6d2hpdGU7CiAgcGFkZGluZzoxNXB4OwogIHRleHQtYWxpZ246Y2VudGVyOwogIHRleHQtZGVjb3JhdGlvbjpub25lOwogIGZvbnQ6aW5oZXJpdDsKICBtYXJnaW4tdG9wOjE1cHg7CiAgY3Vyc29yOnBvaW50ZXI7Cn0KCi5zZWNvbmRhcnl7CiAgZGlzcGxheTpibG9jazsKICB3aWR0aDoxMDAlOwogIGJvcmRlcjoxcHggc29saWQgdmFyKC0tbGluZSk7CiAgYm9yZGVyLXJhZGl1czoxMnB4OwogIGJhY2tncm91bmQ6dHJhbnNwYXJlbnQ7CiAgY29sb3I6dmFyKC0taW5rKTsKICBwYWRkaW5nOjEzcHg7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgdGV4dC1kZWNvcmF0aW9uOm5vbmU7CiAgZm9udDppbmhlcml0OwogIG1hcmdpbi10b3A6MTJweDsKICBjdXJzb3I6cG9pbnRlcjsKfQoKYnV0dG9uOmRpc2FibGVkewogIG9wYWNpdHk6LjQ1OwogIGN1cnNvcjpub3QtYWxsb3dlZDsKfQoKLmVtcHR5ewogIGJhY2tncm91bmQ6dmFyKC0tcGFwZXIpOwogIGJvcmRlci1yYWRpdXM6MjBweDsKICBwYWRkaW5nOjQwcHggMjBweDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICBjb2xvcjp2YXIoLS1tdXRlZCk7Cn0KCi5tZXNzYWdlewogIGZvbnQtc2l6ZToxM3B4OwogIGNvbG9yOiM3MjdiNjU7CiAgbWFyZ2luOjEycHggMDsKfQoKLmVycm9yewogIGNvbG9yOiM5YjU1NTA7Cn0KCi5ub3RlewogIGZvbnQtc2l6ZToxMXB4OwogIGNvbG9yOnZhcigtLW11dGVkKTsKICB0ZXh0LWFsaWduOmNlbnRlcjsKICBtYXJnaW46MTVweCAwOwp9Cgpmb290ZXJ7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgcGFkZGluZzoyNXB4OwogIGNvbG9yOnZhcigtLW11dGVkKTsKICBmb250Oml0YWxpYyAxOHB4IEdlb3JnaWEsc2VyaWY7Cn0KCjwvc3R5bGU+CjwvaGVhZD4KCjxib2R5PgoKPGhlYWRlcj4KCiAgPGRpdiBjbGFzcz0ibG9nbyI+bGluZW48L2Rpdj4KCiAgPGRpdiBjbGFzcz0ibG9nby1zdWIiPgogICAgSU5TVFJVQ1RPUidTIFJPT00KICA8L2Rpdj4KCjwvaGVhZGVyPgoKPG1haW4+Cgo8c2VjdGlvbiBjbGFzcz0iaGVybyI+CgogIDxkaXY+CgogICAgPGRpdiBjbGFzcz0iZW5nbGlzaCI+CiAgICAgIFlPVVIgTk9USUZJQ0FUSU9OUwogICAgPC9kaXY+CgogICAgPGgxPk5vdGlmaWNhdGlvbnMuPC9oMT4KCiAgICA8cD7jgYLjgarjgZ/jgbjjga7jgYrnn6XjgonjgZs8L3A+CgogIDwvZGl2PgoKPC9zZWN0aW9uPgoKPGRpdiBjbGFzcz0ic3VtbWFyeSI+CgogIDxkaXYgY2xhc3M9InVucmVhZC1jb3VudCIKICAgIGlkPSJ1bnJlYWRDb3VudCI+CiAgICDmnKroqq3jga7jgYrnn6XjgonjgZsg4oCVIOS7tgogIDwvZGl2PgoKICA8YnV0dG9uIHR5cGU9ImJ1dHRvbiIKICAgIGNsYXNzPSJ0ZXh0LWJ1dHRvbiIKICAgIGlkPSJyZWFkQWxsQnV0dG9uIgogICAgZGlzYWJsZWQ+CiAgICDjgZnjgbnjgabml6Loqq3jgavjgZnjgosKICA8L2J1dHRvbj4KCjwvZGl2PgoKPGRpdiBjbGFzcz0idGFicyI+CgogIDxidXR0b24gdHlwZT0iYnV0dG9uIgogICAgY2xhc3M9InRhYiBhY3RpdmUiCiAgICBpZD0iYWxsVGFiIj4KICAgIOOBmeOBueOBpgogIDwvYnV0dG9uPgoKICA8YnV0dG9uIHR5cGU9ImJ1dHRvbiIKICAgIGNsYXNzPSJ0YWIiCiAgICBpZD0idW5yZWFkVGFiIj4KICAgIOacquiqreOBruOBvwogIDwvYnV0dG9uPgoKPC9kaXY+Cgo8ZGl2IGlkPSJtZXNzYWdlIgogIGNsYXNzPSJtZXNzYWdlIgogIHJvbGU9InN0YXR1cyI+PC9kaXY+Cgo8ZGl2IGlkPSJub3RpZmljYXRpb25MaXN0Ij4KICDjgYrnn6XjgonjgZvjgpLoqq3jgb/ovrzjgpPjgafjgYTjgb7jgZnigKYKPC9kaXY+Cgo8cCBjbGFzcz0ibm90ZSI+CiAg5pyA5pawMTAw5Lu244Gu44GK55+l44KJ44Gb44KS6KGo56S644GX44G+44GZ44CCCjwvcD4KCjxidXR0b24gdHlwZT0iYnV0dG9uIgogIGNsYXNzPSJzZWNvbmRhcnkiCiAgaWQ9InJlZnJlc2hCdXR0b24iPgogIOOBiuefpeOCieOBm+OCkuabtOaWsOOBmeOCiwo8L2J1dHRvbj4KCjxhIGNsYXNzPSJwcmltYXJ5IgogIGhyZWY9Ii4vaW5zdHJ1Y3Rvci1ib29raW5ncy5odG1sIj4KICDkuojntITjg7vnlJ/lvpLnrqHnkIbjgbgKPC9hPgoKPGEgY2xhc3M9InNlY29uZGFyeSIKICBocmVmPSIuL2luc3RydWN0b3ItZGFzaGJvYXJkLmh0bWwiPgogIOism+W4q+ODnuOCpOODmuODvOOCuOOBuOaIu+OCiwo8L2E+Cgo8L21haW4+Cgo8Zm9vdGVyPgogIE1ha2UgdGltZSBmb3IgeW91cnNlbGYuCjwvZm9vdGVyPgoKPHNjcmlwdD4KCiJ1c2Ugc3RyaWN0IjsKCmNvbnN0ICQ9aWQ9PmRvY3VtZW50LmdldEVsZW1lbnRCeUlkKGlkKTsKCmxldCBub3RpZmljYXRpb25zPVtdOwpsZXQgdW5yZWFkQ291bnQ9MDsKbGV0IG1vZGU9ImFsbCI7CmxldCBidXN5PWZhbHNlOwpsZXQgbG9hZGVkPWZhbHNlOwoKZnVuY3Rpb24gZWxlbWVudCh0YWcsY2xhc3NOYW1lLHRleHQpewoKICBjb25zdCBub2RlPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQodGFnKTsKCiAgaWYoY2xhc3NOYW1lKXsKICAgIG5vZGUuY2xhc3NOYW1lPWNsYXNzTmFtZTsKICB9CgogIGlmKHRleHQhPT11bmRlZmluZWQpewogICAgbm9kZS50ZXh0Q29udGVudD10ZXh0OwogIH0KCiAgcmV0dXJuIG5vZGU7Cgp9Cgphc3luYyBmdW5jdGlvbiBhcGkocGF0aCxvcHRpb25zPXt9KXsKCiAgY29uc3QgcmVzcG9uc2U9YXdhaXQgZmV0Y2goCiAgICAiL2FwaS9ub3RpZmljYXRpb25zIitwYXRoLHsKICAgICAgY3JlZGVudGlhbHM6InNhbWUtb3JpZ2luIiwKICAgICAgY2FjaGU6Im5vLXN0b3JlIiwKICAgICAgLi4ub3B0aW9ucwogICAgfQogICk7CgogIGNvbnN0IGRhdGE9YXdhaXQgcmVzcG9uc2UuanNvbigpOwoKICBpZighcmVzcG9uc2Uub2spewoKICAgIGNvbnN0IGVycm9yPW5ldyBFcnJvcigKICAgICAgZGF0YS5lcnJvcnx8IumAmuS/oeOBq+WkseaVl+OBl+OBvuOBl+OBnyIKICAgICk7CgogICAgZXJyb3Iuc3RhdHVzPXJlc3BvbnNlLnN0YXR1czsKCiAgICB0aHJvdyBlcnJvcjsKCiAgfQoKICByZXR1cm4gZGF0YTsKCn0KCmZ1bmN0aW9uIGZvcm1hdERhdGUodmFsdWUpewoKICBpZighdmFsdWUpcmV0dXJuICIiOwoKICBsZXQgZGF0ZVRleHQ9U3RyaW5nKHZhbHVlKTsKCiAgaWYoCiAgICAvXlxkezR9LVxkezJ9LVxkezJ9IFxkezJ9OlxkezJ9OlxkezJ9JC8KICAgICAgLnRlc3QoZGF0ZVRleHQpCiAgKXsKCiAgICBkYXRlVGV4dD1kYXRlVGV4dC5yZXBsYWNlKCIgIiwiVCIpKyJaIjsKCiAgfQoKICBjb25zdCBkYXRlPW5ldyBEYXRlKGRhdGVUZXh0KTsKCiAgaWYoTnVtYmVyLmlzTmFOKGRhdGUuZ2V0VGltZSgpKSl7CiAgICByZXR1cm4gIiI7CiAgfQoKICByZXR1cm4gbmV3IEludGwuRGF0ZVRpbWVGb3JtYXQoImphLUpQIix7CgogICAgdGltZVpvbmU6IkFzaWEvVG9reW8iLAogICAgeWVhcjoibnVtZXJpYyIsCiAgICBtb250aDoibG9uZyIsCiAgICBkYXk6Im51bWVyaWMiLAogICAgaG91cjoiMi1kaWdpdCIsCiAgICBtaW51dGU6IjItZGlnaXQiLAogICAgaG91ckN5Y2xlOiJoMjMiCgogIH0pLmZvcm1hdChkYXRlKTsKCn0KCmZ1bmN0aW9uIHNob3dNZXNzYWdlKHRleHQsZXJyb3I9ZmFsc2UpewoKICAkKCJtZXNzYWdlIikudGV4dENvbnRlbnQ9dGV4dDsKCiAgJCgibWVzc2FnZSIpLmNsYXNzTmFtZT0KICAgIGVycm9yPyJtZXNzYWdlIGVycm9yIjoibWVzc2FnZSI7Cgp9CgpmdW5jdGlvbiBtYWtlQ2FyZChub3RpZmljYXRpb24pewoKICBjb25zdCB1bnJlYWQ9CiAgICBOdW1iZXIobm90aWZpY2F0aW9uLmlzX3JlYWQpPT09MDsKCiAgY29uc3QgY2FuY2VsbGVkPQogICAgbm90aWZpY2F0aW9uLnR5cGU9PT0iY2FuY2VsbGVkX2Jvb2tpbmciOwoKICBjb25zdCBjYXJkPWVsZW1lbnQoCiAgICAiYXJ0aWNsZSIsCiAgICB1bnJlYWQ/ImNhcmQgdW5yZWFkIjoiY2FyZCIKICApOwoKICBjb25zdCB0b3A9ZWxlbWVudCgiZGl2IiwidG9wLXJvdyIpOwoKICBjb25zdCBpY29uPWVsZW1lbnQoCiAgICAiZGl2IiwKICAgIGNhbmNlbGxlZAogICAgICA/Im5vdGlmaWNhdGlvbi1pY29uIGNhbmNlbGxlZCIKICAgICAgOiJub3RpZmljYXRpb24taWNvbiIsCiAgICBjYW5jZWxsZWQ/IsOXIjoi4pyTIgogICk7CgogIGNvbnN0IGNhdGVnb3J5PWVsZW1lbnQoCiAgICAic3BhbiIsImVuZ2xpc2giLAogICAgY2FuY2VsbGVkCiAgICAgID8iUkVTRVJWQVRJT04gQ0FOQ0VMTEVEIgogICAgICA6bm90aWZpY2F0aW9uLnR5cGU9PT0ibmV3X2Jvb2tpbmciCiAgICAgICAgPyJORVcgUkVTRVJWQVRJT04iCiAgICAgICAgOiJJTkZPUk1BVElPTiIKICApOwoKICB0b3AuYXBwZW5kKGljb24sY2F0ZWdvcnkpOwoKICBpZih1bnJlYWQpewoKICAgIHRvcC5hcHBlbmQoCiAgICAgIGVsZW1lbnQoInNwYW4iLCJiYWRnZSIsIuaWsOedgCIpCiAgICApOwoKICB9CgogIGNhcmQuYXBwZW5kKAoKICAgIHRvcCwKCiAgICBlbGVtZW50KAogICAgICAiaDIiLAogICAgICAibm90aWZpY2F0aW9uLXRpdGxlIiwKICAgICAgbm90aWZpY2F0aW9uLnRpdGxlCiAgICApLAoKICAgIGVsZW1lbnQoCiAgICAgICJwIiwKICAgICAgIm5vdGlmaWNhdGlvbi1tZXNzYWdlIiwKICAgICAgbm90aWZpY2F0aW9uLm1lc3NhZ2UKICAgICksCgogICAgZWxlbWVudCgiZGl2IiwiZGl2aWRlciIpCgogICk7CgogIGNvbnN0IGJvdHRvbT1lbGVtZW50KAogICAgImRpdiIsImJvdHRvbS1yb3ciCiAgKTsKCiAgYm90dG9tLmFwcGVuZCgKCiAgICBlbGVtZW50KAogICAgICAic3BhbiIsCiAgICAgICJkYXRlIiwKICAgICAgZm9ybWF0RGF0ZShub3RpZmljYXRpb24uY3JlYXRlZF9hdCkKICAgICkKCiAgKTsKCiAgaWYodW5yZWFkKXsKCiAgICBjb25zdCByZWFkQnV0dG9uPWVsZW1lbnQoCiAgICAgICJidXR0b24iLAogICAgICAidGV4dC1idXR0b24iLAogICAgICAi5pei6Kqt44Gr44GZ44KLIgogICAgKTsKCiAgICByZWFkQnV0dG9uLnR5cGU9ImJ1dHRvbiI7CgogICAgcmVhZEJ1dHRvbi5kaXNhYmxlZD1idXN5OwoKICAgIHJlYWRCdXR0b24ub25jbGljaz0oKT0+ewogICAgICBtYXJrUmVhZChub3RpZmljYXRpb24uaWQpOwogICAgfTsKCiAgICBib3R0b20uYXBwZW5kKHJlYWRCdXR0b24pOwoKICB9ZWxzZXsKCiAgICBib3R0b20uYXBwZW5kKAogICAgICBlbGVtZW50KCJzcGFuIiwiZGF0ZSIsIuaXouiqrSIpCiAgICApOwoKICB9CgogIGNhcmQuYXBwZW5kKGJvdHRvbSk7CgogIHJldHVybiBjYXJkOwoKfQoKZnVuY3Rpb24gcmVuZGVyKCl7CgogIGlmKCFsb2FkZWQpcmV0dXJuOwoKICAkKCJ1bnJlYWRDb3VudCIpLnRleHRDb250ZW50PQogICAgIuacquiqreOBruOBiuefpeOCieOBmyAiK3VucmVhZENvdW50KyIg5Lu2IjsKCiAgJCgicmVhZEFsbEJ1dHRvbiIpLmRpc2FibGVkPQogICAgYnVzeXx8dW5yZWFkQ291bnQ9PT0wOwoKICAkKCJhbGxUYWIiKS5jbGFzc0xpc3QudG9nZ2xlKAogICAgImFjdGl2ZSIsbW9kZT09PSJhbGwiCiAgKTsKCiAgJCgidW5yZWFkVGFiIikuY2xhc3NMaXN0LnRvZ2dsZSgKICAgICJhY3RpdmUiLG1vZGU9PT0idW5yZWFkIgogICk7CgogIGNvbnN0IGxpc3Q9JCgibm90aWZpY2F0aW9uTGlzdCIpOwoKICBsaXN0LnJlcGxhY2VDaGlsZHJlbigpOwoKICBjb25zdCBpdGVtcz1ub3RpZmljYXRpb25zLmZpbHRlcihuPT4KICAgIG1vZGU9PT0iYWxsInx8CiAgICBOdW1iZXIobi5pc19yZWFkKT09PTAKICApOwoKICBpZighaXRlbXMubGVuZ3RoKXsKCiAgICBsaXN0LmFwcGVuZCgKCiAgICAgIGVsZW1lbnQoCiAgICAgICAgImRpdiIsImVtcHR5IiwKICAgICAgICBtb2RlPT09InVucmVhZCIKICAgICAgICAgID91bnJlYWRDb3VudD4wCiAgICAgICAgICAgID8i5pyA5pawMTAw5Lu244Gr5pyq6Kqt6YCa55+l44Gv44GC44KK44G+44Gb44KT44CCIgogICAgICAgICAgICA6IuacquiqreOBruOBiuefpeOCieOBm+OBr+OBguOCiuOBvuOBm+OCk+OAgiIKICAgICAgICAgIDoi54++5Zyo44CB44GK55+l44KJ44Gb44Gv44GC44KK44G+44Gb44KT44CCIgogICAgICApCgogICAgKTsKCiAgICByZXR1cm47CgogIH0KCiAgZm9yKGNvbnN0IG5vdGlmaWNhdGlvbiBvZiBpdGVtcyl7CgogICAgbGlzdC5hcHBlbmQoCiAgICAgIG1ha2VDYXJkKG5vdGlmaWNhdGlvbikKICAgICk7CgogIH0KCn0KCmFzeW5jIGZ1bmN0aW9uIGxvYWROb3RpZmljYXRpb25zKCl7CgogIGxvYWRlZD1mYWxzZTsKCiAgJCgicmVhZEFsbEJ1dHRvbiIpLmRpc2FibGVkPXRydWU7CgogIHRyeXsKCiAgICBjb25zdCByZXN1bHQ9YXdhaXQgYXBpKCIiKTsKCiAgICBub3RpZmljYXRpb25zPXJlc3VsdC5ub3RpZmljYXRpb25zfHxbXTsKCiAgICB1bnJlYWRDb3VudD1OdW1iZXIoCiAgICAgIHJlc3VsdC51bnJlYWRfY291bnR8fDAKICAgICk7CgogICAgbG9hZGVkPXRydWU7CgogICAgcmVuZGVyKCk7CgogIH1jYXRjaChlcnJvcil7CgogICAgJCgidW5yZWFkQ291bnQiKS50ZXh0Q29udGVudD0KICAgICAgIuacquiqreOBruOBiuefpeOCieOBmyDigJUg5Lu2IjsKCiAgICBjb25zdCBsaXN0PSQoIm5vdGlmaWNhdGlvbkxpc3QiKTsKCiAgICBsaXN0LnJlcGxhY2VDaGlsZHJlbigpOwoKICAgIGNvbnN0IGVtcHR5PWVsZW1lbnQoCiAgICAgICJkaXYiLCJlbXB0eSIsZXJyb3IubWVzc2FnZQogICAgKTsKCiAgICBpZihlcnJvci5zdGF0dXM9PT00MDEpewoKICAgICAgY29uc3QgbGluaz1lbGVtZW50KAogICAgICAgICJhIiwicHJpbWFyeSIsIuODreOCsOOCpOODs+OBmeOCiyIKICAgICAgKTsKCiAgICAgIGxpbmsuaHJlZj0iLi9hcHAuaHRtbCI7CgogICAgICBlbXB0eS5hcHBlbmQobGluayk7CgogICAgfQoKICAgIGxpc3QuYXBwZW5kKGVtcHR5KTsKCiAgfQoKfQoKZnVuY3Rpb24gc2V0QnVzeSh2YWx1ZSl7CgogIGJ1c3k9dmFsdWU7CgogICQoInJlZnJlc2hCdXR0b24iKS5kaXNhYmxlZD12YWx1ZTsKCiAgcmVuZGVyKCk7Cgp9Cgphc3luYyBmdW5jdGlvbiBtYXJrUmVhZChpZCl7CgogIGlmKGJ1c3kpcmV0dXJuOwoKICBzZXRCdXN5KHRydWUpOwoKICBzaG93TWVzc2FnZSgiIik7CgogIHRyeXsKCiAgICBhd2FpdCBhcGkoIi9yZWFkIix7CgogICAgICBtZXRob2Q6IlBPU1QiLAoKICAgICAgaGVhZGVyczp7CiAgICAgICAgIkNvbnRlbnQtVHlwZSI6ImFwcGxpY2F0aW9uL2pzb24iCiAgICAgIH0sCgogICAgICBib2R5OkpTT04uc3RyaW5naWZ5KHsKICAgICAgICBub3RpZmljYXRpb25faWQ6aWQKICAgICAgfSkKCiAgICB9KTsKCiAgICBhd2FpdCBsb2FkTm90aWZpY2F0aW9ucygpOwoKICB9Y2F0Y2goZXJyb3IpewoKICAgIHNob3dNZXNzYWdlKGVycm9yLm1lc3NhZ2UsdHJ1ZSk7CgogIH1maW5hbGx5ewoKICAgIHNldEJ1c3koZmFsc2UpOwoKICB9Cgp9Cgphc3luYyBmdW5jdGlvbiBtYXJrQWxsUmVhZCgpewoKICBpZihidXN5fHx1bnJlYWRDb3VudD09PTApcmV0dXJuOwoKICBjb25zdCBjb25maXJtZWQ9d2luZG93LmNvbmZpcm0oCiAgICAi44GZ44G544Gm44Gu44GK55+l44KJ44Gb44KS5pei6Kqt44Gr44GX44G+44GZ44GL77yfIgogICk7CgogIGlmKCFjb25maXJtZWQpcmV0dXJuOwoKICBzZXRCdXN5KHRydWUpOwoKICBzaG93TWVzc2FnZSgiIik7CgogIHRyeXsKCiAgICBhd2FpdCBhcGkoIi9yZWFkLWFsbCIsewoKICAgICAgbWV0aG9kOiJQT1NUIiwKCiAgICAgIGhlYWRlcnM6ewogICAgICAgICJDb250ZW50LVR5cGUiOiJhcHBsaWNhdGlvbi9qc29uIgogICAgICB9LAoKICAgICAgYm9keTpKU09OLnN0cmluZ2lmeSh7fSkKCiAgICB9KTsKCiAgICBzaG93TWVzc2FnZSgKICAgICAgIuOBmeOBueOBpuOBruOBiuefpeOCieOBm+OCkuaXouiqreOBq+OBl+OBvuOBl+OBn+OAgiIKICAgICk7CgogICAgYXdhaXQgbG9hZE5vdGlmaWNhdGlvbnMoKTsKCiAgfWNhdGNoKGVycm9yKXsKCiAgICBzaG93TWVzc2FnZShlcnJvci5tZXNzYWdlLHRydWUpOwoKICB9ZmluYWxseXsKCiAgICBzZXRCdXN5KGZhbHNlKTsKCiAgfQoKfQoKJCgiYWxsVGFiIikub25jbGljaz0oKT0+ewoKICBpZihidXN5KXJldHVybjsKCiAgbW9kZT0iYWxsIjsKCiAgcmVuZGVyKCk7Cgp9OwoKJCgidW5yZWFkVGFiIikub25jbGljaz0oKT0+ewoKICBpZihidXN5KXJldHVybjsKCiAgbW9kZT0idW5yZWFkIjsKCiAgcmVuZGVyKCk7Cgp9OwoKJCgicmVhZEFsbEJ1dHRvbiIpLm9uY2xpY2s9bWFya0FsbFJlYWQ7CgokKCJyZWZyZXNoQnV0dG9uIikub25jbGljaz1hc3luYygpPT57CgogIGlmKGJ1c3kpcmV0dXJuOwoKICBzZXRCdXN5KHRydWUpOwoKICBzaG93TWVzc2FnZSgiIik7CgogIHRyeXsKCiAgICBhd2FpdCBsb2FkTm90aWZpY2F0aW9ucygpOwoKICB9ZmluYWxseXsKCiAgICBzZXRCdXN5KGZhbHNlKTsKCiAgfQoKfTsKCmxvYWROb3RpZmljYXRpb25zKCk7Cgo8L3NjcmlwdD4KCjwvYm9keT4KPC9odG1sPgo="],"/schedule.html":["text/html; charset=utf-8","PCFET0NUWVBFIGh0bWw+CjxodG1sIGxhbmc9ImphIj4KPGhlYWQ+CjxtZXRhIGNoYXJzZXQ9IlVURi04Ij4KPG1ldGEgbmFtZT0idmlld3BvcnQiIGNvbnRlbnQ9IndpZHRoPWRldmljZS13aWR0aCwgaW5pdGlhbC1zY2FsZT0xIj4KPG1ldGEgbmFtZT0iY29sb3Itc2NoZW1lIiBjb250ZW50PSJsaWdodCI+Cjx0aXRsZT7jgrnjgrHjgrjjg6Xjg7zjg6vnrqHnkIYgfCBsaW5lbjwvdGl0bGU+Cgo8bGluayBocmVmPSJodHRwczovL2ZvbnRzLmdvb2dsZWFwaXMuY29tL2NzczI/ZmFtaWx5PVNoaXBwb3JpK01pbmNobzp3Z2h0QDQwMDs1MDA7NjAwJmZhbWlseT1Ob3RvK1NhbnMrSlA6d2dodEAzMDA7NDAwOzUwMCZkaXNwbGF5PXN3YXAiIHJlbD0ic3R5bGVzaGVldCI+Cgo8c3R5bGU+Cip7Ym94LXNpemluZzpib3JkZXItYm94fQoKYm9keXsKICBtYXJnaW46MDsKICBiYWNrZ3JvdW5kOiNlZWVjZTU7CiAgY29sb3I6IzVlNWU1MjsKICBmb250OjE0cHgvMS45ICdOb3RvIFNhbnMgSlAnLHNhbnMtc2VyaWY7Cn0KCmhlYWRlcnsKICBiYWNrZ3JvdW5kOiNmYWY5ZjU7CiAgdGV4dC1hbGlnbjpjZW50ZXI7CiAgcGFkZGluZzoyNHB4OwogIGJvcmRlci1ib3R0b206MXB4IHNvbGlkICNkZWRkZDU7Cn0KCi5sb2dvewogIGZvbnQ6MzZweCBHZW9yZ2lhLHNlcmlmOwogIGxldHRlci1zcGFjaW5nOjVweDsKfQoKLmxvZ28tc3ViewogIGZvbnQtc2l6ZToxMHB4OwogIGxldHRlci1zcGFjaW5nOjRweDsKfQoKbWFpbnsKICBtYXgtd2lkdGg6NjAwcHg7CiAgbWFyZ2luOmF1dG87CiAgcGFkZGluZzoyOHB4IDIwcHg7Cn0KCi5oZXJvewogIHBhZGRpbmc6MjBweCAwIDI4cHg7Cn0KCi5oZXJvIGgxewogIGZvbnQ6bm9ybWFsIDM4cHggR2VvcmdpYSxzZXJpZjsKICBtYXJnaW46MTJweCAwOwp9CgouY2FwdGlvbnsKICBmb250LXNpemU6MTFweDsKICBsZXR0ZXItc3BhY2luZzozcHg7CiAgY29sb3I6IzkyOTI4NzsKfQoKLmNhcmR7CiAgYmFja2dyb3VuZDojZmFmOWY1OwogIHBhZGRpbmc6MjRweDsKICBib3JkZXItcmFkaXVzOjI0cHg7CiAgbWFyZ2luLWJvdHRvbToyMnB4Owp9CgpoMnsKICBmb250OjUwMCAyM3B4ICdTaGlwcG9yaSBNaW5jaG8nLHNlcmlmOwogIG1hcmdpbjoxMHB4IDAgMjBweDsKfQoKLm1vbnRoLWhlYWRlcnsKICBkaXNwbGF5OmZsZXg7CiAganVzdGlmeS1jb250ZW50OnNwYWNlLWJldHdlZW47CiAgYWxpZ24taXRlbXM6Y2VudGVyOwogIG1hcmdpbi1ib3R0b206MjRweDsKfQoKLm1vbnRoLXRpdGxlewogIGZvbnQ6MjNweCBHZW9yZ2lhLHNlcmlmOwp9CgouYXJyb3d7CiAgYmFja2dyb3VuZDojZWVlZWU1OwogIGNvbG9yOiM2MjY5NTc7CiAgYm9yZGVyOjA7CiAgd2lkdGg6MzZweDsKICBoZWlnaHQ6MzZweDsKICBib3JkZXItcmFkaXVzOjUwJTsKICBmb250LXNpemU6MjBweDsKICBjdXJzb3I6cG9pbnRlcjsKfQoKLmNhbGVuZGFyewogIGRpc3BsYXk6Z3JpZDsKICBncmlkLXRlbXBsYXRlLWNvbHVtbnM6cmVwZWF0KDcsbWlubWF4KDAsMWZyKSk7CiAgZ2FwOjVweDsKICB0ZXh0LWFsaWduOmNlbnRlcjsKfQoKLndlZWt7CiAgZm9udC1zaXplOjExcHg7CiAgY29sb3I6IzkyOTI4NzsKICBwYWRkaW5nLWJvdHRvbToxMHB4Owp9CgouZGF5ewogIGFzcGVjdC1yYXRpbzoxOwogIG1pbi13aWR0aDowOwogIGJvcmRlcjowOwogIGJvcmRlci1yYWRpdXM6NTAlOwogIGJhY2tncm91bmQ6dHJhbnNwYXJlbnQ7CiAgY29sb3I6IzVlNWU1MjsKICBwb3NpdGlvbjpyZWxhdGl2ZTsKICBmb250OmluaGVyaXQ7CiAgY3Vyc29yOnBvaW50ZXI7Cn0KCi5kYXkuc2VsZWN0ZWR7CiAgYmFja2dyb3VuZDojOTY5ZTg5OwogIGNvbG9yOiNmZmY7Cn0KCi5kYXkudG9kYXl7CiAgYm94LXNoYWRvdzppbnNldCAwIDAgMCAxcHggIzk2OWU4OTsKfQoKLmRheS5oYXMtZXZlbnQ6YWZ0ZXJ7CiAgY29udGVudDoiIjsKICBwb3NpdGlvbjphYnNvbHV0ZTsKICB3aWR0aDo1cHg7CiAgaGVpZ2h0OjVweDsKICBib3JkZXItcmFkaXVzOjUwJTsKICBiYWNrZ3JvdW5kOiM5NjllODk7CiAgYm90dG9tOjVweDsKICBsZWZ0OmNhbGMoNTAlIC0gMi41cHgpOwp9CgouZGF5LnNlbGVjdGVkOmFmdGVyewogIGJhY2tncm91bmQ6d2hpdGU7Cn0KCi5ldmVudHsKICBwYWRkaW5nOjE3cHggMDsKICBib3JkZXItYm90dG9tOjFweCBzb2xpZCAjZGVkZGQ1Owp9CgouZXZlbnQ6bGFzdC1jaGlsZHsKICBib3JkZXItYm90dG9tOjA7Cn0KCi5ldmVudC10aXRsZXsKICBmb250LXNpemU6MTZweDsKICBmb250LXdlaWdodDo1MDA7Cn0KCi5ldmVudC1pbmZvewogIGZvbnQtc2l6ZToxMnB4OwogIGNvbG9yOiM4NTg1Nzg7Cn0KCmxhYmVsewogIGRpc3BsYXk6YmxvY2s7CiAgbWFyZ2luOjE4cHggMCA3cHg7CiAgZm9udC1zaXplOjEzcHg7Cn0KCmlucHV0LHNlbGVjdHsKICB3aWR0aDoxMDAlOwogIG1pbi13aWR0aDowOwogIHBhZGRpbmc6MTNweDsKICBib3JkZXI6MXB4IHNvbGlkICNkOWQ5Y2Y7CiAgYm9yZGVyLXJhZGl1czoxMHB4OwogIGJhY2tncm91bmQ6I2ZmZjsKICBjb2xvcjojNWU1ZTUyOwogIGZvbnQ6aW5oZXJpdDsKICBmb250LXNpemU6MTZweDsKfQoKLnByaW1hcnl7CiAgd2lkdGg6MTAwJTsKICBib3JkZXI6MDsKICBib3JkZXItcmFkaXVzOjEycHg7CiAgcGFkZGluZzoxNnB4OwogIGJhY2tncm91bmQ6Izk2OWU4OTsKICBjb2xvcjp3aGl0ZTsKICBmb250OmluaGVyaXQ7CiAgY3Vyc29yOnBvaW50ZXI7CiAgbWFyZ2luLXRvcDoyMHB4Owp9CgoucHJpbWFyeTpkaXNhYmxlZHsKICBvcGFjaXR5Oi41Owp9Cgoubm90ZXsKICBmb250LXNpemU6MTJweDsKICBjb2xvcjojODk4OTdkOwp9CgojbWVzc2FnZXsKICBtYXJnaW4tdG9wOjE1cHg7Cn0KCmF7CiAgY29sb3I6IzdkODU2ZTsKfQoKZm9vdGVyewogIHRleHQtYWxpZ246Y2VudGVyOwogIHBhZGRpbmc6MjVweCAxMHB4IDUwcHg7CiAgZm9udC1zaXplOjEycHg7CiAgbGV0dGVyLXNwYWNpbmc6MnB4Owp9CgpbaGlkZGVuXXsKICBkaXNwbGF5Om5vbmUhaW1wb3J0YW50Owp9Cjwvc3R5bGU+CjwvaGVhZD4KCjxib2R5PgoKPGhlYWRlcj4KICA8ZGl2IGNsYXNzPSJsb2dvIj5saW5lbjwvZGl2PgogIDxkaXYgY2xhc3M9ImxvZ28tc3ViIj5ZT0dBICYgRElFVDwvZGl2Pgo8L2hlYWRlcj4KCjxtYWluPgoKICA8c2VjdGlvbiBjbGFzcz0iaGVybyI+CiAgICA8ZGl2IGNsYXNzPSJjYXB0aW9uIj5JTlNUUlVDVE9SJ1MgUk9PTTwvZGl2PgogICAgPGgxPk15IFNjaGVkdWxlLjwvaDE+CiAgICA8cD7jg6zjg4Pjgrnjg7Pjga7jgYLjgovmr47ml6XjgpLjgIHlv4PlnLDjgojjgY/jgII8L3A+CiAgPC9zZWN0aW9uPgoKICA8ZGl2IGNsYXNzPSJjYXJkIiBpZD0iYWNjZXNzTWVzc2FnZSI+CiAgICDorJvluKvmg4XloLHjgpLnorroqo3jgZfjgabjgYTjgb7jgZnigKYKICA8L2Rpdj4KCiAgPGRpdiBpZD0icGFuZWwiIGhpZGRlbj4KCiAgICA8c2VjdGlvbiBjbGFzcz0iY2FyZCI+CgogICAgICA8ZGl2IGNsYXNzPSJtb250aC1oZWFkZXIiPgogICAgICAgIDxidXR0b24gY2xhc3M9ImFycm93IiBpZD0icHJldiIKICAgICAgICAgIHR5cGU9ImJ1dHRvbiIgYXJpYS1sYWJlbD0i5YmN44Gu5pyIIj7igLk8L2J1dHRvbj4KCiAgICAgICAgPGRpdiBjbGFzcz0ibW9udGgtdGl0bGUiIGlkPSJtb250aFRpdGxlIj48L2Rpdj4KCiAgICAgICAgPGJ1dHRvbiBjbGFzcz0iYXJyb3ciIGlkPSJuZXh0IgogICAgICAgICAgdHlwZT0iYnV0dG9uIiBhcmlhLWxhYmVsPSLmrKHjga7mnIgiPuKAujwvYnV0dG9uPgogICAgICA8L2Rpdj4KCiAgICAgIDxkaXYgY2xhc3M9ImNhbGVuZGFyIiBpZD0iY2FsZW5kYXIiPjwvZGl2PgoKICAgIDwvc2VjdGlvbj4KCiAgICA8c2VjdGlvbiBjbGFzcz0iY2FyZCI+CgogICAgICA8ZGl2IGNsYXNzPSJjYXB0aW9uIj5EQUlMWSBTQ0hFRFVMRTwvZGl2PgoKICAgICAgPGgyIGlkPSJzZWxlY3RlZFRpdGxlIj48L2gyPgoKICAgICAgPGRpdiBpZD0iZGFpbHlFdmVudHMiPjwvZGl2PgoKICAgICAgPGJ1dHRvbiBjbGFzcz0icHJpbWFyeSIgaWQ9ImFkZEJ1dHRvbiIKICAgICAgICB0eXBlPSJidXR0b24iPgogICAgICAgIO+8iyDplovlgqzjgrnjgrHjgrjjg6Xjg7zjg6vjgpLov73liqAKICAgICAgPC9idXR0b24+CgogICAgPC9zZWN0aW9uPgoKICAgIDxzZWN0aW9uIGNsYXNzPSJjYXJkIiBpZD0iZm9ybUNhcmQiIGhpZGRlbj4KCiAgICAgIDxkaXYgY2xhc3M9ImNhcHRpb24iPk5FVyBTQ0hFRFVMRTwvZGl2PgoKICAgICAgPGgyPumWi+WCrOaXpeaZguOCkueZu+mMsjwvaDI+CgogICAgICA8Zm9ybSBpZD0ic2NoZWR1bGVGb3JtIj4KCiAgICAgICAgPGxhYmVsIGZvcj0ibGVzc29uIj7jg6zjg4Pjgrnjg7M8L2xhYmVsPgogICAgICAgIDxzZWxlY3QgaWQ9Imxlc3NvbiIgcmVxdWlyZWQ+PC9zZWxlY3Q+CgogICAgICAgIDxsYWJlbCBmb3I9ImRhdGUiPumWi+WCrOaXpTwvbGFiZWw+CiAgICAgICAgPGlucHV0IHR5cGU9ImRhdGUiIGlkPSJkYXRlIiByZXF1aXJlZD4KCiAgICAgICAgPGxhYmVsIGZvcj0idGltZSI+6ZaL5aeL5pmC6ZaT77yI5pel5pys5pmC6ZaT77yJPC9sYWJlbD4KICAgICAgICA8aW5wdXQgdHlwZT0idGltZSIgaWQ9InRpbWUiCiAgICAgICAgICB2YWx1ZT0iMTA6MDAiIHJlcXVpcmVkPgoKICAgICAgICA8bGFiZWwgZm9yPSJlbmRUaW1lIj7ntYLkuobmmYLplpPvvIjml6XmnKzmmYLplpPvvIk8L2xhYmVsPgogICAgICAgIDxpbnB1dCBpZD0iZW5kVGltZSIgcmVhZG9ubHk+CgogICAgICAgIDxsYWJlbCBmb3I9ImNhcGFjaXR5Ij7lj4LliqDlrprlk6E8L2xhYmVsPgogICAgICAgIDxpbnB1dCB0eXBlPSJudW1iZXIiIGlkPSJjYXBhY2l0eSIKICAgICAgICAgIG1pbj0iMSIgbWF4PSIxMDAiIHZhbHVlPSI1IiByZXF1aXJlZD4KCiAgICAgICAgPGxhYmVsIGZvcj0ibWVldGluZyI+44Kq44Oz44Op44Kk44Oz5Y+C5YqgVVJMPC9sYWJlbD4KICAgICAgICA8aW5wdXQgdHlwZT0idXJsIiBpZD0ibWVldGluZyIKICAgICAgICAgIG1heGxlbmd0aD0iMjAwMCIKICAgICAgICAgIHBsYWNlaG9sZGVyPSJodHRwczovL3pvb20udXMvLi4uIj4KCiAgICAgICAgPHAgY2xhc3M9Im5vdGUiPgogICAgICAgICAgWm9vbeOChEdvb2dsZSBNZWV044Gq44Gp44GuVVJM44KS55m76Yyy44Gn44GN44G+44GZ44CCCiAgICAgICAgICBVUkzjga/lvozjgYvjgonoqK3lrprjgZnjgovjgZPjgajjgoLmg7PlrprjgZfjgabjgYTjgb7jgZnjgIIKICAgICAgICA8L3A+CgogICAgICAgIDxidXR0b24gY2xhc3M9InByaW1hcnkiIGlkPSJzYXZlQnV0dG9uIgogICAgICAgICAgdHlwZT0ic3VibWl0Ij4KICAgICAgICAgIOOCueOCseOCuOODpeODvOODq+OCkueZu+mMsuOBmeOCiwogICAgICAgIDwvYnV0dG9uPgoKICAgICAgICA8ZGl2IGlkPSJtZXNzYWdlIiByb2xlPSJzdGF0dXMiPjwvZGl2PgoKICAgICAgPC9mb3JtPgoKICAgIDwvc2VjdGlvbj4KCiAgICA8cCBzdHlsZT0idGV4dC1hbGlnbjpjZW50ZXIiPgogICAgICA8YSBocmVmPSIuL2xlc3Nvbi1jcmVhdGUuaHRtbCI+CiAgICAgICAg44Os44OD44K544Oz44KS5L2c5oiQ44O756K66KqN44GZ44KLCiAgICAgIDwvYT4KICAgIDwvcD4KCiAgPC9kaXY+CgogIDxwIHN0eWxlPSJ0ZXh0LWFsaWduOmNlbnRlciI+CiAgICA8YSBocmVmPSIuL2luc3RydWN0b3ItZGFzaGJvYXJkLmh0bWwiPgogICAgICDorJvluKvjg57jgqTjg5rjg7zjgrjjgavmiLvjgosKICAgIDwvYT4KICA8L3A+Cgo8L21haW4+Cgo8Zm9vdGVyPgogIE1ha2UgdGltZSBmb3IgeW91cnNlbGYuCjwvZm9vdGVyPgoKPHNjcmlwdD4KInVzZSBzdHJpY3QiOwoKY29uc3QgJCA9IGlkID0+IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKGlkKTsKCmNvbnN0IHBhZCA9IG4gPT4gU3RyaW5nKG4pLnBhZFN0YXJ0KDIsIjAiKTsKCmNvbnN0IGRhdGVLZXkgPSAoeSxtLGQpID0+CiAgeSArICItIiArIHBhZChtKSArICItIiArIHBhZChkKTsKCmZ1bmN0aW9uIGphcGFuRGF0ZSh2YWx1ZSl7CgogIGNvbnN0IHBhcnRzID0gbmV3IEludGwuRGF0ZVRpbWVGb3JtYXQoImVuLUNBIix7CiAgICB0aW1lWm9uZToiQXNpYS9Ub2t5byIsCiAgICB5ZWFyOiJudW1lcmljIiwKICAgIG1vbnRoOiIyLWRpZ2l0IiwKICAgIGRheToiMi1kaWdpdCIKICB9KS5mb3JtYXRUb1BhcnRzKG5ldyBEYXRlKHZhbHVlKSk7CgogIGNvbnN0IGdldCA9IHR5cGUgPT4KICAgIHBhcnRzLmZpbmQocD0+cC50eXBlPT09dHlwZSkudmFsdWU7CgogIHJldHVybiBnZXQoInllYXIiKSsiLSIrZ2V0KCJtb250aCIpKyItIitnZXQoImRheSIpOwp9CgpmdW5jdGlvbiBqYXBhblRpbWUodmFsdWUpewoKICByZXR1cm4gbmV3IEludGwuRGF0ZVRpbWVGb3JtYXQoImphLUpQIix7CiAgICB0aW1lWm9uZToiQXNpYS9Ub2t5byIsCiAgICBob3VyOiIyLWRpZ2l0IiwKICAgIG1pbnV0ZToiMi1kaWdpdCIsCiAgICBob3VyQ3ljbGU6ImgyMyIKICB9KS5mb3JtYXQobmV3IERhdGUodmFsdWUpKTsKCn0KCmNvbnN0IHRvZGF5ID0gamFwYW5EYXRlKG5ldyBEYXRlKCkpOwoKbGV0IHNlbGVjdGVkRGF0ZSA9IHRvZGF5OwoKbGV0IHllYXIgPSBOdW1iZXIodG9kYXkuc2xpY2UoMCw0KSk7CmxldCBtb250aCA9IE51bWJlcih0b2RheS5zbGljZSg1LDcpKS0xOwoKbGV0IGxlc3NvbnMgPSBbXTsKbGV0IHNjaGVkdWxlcyA9IFtdOwoKY29uc3QgbW9udGhOYW1lcyA9IFsKICAiSmFudWFyeSIsIkZlYnJ1YXJ5IiwiTWFyY2giLAogICJBcHJpbCIsIk1heSIsIkp1bmUiLAogICJKdWx5IiwiQXVndXN0IiwiU2VwdGVtYmVyIiwKICAiT2N0b2JlciIsIk5vdmVtYmVyIiwiRGVjZW1iZXIiCl07Cgphc3luYyBmdW5jdGlvbiBhcGkocGF0aCxkYXRhKXsKCiAgY29uc3Qgb3B0aW9ucyA9IHsKICAgIG1ldGhvZDpkYXRhPT09dW5kZWZpbmVkPyJHRVQiOiJQT1NUIiwKICAgIGNyZWRlbnRpYWxzOiJzYW1lLW9yaWdpbiIsCiAgICBjYWNoZToibm8tc3RvcmUiLAogICAgaGVhZGVyczp7CiAgICAgICJDb250ZW50LVR5cGUiOiJhcHBsaWNhdGlvbi9qc29uIgogICAgfQogIH07CgogIGlmKGRhdGEhPT11bmRlZmluZWQpewogICAgb3B0aW9ucy5ib2R5PUpTT04uc3RyaW5naWZ5KGRhdGEpOwogIH0KCiAgY29uc3QgcmVzcG9uc2U9YXdhaXQgZmV0Y2goIi9hcGkvIitwYXRoLG9wdGlvbnMpOwogIGNvbnN0IHJlc3VsdD1hd2FpdCByZXNwb25zZS5qc29uKCk7CgogIGlmKCFyZXNwb25zZS5vayl7CiAgICB0aHJvdyBuZXcgRXJyb3IocmVzdWx0LmVycm9yfHwi5Yem55CG44Gr5aSx5pWX44GX44G+44GX44GfIik7CiAgfQoKICByZXR1cm4gcmVzdWx0Owp9CgpmdW5jdGlvbiByZW5kZXJDYWxlbmRhcigpewoKICAkKCJtb250aFRpdGxlIikudGV4dENvbnRlbnQ9CiAgICBtb250aE5hbWVzW21vbnRoXSsiICIreWVhcjsKCiAgY29uc3QgY2FsZW5kYXI9JCgiY2FsZW5kYXIiKTsKCiAgY2FsZW5kYXIucmVwbGFjZUNoaWxkcmVuKCk7CgogIGZvcihjb25zdCB3ZWVrIG9mIFsi5pelIiwi5pyIIiwi54GrIiwi5rC0Iiwi5pyoIiwi6YeRIiwi5ZyfIl0pewoKICAgIGNvbnN0IGVsPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImRpdiIpOwogICAgZWwuY2xhc3NOYW1lPSJ3ZWVrIjsKICAgIGVsLnRleHRDb250ZW50PXdlZWs7CiAgICBjYWxlbmRhci5hcHBlbmQoZWwpOwoKICB9CgogIGNvbnN0IGZpcnN0PW5ldyBEYXRlKHllYXIsbW9udGgsMSkuZ2V0RGF5KCk7CgogIGNvbnN0IGxhc3Q9bmV3IERhdGUoeWVhcixtb250aCsxLDApLmdldERhdGUoKTsKCiAgZm9yKGxldCBpPTA7aTxmaXJzdDtpKyspewogICAgY2FsZW5kYXIuYXBwZW5kKGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoImRpdiIpKTsKICB9CgogIGZvcihsZXQgZGF5PTE7ZGF5PD1sYXN0O2RheSsrKXsKCiAgICBjb25zdCBrZXk9ZGF0ZUtleSh5ZWFyLG1vbnRoKzEsZGF5KTsKCiAgICBjb25zdCBidXR0b249ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgiYnV0dG9uIik7CgogICAgYnV0dG9uLnR5cGU9ImJ1dHRvbiI7CiAgICBidXR0b24uY2xhc3NOYW1lPSJkYXkiOwogICAgYnV0dG9uLnRleHRDb250ZW50PWRheTsKCiAgICBpZihrZXk9PT1zZWxlY3RlZERhdGUpewogICAgICBidXR0b24uY2xhc3NMaXN0LmFkZCgic2VsZWN0ZWQiKTsKICAgIH0KCiAgICBpZihrZXk9PT10b2RheSl7CiAgICAgIGJ1dHRvbi5jbGFzc0xpc3QuYWRkKCJ0b2RheSIpOwogICAgfQoKICAgIGlmKHNjaGVkdWxlcy5zb21lKHM9PgogICAgICBzLnN0YXR1cyE9PSJjYW5jZWxsZWQiICYmCiAgICAgIGphcGFuRGF0ZShzLnN0YXJ0X2F0KT09PWtleQogICAgKSl7CiAgICAgIGJ1dHRvbi5jbGFzc0xpc3QuYWRkKCJoYXMtZXZlbnQiKTsKICAgIH0KCiAgICBidXR0b24ub25jbGljaz0oKT0+ewoKICAgICAgc2VsZWN0ZWREYXRlPWtleTsKCiAgICAgICQoImRhdGUiKS52YWx1ZT1rZXk7CgogICAgICByZW5kZXJDYWxlbmRhcigpOwogICAgICByZW5kZXJFdmVudHMoKTsKICAgICAgdXBkYXRlRW5kVGltZSgpOwoKICAgIH07CgogICAgY2FsZW5kYXIuYXBwZW5kKGJ1dHRvbik7CgogIH0KCn0KCmZ1bmN0aW9uIHJlbmRlckV2ZW50cygpewoKICAkKCJzZWxlY3RlZFRpdGxlIikudGV4dENvbnRlbnQ9CiAgICBzZWxlY3RlZERhdGUucmVwbGFjZSgvLS9nLCIgLyAiKTsKCiAgY29uc3QgbGlzdD0kKCJkYWlseUV2ZW50cyIpOwoKICBsaXN0LnJlcGxhY2VDaGlsZHJlbigpOwoKICBjb25zdCBldmVudHM9c2NoZWR1bGVzLmZpbHRlcihzPT4KICAgIGphcGFuRGF0ZShzLnN0YXJ0X2F0KT09PXNlbGVjdGVkRGF0ZQogICk7CgogIGlmKCFldmVudHMubGVuZ3RoKXsKCiAgICBsaXN0LnRleHRDb250ZW50PQogICAgICAi44GT44Gu5pel44Gu44K544Kx44K444Ol44O844Or44Gv44GC44KK44G+44Gb44KT44CCIjsKCiAgICByZXR1cm47CgogIH0KCiAgZm9yKGNvbnN0IGV2ZW50IG9mIGV2ZW50cyl7CgogICAgY29uc3QgaXRlbT1kb2N1bWVudC5jcmVhdGVFbGVtZW50KCJkaXYiKTsKICAgIGl0ZW0uY2xhc3NOYW1lPSJldmVudCI7CgogICAgY29uc3QgdGl0bGU9ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgiZGl2Iik7CiAgICB0aXRsZS5jbGFzc05hbWU9ImV2ZW50LXRpdGxlIjsKICAgIHRpdGxlLnRleHRDb250ZW50PWV2ZW50LnRpdGxlOwoKICAgIGNvbnN0IGluZm89ZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgiZGl2Iik7CiAgICBpbmZvLmNsYXNzTmFtZT0iZXZlbnQtaW5mbyI7CgogICAgY29uc3QgZW5kPW5ldyBEYXRlKAogICAgICBEYXRlLnBhcnNlKGV2ZW50LnN0YXJ0X2F0KSsKICAgICAgTnVtYmVyKGV2ZW50LmR1cmF0aW9uKSo2MDAwMAogICAgKTsKCiAgICBpbmZvLnRleHRDb250ZW50PQogICAgICBqYXBhblRpbWUoZXZlbnQuc3RhcnRfYXQpKyIg4oCTICIrCiAgICAgIGphcGFuVGltZShlbmQpKyIg772cIOWumuWToSIrCiAgICAgIGV2ZW50LmNhcGFjaXR5KyLlkI0iKwogICAgICAoZXZlbnQuc3RhdHVzPT09ImNhbmNlbGxlZCI/IiDvvZwg5Lit5q2iIjoiIik7CgogICAgaXRlbS5hcHBlbmQodGl0bGUsaW5mbyk7CgogICAgbGlzdC5hcHBlbmQoaXRlbSk7CgogIH0KCn0KCmZ1bmN0aW9uIHVwZGF0ZUVuZFRpbWUoKXsKCiAgY29uc3QgbGVzc29uPWxlc3NvbnMuZmluZChsPT4KICAgIFN0cmluZyhsLmlkKT09PSQoImxlc3NvbiIpLnZhbHVlCiAgKTsKCiAgaWYoIWxlc3Nvbnx8ISQoImRhdGUiKS52YWx1ZXx8ISQoInRpbWUiKS52YWx1ZSl7CgogICAgJCgiZW5kVGltZSIpLnZhbHVlPSIiOwogICAgcmV0dXJuOwoKICB9CgogIGNvbnN0IHN0YXJ0PW5ldyBEYXRlKAogICAgJCgiZGF0ZSIpLnZhbHVlKyJUIisKICAgICQoInRpbWUiKS52YWx1ZSsiOjAwKzA5OjAwIgogICk7CgogIGNvbnN0IGVuZD1uZXcgRGF0ZSgKICAgIHN0YXJ0LmdldFRpbWUoKStOdW1iZXIobGVzc29uLmR1cmF0aW9uKSo2MDAwMAogICk7CgogICQoImVuZFRpbWUiKS52YWx1ZT1qYXBhblRpbWUoZW5kKSsKICAgIChqYXBhbkRhdGUoZW5kKSE9PSQoImRhdGUiKS52YWx1ZT8i77yI57+M5pel77yJIjoiIik7Cgp9CgpmdW5jdGlvbiB1cGRhdGVDYXBhY2l0eSgpewoKICBjb25zdCBsZXNzb249bGVzc29ucy5maW5kKGw9PgogICAgU3RyaW5nKGwuaWQpPT09JCgibGVzc29uIikudmFsdWUKICApOwoKICBpZihsZXNzb24/Lmxlc3Nvbl90eXBlPT09InBlcnNvbmFsIil7CgogICAgJCgiY2FwYWNpdHkiKS52YWx1ZT0xOwogICAgJCgiY2FwYWNpdHkiKS5tYXg9MTsKICAgICQoImNhcGFjaXR5IikucmVhZE9ubHk9dHJ1ZTsKCiAgfWVsc2V7CgogICAgJCgiY2FwYWNpdHkiKS5tYXg9MTAwOwogICAgJCgiY2FwYWNpdHkiKS5yZWFkT25seT1mYWxzZTsKCiAgfQoKICB1cGRhdGVFbmRUaW1lKCk7Cgp9Cgphc3luYyBmdW5jdGlvbiBsb2FkTGVzc29ucygpewoKICBjb25zdCByZXN1bHQ9YXdhaXQgYXBpKCJpbnN0cnVjdG9yL2xlc3NvbnMiKTsKCiAgbGVzc29ucz1yZXN1bHQubGVzc29uczsKCiAgJCgibGVzc29uIikucmVwbGFjZUNoaWxkcmVuKCk7CgogIGZvcihjb25zdCBsZXNzb24gb2YgbGVzc29ucyl7CgogICAgY29uc3Qgb3B0aW9uPWRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoIm9wdGlvbiIpOwoKICAgIG9wdGlvbi52YWx1ZT1sZXNzb24uaWQ7CgogICAgb3B0aW9uLnRleHRDb250ZW50PQogICAgICBsZXNzb24udGl0bGUrIu+8iCIrbGVzc29uLmR1cmF0aW9uKyLliIbvvIkiOwoKICAgICQoImxlc3NvbiIpLmFwcGVuZChvcHRpb24pOwoKICB9CgogICQoInNhdmVCdXR0b24iKS5kaXNhYmxlZD0hbGVzc29ucy5sZW5ndGg7CgogIHVwZGF0ZUNhcGFjaXR5KCk7Cgp9Cgphc3luYyBmdW5jdGlvbiBsb2FkU2NoZWR1bGVzKCl7CgogIGNvbnN0IHJlc3VsdD1hd2FpdCBhcGkoImluc3RydWN0b3Ivc2NoZWR1bGVzIik7CgogIHNjaGVkdWxlcz1yZXN1bHQuc2NoZWR1bGVzOwoKICByZW5kZXJDYWxlbmRhcigpOwogIHJlbmRlckV2ZW50cygpOwoKfQoKJCgicHJldiIpLm9uY2xpY2s9KCk9PnsKCiAgbW9udGgtLTsKCiAgaWYobW9udGg8MCl7CiAgICBtb250aD0xMTsKICAgIHllYXItLTsKICB9CgogIHJlbmRlckNhbGVuZGFyKCk7Cgp9OwoKJCgibmV4dCIpLm9uY2xpY2s9KCk9PnsKCiAgbW9udGgrKzsKCiAgaWYobW9udGg+MTEpewogICAgbW9udGg9MDsKICAgIHllYXIrKzsKICB9CgogIHJlbmRlckNhbGVuZGFyKCk7Cgp9OwoKJCgiYWRkQnV0dG9uIikub25jbGljaz0oKT0+ewoKICBpZighbGVzc29ucy5sZW5ndGgpewoKICAgIGxvY2F0aW9uLmhyZWY9Ii4vbGVzc29uLWNyZWF0ZS5odG1sIjsKCiAgICByZXR1cm47CgogIH0KCiAgaWYoc2VsZWN0ZWREYXRlPHRvZGF5KXsKCiAgICBhbGVydCgi5pys5pel5Lul6ZmN44Gu5pel5LuY44KS6YG45oqe44GX44Gm44GP44Gg44GV44GEIik7CgogICAgcmV0dXJuOwoKICB9CgogICQoImZvcm1DYXJkIikuaGlkZGVuPWZhbHNlOwoKICAkKCJkYXRlIikudmFsdWU9c2VsZWN0ZWREYXRlOwoKICB1cGRhdGVFbmRUaW1lKCk7CgogICQoImZvcm1DYXJkIikuc2Nyb2xsSW50b1ZpZXcoewogICAgYmVoYXZpb3I6InNtb290aCIKICB9KTsKCn07CgokKCJsZXNzb24iKS5vbmNoYW5nZT11cGRhdGVDYXBhY2l0eTsKJCgidGltZSIpLm9uY2hhbmdlPXVwZGF0ZUVuZFRpbWU7CiQoImRhdGUiKS5vbmNoYW5nZT11cGRhdGVFbmRUaW1lOwoKJCgic2NoZWR1bGVGb3JtIikub25zdWJtaXQ9YXN5bmMgZXZlbnQ9PnsKCiAgZXZlbnQucHJldmVudERlZmF1bHQoKTsKCiAgJCgic2F2ZUJ1dHRvbiIpLmRpc2FibGVkPXRydWU7CgogICQoIm1lc3NhZ2UiKS50ZXh0Q29udGVudD0i55m76Yyy44GX44Gm44GE44G+44GZ4oCmIjsKCiAgdHJ5ewoKICAgIGNvbnN0IHN0YXJ0PW5ldyBEYXRlKAogICAgICAkKCJkYXRlIikudmFsdWUrIlQiKwogICAgICAkKCJ0aW1lIikudmFsdWUrIjowMCswOTowMCIKICAgICk7CgogICAgaWYoc3RhcnQuZ2V0VGltZSgpPD1EYXRlLm5vdygpKXsKCiAgICAgIHRocm93IG5ldyBFcnJvcigKICAgICAgICAi54++5Zyo44KI44KK5b6M44Gu5pel5pmC44KS6YG45oqe44GX44Gm44GP44Gg44GV44GEIgogICAgICApOwoKICAgIH0KCiAgICBhd2FpdCBhcGkoImluc3RydWN0b3Ivc2NoZWR1bGVzIix7CgogICAgICBsZXNzb25faWQ6TnVtYmVyKCQoImxlc3NvbiIpLnZhbHVlKSwKCiAgICAgIHN0YXJ0X2F0OnN0YXJ0LnRvSVNPU3RyaW5nKCksCgogICAgICBjYXBhY2l0eTpOdW1iZXIoJCgiY2FwYWNpdHkiKS52YWx1ZSksCgogICAgICBtZWV0aW5nX3VybDokKCJtZWV0aW5nIikudmFsdWUudHJpbSgpCgogICAgfSk7CgogICAgc2VsZWN0ZWREYXRlPSQoImRhdGUiKS52YWx1ZTsKCiAgICB5ZWFyPU51bWJlcihzZWxlY3RlZERhdGUuc2xpY2UoMCw0KSk7CgogICAgbW9udGg9TnVtYmVyKHNlbGVjdGVkRGF0ZS5zbGljZSg1LDcpKS0xOwoKICAgICQoIm1lc3NhZ2UiKS50ZXh0Q29udGVudD0KICAgICAgIuOCueOCseOCuOODpeODvOODq+OCkueZu+mMsuOBl+OBvuOBl+OBn+OAgiI7CgogICAgdHJ5ewoKICAgICAgYXdhaXQgbG9hZFNjaGVkdWxlcygpOwoKICAgIH1jYXRjaHsKCiAgICAgICQoIm1lc3NhZ2UiKS50ZXh0Q29udGVudD0KICAgICAgICAi55m76Yyy44Gv5a6M5LqG44GX44G+44GX44Gf44CC44Oa44O844K444KS5YaN6Kqt44G/6L6844G/44GX44Gm44GP44Gg44GV44GE44CCIjsKCiAgICB9CgogIH1jYXRjaChlcnJvcil7CgogICAgJCgibWVzc2FnZSIpLnRleHRDb250ZW50PWVycm9yLm1lc3NhZ2U7CgogIH1maW5hbGx5ewoKICAgICQoInNhdmVCdXR0b24iKS5kaXNhYmxlZD1mYWxzZTsKCiAgfQoKfTsKCmFzeW5jIGZ1bmN0aW9uIGluaXRpYWxpemUoKXsKCiAgdHJ5ewoKICAgIGF3YWl0IGFwaSgiaW5zdHJ1Y3Rvci9kYXNoYm9hcmQiKTsKCiAgICAkKCJkYXRlIikubWluPXRvZGF5OwogICAgJCgiZGF0ZSIpLnZhbHVlPXRvZGF5OwoKICAgIGF3YWl0IGxvYWRMZXNzb25zKCk7CgogICAgYXdhaXQgbG9hZFNjaGVkdWxlcygpOwoKICAgICQoImFjY2Vzc01lc3NhZ2UiKS5oaWRkZW49dHJ1ZTsKCiAgICAkKCJwYW5lbCIpLmhpZGRlbj1mYWxzZTsKCiAgfWNhdGNoKGVycm9yKXsKCiAgICAkKCJhY2Nlc3NNZXNzYWdlIikudGV4dENvbnRlbnQ9ZXJyb3IubWVzc2FnZTsKCiAgfQoKfQoKaW5pdGlhbGl6ZSgpOwoKPC9zY3JpcHQ+Cgo8L2JvZHk+CjwvaHRtbD4K"],"/style.css":["text/css; charset=utf-8","CkBpbXBvcnQgdXJsKCdodHRwczovL2ZvbnRzLmdvb2dsZWFwaXMuY29tL2NzczI/ZmFtaWx5PUNvcm1vcmFudCtHYXJhbW9uZDppdGFsLHdnaHRAMCw0MDA7MSw1MDAmZmFtaWx5PU5vdG8rU2VyaWYrSlA6d2dodEA0MDA7NTAwJmRpc3BsYXk9c3dhcCcpOwoKKiB7CiAgYm94LXNpemluZzogYm9yZGVyLWJveDsKfQoKYm9keSB7CiAgbWFyZ2luOiAwOwogIGJhY2tncm91bmQ6ICNmOGYzZWU7CiAgY29sb3I6ICM0OTNjMzI7CiAgZm9udC1mYW1pbHk6ICdOb3RvIFNlcmlmIEpQJywgc2VyaWY7Cn0KCmEgewogIGNvbG9yOiBpbmhlcml0OwogIHRleHQtZGVjb3JhdGlvbjogbm9uZTsKfQoKaGVhZGVyIHsKICBwb3NpdGlvbjogcmVsYXRpdmU7CiAgZGlzcGxheTogZmxleDsKICBhbGlnbi1pdGVtczogY2VudGVyOwogIGp1c3RpZnktY29udGVudDogc3BhY2UtYmV0d2VlbjsKICBnYXA6IDEycHg7CiAgcGFkZGluZzogMThweCA1JTsKICBiYWNrZ3JvdW5kOiAjZmFmNWYwOwogIGJvcmRlci1ib3R0b206IDFweCBzb2xpZCAjZGVkM2M4Owp9CgoubG9nbyB7CiAgZGlzcGxheTogZmxleDsKICBhbGlnbi1pdGVtczogY2VudGVyOwogIGdhcDogMTBweDsKfQoKLmxvZ28gPiBzcGFuIHsKICBmb250LXNpemU6IDMwcHg7CiAgYm9yZGVyOiAxcHggc29saWQgI2Q5Y2JiZDsKICBib3JkZXItcmFkaXVzOiA1MCU7CiAgd2lkdGg6IDQ0cHg7CiAgaGVpZ2h0OiA0NHB4OwogIGRpc3BsYXk6IGdyaWQ7CiAgcGxhY2UtaXRlbXM6IGNlbnRlcjsKICBmbGV4LXNocmluazogMDsKfQoKLmxvZ28gaSB7CiAgZm9udDogaXRhbGljIDUwMCAzOHB4LzEgJ0Nvcm1vcmFudCBHYXJhbW9uZCcsIHNlcmlmOwp9CgoubG9nbyBzbWFsbCB7CiAgZGlzcGxheTogYmxvY2s7CiAgZm9udDogMTJweCAnQ29ybW9yYW50IEdhcmFtb25kJywgc2VyaWY7CiAgbGV0dGVyLXNwYWNpbmc6IC4xNWVtOwp9CgoucGlsbCwgLmN0YSB7CiAgYmFja2dyb3VuZDogIzQ5M2IzMDsKICBjb2xvcjogd2hpdGU7CiAgYm9yZGVyLXJhZGl1czogNjBweDsKICB0ZXh0LWFsaWduOiBjZW50ZXI7CiAgcGFkZGluZzogMTNweCAxOHB4OwogIGZvbnQtc2l6ZTogMTNweDsKfQoKLm1lbnUgewogIGJvcmRlcjogMXB4IHNvbGlkICNkOWNiYmQ7CiAgYmFja2dyb3VuZDogdHJhbnNwYXJlbnQ7CiAgY29sb3I6IGluaGVyaXQ7CiAgYm9yZGVyLXJhZGl1czogNTAlOwogIHdpZHRoOiA0MnB4OwogIGhlaWdodDogNDJweDsKICBmbGV4LXNocmluazogMDsKICBmb250LXNpemU6IDIwcHg7Cn0KCm5hdiB7CiAgcG9zaXRpb246IGFic29sdXRlOwogIHJpZ2h0OiA1JTsKICB0b3A6IDEwMCU7CiAgYmFja2dyb3VuZDogI2ZhZjVmMDsKICBwYWRkaW5nOiAyMHB4OwogIHotaW5kZXg6IDI7CiAgYm94LXNoYWRvdzogMCA4cHggMjRweCAjNDkzYjMwMjA7Cn0KCm5hdiBhIHsKICBkaXNwbGF5OiBibG9jazsKICBwYWRkaW5nOiA4cHg7Cn0KCi8qIOODiOODg+ODl+OBruODqOOCrOWGmeecnyAqLwoKLmhlcm8gewogIG1pbi1oZWlnaHQ6IDU2MHB4OwogIHBhZGRpbmc6IDMycHggNiUgMTUwcHg7CiAgYmFja2dyb3VuZC1pbWFnZToKICAgIGxpbmVhci1ncmFkaWVudCgKICAgICAgOTBkZWcsCiAgICAgICNmOGVlZTVlZCAwJSwKICAgICAgI2Y4ZWVlNTljIDQwJSwKICAgICAgdHJhbnNwYXJlbnQgODUlCiAgICApLAogICAgdXJsKCcuL2hlcm8uanBnJykgIWltcG9ydGFudDsKICBiYWNrZ3JvdW5kLXBvc2l0aW9uOiBjZW50ZXIgcmlnaHQ7CiAgYmFja2dyb3VuZC1zaXplOiBjb3ZlcjsKICBiYWNrZ3JvdW5kLXJlcGVhdDogbm8tcmVwZWF0OwogIGJhY2tncm91bmQtY29sb3I6ICNlZWUwZDI7Cn0KCi5lZGl0aW9uIHsKICBmb250OiAxNnB4LzEuNSAnQ29ybW9yYW50IEdhcmFtb25kJywgc2VyaWY7CiAgbGV0dGVyLXNwYWNpbmc6IC4xMmVtOwp9CgouZXllYnJvdyB7CiAgZm9udC1zaXplOiAxMnB4OwogIG1hcmdpbjogMThweCAwIDI4cHg7Cn0KCmgxIHsKICBmb250LXdlaWdodDogNDAwOwogIGZvbnQtc2l6ZTogY2xhbXAoMjVweCwgNS42dncsIDUycHgpOwogIGxpbmUtaGVpZ2h0OiAxLjc7CiAgbWFyZ2luOiAwIDAgMjJweDsKfQoKLmludHJvIHsKICBmb250LXNpemU6IDE0cHg7CiAgbGluZS1oZWlnaHQ6IDIuMTsKICBtYXJnaW46IDA7Cn0KCi5iZW5lZml0cyB7CiAgZGlzcGxheTogZ3JpZDsKICBncmlkLXRlbXBsYXRlLWNvbHVtbnM6IHJlcGVhdCgzLCAxZnIpOwogIHBhZGRpbmc6IDI0cHggNCU7CiAgYmFja2dyb3VuZDogI2Y4ZjBlOTsKICB0ZXh0LWFsaWduOiBjZW50ZXI7CiAgZm9udC1zaXplOiAxMnB4OwogIGxpbmUtaGVpZ2h0OiAxLjc7Cn0KCi5iZW5lZml0cyBkaXYgKyBkaXYgewogIGJvcmRlci1sZWZ0OiAxcHggc29saWQgI2Q5Y2JiZDsKfQoKLmJlbmVmaXRzIHNwYW4gewogIGRpc3BsYXk6IGJsb2NrOwogIGZvbnQtc2l6ZTogMjhweDsKICBjb2xvcjogIzkyNzg1ZjsKfQoKLndlbGxuZXNzIHsKICBwYWRkaW5nOiAzNnB4IDUlOwogIHRleHQtYWxpZ246IGNlbnRlcjsKICBiYWNrZ3JvdW5kOgogICAgcmFkaWFsLWdyYWRpZW50KAogICAgICBlbGxpcHNlIGF0IHRvcCBsZWZ0LAogICAgICAjZTlkNmM1LAogICAgICB0cmFuc3BhcmVudCA2MCUKICAgICksCiAgICAjZjZlY2U1Owp9CgpoMiB7CiAgZm9udC1zaXplOiBjbGFtcCgxOHB4LCA0LjV2dywgMzJweCk7CiAgZm9udC13ZWlnaHQ6IDQwMDsKICBsaW5lLWhlaWdodDogMS44Owp9CgovKiDkuIvjga4z5p6a44Gu5YaZ55yfICovCgouY2FyZHMgewogIGRpc3BsYXk6IGdyaWQ7CiAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOiByZXBlYXQoMywgMWZyKTsKICBnYXA6IDEwcHg7CiAgbWFyZ2luOiAyNnB4IDA7Cn0KCi5jYXJkcyBhcnRpY2xlIHsKICBwb3NpdGlvbjogcmVsYXRpdmU7CiAgb3ZlcmZsb3c6IGhpZGRlbjsKICBib3JkZXItcmFkaXVzOiAzOCUgMzglIDIyJSAyMiU7CiAgYXNwZWN0LXJhdGlvOiAuODU7CiAgYmFja2dyb3VuZDogI2I5YTI4ZDsKfQoKLmNhcmRzIGltZyB7CiAgZGlzcGxheTogYmxvY2s7CiAgd2lkdGg6IDEwMCU7CiAgaGVpZ2h0OiAxMDAlOwogIG9iamVjdC1maXQ6IGNvdmVyOwp9CgouY2FyZHMgcCB7CiAgcG9zaXRpb246IGFic29sdXRlOwogIGluc2V0OiBhdXRvIDAgMDsKICBtYXJnaW46IDA7CiAgcGFkZGluZzogMjhweCAzcHggMTJweDsKICBjb2xvcjogd2hpdGU7CiAgYmFja2dyb3VuZDogbGluZWFyLWdyYWRpZW50KAogICAgdHJhbnNwYXJlbnQsCiAgICAjNDkzYjMwYmIKICApOwogIGZvbnQtc2l6ZTogMTJweDsKICBsaW5lLWhlaWdodDogMS42Owp9CgouY3RhIHsKICBkaXNwbGF5OiBibG9jazsKICBtYXgtd2lkdGg6IDU0MHB4OwogIG1hcmdpbjogYXV0bzsKICBmb250LXNpemU6IDE3cHg7CiAgcGFkZGluZzogMThweDsKfQoKLmN0YSBzcGFuIHsKICBtYXJnaW4tbGVmdDogMThweDsKfQoKYTpmb2N1cy12aXNpYmxlLApidXR0b246Zm9jdXMtdmlzaWJsZSB7CiAgb3V0bGluZTogM3B4IHNvbGlkICM5Mjc4NWY7CiAgb3V0bGluZS1vZmZzZXQ6IDNweDsKfQoKQG1lZGlhIChtaW4td2lkdGg6IDc2MHB4KSB7CiAgLmhlcm8gewogICAgbWluLWhlaWdodDogNjgwcHg7CiAgICBwYWRkaW5nOiA2NXB4IDEwJTsKICB9CgogIC5pbnRybyB7CiAgICBmb250LXNpemU6IDE4cHg7CiAgfQoKICAuY2FyZHMgewogICAgbWF4LXdpZHRoOiA4NTBweDsKICAgIG1hcmdpbjogMzBweCBhdXRvOwogIH0KCiAgLmNhcmRzIHAgewogICAgZm9udC1zaXplOiAxOHB4OwogIH0KCiAgLmJlbmVmaXRzIHsKICAgIGZvbnQtc2l6ZTogMTZweDsKICB9Cn0K"],"/yokohama.jpg":["image/jpeg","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"],"/linen_terms.html":["text/html; charset=utf-8","PCFkb2N0eXBlIGh0bWw+PGh0bWwgbGFuZz0iamEiPjxoZWFkPjxtZXRhIGNoYXJzZXQ9InV0Zi04Ij48bWV0YSBuYW1lPSJ2aWV3cG9ydCIgY29udGVudD0id2lkdGg9ZGV2aWNlLXdpZHRoLGluaXRpYWwtc2NhbGU9MSI+PG1ldGEgbmFtZT0icm9ib3RzIiBjb250ZW50PSJub2luZGV4Ij48dGl0bGU+TGluZW4g5Yip55So6KaP57SE772cTGluZW48L3RpdGxlPjxzdHlsZT5ib2R5e2ZvbnQ6MTZweC8xLjg1ICJIaXJhZ2lubyBTYW5zIiwiTm90byBTYW5zIEpQIixzYW5zLXNlcmlmO2NvbG9yOiMyYjJhMjg7YmFja2dyb3VuZDojZmFmOGY0O21hcmdpbjowfW1haW57bWF4LXdpZHRoOjc2MHB4O21hcmdpbjowIGF1dG87cGFkZGluZzoyOHB4IDIwcHggNjBweH1oMXtmb250LXNpemU6MS40NXJlbTttYXJnaW46MCAwIC4zcmVtfWgye2ZvbnQtc2l6ZToxLjA1cmVtO21hcmdpbjoycmVtIDAgLjVyZW07cGFkZGluZy1sZWZ0Oi42cmVtO2JvcmRlci1sZWZ0OjRweCBzb2xpZCAjOGE5YTdifXAsbGl7bWFyZ2luOi40cmVtIDB9dWwsb2x7cGFkZGluZy1sZWZ0OjEuM3JlbX10YWJsZXt3aWR0aDoxMDAlO2JvcmRlci1jb2xsYXBzZTpjb2xsYXBzZTttYXJnaW46LjZyZW0gMDtmb250LXNpemU6Ljk1cmVtfXRoLHRke2JvcmRlcjoxcHggc29saWQgI2Q5ZDNjNztwYWRkaW5nOi40NXJlbSAuNTVyZW07dGV4dC1hbGlnbjpsZWZ0O3ZlcnRpY2FsLWFsaWduOnRvcH10aHtiYWNrZ3JvdW5kOiNmMGVjZTN9LmxlYWR7Y29sb3I6IzVkNWE1NH1mb290ZXJ7bWFyZ2luLXRvcDoyLjVyZW07Zm9udC1zaXplOi45cmVtO2NvbG9yOiM1ZDVhNTR9LnNpZ257Ym9yZGVyOjFweCBzb2xpZCAjZDlkM2M3O2JvcmRlci1yYWRpdXM6MTJweDtwYWRkaW5nOjFyZW07YmFja2dyb3VuZDojZmZmfTwvc3R5bGU+PC9oZWFkPjxib2R5PjxtYWluPjxoMT5MaW5lbiDliKnnlKjopo/ntIQ8L2gxPjxwIGNsYXNzPSJsZWFkIj7jgZPjga7opo/ntITjga/jgIFXRUJMQVZP77yI5Lul5LiL44CM6YGL5Za26ICF44CN77yJ44GM5o+Q5L6b44GZ44KL44Kq44Oz44Op44Kk44Oz44Oo44Ks44Gu44K144O844OT44K544CMTGluZW7jgI3jgpLliKnnlKjjgZnjgovjgajjgY3jga7mnaHku7bjgafjgZnjgII8L3A+CjxoMj7nrKwx5p2h77yI44K144O844OT44K544Gu5YaF5a6577yJPC9oMj48b2w+PGxpPkxpbmVu44Gv44CB54us56uL44GX44Gf6Kyb5bir44Go44CB44Os44OD44K544Oz44KS5Y+X44GR44Gf44GE5Yip55So6ICF44KS44Gk44Gq44GQ44K144O844OT44K544Gn44GZ44CC6YGL5Za26ICF44Gv44CB44Os44OD44K544Oz44Gu5o6y6LyJ44O75LqI57SE44O75rG65riI44Gu44GX44GP44G/44KS5o+Q5L6b44GX44G+44GZ44CCPC9saT48bGk+5ZCE44Os44OD44K544Oz44Gv44CB5ouF5b2T44GZ44KL6Kyb5bir44GM44CB6Ieq44KJ44Gu6LKs5Lu744Gn5o+Q5L6b44GX44G+44GZ44CC5Y2Y55m644Os44OD44K544Oz44Gu5aWR57SE44Gv44CB5Yip55So6ICF44Go5ouF5b2T6Kyb5bir44Gu6ZaT44Gn5oiQ56uL44GX44G+44GZ44CCPC9saT48bGk+5Y2Y55m644Os44OD44K544Oz44Gu5Luj6YeR44Gv44CB6YGL5Za26ICF44GM5ouF5b2T6Kyb5bir44Gr5Luj44KP44Gj44Gm5Y+X44GR5Y+W44KK44CB5omA5a6a44Gu5p2h5Lu244Gn6Kyb5bir44G457K+566X44GX44G+44GZ44CC5Yip55So6ICF44GM6YGL5Za26ICF44Gr5Luj6YeR44KS5pSv5omV44Gj44Gf5pmC54K544Gn44CB6Kyb5bir44G444Gu5pSv5omV44GE44Gv5riI44KT44Gg44KC44Gu44Go44GX44G+44GZ44CCPC9saT48bGk+5pyI6aGN44OX44Op44Oz44Gv44CB5Yip55So6ICF44Go6YGL5Za26ICF44Go44Gu5Yip55So5aWR57SE44Gn44GZ44CC5pyI6aGN5paZ6YeR44Gv44CB6YGL5Za26ICF44GM5o+Q5L6b44GZ44KL5LqI57SE44Gu5Yip55So5qip44Gu5a++5L6h44Gn44GZ44CCPC9saT48L29sPgo8aDI+56ysMuadoe+8iOS8muWToeeZu+mMsu+8iTwvaDI+PHA+5Yip55So6ICF44Gv44CB5q2j56K644Gq5oOF5aCx44Gn55m76Yyy44GX44CB44GU6Ieq6Lqr44Gu6LKs5Lu744Gn44Ki44Kr44Km44Oz44OI44KS566h55CG44GX44Gm44GP44Gg44GV44GE44CC44Ki44Kr44Km44Oz44OI44Gu6LK444GX5YCf44KK44Gv44Gn44GN44G+44Gb44KT44CCPC9wPgo8aDI+56ysM+adoe+8iOaWmemHke+8iTwvaDI+PHRhYmxlPjx0cj48dGg+44OX44Op44OzPC90aD48dGg+5paZ6YeR77yI56iO6L6877yJPC90aD48L3RyPjx0cj48dGQ+5Y2Y55m644Os44OD44K544OzPC90ZD48dGQ+MeWbniAxLDk4MOWGhjwvdGQ+PC90cj48dHI+PHRkPuaciDTlm57jg5fjg6njg7M8L3RkPjx0ZD7mnIjpoY0gMywzMDDlhoY8L3RkPjwvdHI+PHRyPjx0ZD7pgJrjgYTmlL7poYzjg5fjg6njg7M8L3RkPjx0ZD7mnIjpoY0gMTYsMjgw5YaGPC90ZD48L3RyPjwvdGFibGU+PHA+6KGo56S644Gu5paZ6YeR44Gu44G744GL44Gr44CB6YCa5L+h6LK744Gq44Gp44Gv44GU6Ieq6Lqr44Gu6LKg5ouF44Gn44GZ44CC44Gd44KM5Lul5aSW44Gu6L+95Yqg5paZ6YeR44GM5b+F6KaB44Gq44Go44GN44Gv44CB55Sz44GX6L6844G/44Gu5YmN44Gr6KGo56S644GX44G+44GZ44CCPC9wPgo8aDI+56ysNOadoe+8iOaciDTlm57jg5fjg6njg7PvvIk8L2gyPjxvbD48bGk+5pyI6aGN5paZ6YeR44Gu44GK5pSv5omV44GE44GM5riI44KA44Go44CB44Gd44Gu5Yip55So5pyf6ZaT44Gr5L2/44GI44KLNOWbnuWIhuOBruWIqeeUqOaoqeOBjOOBpOOBjeOBvuOBmeOAgjwvbGk+PGxpPuODrOODg+OCueODs+OBruS6iOe0hOOBjOeiuuWumuOBl+OBn+OBqOOBjeOBq+OAgeism+W4q+OCkuWVj+OCj+OBmjHlm57liIbjgpLkvb/jgYTjgb7jgZnjgII8L2xpPjxsaT7kvb/jgo/jgarjgYvjgaPjgZ/lm57mlbDjga/jgIHmrKHjga7liKnnlKjmnJ/plpPjgbjnubDjgorotorjgZvjgb7jgZvjgpPjgILmnJ/pmZDjgYzliIfjgozjgZ/lm57mlbDjga/jgIHov5TpgoTjgZfjgb7jgZvjgpPjgII8L2xpPjwvb2w+CjxoMj7nrKw15p2h77yI6YCa44GE5pS+6aGM44OX44Op44Oz77yJPC9oMj48b2w+PGxpPuOBiuaUr+aJleOBhOa4iOOBv+OBruWIqeeUqOacn+mWk+OBruS4reOBp+OAgeaXpeacrOaZgumWk+OBrjHml6XjgavjgaTjgY0x5Zue44G+44Gn44CB5a++6LGh44Gu44Os44OD44K544Oz44KS5LqI57SE44Gn44GN44G+44GZ44CCPC9saT48bGk+6Kyb5bir44GM6YGV44Gj44Gm44KC44CB5ZCM44GY5pel44GrMuWbnuebruOBruS6iOe0hOOBr+OBp+OBjeOBvuOBm+OCk+OAgue/jOaXpeOBr+OAgeOBvuOBn+S6iOe0hOOBp+OBjeOBvuOBmeOAgjwvbGk+PGxpPuODrOODg+OCueODs+OBr+ism+W4q+OBruaXpeeoi+OBqOepuuOBjeeKtuazgeOBq+OCiOOCi+OBn+OCgeOAgeavjuaXpeOBrumWi+WCrOOChOS6iOe0hOOCkuS/neiovOOBmeOCi+OCguOBruOBp+OBr+OBguOCiuOBvuOBm+OCk+OAgjwvbGk+PC9vbD4KPGgyPuesrDbmnaHvvIjmnIjpoY3jg5fjg6njg7Pjga7mm7TmlrDjgajop6PntITvvIk8L2gyPjxvbD48bGk+5pyI6aGN44OX44Op44Oz44Gv44CB6Kej57SE44GX44Gq44GE6ZmQ44KK44CB5q+O5pyI6Ieq5YuV44Gn5pu05paw44GX44G+44GZ44CCPC9saT48bGk+5qyh44Gu5pu05paw5pel44Gu5YmN44Gr6Kej57SE44GZ44KL44Go44CB5qyh5Zue44GL44KJ44Gu6KuL5rGC44GM5q2i44G+44KK44G+44GZ44CC6Kej57SE44GX44Gm44KC44CB44GK5pSv5omV44GE5riI44G/44Gu5pyf6ZaT44Gv5Yip55So44Gn44GN44G+44GZ44CCPC9saT48bGk+5rOV5Luk5LiK5b+F6KaB44Gq5aC05ZCI44Go44CB6YGL5Za26ICF44Gu6YO95ZCI44Gr44KI44KL5aC05ZCI44KS6Zmk44GN44CB5pel5Ymy44KK44Gu6L+U6YeR44Gv44GX44G+44Gb44KT44CCPC9saT48L29sPgo8aDI+56ysN+adoe+8iOaciOmhjeaWmemHkeOBruOBiuaUr+aJleOBhOOBjOOBp+OBjeOBquOBi+OBo+OBn+OBqOOBje+8iTwvaDI+PG9sPjxsaT7mm7TmlrDjga7jgYrmlK/miZXjgYTjgYzjgafjgY3jgarjgYvjgaPjgZ/jgajjgY3jga/jgIHmlrDjgZfjgYTliKnnlKjmqKnjga7ku5jkuI7jgajjgIHmnIjpoY3jg5fjg6njg7Pjgafjga7mlrDjgZfjgYTkuojntITjgpLmraLjgoHjgb7jgZnjgII8L2xpPjxsaT7liKnnlKjmnJ/plpPjga7ntYLjgo/jgorjgYvjgok3MuaZgumWk+S7peWGheOBq+OBiuaUr+aJleOBhOOBjOeiuuiqjeOBp+OBjeOCjOOBsOOAgeWIqeeUqOaoqeOCkuOBpOOBkeOBpuOAgeWIqeeUqOOCkuWGjemWi+OBp+OBjeOBvuOBmeOAgjwvbGk+PGxpPjcy5pmC6ZaT44KS6YGO44GO44Gm44KC44GK5pSv5omV44GE44GM44Gq44GE44Go44GN44Gv44CB5pyI6aGN44OX44Op44Oz44KS57WC5LqG44GX44G+44GZ44CCPC9saT48L29sPgo8aDI+56ysOOadoe+8iOS6iOe0hOOBruWPluOCiua2iOOBl++8iTwvaDI+PHA+5Yip55So6ICF44Gu6YO95ZCI44Gr44KI44KL5Y+W44KK5raI44GX44Gv44CB5pel5pys5pmC6ZaT44Gn44CB5qyh44Gu44Go44GK44KK44Gn44GZ44CCPC9wPjxwPjxiPuWNmOeZuuODrOODg+OCueODszwvYj48L3A+PHRhYmxlPjx0cj48dGg+5Y+W44KK5raI44GX44Gf5pel77yI5pel5pys5pmC6ZaT77yJPC90aD48dGg+6L+U6YeR6aGNPC90aD48L3RyPjx0cj48dGQ+5LqI57SE5pel44GuMuaXpeWJjSAyM+aZgjU55YiG44G+44GnPC90ZD48dGQ+MSw5ODDlhobvvIjlhajpoY3vvIk8L3RkPjwvdHI+PHRyPjx0ZD7kuojntITml6Xjga7liY3ml6U8L3RkPjx0ZD45OTDlhobvvIjljYrpoY3vvIk8L3RkPjwvdHI+PHRyPjx0ZD7kuojntITml6Xjga7lvZPml6U8L3RkPjx0ZD4w5YaGPC90ZD48L3RyPjwvdGFibGU+CjxwPjxiPuaciDTlm57jg5fjg6njg7M8L2I+PC9wPjx1bD48bGk+5LqI57SE5pel44GuMuaXpeWJjSAyM+aZgjU55YiG44G+44Gn77yaMeWbnuWIhuOCkui/lOmChOOBl+OBvuOBme+8iOOBneOBruWIqeeUqOacn+mWk+WGheOBq+mZkOOCiuOBvuOBme+8iTwvbGk+PGxpPuWJjeaXpeOBqOW9k+aXpe+8mjHlm57liIbjgpLkvb/jgaPjgZ/jgoLjga7jgajjgZfjgIHov5TpgoTjgZfjgb7jgZvjgpM8L2xpPjwvdWw+CjxwPjxiPumAmuOBhOaUvumhjOODl+ODqeODszwvYj48L3A+PHVsPjxsaT7liY3ml6UgMjPmmYI1OeWIhuOBvuOBp++8muWQjOOBmOaXpeOBruWIpeOBruODrOODg+OCueODs+OCkuS6iOe0hOOBp+OBjeOBvuOBme+8iOepuuOBjeOBjOOBguOCi+WgtOWQiO+8iTwvbGk+PGxpPuW9k+aXpe+8muWQjOOBmOaXpeOBruS6iOe0hOOBr+OBp+OBjeOBvuOBm+OCkzwvbGk+PC91bD4KPHA+6YCj57Wh44Gq44GP5Y+C5Yqg44GX44Gq44GL44Gj44Gf44Go44GN44Go44CB44Os44OD44K544Oz6ZaL5aeL5b6M44Gu5Y+W44KK5raI44GX44Gv44CB5b2T5pel44Gu5Y+W44KK5raI44GX44Go5ZCM44GY5omx44GE44Gn44GZ44CCPC9wPgo8cD48Yj7orJvluKvjga7pg73lkIjjgavjgojjgovlj5bjgormtojjgZc8L2I+77ya5Y2Y55m644Gv5YWo6aGN44KS6L+U6YeR44GX44CB5pyINOWbnuOBrzHlm57liIbjgpLov5TpgoTjgZfjgb7jgZnjgILpgJrjgYTmlL7poYzjga/jgIHlkIzjgZjml6Xjga7liKXjga7jg6zjg4Pjgrnjg7PjgpLkuojntITjgafjgY3jgb7jgZnvvIjnqbrjgY3jgYzjgYLjgovloLTlkIjvvInjgII8L3A+CjxwPjxiPueBveWus+ODu+mAmuS/oemanOWus+OBquOBqTwvYj7vvJrjgoTjgoDjgpLlvpfjgarjgYTkuovmg4Xjgafjg6zjg4Pjgrnjg7PjgpLooYzjgYjjgarjgYvjgaPjgZ/jgajjgY3jga/jgIHpgYvllrbogIXjga7liKTmlq3jgafjgIHlhajpoY3jga7ov5Tph5Hjgb7jgZ/jga/lm57mlbDjga7ov5TpgoTjgpLjgZfjgb7jgZnjgII8L3A+CjxoMj7nrKw55p2h77yI6L+U6YeR44Gu5pa55rOV77yJPC9oMj48cD7ov5Tph5Hjga/jgIHpgYvllrbogIXjgYzmiYvntprjgY3jgZfjgIHljp/liYfjgajjgZfjgabjgYrmlK/miZXjgYTjgavkvb/jgaPjgZ/jgqvjg7zjg4njgbjmiLvjgZfjgb7jgZnjgILjgqvjg7zjg4nkvJrnpL7jgavjgojjgaPjgabjgIHlj43mmKDjgb7jgafml6XmlbDjgYzjgYvjgYvjgovjgZPjgajjgYzjgYLjgorjgb7jgZnjgILmnIjpoY3jg5fjg6njg7Pjgafjga7lj5bjgormtojjgZfjga/jgIHmnIjpoY3mlpnph5HjgZ3jga7jgoLjga7jga7ov5Tph5Hjgafjga/jgYLjgorjgb7jgZvjgpPjgII8L3A+CjxoMj7nrKwxMOadoe+8iOWBpeW6t+OBqOWuieWFqO+8iTwvaDI+PHA+44GU6Ieq6Lqr44Gu5L2T6Kq/44KS56K644GL44KB44CB54Sh55CG44Gu44Gq44GE56+E5Zuy44Gn5Y+C5Yqg44GX44Gm44GP44Gg44GV44GE44CC5L2T6Kq/44Gr5LiN5a6J44GM44GC44KL44Go44GN44Gv44CB5Yy75bir44Gr44GU55u46KuH44GP44Gg44GV44GE44CCTGluZW7jga7jg6zjg4Pjgrnjg7Pjga/jgIHljLvnmYLjgpLnm67nmoTjgajjgZnjgovjgoLjga7jgafjga/jgYLjgorjgb7jgZvjgpPjgII8L3A+CjxoMj7nrKwxMeadoe+8iOemgeatouS6i+mghe+8iTwvaDI+PHA+5LiN5q2j44Gq5LqI57SE44KE5rG65riI44CB44Ki44Kr44Km44Oz44OI44Gu6LK444GX5YCf44KK44CB6Kyb5bir44KE5LuW44Gu5Yip55So6ICF44G444Gu6L+35oOR6KGM54K644CB44Os44OD44K544Oz44Gu54Sh5pat44Gu6Yyy55S744O75pKu5b2x44CB5YCL5Lq65oOF5aCx44Gu55uu55qE5aSW44Gu5Yip55So44CB44Gd44Gu44G744GL5rOV5Luk44Gr5Y+N44GZ44KL6KGM54K644KS56aB5q2i44GX44G+44GZ44CCPC9wPgo8aDI+56ysMTLmnaHvvIjliKnnlKjlgZzmraLjgajpgIDkvJrvvIk8L2gyPjxwPuimj+e0hOOBq+Wkp+OBjeOBj+mBleWPjeOBl+OBn+OBqOOBjeOBr+OAgemBi+WWtuiAheOBr+WIqeeUqOOCkuatouOCgeOCi+OBk+OBqOOBjOOBguOCiuOBvuOBmeOAguWIqeeUqOiAheOBr+OAgeaJgOWumuOBruaJi+e2muOBjeOBp+OBhOOBpOOBp+OCgumAgOS8muOBp+OBjeOBvuOBmeOAguaciOmhjeODl+ODqeODs+OCkuWIqeeUqOS4reOBruOBqOOBjeOBr+OAgeWFiOOBq+ino+e0hOOBl+OBpuOBj+OBoOOBleOBhOOAgjwvcD4KPGgyPuesrDEz5p2h77yI6LKs5Lu777yJPC9oMj48cD7orJvluKvjga/jg6zjg4Pjgrnjg7Pjga7lhoXlrrnjgajmj5DkvpvjgavjgaTjgYTjgabjgIHpgYvllrbogIXjga/kuojntITjg7vmsbrmuIjjga7jgZfjgY/jgb/jgajmnIjpoY3jg5fjg6njg7PjgavjgaTjgYTjgabjgIHjgZ3jgozjgZ7jgozms5Xku6TjgavlvpPjgaPjgabosqzku7vjgpLosqDjgYTjgb7jgZnjgILjgYrllY/jgYTlkIjjgo/jgZvjga/jgIFMaW5lbuOBrueqk+WPo+OBp+WPl+OBkeS7mOOBkeOAgeW/heimgeOBq+W/nOOBmOOBpuism+W4q+OBqOmAo+aQuuOBl+OBpuWvvuW/nOOBl+OBvuOBmeOAguOBk+OBruimj+e0hOOBr+OAgea2iOiyu+iAheWlkee0hOazleOBquOBqeOBruazleS7pOOBq+OCiOOCi+WIqeeUqOiAheOBruaoqeWIqeOCkuWItumZkOOBmeOCi+OCguOBruOBp+OBr+OBguOCiuOBvuOBm+OCk+OAgjwvcD4KPGgyPuesrDE05p2h77yI5YCL5Lq65oOF5aCx77yJPC9oMj48cD7lgIvkurrmg4XloLHjga/jgIHjg5fjg6njgqTjg5Djgrfjg7zjg53jg6rjgrfjg7zjgavlvpPjgaPjgablj5bjgormibHjgYTjgb7jgZnjgII8L3A+CjxoMj7nrKwxNeadoe+8iOimj+e0hOOBruWkieabtO+8iTwvaDI+PHA+6YGL5Za26ICF44Gv44CB5rOV5Luk44Gr5b6T44Gj44Gm44CB44GT44Gu6KaP57SE44KS5aSJ5pu044Gn44GN44G+44GZ44CC5aSJ5pu044GZ44KL44Go44GN44Gv44CB5YaF5a6544Go6YGp55So5pel44KS5YmN44KC44Gj44Gm44GK55+l44KJ44Gb44GX44G+44GZ44CCPC9wPgo8aDI+56ysMTbmnaHvvIjmupbmi6Dms5XjgajnrqHovYTvvIk8L2gyPjxwPuOBk+OBruimj+e0hOOBr+aXpeacrOOBruazleW+i+OBq+W+k+OBhOOBvuOBmeOAguS6ieOBhOOBjOeUn+OBmOOBn+OBqOOBjeOBr+OAgeadseS6rOWcsOaWueijgeWIpOaJgOOBvuOBn+OBr+adseS6rOewoeaYk+ijgeWIpOaJgOOCkuesrOS4gOWvqeOBrueuoei9hOijgeWIpOaJgOOBqOOBl+OBvuOBmeOAgjwvcD4KPGgyPumZhOWJhzwvaDI+PHA+44GT44Gu6KaP57SE44Gv44CBMjAyNuW5tDEy5pyIMjXml6XjgYvjgonpgannlKjjgZfjgb7jgZnjgILjgZ3jgozjgojjgorliY3jgavnlLPjgZfovrzjgpPjgaDmnIg05Zue44OX44Op44Oz77yI5pyI6aGNMywwMDDlhobvvInjgajjgIHjgZ3jga7liY3jga7kuojntITjg7vjgYrmlK/miZXjgYTjgavjga/jgIHjgZ3jgozjgb7jgafjga7mnaHku7bjgpLpgannlKjjgZfjgb7jgZnjgII8L3A+PGZvb3Rlcj7pgYvllrbvvJpXRUJMQVZPIO+8jyBMaW5lbjxicj7liLblrprml6XvvJoyMDI25bm0MTLmnIgyNeaXpTwvZm9vdGVyPjwvbWFpbj48L2JvZHk+PC9odG1sPgo="],"/linen_teacher_contract.html":["text/html; charset=utf-8","PCFkb2N0eXBlIGh0bWw+PGh0bWwgbGFuZz0iamEiPjxoZWFkPjxtZXRhIGNoYXJzZXQ9InV0Zi04Ij48bWV0YSBuYW1lPSJ2aWV3cG9ydCIgY29udGVudD0id2lkdGg9ZGV2aWNlLXdpZHRoLGluaXRpYWwtc2NhbGU9MSI+PG1ldGEgbmFtZT0icm9ib3RzIiBjb250ZW50PSJub2luZGV4Ij48dGl0bGU+TGluZW4g6Kyb5bir44OX44Op44OD44OI44OV44Kp44O844Og5Yip55So5aWR57SE5pu4772cTGluZW48L3RpdGxlPjxzdHlsZT5ib2R5e2ZvbnQ6MTZweC8xLjg1ICJIaXJhZ2lubyBTYW5zIiwiTm90byBTYW5zIEpQIixzYW5zLXNlcmlmO2NvbG9yOiMyYjJhMjg7YmFja2dyb3VuZDojZmFmOGY0O21hcmdpbjowfW1haW57bWF4LXdpZHRoOjc2MHB4O21hcmdpbjowIGF1dG87cGFkZGluZzoyOHB4IDIwcHggNjBweH1oMXtmb250LXNpemU6MS40NXJlbTttYXJnaW46MCAwIC4zcmVtfWgye2ZvbnQtc2l6ZToxLjA1cmVtO21hcmdpbjoycmVtIDAgLjVyZW07cGFkZGluZy1sZWZ0Oi42cmVtO2JvcmRlci1sZWZ0OjRweCBzb2xpZCAjOGE5YTdifXAsbGl7bWFyZ2luOi40cmVtIDB9dWwsb2x7cGFkZGluZy1sZWZ0OjEuM3JlbX10YWJsZXt3aWR0aDoxMDAlO2JvcmRlci1jb2xsYXBzZTpjb2xsYXBzZTttYXJnaW46LjZyZW0gMDtmb250LXNpemU6Ljk1cmVtfXRoLHRke2JvcmRlcjoxcHggc29saWQgI2Q5ZDNjNztwYWRkaW5nOi40NXJlbSAuNTVyZW07dGV4dC1hbGlnbjpsZWZ0O3ZlcnRpY2FsLWFsaWduOnRvcH10aHtiYWNrZ3JvdW5kOiNmMGVjZTN9LmxlYWR7Y29sb3I6IzVkNWE1NH1mb290ZXJ7bWFyZ2luLXRvcDoyLjVyZW07Zm9udC1zaXplOi45cmVtO2NvbG9yOiM1ZDVhNTR9LnNpZ257Ym9yZGVyOjFweCBzb2xpZCAjZDlkM2M3O2JvcmRlci1yYWRpdXM6MTJweDtwYWRkaW5nOjFyZW07YmFja2dyb3VuZDojZmZmfTwvc3R5bGU+PC9oZWFkPjxib2R5PjxtYWluPjxoMT5MaW5lbiDorJvluKvjg5fjg6njg4Pjg4jjg5Xjgqnjg7zjg6DliKnnlKjlpZHntITmm7g8L2gxPjxwIGNsYXNzPSJsZWFkIj7jgZPjga7lpZHntITjga/jgIFXRUJMQVZP77yI5Lul5LiL44CM6YGL5Za26ICF44CN77yJ44GM5o+Q5L6b44GZ44KL44CMTGluZW7jgI3jga7mjrLovInjg7vkuojntITjg7vmsbrmuIjjg7vnsr7nrpfjga7jgZfjgY/jgb/jgpLjgIHorJvluKvjgYzliKnnlKjjgZnjgovjgajjgY3jga7mnaHku7bjgafjgZnjgII8L3A+CjxoMj7nrKwx5p2h77yI5aWR57SE44Gu6Zai5L+C77yJPC9oMj48b2w+PGxpPuism+W4q+OBr+OAgeeLrOeri+OBl+OBn+S6i+alreiAheOBqOOBl+OBpuOAgeiHquOCieOBruWQjeWJjeOBqOiyrOS7u+OBp+ODrOODg+OCueODs+OCkuaPkOS+m+OBl+OBvuOBmeOAguWNmOeZuuODrOODg+OCueODs+OBruWlkee0hOOBr+OAgeism+W4q+OBqOWIqeeUqOiAheOBrumWk+OBp+aIkOeri+OBl+OBvuOBmeOAgjwvbGk+PGxpPumBi+WWtuiAheOBr+OAgeODrOODg+OCueODs+OBruaOsui8ieODu+S6iOe0hOODu+axuua4iOODu+eyvueul+OBruOBl+OBj+OBv+OCkuaPkOS+m+OBl+OBvuOBmeOAguOBk+OBruWlkee0hOOBr+OAgeOCt+OCueODhuODoOOBruWIqeeUqOWlkee0hOOBp+OBguOCiuOAgembh+eUqOWlkee0hOOChOOAgemBi+WWtuiAheOBjOODrOODg+OCueODs+OCkueZuuazqOOBmeOCi+Wlkee0hOOBp+OBr+OBguOCiuOBvuOBm+OCk+OAgjwvbGk+PGxpPuODrOODg+OCueODs+OBruWGheWuueODu+aXpeeoi+ODu+WPl+OBkeOCi+OBi+OBqeOBhuOBi+OBr+OAgeism+W4q+OBjOaxuuOCgeOBvuOBmeOAgjwvbGk+PC9vbD4KPGgyPuesrDLmnaHvvIjnmbvpjLLjgajlr6nmn7vvvIk8L2gyPjxwPuism+W4q+OBr+OAgeato+eiuuOBquaDheWgseOBp+eZu+mMsuOBl+OAgemBi+WWtuiAheOBruWvqeafu+OCkuWPl+OBkeOBvuOBmeOAgueZu+mMsuOBl+OBn+aDheWgseOBjOWkieOCj+OBo+OBn+OBqOOBjeOBr+OAgeOBmeOBkOOBq+abtOaWsOOBl+OBpuOBj+OBoOOBleOBhOOAgjwvcD4KPGgyPuesrDPmnaHvvIjlj5fjgZHlj5bjgovph5HpoY3jgajjgrfjgrnjg4bjg6Dkvb/nlKjmlpnvvIk8L2gyPjx0YWJsZT48dHI+PHRoPuODl+ODqeODszwvdGg+PHRoPuWIqeeUqOiAheOBruaWmemHke+8iOeojui+vO+8iTwvdGg+PHRoPuism+W4q+OBruWPl+WPlumhjTwvdGg+PC90cj48dHI+PHRkPuWNmOeZuuODrOODg+OCueODszwvdGQ+PHRkPjHlm54gMSw5ODDlhoY8L3RkPjx0ZD4x5ZueIDEsNDg15YaGPC90ZD48L3RyPjx0cj48dGQ+5pyINOWbnuODl+ODqeODszwvdGQ+PHRkPuaciOmhjSAzLDMwMOWGhjwvdGQ+PHRkPuWPl+ismzHlm54gNjE4Ljc15YaGPC90ZD48L3RyPjx0cj48dGQ+6YCa44GE5pS+6aGM44OX44Op44OzPC90ZD48dGQ+5pyI6aGNIDE2LDI4MOWGhjwvdGQ+PHRkPuWPl+ismzHlm54gNDA35YaGPC90ZD48L3RyPjwvdGFibGU+CjxvbD48bGk+5Y2Y55m644Os44OD44K544Oz44Gv44CB5Yip55So6ICF44GM5omV44Gj44Gf56iO6L6844Gu5Luj6YeR44GuNzUl44GM6Kyb5bir44Gu5aOy5LiK44CBMjUl44GM6YGL5Za26ICF44Gu44K344K544OG44Og5L2/55So5paZ44Gn44GZ44CCPC9saT48bGk+5pyINOWbnuODl+ODqeODs+OBr+OAgeeojui+vOOBruaciOmhjeOCkjTjgaflibLjgaPjgZ84MjXlhobjgpIx5Zue44Gu5Z+65rqW44Go44GX44CB44Gd44GuNzUl77yINjE4Ljc15YaG77yJ44KS44CB5Y+X6KybMeWbnuOBlOOBqOOBq+aLheW9k+ism+W4q+OBuOeyvueul+OBl+OBvuOBmeOAgjwvbGk+PGxpPumAmuOBhOaUvumhjOODl+ODqeODs+OBr+OAgeWIqeeUqOiAheOBjOWun+mam+OBq+WPl+ism+OBl+OBnzHlm57jgZTjgajjgavjgIE0MDflhobjgpLmi4XlvZPorJvluKvjgbjnsr7nrpfjgZfjgb7jgZnjgII8L2xpPjxsaT5TdHJpcGXjga7msbrmuIjmiYvmlbDmlpnjga/jgIHpgYvllrbogIXjgYzosqDmi4XjgZfjgb7jgZnjgII8L2xpPjwvb2w+CjxoMj7nrKw05p2h77yI5Luj6YeR44Gu5Y+X44GR5Y+W44KK44Go57K+566X77yJPC9oMj48b2w+PGxpPuism+W4q+OBr+OAgeiHquWIhuOBjOaPkOS+m+OBmeOCi+WNmOeZuuODrOODg+OCueODs+OBruS7o+mHkeOCkuOAgemBi+WWtuiAheOBjOS7o+OCj+OCiuOBq+WPl+OBkeWPluOCi+OBk+OBqOOBq+WQjOaEj+OBl+OBvuOBmeOAguWIqeeUqOiAheOBjOmBi+WWtuiAheOBq+aJleOBo+OBn+aZgueCueOBp+OAgeism+W4q+OBuOOBruaUr+aJleOBhOOBr+a4iOOCk+OBoOOCguOBruOBqOOBl+OBvuOBmeOAgjwvbGk+PGxpPumBi+WWtuiAheOBr+OAgeaXpeacrOaZgumWk+OBruavjuaciOacq+aXpeOBp+e3oOOCgeOAgee/jOaciDE15pel44Gr44CBU3RyaXBlIENvbm5lY3TjgpLpgJrjgZjjgaborJvluKvjga7jgqLjgqvjgqbjg7Pjg4jjgbjpgIHph5HjgZfjgb7jgZnjgILpioDooYzjgbjjga7lhaXph5Hml6Xjga/jgIFTdHJpcGXjgajph5Hono3mqZ/plqLjgavjgojjgaPjgabnlbDjgarjgorjgb7jgZnjgII8L2xpPjxsaT4x5YaG5pyq5rqA44Gu56uv5pWw44Gv44CB6Kyb5bir44GU44Go44Gr57+M5pyI44G457mw44KK6LaK44GX44G+44GZ44CC6YCA5Lya44Gu44Go44GN44Gr5q6L44Gj44Gf56uv5pWw44Gv44CB5pyA5b6M44Gu57K+566X44GnMeWGhuOBq+WIh+OCiuS4iuOBkuOBpuaUr+aJleOBhOOBvuOBmeOAgjwvbGk+PGxpPumAgemHkeOBq+OBi+OBi+OCi+aJi+aVsOaWmeOBr+OAgemBi+WWtuiAheOBjOiyoOaLheOBl+OBvuOBmeOAgjwvbGk+PGxpPueyvueul+OBruOBguOBqOOBq+i/lOmHkeOChOODgeODo+ODvOOCuOODkOODg+OCr+OBjOOBguOBo+OBn+OBqOOBjeOBr+OAgeOBneOBruWIhuOCkuasoeOBrueyvueul+OBp+iqv+aVtOOBl+OBvuOBmeOAgjwvbGk+PGxpPuism+W4q+OBr+OAgeeyvueul+OBruaYjue0sOOCkuOCouODl+ODquOBp+eiuuiqjeOBp+OBjeOBvuOBmeOAgjwvbGk+PGxpPuazleS7pOOBq+OCiOOCiua6kOazieW+tOWPjuOBjOW/heimgeOBquWgtOWQiOOBr+OAgeazleS7pOOBq+W+k+OBo+OBpuW3ruOBl+W8leOBjeOBvuOBmeOAgjwvbGk+PC9vbD4KPGgyPuesrDXmnaHvvIjlj5bjgormtojjgZfjga7jgajjgY3jga7nsr7nrpfvvIk8L2gyPjxvbD48bGk+PGI+5Y2Y55m644Os44OD44K544OzPC9iPu+8muWIqeeUqOiAheOBrumDveWQiOOBq+OCiOOCi+WPluOCiua2iOOBl+OBr+OAgei/lOmHkeOBruOBguOBqOOBq+aui+OBo+OBn+S7o+mHkeOBrjc1JeOCkuism+W4q+OBq+eyvueul+OBl+OBvuOBme+8iOS+i++8muWJjeaXpeOBruWPluOCiua2iOOBl+OBr+OAgeaui+OBo+OBnzk5MOWGhuOBruOBhuOBoTc0Mi41MOWGhu+8ieOAgjLml6XliY3jgb7jgafjga7lj5bjgormtojjgZfjga/jgIEw5YaG44Gn44GZ44CCPC9saT48bGk+PGI+5pyINOWbnuODl+ODqeODszwvYj7vvJoy5pel5YmN44G+44Gn44Gu5Y+W44KK5raI44GX44GvMOWGhuOBp+OBmeOAguWJjeaXpeOBqOW9k+aXpeOBruWPluOCiua2iOOBl+OBr+OAgTYxOC43NeWGhuOCkueyvueul+OBl+OBvuOBmeOAgjwvbGk+PGxpPjxiPumAmuOBhOaUvumhjOODl+ODqeODszwvYj7vvJrlrp/pmpvjgavlj5forJvjgZfjgZ/jgajjgY3jgaDjgZHnsr7nrpfjgZfjgIHlj5bjgormtojjgZfjga8w5YaG44Gn44GZ44CCPC9saT48bGk+6YCj57Wh44Gq44GP5Y+C5Yqg44GX44Gq44GL44Gj44Gf44Go44GN44Go44CB6ZaL5aeL5b6M44Gu5Y+W44KK5raI44GX44Gv44CB5b2T5pel44Gu5Y+W44KK5raI44GX44Go5ZCM44GY5omx44GE44Gn44GZ44CCPC9saT48bGk+6Kyb5bir44Gu6YO95ZCI44Gr44KI44KL5Y+W44KK5raI44GX44Go44CB54G95a6z44O76YCa5L+h6Zqc5a6z44Gq44Gp44Gn6KGM44GI44Gq44GL44Gj44Gf44Go44GN44Gv44CBMOWGhuOBp+OBmeOAgjwvbGk+PC9vbD4KPGgyPuesrDbmnaHvvIjnqI7ph5HvvIk8L2gyPjxwPuism+W4q+OBr+OAgeiHquWIhuOBruWjsuS4iuOBq+OBpOOBhOOBpuOAgeOBlOiHqui6q+OBp+eojumHkeOBrueUs+WRiuOBqOe0jeS7mOOCkuOBl+OBvuOBmeOAgumBi+WWtuiAheOBr+OAgeism+W4q+OBruOCpOODs+ODnOOCpOOCueeZu+mMsuOBruacieeEoeOCkueiuuiqjeOBmeOCi+OBk+OBqOOBjOOBguOCiuOBvuOBmeOAgueZu+mMsuOBruacieeEoeOBjOWkieOCj+OBo+OBn+OBqOOBjeOBr+OAgemBi+WWtuiAheOBq+efpeOCieOBm+OBpuOBj+OBoOOBleOBhOOAgjwvcD4KPGgyPuesrDfmnaHvvIjlronlhajvvIk8L2gyPjxwPuism+W4q+OBr+OAgeWIqeeUqOiAheOBruWuieWFqOOBq+mFjeaFruOBl+OAgeeEoeeQhuOBqumBi+WLleOChOWNsemZuuOBquaMh+WwjuOCkuOBl+OBvuOBm+OCk+OAguS6i+aVheOChOS9k+iqv+S4jeiJr+OBjOi1t+OBjeOBn+OBqOOBjeOBr+OAgeW/heimgeOBquWvvuW/nOOCkuOBl+OBpuOAgeOBmeOBkOOBq+mBi+WWtuiAheOBuOefpeOCieOBm+OBpuOBj+OBoOOBleOBhOOAgjwvcD4KPGgyPuesrDjmnaHvvIjnpoHmraLkuovpoIXvvIk8L2gyPjx1bD48bGk+44GG44Gd44Gu55m76Yyy44KE44CB6LOH5qC844Gu44GG44Gd44Gu6KGo56S6PC9saT48bGk+5Yip55So6ICF44G444Gu6L+35oOR6KGM54K644O75beu5Yil44O744OP44Op44K544Oh44Oz44OIPC9saT48bGk+5YCL5Lq65oOF5aCx44Gu55uu55qE5aSW44Gu5Yip55So44KE44CB56ys5LiJ6ICF44G444Gu5o+Q5L6bPC9saT48bGk+5LiN5q2j44Gq5LqI57SE44O757K+566X44O75rG65riI44Gu5pON5L2cPC9saT48bGk+TGluZW7jgpLpgJrjgZXjgZrjgavliKnnlKjogIXjgajnm7TmjqXlj5blvJXjgZnjgovjgojjgYboqpjjgYbjgZPjgag8L2xpPjxsaT7jgZ3jga7jgbvjgYvjgIHms5Xku6TjgoTlhazluo/oia/kv5fjgavlj43jgZnjgovooYzngro8L2xpPjwvdWw+CjxoMj7nrKw55p2h77yI5YCL5Lq65oOF5aCx44Go56eY5a+G77yJPC9oMj48cD7orJvluKvjga/jgIHliKnnlKjogIXjga7mg4XloLHjgpLjgIHjg6zjg4Pjgrnjg7Pjga7mj5Dkvpvjg7vlronlhajjg7vlv4XopoHjgarpgKPntaHjga7jgZ/jgoHjgaDjgZHjgavkvb/jgYTjgIHpganliIfjgavnrqHnkIbjgZfjgb7jgZnjgILjgZPjga7nvqnli5njga/jgIHlpZHntITjgYzntYLjgo/jgaPjgZ/jgYLjgajjgoLntprjgY3jgb7jgZnjgII8L3A+CjxoMj7nrKwxMOadoe+8iOWIqeeUqOWBnOatouOBqOino+mZpO+8iTwvaDI+PHA+5aSn44GN44Gq5aWR57SE6YGV5Y+N44CB5LiN5q2j44CB5a6J5YWo5LiK44Gu5ZWP6aGM44GM44GC44Gj44Gf44Go44GN44Gv44CB6YGL5Za26ICF44Gv5Yip55So44KS5q2i44KB44Gf44KK44CB5aWR57SE44KS6Kej6Zmk44GX44Gf44KK44Gn44GN44G+44GZ44CCPC9wPgo8aDI+56ysMTHmnaHvvIjlpZHntITmnJ/plpPvvIk8L2gyPjxwPuOBk+OBruWlkee0hOOBr+OAgembu+WtkOe9suWQjeOCkuOBl+OBn+aXpeOBi+OCieacieWKueOBp+OAgeacn+mWk+OBruWumuOCgeOBr+OBguOCiuOBvuOBm+OCk+OAguism+W4q+OBr+OAgeaJgOWumuOBruaJi+e2muOBjeOBp+OBhOOBpOOBp+OCgue1guS6huOBp+OBjeOBvuOBmeOAgue1guS6huOBruWJjeOBq+WFpeOBo+OBpuOBhOOCi+S6iOe0hOOBqOOAgeacqueyvueul+OBruWjsuS4iuOBr+OAgeOBk+OBruWlkee0hOOBq+W+k+OBo+OBpuWHpueQhuOBl+OBvuOBmeOAgjwvcD4KPGgyPuesrDEy5p2h77yI5Y+N56S+5Lya55qE5Yui5Yqb44Gu5o6S6Zmk77yJPC9oMj48cD7orJvluKvjgajpgYvllrbogIXjga/jgIHlj43npL7kvJrnmoTli6Llipvjgafjga/jgarjgY/jgIHplqLkv4LjgoLmjIHjgZ/jgarjgYTjgZPjgajjgpLntITmnZ/jgZfjgb7jgZnjgII8L3A+CjxoMj7nrKwxM+adoe+8iOWlkee0hOOBruWkieabtO+8iTwvaDI+PHA+44GT44Gu5aWR57SE44KS5aSJ5pu044GZ44KL44Go44GN44Gv44CB6YGL5Za26ICF44Gv44CB5YaF5a6544Go6YGp55So5pel44KS5YmN44KC44Gj44Gm55+l44KJ44Gb44CB5rOV5Luk5LiK5b+F6KaB44Gq44Go44GN44Gv6Kyb5bir44Gu5ZCM5oSP44KS5b6X44G+44GZ44CCPC9wPgo8aDI+56ysMTTmnaHvvIjmupbmi6Dms5XjgajnrqHovYTvvIk8L2gyPjxwPuOBk+OBruWlkee0hOOBr+aXpeacrOOBruazleW+i+OBq+W+k+OBhOOBvuOBmeOAguS6ieOBhOOBjOeUn+OBmOOBn+OBqOOBjeOBr+OAgeadseS6rOWcsOaWueijgeWIpOaJgOOBvuOBn+OBr+adseS6rOewoeaYk+ijgeWIpOaJgOOCkuesrOS4gOWvqeOBrueuoei9hOijgeWIpOaJgOOBqOOBl+OBvuOBmeOAgjwvcD4KPGgyPumZhOWJhzwvaDI+PHA+44GT44Gu5aWR57SE44Gv44CBMjAyNuW5tDEy5pyIMjXml6XjgYvjgonpgannlKjjgZfjgb7jgZnjgILjgZ3jgozjgojjgorliY3jga7kuojntITjg7vlj5forJvjg7vnsr7nrpfjgavjga/jgIHjgZ3jgozjgb7jgafjga7mnaHku7bjgpLpgannlKjjgZfjgb7jgZnjgII8L3A+CjxkaXYgY2xhc3M9InNpZ24iPjxwPjxiPumbu+WtkOe9suWQjTwvYj48L3A+PHA+6Kyb5bir5rCP5ZCN77yaPGJyPuS8muWToeeVquWPt++8mu+8iOiHquWLleOBp+ihqOekuu+8iTxicj7nt6DntZDml6XmmYLvvJrvvIjoh6rli5XjgafoqJjpjLLvvIk8YnI+5aWR57SE5pu444Gu54mI77ya77yI6Ieq5YuV44Gn6KiY6Yyy77yJPC9wPjxwPuKWoSDlpZHntITjga7lhoXlrrnjgpLnorroqo3jgZfjgIHlkIzmhI/jgZfjgb7jgZnjgII8L3A+PHA+44CQ6Zu75a2Q572y5ZCN44GX44Gm5aWR57SE44GZ44KL44CRPC9wPjwvZGl2PjxwPumBi+WWtuiAhe+8mldFQkxBVk/jgIDku6PooajogIXvvJrlrq7nlLAg57W1576OPC9wPjxmb290ZXI+6YGL5Za277yaV0VCTEFWTyDvvI8gTGluZW48YnI+5Yi25a6a5pel77yaMjAyNuW5tDEy5pyIMjXml6U8L2Zvb3Rlcj48L21haW4+PC9ib2R5PjwvaHRtbD4K"],"/linen_tokushoho.html":["text/html; charset=utf-8","PCFkb2N0eXBlIGh0bWw+PGh0bWwgbGFuZz0iamEiPjxoZWFkPjxtZXRhIGNoYXJzZXQ9InV0Zi04Ij48bWV0YSBuYW1lPSJ2aWV3cG9ydCIgY29udGVudD0id2lkdGg9ZGV2aWNlLXdpZHRoLGluaXRpYWwtc2NhbGU9MSI+PG1ldGEgbmFtZT0icm9ib3RzIiBjb250ZW50PSJub2luZGV4Ij48dGl0bGU+54m55a6a5ZWG5Y+W5byV5rOV44Gr5Z+644Gl44GP6KGo6KiY772cTGluZW48L3RpdGxlPjxzdHlsZT5ib2R5e2ZvbnQ6MTZweC8xLjg1ICJIaXJhZ2lubyBTYW5zIiwiTm90byBTYW5zIEpQIixzYW5zLXNlcmlmO2NvbG9yOiMyYjJhMjg7YmFja2dyb3VuZDojZmFmOGY0O21hcmdpbjowfW1haW57bWF4LXdpZHRoOjc2MHB4O21hcmdpbjowIGF1dG87cGFkZGluZzoyOHB4IDIwcHggNjBweH1oMXtmb250LXNpemU6MS40NXJlbTttYXJnaW46MCAwIC4zcmVtfWgye2ZvbnQtc2l6ZToxLjA1cmVtO21hcmdpbjoycmVtIDAgLjVyZW07cGFkZGluZy1sZWZ0Oi42cmVtO2JvcmRlci1sZWZ0OjRweCBzb2xpZCAjOGE5YTdifXAsbGl7bWFyZ2luOi40cmVtIDB9dWwsb2x7cGFkZGluZy1sZWZ0OjEuM3JlbX10YWJsZXt3aWR0aDoxMDAlO2JvcmRlci1jb2xsYXBzZTpjb2xsYXBzZTttYXJnaW46LjZyZW0gMDtmb250LXNpemU6Ljk1cmVtfXRoLHRke2JvcmRlcjoxcHggc29saWQgI2Q5ZDNjNztwYWRkaW5nOi40NXJlbSAuNTVyZW07dGV4dC1hbGlnbjpsZWZ0O3ZlcnRpY2FsLWFsaWduOnRvcH10aHtiYWNrZ3JvdW5kOiNmMGVjZTN9LmxlYWR7Y29sb3I6IzVkNWE1NH1mb290ZXJ7bWFyZ2luLXRvcDoyLjVyZW07Zm9udC1zaXplOi45cmVtO2NvbG9yOiM1ZDVhNTR9LnNpZ257Ym9yZGVyOjFweCBzb2xpZCAjZDlkM2M3O2JvcmRlci1yYWRpdXM6MTJweDtwYWRkaW5nOjFyZW07YmFja2dyb3VuZDojZmZmfTwvc3R5bGU+PC9oZWFkPjxib2R5PjxtYWluPjxoMT7nibnlrprllYblj5blvJXms5Xjgavln7rjgaXjgY/ooajoqJg8L2gxPjx0YWJsZT48dHI+PHRoPuOCteODvOODk+OCueWQjTwvdGg+PHRkPkxpbmVuPC90ZD48L3RyPjx0cj48dGg+6YGL5Za25LqL5qWt6ICFPC90aD48dGQ+V0VCTEFWTzwvdGQ+PC90cj48dHI+PHRoPumBi+WWtuiyrOS7u+iAhTwvdGg+PHRkPuWurueUsCDntbXnvo48L3RkPjwvdHI+PHRyPjx0aD7miYDlnKjlnLA8L3RoPjx0ZD7jgJIxMDQtMDA2MSDmnbHkuqzpg73kuK3lpK7ljLrpioDluqcx5LiB55uuMTItNCBOJmFtcDtFIEJMRCA2RjwvdGQ+PC90cj48dHI+PHRoPumbu+ipseeVquWPtzwvdGg+PHRkPjA3MC0yMzk1LTkzNjXvvIjlubPml6UgMTA6MDDjgJwxNjowMOOAgeWcn+aXpeelneaXpeOCkumZpOOBj++8iTwvdGQ+PC90cj48dHI+PHRoPuODoeODvOODq+OCouODieODrOOCuTwvdGg+PHRkPmluZm9Ad2VibGF2by10b2t5by5jb208L3RkPjwvdHI+PHRyPjx0aD7jg6zjg4Pjgrnjg7Pjga7mj5DkvpvogIU8L3RoPjx0ZD7ljZjnmbrjg6zjg4Pjgrnjg7Pjga/jgIHlkITorJvluKvjgYzmj5DkvpvjgZfjgb7jgZnjgILorJvluKvjga7msI/lkI3jg7vmiYDlnKjlnLDjg7vpm7voqbHnlarlj7fjga/jgIHjgZToq4vmsYLjgYzjgYLjgozjgbDjgIHpgYXmu57jgarjgY/jgYrnn6XjgonjgZvjgZfjgb7jgZnjgILmnIjpoY3jg5fjg6njg7Pjga/jgIHpgYvllrbogIXjgYzmj5DkvpvjgZfjgb7jgZnjgII8L3RkPjwvdHI+PHRyPjx0aD7osqnlo7LkvqHmoLw8L3RoPjx0ZD7ljZjnmbrjg6zjg4Pjgrnjg7PvvJox5ZueIDEsOTgw5YaG77yI56iO6L6877yJPGJyPuaciDTlm57jg5fjg6njg7PvvJrmnIjpoY0gMywzMDDlhobvvIjnqI7ovrzvvIk8YnI+6YCa44GE5pS+6aGM44OX44Op44Oz77ya5pyI6aGNIDE2LDI4MOWGhu+8iOeojui+vO+8iTwvdGQ+PC90cj48dHI+PHRoPuaWmemHkeS7peWkluOBq+W/heimgeOBquOCguOBrjwvdGg+PHRkPuOCpOODs+OCv+ODvOODjeODg+ODiOOBrumAmuS/oeiyu+OBr+OAgeOBiuWuouOBleOBvuOBruiyoOaLheOBp+OBmeOAgjwvdGQ+PC90cj48dHI+PHRoPuaUr+aJleaWueazlTwvdGg+PHRkPuOCr+ODrOOCuOODg+ODiOOCq+ODvOODie+8iFN0cmlwZe+8iTwvdGQ+PC90cj48dHI+PHRoPuaUr+aJleaZguacnzwvdGg+PHRkPuWNmOeZuuODrOODg+OCueODs++8muS6iOe0hOOBruOBqOOBjTxicj7mnIjpoY3jg5fjg6njg7PvvJrnlLPjgZfovrzjgb/jga7jgajjgY3jgajjgIHmr47mnIjjga7mm7TmlrDml6XvvIjoh6rli5XvvIk8L3RkPjwvdHI+PHRyPjx0aD7mj5DkvpvmmYLmnJ88L3RoPjx0ZD7ljZjnmbrjg6zjg4Pjgrnjg7PvvJrkuojntITjgZfjgZ/ml6XmmYI8YnI+5pyI6aGN44OX44Op44Oz77ya44GK5pSv5omV44GE44GM5riI44KT44Gg44Go44GN44GL44KJ44CB44Gd44Gu5Yip55So5pyf6ZaTPC90ZD48L3RyPjx0cj48dGg+5Y+W44KK5raI44GX44O76L+U6YeRPC90aD48dGQ+5Y2Y55m644Os44OD44K544Oz77yaMuaXpeWJjSAyM+aZgjU55YiG44G+44Gn5YWo6aGN6L+U6YeR44CB5YmN5pel44Gv5Y2K6aGN6L+U6YeR44CB5b2T5pel44Gv6L+U6YeR44Gq44GXPGJyPuaciDTlm57jg5fjg6njg7PvvJoy5pel5YmNIDIz5pmCNTnliIbjgb7jgacx5Zue5YiG44KS6L+U6YKE44CB5YmN5pel44Go5b2T5pel44Gv6L+U6YKE44Gq44GXPGJyPumAmuOBhOaUvumhjOODl+ODqeODs++8muWJjeaXpSAyM+aZgjU55YiG44G+44Gn44Gq44KJ44CB5ZCM44GY5pel44Gu5Yil44Gu44Os44OD44K544Oz44KS5LqI57SE5Y+v77yI56m644GN44GM44GC44KL5aC05ZCI77yJPGJyPumAo+e1oeOBquOBl+OBruS4jeWPguWKoOOBqOmWi+Wni+W+jOOBruWPluOCiua2iOOBl+OBr+OAgeW9k+aXpeOBqOWQjOOBmOaJseOBhOOBp+OBmeOAguism+W4q+OBrumDveWQiOOBq+OCiOOCi+WPluOCiua2iOOBl+OBr+OAgeWNmOeZuuOBr+WFqOmhjei/lOmHkeOAgeaciDTlm57jga8x5Zue5YiG44KS6L+U6YKE44GX44G+44GZ44CCPGJyPui/lOmHkeOBr+OAgeWOn+WJh+OBqOOBl+OBpuOBiuaUr+aJleOBhOOBq+S9v+OBo+OBn+OCq+ODvOODieOBuOaIu+OBl+OBvuOBmeOAgjwvdGQ+PC90cj48dHI+PHRoPuaciOmhjeODl+ODqeODs+OBruino+e0hDwvdGg+PHRkPuasoeOBruabtOaWsOaXpeOBruWJjeOBq+OAgeOCouODl+ODquOBi+OCieino+e0hOOBp+OBjeOBvuOBmeOAguOBiuaUr+aJleOBhOa4iOOBv+OBruacn+mWk+OBr+WIqeeUqOOBp+OBjeOBvuOBmeOAguaXpeWJsuOCiuOBrui/lOmHkeOBr+OBl+OBvuOBm+OCk++8iOazleS7pOS4iuW/heimgeOBquWgtOWQiOOCkumZpOOBjeOBvuOBme+8ieOAgjwvdGQ+PC90cj48dHI+PHRoPuaciOmhjeODl+ODqeODs+OBruazqOaEjzwvdGg+PHRkPuaciDTlm57jg5fjg6njg7Pjga7kvb/jgo/jgarjgYvjgaPjgZ/lm57mlbDjga/nubDjgorotorjgZvjgb7jgZvjgpPjgILpgJrjgYTmlL7poYzjg5fjg6njg7Pjga/jgIHml6XmnKzmmYLplpPjga4x5pelMeWbnuOBvuOBp+OBp+OBmeOAgjwvdGQ+PC90cj48dHI+PHRoPuWLleS9nOeSsOWigzwvdGg+PHRkPuOCueODnuODvOODiOODleOCqeODs+OBvuOBn+OBr+ODkeOCveOCs+ODs+OBruacgOaWsOOBruODluODqeOCpuOCtjwvdGQ+PC90cj48L3RhYmxlPjxmb290ZXI+6YGL5Za277yaV0VCTEFWTyDvvI8gTGluZW48YnI+5Yi25a6a5pel77yaMjAyNuW5tDEy5pyIMjXml6U8YnI+6YGp55So5pel77yaMjAyNuW5tDEy5pyIMjXml6U8L2Zvb3Rlcj48L21haW4+PC9ib2R5PjwvaHRtbD4K"],"/linen_privacy.html":["text/html; charset=utf-8","PCFkb2N0eXBlIGh0bWw+PGh0bWwgbGFuZz0iamEiPjxoZWFkPjxtZXRhIGNoYXJzZXQ9InV0Zi04Ij48bWV0YSBuYW1lPSJ2aWV3cG9ydCIgY29udGVudD0id2lkdGg9ZGV2aWNlLXdpZHRoLGluaXRpYWwtc2NhbGU9MSI+PG1ldGEgbmFtZT0icm9ib3RzIiBjb250ZW50PSJub2luZGV4Ij48dGl0bGU+TGluZW4g44OX44Op44Kk44OQ44K344O844Od44Oq44K344O8772cTGluZW48L3RpdGxlPjxzdHlsZT5ib2R5e2ZvbnQ6MTZweC8xLjg1ICJIaXJhZ2lubyBTYW5zIiwiTm90byBTYW5zIEpQIixzYW5zLXNlcmlmO2NvbG9yOiMyYjJhMjg7YmFja2dyb3VuZDojZmFmOGY0O21hcmdpbjowfW1haW57bWF4LXdpZHRoOjc2MHB4O21hcmdpbjowIGF1dG87cGFkZGluZzoyOHB4IDIwcHggNjBweH1oMXtmb250LXNpemU6MS40NXJlbTttYXJnaW46MCAwIC4zcmVtfWgye2ZvbnQtc2l6ZToxLjA1cmVtO21hcmdpbjoycmVtIDAgLjVyZW07cGFkZGluZy1sZWZ0Oi42cmVtO2JvcmRlci1sZWZ0OjRweCBzb2xpZCAjOGE5YTdifXAsbGl7bWFyZ2luOi40cmVtIDB9dWwsb2x7cGFkZGluZy1sZWZ0OjEuM3JlbX10YWJsZXt3aWR0aDoxMDAlO2JvcmRlci1jb2xsYXBzZTpjb2xsYXBzZTttYXJnaW46LjZyZW0gMDtmb250LXNpemU6Ljk1cmVtfXRoLHRke2JvcmRlcjoxcHggc29saWQgI2Q5ZDNjNztwYWRkaW5nOi40NXJlbSAuNTVyZW07dGV4dC1hbGlnbjpsZWZ0O3ZlcnRpY2FsLWFsaWduOnRvcH10aHtiYWNrZ3JvdW5kOiNmMGVjZTN9LmxlYWR7Y29sb3I6IzVkNWE1NH1mb290ZXJ7bWFyZ2luLXRvcDoyLjVyZW07Zm9udC1zaXplOi45cmVtO2NvbG9yOiM1ZDVhNTR9LnNpZ257Ym9yZGVyOjFweCBzb2xpZCAjZDlkM2M3O2JvcmRlci1yYWRpdXM6MTJweDtwYWRkaW5nOjFyZW07YmFja2dyb3VuZDojZmZmfTwvc3R5bGU+PC9oZWFkPjxib2R5PjxtYWluPjxoMT5MaW5lbiDjg5fjg6njgqTjg5Djgrfjg7zjg53jg6rjgrfjg7w8L2gxPjxwIGNsYXNzPSJsZWFkIj5XRUJMQVZP77yI5Lul5LiL44CM6YGL5Za26ICF44CN77yJ44Gv44CBTGluZW7jga7pgYvllrbjgavjgYLjgZ/jgorjgIHlgIvkurrmg4XloLHjgpLmrKHjga7jgajjgYrjgorlj5bjgormibHjgYTjgb7jgZnjgII8L3A+CjxoMj4xLiDlj5blvpfjgZnjgovmg4XloLE8L2gyPjx1bD48bGk+5rCP5ZCN44CB44Oh44O844Or44Ki44OJ44Os44K544CB5Lya5ZOh55Wq5Y+344Gq44Gp44Gu55m76Yyy5oOF5aCxPC9saT48bGk+6Kyb5bir44Gu44OX44Ot44OV44Kj44O844Or44CB5YaZ55yf44CB5a+p5p+744Gu5oOF5aCxPC9saT48bGk+5LqI57SE44CB5Y+X6Kyb44CB5Yip55So5Zue5pWw44CB5aWR57SE44OX44Op44Oz44Gu6KiY6YyyPC9saT48bGk+5rG65riI44CB6L+U6YeR44CB57K+566X44Gu6KiY6YyyPC9saT48bGk+6Kyb5bir44Gu5aWR57SE44Go6Zu75a2Q572y5ZCN44Gu6KiY6YyyPC9saT48bGk+44GK5ZWP44GE5ZCI44KP44Gb44Go44CB5Yip55So6ICF44O76Kyb5bir44Gu6ZaT44Gu6YCj57WhPC9saT48bGk+44Ki44Kv44K744K544Ot44Kw44Go56uv5pyr44Gu5oOF5aCxPC9saT48L3VsPgo8aDI+Mi4g5Yip55So55uu55qEPC9oMj48dWw+PGxpPuS8muWToeeZu+mMsuOAgeacrOS6uueiuuiqjeOAgeism+W4q+OBruWvqeafuzwvbGk+PGxpPuODrOODg+OCueODs+OBruS6iOe0hOOBqOaPkOS+mzwvbGk+PGxpPuaxuua4iOOAgei/lOmHkeOAgeaciOmhjeODl+ODqeODs+OBrueuoeeQhjwvbGk+PGxpPuism+W4q+OBuOOBrueyvueul+OBqOmAgemHkeOAgeOBneOBruaYjue0sOOBruS9nOaIkDwvbGk+PGxpPumbu+WtkOWlkee0hOOBrue3oOe1kOOBqOeuoeeQhjwvbGk+PGxpPuOBiuWVj+OBhOWQiOOCj+OBm+OBqOODiOODqeODluODq+OBuOOBruWvvuW/nDwvbGk+PGxpPuS4jeato+OBrumYsuatouOBqOWuieWFqOOBrueiuuS/nTwvbGk+PGxpPuOCteODvOODk+OCueOBrue2reaMgeOBqOaUueWWhDwvbGk+PGxpPuazleS7pOOBq+OCguOBqOOBpeOBj+WvvuW/nDwvbGk+PC91bD4KPGgyPjMuIOaxuua4iOOBruaDheWgsTwvaDI+PHA+5rG65riI44Gr44GvU3RyaXBl44KS5L2/44GE44G+44GZ44CC44Kr44O844OJ55Wq5Y+344GvU3RyaXBl44GM566h55CG44GX44CB6YGL5Za26ICF44Gv5L+d5a2Y44GX44G+44Gb44KT44CC6Kyb5bir44G444Gu6YCB6YeR44Go44CB6Kyb5bir44Gu5pys5Lq656K66KqN44O75Y+j5bqn44Gu55m76Yyy44Gv44CBU3RyaXBlIENvbm5lY3TjgpLpgJrjgZjjgabooYzjgYTjgb7jgZnjgII8L3A+CjxoMj40LiDorJvluKvjgbjjga7mj5Dkvps8L2gyPjxwPuS6iOe0hOOBjOaIkOeri+OBl+OBn+OBqOOBjeOBr+OAgeODrOODg+OCueODs+OBruaPkOS+m+OBqOW/heimgeOBqumAo+e1oeOBruOBn+OCgeOBq+OAgeOBiuWQjeWJjeOBquOBqeOBruW/heimgeOBquaDheWgseOBoOOBkeOCkuaLheW9k+ism+W4q+OBq+S8neOBiOOBvuOBmeOAguOBneOCjOS7peWkluOBp+OBr+OAgeazleS7pOOBq+OCguOBqOOBpeOBj+WgtOWQiOOBqOOAgeOBlOacrOS6uuOBruWQjOaEj+OBjOOBguOCi+WgtOWQiOOCkumZpOOBjeOAgeesrOS4ieiAheOBq+aPkOS+m+OBl+OBvuOBm+OCk+OAgjwvcD4KPGgyPjUuIOWklumDqOOCteODvOODk+OCuTwvaDI+PHA+44K144O844OT44K544Gu5o+Q5L6b44Gu44Gf44KB44CBU3RyaXBl44CBQ2xvdWRmbGFyZeOBquOBqeOBruWklumDqOOCteODvOODk+OCueOCkuS9v+OBhOOBvuOBmeOAguOBk+OCjOOCieOBruOCteODvOODk+OCueOBq+OCiOOCiuOAgeaXpeacrOOBruWkluOBp+aDheWgseOBjOaJseOCj+OCjOOCi+OBk+OBqOOBjOOBguOCiuOBvuOBmeOAgjwvcD4KPGgyPjYuIOWBpeW6t+OBq+mWouOBmeOCi+aDheWgsTwvaDI+PHA+5L2T6Kq/44Gr6Zai44GZ44KL5oOF5aCx44KS44GK5Ly644GE44GZ44KL44Go44GN44Gv44CB5b+F6KaB44Gq56+E5Zuy44Gr44Go44Gp44KB44CB5rOV5Luk44Gr5b6T44Gj44Gm5Y+W44KK5omx44GE44G+44GZ44CCPC9wPgo8aDI+Ny4g5L+d5a2Y5pyf6ZaTPC9oMj48dWw+PGxpPuS8muWToeaDheWgse+8mumAgOS8muOBvuOBp++8iOmAgOS8muW+jOOBr+OAgeazleS7pOS4iuW/heimgeOBquOCguOBruOCkumZpOOBjeWJiumZpOOBl+OBvuOBme+8iTwvbGk+PGxpPuaxuua4iOODu+eyvueul+OBruiomOmMsuOAgeism+W4q+OBruWlkee0hO+8mjflubQ8L2xpPjxsaT7liKnnlKjogIXjgajorJvluKvjga7plpPjga7jg6Hjg4Pjgrvjg7zjgrjvvJrmnIDlvozjga7jgoTjgorlj5bjgorjgYvjgoky5bm0PC9saT48L3VsPgo8aDI+OC4g5a6J5YWo566h55CGPC9oMj48cD7kuI3mraPjgqLjgq/jgrvjgrnjgIHmvI/jgYjjgYTjgIHntJvlpLHjgpLpmLLjgZDjgZ/jgoHjgIHjgqLjgq/jgrvjgrnjga7liLbpmZDjgarjganjgIHlv4XopoHjgarlr77nrZbjgpLjgajjgorjgb7jgZnjgII8L3A+CjxoMj45LiBDb29raWXjgarjgak8L2gyPjxwPuODreOCsOOCpOODs+OBrue2reaMgeOAgeWuieWFqOOBrueiuuS/neOAgeWIqeeUqOeKtuazgeOBruaKiuaPoeOBruOBn+OCgeOAgUNvb2tpZeOBquOBqeOCkuS9v+OBhuOBk+OBqOOBjOOBguOCiuOBvuOBmeOAgjwvcD4KPGgyPjEwLiDplovnpLrjg7voqILmraPjg7vliKnnlKjlgZzmraI8L2gyPjxwPuOBlOacrOS6uuOBi+OCieOBruOBlOiri+axguOBq+OBr+OAgeacrOS6uueiuuiqjeOBruOBhuOBiOOAgeazleS7pOOBq+W+k+OBo+OBpuWvvuW/nOOBl+OBvuOBmeOAgjwvcD4KPGgyPjExLiDlpInmm7Q8L2gyPjxwPuOBk+OBruODneODquOCt+ODvOOCkuWkieabtOOBmeOCi+OBqOOBjeOBr+OAgeWGheWuueOBqOmBqeeUqOaXpeOCkuOBiuefpeOCieOBm+OBl+OBvuOBmeOAgjwvcD4KPGgyPjEyLiDjgYrllY/jgYTlkIjjgo/jgZs8L2gyPjxwPldFQkxBVk/jgIDku6PooajogIXvvJrlrq7nlLAg57W1576OPGJyPuOAkjEwNC0wMDYxIOadseS6rOmDveS4reWkruWMuumKgOW6pzHkuIHnm64xMi00IE4mYW1wO0UgQkxEIDZGPGJyPumbu+ipse+8mjA3MC0yMzk1LTkzNjXvvIjlubPml6UgMTA6MDDjgJwxNjowMOOAgeWcn+aXpeelneaXpeOCkumZpOOBj++8iTxicj7jg6Hjg7zjg6vvvJppbmZvQHdlYmxhdm8tdG9reW8uY29tPC9wPjxmb290ZXI+6YGL5Za277yaV0VCTEFWTyDvvI8gTGluZW48YnI+5Yi25a6a5pel77yaMjAyNuW5tDEy5pyIMjXml6U8YnI+6YGp55So5pel77yaMjAyNuW5tDEy5pyIMjXml6U8L2Zvb3Rlcj48L21haW4+PC9ib2R5PjwvaHRtbD4K"]};
const RESPONSE_HEADERS={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const qaText=(body,status=200,headers={})=>new Response(body,{status,headers:{...RESPONSE_HEADERS,...headers}});
const staticAssets={fetch(req){
 const path=new URL(req.url).pathname;
 if(!['GET','HEAD'].includes(req.method))return qaText('Not found',404);
 if(/^\/(?:app|booking|lessons|schedule|my-bookings|instructor)\/?$/.test(path))return qaText(null,302,{Location:path.replace(/\/$/,'')+'.html'});
 const item=QA_ASSETS[path==='/'?'/index.html':path];
 if(!item)return qaText('Not found',404);
 if(req.method==='GET'&&['/app.html','/booking.html','/instructor-dashboard.html'].includes(path)){
  const html=new TextDecoder().decode(Uint8Array.from(atob(item[1]),x=>x.charCodeAt(0)));
  const kind=['/app.html','/booking.html'].includes(path)?'terms':'contract-instructor';
  const label=kind==='terms'?'利用規約への同意・控え':'講師契約の電子署名・控え';
  const link='<div style="padding:14px;text-align:center"><a href="/legal-contract.html?kind='+kind+'">'+label+'</a></div>';
  return qaText(html.replace(/<\/body>/i,link+'</body>'),200,{'Content-Type':item[0]});
 }
 return qaText(req.method==='HEAD'?null:Uint8Array.from(atob(item[1]),x=>x.charCodeAt(0)),200,{'Content-Type':item[0]});
}};
// Live sale acceptance is separate from existing-contract support, already-paid events and the refund queue.
// A closed production site may temporarily admit exactly one authenticated customer for a supervised pilot.
async function pilotMember(req,env,now=Math.floor(Date.now()/1000)){
  if(env.LINEN_LIVE_ACCEPTANCE_ENABLED!=='false'||typeof env.LINEN_LIVE_PILOT!=='string')return false;
  try{
    const p=JSON.parse(env.LINEN_LIVE_PILOT);
    if(!p||Array.isArray(p)||Object.keys(p).sort().join(',')!=='ends_at,member_id,starts_at')return false;
    if(!Number.isSafeInteger(p.member_id)||p.member_id<=0||!Number.isSafeInteger(p.starts_at)||!Number.isSafeInteger(p.ends_at)||
       p.starts_at<=0||p.starts_at>now||p.ends_at<=now||p.ends_at-p.starts_at>3600)return false;
    const u=await core.currentUser(req,env);
    return u?.role==='customer'&&u.id===p.member_id;
  }catch{return false;}
}
const ADMIN_RECOVERY_ROUTES=new Set(['/admin.html','/admin.js','/api/admin/monthly-credit-return','/api/admin/lesson-not-held','/api/admin/refunds-stopped']);
const MEMBER_RECOVERY_ASSETS=new Set(['/app','/app/','/app.html','/app.js']);
// Signing and signed-only approval do not require Stripe credentials or sales opening.
// Do not fall back to the old unsigned approval path when payment setup is incomplete.
const LEGAL_RECOVERY_ROUTES=new Set(['/instructor','/instructor/','/instructor.html','/instructor.js',
 '/legal-contract.html','/legal-qa-panel.js','/api/legal/document','/api/legal/assent','/api/legal/copy','/api/legal/history',
 '/api/admin/instructors/review']);
export default { async fetch(req,env){
 const url=new URL(req.url),path=url.pathname,method=req.method;
 if(url.origin!==PRODUCTION_ORIGIN||path.startsWith('/__qa'))return qaText('Not found',404);
 const intakeRoute=['/api/register','/api/instructor/apply'].includes(path);
 if(intakeRoute)return productionIntake.fetch(req,env);
 const configurationReady=liveEnvironmentComplete(env,url.origin);
 const adminRecovery=ADMIN_RECOVERY_ROUTES.has(path),memberRecovery=MEMBER_RECOVERY_ASSETS.has(path),legalRecovery=LEGAL_RECOVERY_ROUTES.has(path);
 const dbReady=(configurationReady||adminRecovery||memberRecovery)&&await liveDatabaseReady(env);
 const active=configurationReady&&dbReady;
 const wantsSales=env.LINEN_LIVE_ACCEPTANCE_ENABLED==='true';
 const validLegalRef=legalRefReady(env);
 if(wantsSales&&!validLegalRef)warnLiveNames('linen_live_config_missing_or_invalid',['LINEN_PRODUCTION_LEGAL_APPROVAL_REF']);
 const publicSales=active&&wantsSales&&validLegalRef;
 const pilotSales=active&&validLegalRef&&!publicSales&&await pilotMember(req,env);
 const salesOpen=publicSales||pilotSales;
 if(!active&&!legalRecovery&&!((adminRecovery||memberRecovery)&&dbReady)){
  if(path.startsWith('/api/linen-subscription/')||path.startsWith('/api/linen-single/'))
   return Response.json({error:'本番決済は接続確認中です'},{status:503,headers:RESPONSE_HEADERS});
  return productionIntake.fetch(req,env);
 }
 if(!salesOpen){
  if((method==='POST'&&['/api/bookings','/api/linen-single/checkout','/api/linen-subscription/checkout','/api/linen-monthly/book','/api/linen-unlimited/book'].includes(path))||
     ['/api/lessons','/api/lesson-detail','/api/availability','/api/instructors','/api/instructor-detail','/api/linen-options'].includes(path))
   return Response.json({error:'レッスンの購入・月額・無料体験の申込みは準備中です。',state:'preparing'},{status:503,headers:RESPONSE_HEADERS});
  // Serve the integrated member screen (contract status, cancel, card return) even while new sales are closed.
  if(!legalRecovery&&!path.startsWith('/api/')&&!['/app','/app/','/app.html','/app.js','/my-bookings','/my-bookings/','/my-bookings.html','/admin.html','/admin.js'].includes(path))return productionIntake.fetch(req,env);
 }
 // Provide no test keys, fixed Stripe price IDs, QA payment/refund options or QA access data to core.
 const legalRef=env.LINEN_PRODUCTION_LEGAL_APPROVAL_REF;
 const assets={async fetch(request){
  const response=await staticAssets.fetch(request);
  if(response.status!==404||!env.ASSETS||!['GET','HEAD'].includes(request.method))return response;
  const path=new URL(request.url).pathname;
  if(!/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.(?:html|js|css|png|jpg|jpeg|webp|gif|ico|svg|woff2)$/i.test(path))return response;
  return env.ASSETS.fetch(request);
 }};
 const e={DB:env.DB,ASSETS:assets,RESEND_API_KEY:env.RESEND_API_KEY,EMAIL_FROM:env.EMAIL_FROM,
  LINEN_LIVE_ACCEPTANCE_ENABLED:salesOpen?'true':'false',
  LINEN_PRODUCTION_LEGAL_APPROVAL_REF:validLegalRef?legalRef:undefined};
 if(active){
  for(const k of ['LINEN_STRIPE_LIVE_ORIGIN','LINEN_SINGLE_STRIPE_KEY','LINEN_MONTHLY_STRIPE_KEY',
   'LINEN_SINGLE_STRIPE_WEBHOOK','LINEN_MONTHLY_STRIPE_WEBHOOK_SECRET','LINEN_MONTHLY_LIVE_PRICE_3300',
   'LINEN_MONTHLY_LIVE_PRICE_16280','LINEN_MONTHLY_LIVE_UNLIMITED_INTEGRATION_ID',
   'LINEN_MONTHLY_LIVE_CARD_INTEGRATION_ID','LINEN_SINGLE_LIVE_CANCEL_SECRET','LINEN_MONTHLY_LIVE_LEGACY_PLANS',
   'LINEN_STRIPE_LIVE_ACCOUNT_ID'])e[k]=env[k];
  e[LIVE_ROUTE_READY]=true;
 }
 const res=await core.fetch(req,e);
 const headers=new Headers(res.headers);
 for(const [k,v] of Object.entries(RESPONSE_HEADERS))headers.set(k,v);
 return new Response(res.body,{status:res.status,headers});
},
async scheduled(_event,env){
 // Refund retries continue while new sales are stopped. No settlement or transfer dispatcher.
 if(!liveEnvironmentComplete(env,PRODUCTION_ORIGIN)||!await liveDatabaseReady(env))return;
 const e={...env,[LIVE_ROUTE_READY]:true};
 if(!await verifyLiveStripeAccount(e,'LINEN_SINGLE_STRIPE_KEY'))return;
 try{await QA_C.processRefunds(e);}catch{console.error('linen_live_cancel_refund_retry');}
 try{await QA_S.processLateRefunds(e);}catch{console.error('linen_live_late_refund_retry');}
 if(e.LINEN_LIVE_ACCEPTANCE_ENABLED!=='true'){
  if(await verifyLiveStripeAccount(e,'LINEN_MONTHLY_STRIPE_KEY')){
   console.info('linen_monthly_account_check_ok');
   for(const [name,amount] of [['LINEN_MONTHLY_LIVE_PRICE_3300',3300],['LINEN_MONTHLY_LIVE_PRICE_16280',16280]]){
    let ok=false;
    try{
     const res=await fetch('https://api.stripe.com/v1/prices/'+e[name],{method:'GET',headers:{Authorization:'Bearer '+e.LINEN_MONTHLY_STRIPE_KEY},redirect:'error',signal:AbortSignal.timeout(8000)});
     if(res.ok){const p=await res.json();ok=p?.object==='price'&&p.id===e[name]&&p.active===true&&p.livemode===true&&p.currency==='jpy'&&p.unit_amount===amount&&p.recurring?.interval==='month'&&p.recurring?.interval_count===1;}
    }catch{}
    console.info('linen_monthly_price_check',name,ok?'ok':'failed');
   }
  }
 }
}};
