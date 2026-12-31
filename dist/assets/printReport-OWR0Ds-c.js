import{_ as L}from"./firebase-lazy-B0Fxx4a-.js";import{o as M,z as T,q as W,H as F,D as B,e as j,g as O}from"./index-Q3lGCqKk.js";const C="PANDA EXPRESS #1687",w="#C8102E",H=`
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: Arial, Helvetica, sans-serif;
    font-size: 12px;
    color: #111;
    background: #fff;
    padding: 0;
  }

  /* ── Page wrapper ── */
  .report-page {
    max-width: 900px;
    margin: 0 auto;
    padding: 0 24px 32px;
  }

  /* ── Branded header ── */
  .report-header {
    background: ${w};
    color: #fff;
    padding: 12px 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 0 -24px 20px;
  }
  .report-header-store { font-size: 11px; opacity: 0.85; }
  .report-header-title { font-size: 17px; font-weight: bold; letter-spacing: 0.5px; }
  .report-header-date  { font-size: 10px; opacity: 0.8; text-align: right; }

  /* ── Section headings ── */
  h2.section-title {
    font-size: 13px;
    font-weight: bold;
    color: ${w};
    border-bottom: 1.5px solid ${w};
    padding-bottom: 4px;
    margin: 20px 0 10px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  /* ── Info grid (key:value pairs) ── */
  .info-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 20px;
    margin-bottom: 14px;
    background: #f9f9f9;
    border: 1px solid #e0e0e0;
    border-radius: 6px;
    padding: 10px 14px;
  }
  .info-row { display: flex; gap: 6px; align-items: baseline; }
  .info-label { font-weight: bold; color: #555; min-width: 130px; font-size: 11px; flex-shrink: 0; }
  .info-value { color: #111; font-size: 12px; }

  /* ── Tables ── */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0 16px;
    font-size: 11px;
  }
  thead th {
    background: #222;
    color: #fff;
    padding: 6px 8px;
    text-align: left;
    font-weight: bold;
    font-size: 10px;
    letter-spacing: 0.3px;
  }
  tbody tr:nth-child(even) { background: #f5f5f5; }
  tbody tr:nth-child(odd)  { background: #fff; }
  td {
    padding: 5px 8px;
    border-bottom: 1px solid #e8e8e8;
    vertical-align: top;
  }
  .badge {
    display: inline-block;
    padding: 1px 7px;
    border-radius: 20px;
    font-size: 10px;
    font-weight: bold;
    border: 1px solid currentColor;
  }
  .badge-red    { color: #b91c1c; background: #fee2e2; }
  .badge-orange { color: #c2410c; background: #ffedd5; }
  .badge-yellow { color: #854d0e; background: #fef9c3; }
  .badge-green  { color: #15803d; background: #dcfce7; }
  .badge-blue   { color: #1d4ed8; background: #dbeafe; }
  .badge-gray   { color: #374151; background: #f3f4f6; }

  /* ── Summary stats row ── */
  .stats-row {
    display: flex;
    gap: 12px;
    margin-bottom: 16px;
    flex-wrap: wrap;
  }
  .stat-box {
    flex: 1;
    min-width: 100px;
    border: 1px solid #e0e0e0;
    border-radius: 6px;
    padding: 8px 12px;
    text-align: center;
    background: #f9f9f9;
  }
  .stat-value { font-size: 20px; font-weight: bold; color: #111; }
  .stat-label { font-size: 10px; color: #666; margin-top: 2px; }

  /* ── Legend ── */
  .legend {
    background: #fffde7;
    border: 1px solid #fde68a;
    border-radius: 6px;
    padding: 8px 12px;
    margin-top: 12px;
  }
  .legend-title { font-weight: bold; font-size: 11px; color: #555; margin-bottom: 5px; }
  .legend-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 2px 16px;
  }
  .legend-item { font-size: 10px; color: #555; }
  .legend-key  { font-weight: bold; color: #111; }

  /* ── Sub-label (added by, logged by) ── */
  .sub-label { font-size: 10px; color: #888; font-style: italic; margin-top: 2px; }

  /* ── Stars ── */
  .stars { color: #f59e0b; letter-spacing: 1px; }

  /* ── Discipline callout ── */
  .discipline-box {
    border: 1.5px solid #fca5a5;
    background: #fff7f7;
    border-radius: 6px;
    padding: 8px 12px;
    margin: 10px 0;
    font-size: 11px;
  }
  .discipline-box.green  { border-color: #86efac; background: #f0fff4; }
  .discipline-box.yellow { border-color: #fde68a; background: #fffde7; }
  .discipline-box.orange { border-color: #fdba74; background: #fff7ed; }

  /* ── Footer ── */
  .report-footer {
    margin-top: 28px;
    padding-top: 10px;
    border-top: 1px solid #ddd;
    font-size: 10px;
    color: #888;
    display: flex;
    justify-content: space-between;
  }

  /* ── Close-tab button (screen only, hidden when printing) ── */
  .close-tab-bar {
    position: fixed;
    bottom: 0; left: 0; right: 0;
    background: #1f2937;
    color: #fff;
    padding: 12px 20px;
    display: none;          /* hidden until afterprint fires */
    align-items: center;
    justify-content: space-between;
    z-index: 9999;
    font-family: Arial, sans-serif;
    font-size: 14px;
  }
  .close-tab-bar.visible { display: flex; }
  .close-tab-btn {
    background: ${w};
    color: #fff;
    border: none;
    border-radius: 8px;
    padding: 8px 20px;
    font-size: 14px;
    font-weight: bold;
    cursor: pointer;
    font-family: Arial, sans-serif;
  }
  .close-tab-btn:hover { background: #a50d27; }

  /* ── Print media ── */
  @media print {
    .close-tab-bar { display: none !important; }
    .no-print { display: none !important; }
    body { padding: 0; }
    .report-header { margin: 0 0 16px; }
    @page { margin: 14mm 12mm; }
  }
`,U=`
  function showCloseBar() {
    var bar = document.getElementById('close-tab-bar');
    if (bar) bar.classList.add('visible');
  }
  window.addEventListener('afterprint', showCloseBar);
  // Fallback: show after 3 s in case afterprint never fires (some browsers)
  setTimeout(showCloseBar, 3000);
  document.getElementById('close-tab-btn')
    .addEventListener('click', function() { window.close(); });
`;function N({title:e,subtitle:n="",html:s,autoPrint:c=!0}){const g=new Date,b=g.toLocaleDateString("en-US",{weekday:"long",year:"numeric",month:"long",day:"numeric"}),x=g.toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"}),v=`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${C} — ${e}</title>
  <style>${H}</style>
</head>
<body>

<!-- Close-tab bar (shown after print) -->
<div class="close-tab-bar" id="close-tab-bar">
  <span>✅ Report ready. You can close this tab to return to the app.</span>
  <button class="close-tab-btn" id="close-tab-btn">← Close Tab</button>
</div>

<div class="report-page">

  <!-- Branded header -->
  <div class="report-header">
    <div>
      <div class="report-header-store">${C}</div>
      <div class="report-header-title">${e}</div>
      ${n?`<div class="report-header-store" style="margin-top:2px">${n}</div>`:""}
    </div>
    <div class="report-header-date">
      ${b}<br/>${x}<br/>Panda Manager Hub
    </div>
  </div>

  <!-- Report content -->
  ${s}

  <!-- Footer -->
  <div class="report-footer">
    <span>${C} — Panda Manager Hub</span>
    <span>Printed: ${b} ${x}</span>
  </div>

</div>

<script>
  ${U}
  ${c?'window.addEventListener("load", function(){ window.print(); });':""}
<\/script>
</body>
</html>`,r=window.open("","_blank");if(!r){M("Popup blocked — please allow popups for this site to print reports.",{type:"warning"});return}r.document.write(v),r.document.close()}function G(e){return`<div class="stats-row">${e.map(n=>`
    <div class="stat-box">
      <div class="stat-value">${n.value}</div>
      <div class="stat-label">${n.label}</div>
    </div>`).join("")}</div>`}function V(e){return`<div class="info-grid">${e.map(([n,s])=>`
    <div class="info-row">
      <span class="info-label">${n}:</span>
      <span class="info-value">${s||"—"}</span>
    </div>`).join("")}</div>`}function J(e,n=5){const s="★".repeat(Math.round(e)),c="☆".repeat(n-Math.round(e));return`<span class="stars">${s}${c}</span> ${e}/${n}`}function q(e,n="gray"){return`<span class="badge badge-${n}">${e}</span>`}function Q(e){return e<2?"green":e<4?"blue":e<6?"yellow":e<8?"orange":"red"}function Z(e){return e<2?"Good Standing":e<4?"Coaching":e<6?"First Written Warning":e<8?"Final Written Warning":"Termination Eligible"}function K(e,n){const s=new Date;function c(t){return O(t)}function g(t){const o={tardiness:"⏰ Tardiness",early_departure:"🚪 Early Departure",absence:"🚫 Absence",protected:"🛡️ Protected (0 pts)",emergency:"🏥 Emergency (0 pts)"};return t.categoryId&&o[t.categoryId]?o[t.categoryId]:t.type||"Unknown"}function b(t){const o={tardy_minor:"Minor (1–30 min late)",tardy_moderate:"Moderate (31–60 min late)",tardy_severe:"Severe (60+ min late)",early_partial:"Left early (with notice)",early_walkout:"Left early (without notice)",absence_excused:"Excused absence",absence_unexcused:"Unexcused absence",absence_noshow:"No-Show (no contact)",protected_fmla:"FMLA / Medical Leave",protected_jury:"Jury Duty",protected_military:"Military Service",protected_bereavement:"Bereavement",protected_healthcode:"Health Code Related",protected_other:"Other Protected",emergency_medical:"Medical Emergency",emergency_accident:"Accident / Police Report",emergency_family:"Family Emergency",emergency_discretion:"Manager Discretion Waiver"};return t.subtypeId&&o[t.subtypeId]?o[t.subtypeId]:t.type||"—"}function x(t){return t<2?{bg:"#f0fff4",border:"#86efac",text:"#15803d",label:"✅ Good Standing"}:t<4?{bg:"#eff6ff",border:"#93c5fd",text:"#1d4ed8",label:"💬 Coaching"}:t<6?{bg:"#fefce8",border:"#fde047",text:"#854d0e",label:"📋 First Written Warning"}:t<8?{bg:"#fff7ed",border:"#fdba74",text:"#c2410c",label:"⚠️ Final Written Warning"}:{bg:"#fff1f2",border:"#fca5a5",text:"#b91c1c",label:"🔴 Termination Eligible"}}const v=n.filter(t=>t.associateId===e.id).sort((t,o)=>{const p=T(t.date),f=T(o.date);return((f==null?void 0:f.getTime())||0)-((p==null?void 0:p.getTime())||0)}),r=W(n,e.id),$=F(n,e.id),u=B(n,e.id),d=u.recovery;u.days;const _=u.label,a=j(n,e.id),l=x(a),I=s.toLocaleDateString("en-US",{year:"numeric",month:"long",day:"numeric"}),S=r.length===0?'<tr><td colspan="5" style="text-align:center;color:#888;padding:16px">No incidents in the past 6 months ✅</td></tr>':r.map(t=>{const o=c(t),p=o===0,f=p?"#15803d":o>=3?"#b91c1c":o>=2?"#c2410c":o>=1?"#854d0e":"#1d4ed8",i=p?"#f0fff4":o>=3?"#fee2e2":o>=2?"#ffedd5":o>=1?"#fefce8":"#eff6ff";return`<tr>
          <td>${t.date||""}${t.time?'<br/><span style="font-size:10px;color:#888">'+t.time+"</span>":""}</td>
          <td>${g(t)}</td>
          <td>${b(t)}</td>
          <td>${t.reason||"—"}</td>
          <td style="text-align:center">
            <span style="display:inline-block;padding:2px 8px;border-radius:20px;font-weight:bold;font-size:11px;background:${i};color:${f}">
              ${p?"0 pts":"+"+o+" pt"+(o!==1?"s":"")}
            </span>
          </td>
        </tr>`}).join(""),k=new Set(r.map(t=>t.id)),A=v.filter(t=>!k.has(t.id)),R=A.length>0?`
    <h2 class="section-title" style="color:#999;border-color:#ddd">Expired Records (older than 6 months — 0 pts)</h2>
    <table>
      <thead><tr>
        <th>Date</th><th>Category</th><th>Type</th><th style="width:60px">Original Pts</th>
      </tr></thead>
      <tbody>
        ${A.map(t=>`<tr style="color:#aaa">
          <td>${t.date||""}</td>
          <td>${g(t)}</td>
          <td>${b(t)}</td>
          <td style="text-align:center"><span style="text-decoration:line-through">${c(t)} pts</span></td>
        </tr>`).join("")}
      </tbody>
    </table>`:"",z=`
    <!-- Associate info -->
    <div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;padding:12px 16px;background:#f9f9f9;border:1px solid #e0e0e0;border-radius:8px">
      <div style="width:52px;height:52px;background:${w};border-radius:12px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:24px;font-weight:bold;flex-shrink:0">
        ${(e.name||"?")[0].toUpperCase()}
      </div>
      <div>
        <div style="font-size:16px;font-weight:bold;color:#111">${e.name||"Unknown"}</div>
        <div style="font-size:11px;color:#666;margin-top:2px">
          ${e.position||"Team Member"} &nbsp;·&nbsp;
          Emp ID: ${e.employeeId||"—"} &nbsp;·&nbsp;
          Hire Date: ${e.hireDate||"—"}
        </div>
        <div style="font-size:11px;color:#666;margin-top:1px">
          Status: <strong>${(e.status||"active").charAt(0).toUpperCase()+(e.status||"active").slice(1)}</strong>
        </div>
      </div>
    </div>

    <!-- Current standing card -->
    <div style="border:2px solid ${l.border};background:${l.bg};border-radius:10px;padding:14px 18px;margin-bottom:16px">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
        <div>
          <div style="font-size:11px;font-weight:bold;color:#555;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Current Standing — 6-Month Rolling Window</div>
          <div style="font-size:22px;font-weight:bold;color:${l.text}">${l.label}</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:28px;font-weight:bold;color:${l.text}">${a} <span style="font-size:14px">pts</span></div>
          ${d>0?`<div style="font-size:11px;color:#15803d;font-weight:bold">Raw ${$} pts − ${d} recovery = ${a} pts</div>`:""}
        </div>
      </div>
      <div style="margin-top:10px;padding-top:10px;border-top:1px solid ${l.border};font-size:11px;color:${l.text}">
        🕐 <strong>Clean streak:</strong> ${_}
      </div>
    </div>

    <!-- Required action box (only if discipline > Good Standing) -->
    ${a>=2?`
    <div style="border:1.5px solid #fca5a5;background:#fff7f7;border-radius:8px;padding:10px 14px;margin-bottom:16px;font-size:11px">
      <div style="font-weight:bold;color:#b91c1c;margin-bottom:4px">⚠️ Required Action</div>
      <div style="color:#374151">
        ${a>=8?"Associate is <strong>eligible for termination</strong> per PX attendance policy. Contact HR immediately.":a>=6?"A <strong>Final Written Warning</strong> must be issued and documented.":a>=4?"A <strong>First Written Warning</strong> must be issued and documented.":"Schedule a <strong>coaching conversation</strong> and document it in the work file."}
      </div>
    </div>`:""}

    <!-- 6-month incident log -->
    <h2 class="section-title">Attendance Incidents — Past 6 Months (${r.length} record${r.length!==1?"s":""})</h2>
    <table>
      <thead><tr>
        <th style="width:90px">Date</th>
        <th style="width:140px">Category</th>
        <th>Specific Type</th>
        <th>Reason</th>
        <th style="width:70px;text-align:center">Points</th>
      </tr></thead>
      <tbody>${S}</tbody>
    </table>

    ${R}

    <!-- Discipline scale -->
    <h2 class="section-title">PX Attendance Point System — How It Works</h2>
    <table>
      <thead><tr><th>Points</th><th>Standing</th><th>Action Required</th></tr></thead>
      <tbody>
        <tr><td>0 – 1.9</td><td>✅ Good Standing</td><td>No action required</td></tr>
        <tr><td>2 – 3.9</td><td>💬 Coaching</td><td>Verbal coaching conversation with manager</td></tr>
        <tr><td>4 – 5.9</td><td>📋 First Written Warning</td><td>Written warning issued and signed</td></tr>
        <tr><td>6 – 7.9</td><td>⚠️ Final Written Warning</td><td>Final written warning issued and signed</td></tr>
        <tr><td>8+</td><td>🔴 Termination Eligible</td><td>Eligible for termination per PX policy</td></tr>
      </tbody>
    </table>

    <div class="legend">
      <div class="legend-title">Point Values by Incident Type</div>
      <div class="legend-grid">
        <div class="legend-item">⏰ Tardiness Minor (1–30 min): <strong>0.5 pt</strong></div>
        <div class="legend-item">⏰ Tardiness Moderate (31–60 min): <strong>1.0 pt</strong></div>
        <div class="legend-item">⏰ Tardiness Severe (60+ min): <strong>1.5 pts</strong></div>
        <div class="legend-item">🚪 Early Departure (with notice): <strong>1.0 pt</strong></div>
        <div class="legend-item">🚪 Early Departure (no notice): <strong>2.0 pts</strong></div>
        <div class="legend-item">🚫 Excused Absence: <strong>1.0 pt</strong></div>
        <div class="legend-item">🚫 Unexcused Absence: <strong>2.0 pts</strong></div>
        <div class="legend-item">🚫 No-Show (no contact): <strong>3.0 pts</strong></div>
        <div class="legend-item">🛡️ FMLA / Jury / Military / Bereavement: <strong>0 pts</strong></div>
        <div class="legend-item">🏥 Emergency (with documentation): <strong>0 pts</strong></div>
        <div class="legend-item">♻️ 60-day clean streak: <strong>−0.5 pt recovery</strong></div>
        <div class="legend-item">♻️ 120-day clean streak: <strong>−1.0 pt recovery</strong></div>
        <div class="legend-item" style="grid-column:1/-1;color:#888">All points expire after 6 months on a rolling basis.</div>
      </div>
    </div>

    <!-- Signature / acknowledgment block -->
    <div style="margin-top:28px;border:1.5px solid #e0e0e0;border-radius:8px;padding:16px 20px">
      <div style="font-weight:bold;font-size:12px;color:#555;margin-bottom:14px;text-transform:uppercase;letter-spacing:0.4px">
        Associate Acknowledgment
      </div>
      <p style="font-size:11px;color:#555;margin-bottom:18px">
        I acknowledge that I have reviewed my attendance record for the past 6 months and understand my current standing
        under the Panda Express Attendance Point System. I understand the point values, the progressive discipline scale,
        and the recovery bonus for incident-free periods.
      </p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px">
        <div>
          <div style="border-bottom:1px solid #333;margin-bottom:4px;height:28px"></div>
          <div style="font-size:10px;color:#888">Associate Signature &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Date: _______________</div>
        </div>
        <div>
          <div style="border-bottom:1px solid #333;margin-bottom:4px;height:28px"></div>
          <div style="font-size:10px;color:#888">Manager Signature &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Date: _______________</div>
        </div>
      </div>
      <div style="margin-top:14px">
        <div style="border-bottom:1px solid #333;margin-bottom:4px;height:24px"></div>
        <div style="font-size:10px;color:#888">Manager Printed Name &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Title: _______________</div>
      </div>
    </div>
  `;N({title:`Attendance Review — ${e.name||"Associate"}`,subtitle:`Printed ${I} · 6-Month Rolling Window`,html:z})}async function ee(e,n={}){const{COMPETENCIES:s,ALSO_CONSIDER:c,AVAILABILITY_DAYS:g,INTERVIEW_STEPS:b,IMPERMISSIBLE_WARNING:x,ratingLabel:v,scoreInterview:r}=await L(async()=>{const{COMPETENCIES:i,ALSO_CONSIDER:m,AVAILABILITY_DAYS:y,INTERVIEW_STEPS:h,IMPERMISSIBLE_WARNING:E,ratingLabel:P,scoreInterview:D}=await import("./interviewContent-XMDIX7hR.js");return{COMPETENCIES:i,ALSO_CONSIDER:m,AVAILABILITY_DAYS:y,INTERVIEW_STEPS:h,IMPERMISSIBLE_WARNING:E,ratingLabel:P,scoreInterview:D}},[]),$=e.ratings||{},u=e.starNotes||{},d=r($),_=e.candidateName||n.name||"Candidate",a=e.position||n.position||"—",l=e.region||n.region||"—",I=e.interviewerName||e.createdBy&&e.createdBy.name||"—",S=e.date||"—",k=n.availability||{},A=g.map(i=>`<div class="info-row"><span class="info-label">${i.label}:</span><span class="info-value">${k[i.key]||"—"}</span></div>`).join(""),R=k.openSchedule?"Yes":"No",z=s.map(i=>{const m=Number($[i.key])||0,y=m>0?`${m}/5 — ${v(m)}`:"—",h=i.questions.map(P=>`<li style="margin-bottom:3px">${P}</li>`).join(""),E=(u[i.key]||"").trim();return`<tr>
      <td style="width:150px;font-weight:bold;vertical-align:top">${i.label}<div style="margin-top:6px;font-weight:bold;color:#b91c1c">${y}</div></td>
      <td style="width:300px;vertical-align:top"><ul style="margin-left:14px;font-size:10px;color:#444">${h}</ul></td>
      <td style="vertical-align:top;white-space:pre-wrap">${E?E.replace(/</g,"&lt;"):'<span style="color:#aaa">—</span>'}</td>
    </tr>`}).join(""),t=d.recommend?"green":"red",o=d.count===0?"Not Scored":d.recommendation,p=b.map((i,m)=>{const y=i.points.length?`<ul style="margin:2px 0 0 16px;font-size:10px;color:#555">${i.points.map(h=>`<li>${h.replace(/</g,"&lt;")}</li>`).join("")}</ul>`:"";return`<li style="margin-bottom:4px"><strong>Step ${m+1}: ${i.title}</strong>${y}</li>`}).join(""),f=`
    ${V([["Candidate Name",_],["Position Applying For",a],["Region",l],["Interviewer Name",I],["Interview Date",S],["Open Schedule",R]])}

    <h2 class="section-title">Interview Process — 6 Steps</h2>
    <ol style="margin-left:16px;font-size:11px;color:#333">${p}</ol>

    <div class="discipline-box red">
      <strong>Reminder:</strong> ${x}
    </div>

    <h2 class="section-title">Availability</h2>
    <div class="info-grid">${A}</div>

    ${G([{value:d.total,label:"Evaluation Total"},{value:d.averageText,label:"Average (of "+(d.count||0)+")"},{value:o,label:"Decision"}])}

    <div class="discipline-box ${t}">
      <strong>Decision Rule:</strong> Average ≥ 3 → <strong>Move Forward</strong>; below 3 → <strong>Does Not Recommend</strong>.
      &nbsp; Result: ${q(o,t)}
    </div>

    <h2 class="section-title">Behavioral Competencies — Recommended Questions &amp; STAR Notes</h2>
    <table>
      <thead><tr>
        <th style="width:150px">Competency / Rating</th>
        <th style="width:300px">Recommended Questions</th>
        <th>STAR Method (Situation, Task, Action, Result)</th>
      </tr></thead>
      <tbody>${z}</tbody>
    </table>

    <div class="legend">
      <div class="legend-title">Rating Scale</div>
      <div class="legend-grid">
        <div class="legend-item"><span class="legend-key">1</span> Limited</div>
        <div class="legend-item"><span class="legend-key">2</span> Fair</div>
        <div class="legend-item"><span class="legend-key">3</span> Good</div>
        <div class="legend-item"><span class="legend-key">4</span> Very Good</div>
        <div class="legend-item"><span class="legend-key">5</span> Exceptional</div>
      </div>
    </div>

    <h2 class="section-title">Also Consider</h2>
    <div style="font-size:11px;color:#555;margin-bottom:10px">${c.join(" · ")}</div>
    <div class="info-grid" style="grid-template-columns:1fr">
      <div class="info-row"><span class="info-label">Soft-Factor Notes:</span><span class="info-value" style="white-space:pre-wrap">${(e.alsoConsiderNotes||"—").replace(/</g,"&lt;")}</span></div>
    </div>

    <h2 class="section-title">Additional Notes</h2>
    <div class="info-grid" style="grid-template-columns:1fr">
      <div class="info-row"><span class="info-value" style="white-space:pre-wrap">${(e.additionalNotes||"—").replace(/</g,"&lt;")}</span></div>
    </div>
  `;N({title:`Candidate Interview — ${_}`,subtitle:`${a} · ${S}`,html:f})}export{Q as a,q as b,J as c,Z as d,ee as e,V as i,N as o,K as p,G as s};
