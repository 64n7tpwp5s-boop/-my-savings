(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const END_MONTH = "2030-03";
  const fmt = (n) => new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 }).format(Number(n || 0));
  const monthNow = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; };
  const monthLabel = (m) => { const [y, mo] = m.split("-"); return `${y}年${Number(mo)}月`; };
  const monthIndex = (m) => { const [y, mo] = m.split("-").map(Number); return y*12+mo-1; };
  const monthFromIndex = (i) => `${Math.floor(i/12)}-${String(i%12+1).padStart(2,"0")}`;
  const validConfig = () => window.MY_SAVINGS_CONFIG && /^https:\/\/.+\.supabase\.co$/.test(window.MY_SAVINGS_CONFIG.SUPABASE_URL) && window.MY_SAVINGS_CONFIG.SUPABASE_ANON_KEY && !window.MY_SAVINGS_CONFIG.SUPABASE_ANON_KEY.includes("YOUR_");
  let supabase, user, records = [], settings = { starting_balance: 0, start_month: monthNow() }, selectedMonthly = 40000, editingMonth = null;

  const showToast = (msg) => { const t=$("#toast"); t.textContent=msg; t.classList.add("show"); setTimeout(()=>t.classList.remove("show"),2600); };
  const setMessage = (selector, msg, error=false) => { const el=$(selector); el.textContent=msg; el.classList.toggle("error",error); };
  const showApp = (yes) => { $("#auth-view").classList.toggle("hidden",yes); $("#app-view").classList.toggle("hidden",!yes); $("#signout-btn").classList.toggle("hidden",!yes); };
  const sortRecords = () => records.sort((a,b)=>b.month.localeCompare(a.month));
  const recordsInRange = () => records.filter(r=>r.month>=settings.start_month);
  const sumActual = () => recordsInRange().reduce((s,r)=>s+Number(r.amount),0);
  const currentBalance = () => Number(settings.starting_balance||0)+sumActual();

  async function loadData() {
    $("#sync-status").textContent="同期中…";
    const [r,s] = await Promise.all([
      supabase.from("savings_records").select("id,month,amount").eq("user_id",user.id),
      supabase.from("savings_settings").select("starting_balance,start_month").eq("user_id",user.id).maybeSingle()
    ]);
    if(r.error) throw r.error; if(s.error) throw s.error;
    records=(r.data||[]).map(x=>({...x,amount:Number(x.amount)}));
    if(s.data) settings={starting_balance:Number(s.data.starting_balance),start_month:s.data.start_month};
    else {
      const {error}=await supabase.from("savings_settings").upsert({user_id:user.id,starting_balance:0,start_month:monthNow()},{onConflict:"user_id"});
      if(error) throw error;
    }
    sortRecords(); render(); $("#sync-status").textContent="クラウド同期済み";
  }

  function forecast() {
    const now=monthNow(), start=Math.max(monthIndex(now),monthIndex(settings.start_month));
    const end=monthIndex(END_MONTH);
    let plannedMonths=0;
    for(let i=start;i<=end;i++) {
      const m=monthFromIndex(i);
      if(!records.some(r=>r.month===m)) plannedMonths++;
    }
    const planned=plannedMonths*selectedMonthly;
    return { total:currentBalance()+planned, planned, plannedMonths };
  }

  function render() {
    const actual=recordsInRange(), total=sumActual(), balance=currentBalance();
    $("#current-balance").textContent=fmt(balance);
    $("#total-saved").textContent=fmt(total);
    $("#monthly-average").textContent=fmt(actual.length?Math.round(total/actual.length):0);
    $("#record-count").textContent=`${actual.length}か月の記録`;
    $("#forecast-total").textContent=fmt(forecast().total);
    $("#forecast-current").textContent=fmt(balance);
    $("#forecast-planned").textContent=fmt(forecast().planned);
    $("#forecast-detail").textContent=`今月〜2030年3月の未記録 ${forecast().plannedMonths}か月分を月${(selectedMonthly/10000)}万円で計算。実績登録済み月は予定積立から除外。`;
    $("#history-count").textContent=`${actual.length}件`;
    renderHistory(); renderChart();
    $("#starting-balance").value=settings.starting_balance;
    $("#start-month").value=settings.start_month;
  }

  function renderHistory() {
    const list=$("#history-list"), items=recordsInRange().sort((a,b)=>b.month.localeCompare(a.month));
    if(!items.length){list.innerHTML='<div class="empty-state">まだ記録がありません。<br>最初の貯金実績を入力しましょう。</div>';return;}
    list.innerHTML=items.map(r=>`<article class="history-item"><div class="history-month"><span class="history-icon">↗</span><div><strong>${monthLabel(r.month)}</strong><small>貯金実績</small></div></div><div class="history-right"><strong>${fmt(r.amount)}</strong><div class="history-actions"><button data-edit="${r.month}" aria-label="${monthLabel(r.month)}を編集">編集</button><button data-delete="${r.month}" aria-label="${monthLabel(r.month)}を削除">削除</button></div></div></article>`).join("");
  }

  function renderChart() {
    const svg=$("#savings-chart"), empty=$("#chart-empty"), data=recordsInRange().sort((a,b)=>a.month.localeCompare(b.month));
    if(!data.length){svg.innerHTML="";empty.classList.remove("hidden");return;}
    empty.classList.add("hidden");
    let cumulative=Number(settings.starting_balance||0);
    const points=data.map(r=>{cumulative+=r.amount;return {month:r.month,value:cumulative};});
    const max=Math.max(...points.map(p=>p.value),1), min=0, left=58,right=620,top=16,bottom=178;
    const x=i=>points.length===1?(left+right)/2:left+i*(right-left)/(points.length-1);
    const y=v=>bottom-(v-min)/(max-min)*(bottom-top);
    const coords=points.map((p,i)=>`${x(i)},${y(p.value)}`).join(" ");
    const area=`${left},${bottom} ${coords} ${right},${bottom}`;
    const labels=[points[0],points[Math.floor((points.length-1)/2)],points[points.length-1]];
    svg.innerHTML=`<defs><linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#76a98c" stop-opacity=".28"/><stop offset="100%" stop-color="#76a98c" stop-opacity=".02"/></linearGradient></defs>
      <line x1="${left}" y1="${bottom}" x2="${right}" y2="${bottom}" stroke="#e5ece7"/>
      <polygon points="${area}" fill="url(#areaFill)"/><polyline points="${coords}" fill="none" stroke="#347455" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      ${points.map((p,i)=>`<circle cx="${x(i)}" cy="${y(p.value)}" r="4" fill="#347455" stroke="#fff" stroke-width="2"><title>${monthLabel(p.month)} ${fmt(p.value)}</title></circle>`).join("")}
      ${labels.map((p)=>{let i=points.indexOf(p);return `<text x="${x(i)}" y="204" text-anchor="middle" fill="#829087" font-size="12">${p.month.replace("-","/")}</text>`}).join("")}
      <text x="4" y="22" fill="#829087" font-size="11">${max>=10000?`${Math.round(max/10000)}万円`:fmt(max)}</text>`;
  }

  $("#login-form").addEventListener("submit",async e=>{
    e.preventDefault(); if(!supabase){setMessage("#auth-message","先に config.js にSupabaseの接続情報を設定してください。",true);return;}
    const email=$("#email").value.trim(); setMessage("#auth-message","ログインリンクを送信しています…");
    const {error}=await supabase.auth.signInWithOtp({email,options:{emailRedirectTo:location.href.split("#")[0]}});
    setMessage("#auth-message",error?error.message:"メールを送信しました。受信メールのリンクをこの端末で開いてください。",!!error);
  });
  $("#signout-btn").addEventListener("click",async()=>{await supabase.auth.signOut();});
  $("#record-form").addEventListener("submit",async e=>{
    e.preventDefault(); const month=$("#record-month").value, amount=Number($("#record-amount").value);
    if(!month||!Number.isSafeInteger(amount)||amount<0){setMessage("#record-message","年月と0以上の金額を入力してください。",true);return;}
    if(month<settings.start_month){setMessage("#record-message","開始年月より前の記録です。設定の開始年月を確認してください。",true);return;}
    const {error}=await supabase.from("savings_records").upsert({user_id:user.id,month,amount},{onConflict:"user_id,month"});
    if(error){setMessage("#record-message",error.message,true);return;}
    editingMonth=null;$("#record-form").reset();$("#record-month").value=monthNow();$("#save-record").textContent="記録を保存";$("#cancel-edit").classList.add("hidden");
    await loadData();setMessage("#record-message",`${monthLabel(month)}の記録を保存しました。`);
  });
  $("#cancel-edit").addEventListener("click",()=>{editingMonth=null;$("#record-form").reset();$("#record-month").value=monthNow();$("#save-record").textContent="記録を保存";$("#cancel-edit").classList.add("hidden");setMessage("#record-message","");});
  $("#history-list").addEventListener("click",async e=>{
    const edit=e.target.closest("[data-edit]"), del=e.target.closest("[data-delete]");
    if(edit){const r=records.find(x=>x.month===edit.dataset.edit);if(!r)return;editingMonth=r.month;$("#record-month").value=r.month;$("#record-amount").value=r.amount;$("#save-record").textContent="変更を保存";$("#cancel-edit").classList.remove("hidden");$("#record-month").scrollIntoView({behavior:"smooth",block:"center"});}
    if(del){const m=del.dataset.delete;if(!confirm(`${monthLabel(m)}の記録を削除しますか？`))return;const {error}=await supabase.from("savings_records").delete().eq("user_id",user.id).eq("month",m);if(error){showToast(error.message);return;}await loadData();showToast("記録を削除しました。");}
  });
  document.querySelectorAll(".forecast-option").forEach(b=>b.addEventListener("click",()=>{selectedMonthly=Number(b.dataset.monthly);document.querySelectorAll(".forecast-option").forEach(x=>x.classList.toggle("active",x===b));render();}));
  $("#settings-open").addEventListener("click",()=>$("#settings-dialog").showModal());
  $("#settings-close").addEventListener("click",()=>$("#settings-dialog").close());
  $("#settings-form").addEventListener("submit",async e=>{
    e.preventDefault();const balance=Number($("#starting-balance").value), start=$("#start-month").value;
    if(!Number.isSafeInteger(balance)||balance<0||!start){setMessage("#settings-message","正しい金額と開始年月を入力してください。",true);return;}
    if(records.some(r=>r.month<start)){setMessage("#settings-message","登録済み記録より後の開始年月には変更できません。先に該当記録を削除してください。",true);return;}
    const {error}=await supabase.from("savings_settings").upsert({user_id:user.id,starting_balance:balance,start_month:start},{onConflict:"user_id"});
    if(error){setMessage("#settings-message",error.message,true);return;}
    settings={starting_balance:balance,start_month:start};render();$("#settings-dialog").close();showToast("設定を保存しました。");
  });

  async function init() {
    $("#record-month").value=monthNow();
    if(!validConfig()){showApp(false);$("#sync-status").textContent="設定が必要";return;}
    supabase=window.supabase.createClient(window.MY_SAVINGS_CONFIG.SUPABASE_URL,window.MY_SAVINGS_CONFIG.SUPABASE_ANON_KEY);
    const {data:{session}}=await supabase.auth.getSession();
    if(session){user=session.user;try{await loadData();showApp(true);}catch(e){showApp(false);setMessage("#auth-message",`データ読み込みエラー: ${e.message}`,true);}}
    supabase.auth.onAuthStateChange(async(_event,session)=>{
      if(session){user=session.user;try{await loadData();showApp(true);}catch(e){showApp(false);setMessage("#auth-message",`データ読み込みエラー: ${e.message}`,true);}}
      else{user=null;showApp(false);$("#sync-status").textContent="未接続";}
    });
  }
  if("serviceWorker" in navigator && location.protocol.startsWith("http")) window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
  init();
})();
