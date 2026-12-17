const $=s=>document.querySelector(s); let accounts=[];
const q=()=>`?org=${$('#org').value}`;
const money=(m,c)=>(m/100).toLocaleString(undefined,{minimumFractionDigits:2})+' '+c;
function say(t,ok){const m=$('#msg');m.textContent=t;m.className=ok?'ok':'err'}
async function api(url,opts){const r=await fetch(url,opts);const j=await r.json();if(!r.ok)throw new Error(j.error);return j}
const post=(url,body)=>api(url+q(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});

async function load(){
  accounts=await api('/api/accounts'+q());
  $('#accts').innerHTML=accounts.map(a=>`<tr><td>${a.id}</td><td>${a.owner}</td><td>${a.currency}</td><td>${money(a.balance,a.currency)}</td><td>${a.org}</td>
   <td><button onclick="issue('${a.id}')">+ Fund</button></td></tr>`).join('');
  const opts=accounts.map(a=>`<option value="${a.id}">${a.id} (${a.currency})</option>`).join('');
  for(const s of ['#from','#to','#histAcct']){const v=$(s).value;$(s).innerHTML=opts;if(v)$(s).value=v}
  if(accounts.length>1&&$('#to').value===$('#from').value)$('#to').selectedIndex=1;
  quote();history();
}
async function quote(){
  const f=accounts.find(a=>a.id===$('#from').value),t=accounts.find(a=>a.id===$('#to').value),amt=+$('[name=amount]').value;
  if(!f||!t){return}
  if(f.currency===t.currency){$('#quote').textContent='Same currency: no conversion.';return}
  try{const fx=await api(`/api/fx/${f.currency}/${t.currency}${q()}`);
    $('#quote').textContent=`Rate ${f.currency}->${t.currency}: ${fx.rate}`+(amt?`  |  recipient gets ~${(amt*fx.rate).toFixed(2)} ${t.currency}`:'')}
  catch(e){$('#quote').textContent='No FX rate for this pair.'}
}
async function history(){
  const id=$('#histAcct').value;if(!id)return;
  const h=await api(`/api/accounts/${id}/history${q()}`);
  $('#hist').innerHTML=h.map(e=>`<tr><td>${e.timestamp}</td><td title="${e.txId}">${e.txId.slice(0,10)}...</td><td>${e.account?money(e.account.balance,e.account.currency):'deleted'}</td></tr>`).join('');
}
async function issue(id){const v=prompt('Amount to issue (demo mint)?');if(!v)return;
  try{await post(`/api/accounts/${id}/issue`,{amount:Math.round(v*100)});say('Funds issued',1);load()}catch(e){say(e.message)}}
$('#newAcct').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));d.currency=d.currency.toUpperCase();
  try{await post('/api/accounts',d);say('Account created',1);e.target.reset();load()}catch(x){say(x.message)}};
$('#fx').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));
  try{await post('/api/fx',{from:d.from.toUpperCase(),to:d.to.toUpperCase(),rate:d.rate});say('FX rate set',1);e.target.reset();quote()}catch(x){say(x.message)}};
$('#send').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));
  try{const p=await post('/api/transfer',{from:d.from,to:d.to,amount:Math.round(d.amount*100)});
    say(`Sent ${money(p.amountSent,p.currencySent)}, received ${money(p.amountReceived,p.currencyReceived)} (tx ${p.id.slice(0,10)}...)`,1);load()}catch(x){say(x.message)}};
for(const s of ['#org'])$(s).onchange=load;
for(const s of ['#from','#to'])$(s).onchange=quote;
$('[name=amount]').oninput=quote;$('#histAcct').onchange=history;
load().catch(e=>say(e.message));
