import React, { useState } from 'react';
import {
  AreaChart, Area, PieChart, Pie, Cell,
  BarChart, Bar, RadarChart, Radar, PolarGrid, PolarAngleAxis,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts';
import {
  Shield, XCircle, CheckCircle, Mail, Brain,
  Trash2, Settings, GripVertical, Eye, EyeOff, X,
  ChevronUp, ChevronDown, ArrowUpDown,
} from 'lucide-react';
import DigestCard from './DigestCard';
import { useLanguage } from '../i18n/LanguageContext';

const RISK_COLORS = { HIGH:'#f87171', MEDIUM:'#fbbf24', LOW:'#4ade80' };

// ── Generic tooltip ───────────────────────────────────────────
const T = ({ active, payload, label }) => active && payload?.length ? (
  <div style={{ background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:8, padding:'10px 14px', fontSize:12 }}>
    {label && <p style={{ color:'var(--text-muted)', marginBottom:4 }}>{label}</p>}
    {payload.map((p,i) => (
      <p key={i} style={{ color:p.color||'var(--text-primary)', fontWeight:600 }}>{p.name}: {p.value}</p>
    ))}
  </div>
) : null;

// ── Fix 4: Category tooltip — shows safe/unsafe breakdown ─────
const CategoryTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  return (
    <div style={{ background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:8, padding:'10px 14px', fontSize:12, minWidth:160 }}>
      <p style={{ fontWeight:700, color:'var(--text-primary)', marginBottom:8 }}>{d.name}</p>
      <p style={{ color:'var(--green)', marginBottom:3 }}>✅ Safe: {d.safe || 0}</p>
      <p style={{ color:'var(--red)',   marginBottom: d.breakdown && Object.keys(d.breakdown).length ? 6 : 0 }}>
        ⚠️ Unsafe: {d.unsafe || 0}
      </p>
      {d.unsafe > 0 && d.breakdown && Object.entries(d.breakdown).map(([k,v]) => (
        <p key={k} style={{ color:'var(--text-muted)', fontSize:11, paddingLeft:10, marginBottom:2 }}>· {k}: {v}</p>
      ))}
    </div>
  );
};

// ── Email detail modal ────────────────────────────────────────
function EmailModal({ scan, onClose }) {
  if (!scan) return null;
  const rc = scan.risk_level;
  const riskColor  = RISK_COLORS[rc] || 'var(--text-muted)';
  const riskBg     = rc==='HIGH' ? 'rgba(248,113,113,0.08)' : rc==='MEDIUM' ? 'rgba(251,191,36,0.08)' : 'rgba(74,222,128,0.08)';
  const riskBorder = rc==='HIGH' ? 'rgba(248,113,113,0.3)'  : rc==='MEDIUM' ? 'rgba(251,191,36,0.3)'  : 'rgba(74,222,128,0.3)';

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.7)', zIndex:1000, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}
      onClick={e => { if (e.target===e.currentTarget) onClose(); }}>
      <div style={{ background:'var(--bg-surface)', border:'1px solid var(--bg-border)', borderRadius:14, width:'100%', maxWidth:640, maxHeight:'90vh', margin:'0 10px', overflow:'hidden', display:'flex', flexDirection:'column' }}>
        {/* Header */}
        <div style={{ padding:'16px 20px', borderBottom:'1px solid var(--bg-border)', display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ flex:1, overflow:'hidden' }}>
            <div style={{ fontSize:14, fontWeight:700, color:'var(--text-primary)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
              {scan.subject || '(No Subject)'}
            </div>
            <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:2 }}>{scan.sender}</div>
          </div>
          <span style={{ fontSize:11, fontWeight:700, padding:'3px 10px', borderRadius:99, background:riskBg, color:riskColor, border:`1px solid ${riskBorder}`, flexShrink:0 }}>
            {rc} · {scan.risk_score}/100
          </span>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', flexShrink:0 }}>
            <X size={18}/>
          </button>
        </div>
        {/* Body */}
        <div style={{ flex:1, overflowY:'auto', padding:20 }}>
          <div style={{ background:riskBg, border:`1px solid ${riskBorder}`, borderRadius:10, padding:14, marginBottom:14 }}>
            <p style={{ fontSize:13, color:'var(--text-secondary)', lineHeight:1.6 }}>{scan.verdict}</p>
          </div>
          {scan.body && (
            <div className="card" style={{ marginBottom:14 }}>
              <div style={{ fontSize:12, fontWeight:600, color:'var(--text-secondary)', marginBottom:10, display:'flex', alignItems:'center', gap:6 }}>
                <Mail size={13}/> Email Content
              </div>
              <div style={{ fontSize:12, color:'var(--text-secondary)', lineHeight:1.7, whiteSpace:'pre-wrap', wordBreak:'break-word', background:'var(--bg-base)', borderRadius:8, padding:'12px 14px', border:'1px solid var(--bg-border)', maxHeight:300, overflowY:'auto' }}>
                {scan.body}
              </div>
            </div>
          )}
          {scan.red_flags?.length > 0 && (
            <div className="card" style={{ marginBottom:10 }}>
              <div style={{ fontSize:12, fontWeight:600, color:'var(--red)', marginBottom:8 }}>🚩 Red Flags</div>
              {scan.red_flags.map((f,i) => (
                <div key={i} style={{ fontSize:12, color:'#fca5a5', marginBottom:4, display:'flex', gap:6 }}>
                  <span style={{ color:'var(--red)' }}>•</span>{f}
                </div>
              ))}
            </div>
          )}
          {scan.safe_indicators?.length > 0 && (
            <div className="card" style={{ marginBottom:10 }}>
              <div style={{ fontSize:12, fontWeight:600, color:'var(--green)', marginBottom:8 }}>✅ Safe Signals</div>
              {scan.safe_indicators.map((s,i) => (
                <div key={i} style={{ fontSize:12, color:'#86efac', marginBottom:4, display:'flex', gap:6 }}>
                  <span style={{ color:'var(--green)' }}>•</span>{s}
                </div>
              ))}
            </div>
          )}
          {scan.mitigation?.length > 0 && (
            <div className="card" style={{ marginBottom:10 }}>
              <div style={{ fontSize:12, fontWeight:600, color:'var(--accent-light)', marginBottom:8 }}>⚡ What To Do</div>
              {scan.mitigation.map((m,i) => (
                <div key={i} style={{ display:'flex', gap:8, marginBottom:8, alignItems:'flex-start' }}>
                  <span style={{ background:'var(--accent)', color:'#fff', borderRadius:'50%', width:18, height:18, display:'flex', alignItems:'center', justifyContent:'center', fontSize:10, fontWeight:700, flexShrink:0 }}>{i+1}</span>
                  <span style={{ fontSize:12, color:'var(--text-secondary)', lineHeight:1.6 }}>{m}</span>
                </div>
              ))}
            </div>
          )}
          {scan.url_results?.length > 0 && (
            <div className="card">
              <div style={{ fontSize:12, fontWeight:600, color:'var(--accent-light)', marginBottom:8 }}>🔗 URL Results</div>
              {scan.url_results.map((u,i) => {
                const col = u.malicious>0 ? 'var(--red)' : u.suspicious>0 ? 'var(--yellow)' : 'var(--green)';
                return (
                  <div key={i} style={{ marginBottom:8, padding:'8px 10px', background:'var(--bg-base)', borderRadius:6, border:`1px solid ${col}22` }}>
                    <div style={{ fontSize:10, color:'var(--text-muted)', wordBreak:'break-all', marginBottom:3 }}>{u.url}</div>
                    <div style={{ fontSize:11, color:col, fontWeight:600 }}>
                      {u.malicious>0 ? `⛔ ${u.malicious} malicious` : u.suspicious>0 ? `⚠️ ${u.suspicious} suspicious` : '✅ Clean'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Customise panel ───────────────────────────────────────────
function CustomisePanel({ widgets, setWidgets, onClose }) {
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', zIndex:999, display:'flex', alignItems:'flex-start', justifyContent:'flex-end', padding:20 }}
      onClick={e => { if (e.target===e.currentTarget) onClose(); }}>
      <div style={{ background:'var(--bg-surface)', border:'1px solid var(--bg-border)', borderRadius:12, width:300, marginTop:60 }}>
        <div style={{ padding:'14px 16px', borderBottom:'1px solid var(--bg-border)', display:'flex', alignItems:'center', justifyContent:'space-between' }}>
          <span style={{ fontSize:14, fontWeight:600 }}>Customise Dashboard</span>
          <button onClick={onClose} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer' }}><X size={16}/></button>
        </div>
        <div style={{ padding:'10px 8px' }}>
          <p style={{ fontSize:11, color:'var(--text-muted)', marginBottom:10, padding:'0 8px' }}>Drag to reorder · Toggle visibility</p>
          {widgets.map((w,i) => (
            <div key={w.id} draggable
              onDragStart={e => e.dataTransfer.setData('idx', i)}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                const from = parseInt(e.dataTransfer.getData('idx'));
                if (from===i) return;
                const next = [...widgets];
                const [moved] = next.splice(from,1);
                next.splice(i,0,moved);
                setWidgets(next);
              }}
              style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', borderRadius:8, marginBottom:4, cursor:'grab',
                background: w.visible ? 'var(--accent-glow)' : 'transparent',
                border: `1px solid ${w.visible ? 'var(--accent-border)' : 'var(--bg-border)'}`,
              }}>
              <GripVertical size={14} color="var(--text-muted)" style={{ flexShrink:0 }}/>
              <span style={{ flex:1, fontSize:13, color:w.visible?'var(--text-primary)':'var(--text-muted)' }}>{w.label}</span>
              <button onClick={() => {
                const next=[...widgets]; next[i]={...next[i],visible:!next[i].visible}; setWidgets(next);
              }} style={{ background:'none', border:'none', cursor:'pointer', color:w.visible?'var(--accent-light)':'var(--text-muted)' }}>
                {w.visible ? <Eye size={15}/> : <EyeOff size={15}/>}
              </button>
            </div>
          ))}
        </div>
        <div style={{ padding:'10px 16px', borderTop:'1px solid var(--bg-border)' }}>
          <button className="btn btn-secondary" onClick={() => setWidgets(DEFAULT_WIDGETS)} style={{ width:'100%', justifyContent:'center', fontSize:12 }}>
            Reset to default
          </button>
        </div>
      </div>
    </div>
  );
}

const DEFAULT_WIDGETS = [
  { id:'digest',  label:'Weekly Digest',     visible:true },
  { id:'stats',   label:'Summary Stats',     visible:true },
  { id:'ml',      label:'ML Model Info',     visible:true },
  { id:'trend',   label:'Threat Trend',      visible:true },
  { id:'pie',     label:'Risk Distribution', visible:true },
  { id:'bar',     label:'Threat Categories', visible:true },
  { id:'history', label:'Scan History',      visible:true },
];

// ── Fix 5: Sort button ────────────────────────────────────────
function SortBtn({ col, current, dir, onClick }) {
  const active = current === col;
  return (
    <button onClick={() => onClick(col)}
      style={{ background:'none', border:'none', cursor:'pointer', display:'inline-flex', alignItems:'center', gap:3,
        color: active ? 'var(--accent-light)' : 'var(--text-muted)',
        fontSize:10, fontWeight:500, textTransform:'uppercase', letterSpacing:0.5,
      }}>
      {col}
      {active
        ? (dir==='asc' ? <ChevronUp size={10}/> : <ChevronDown size={10}/>)
        : <ArrowUpDown size={9} style={{ opacity:0.4 }}/>
      }
    </button>
  );
}

export default function DashboardStats({ scanHistory, onDeleteItems }) {
  const { t } = useLanguage();
  const [widgets,    setWidgets]    = useState(DEFAULT_WIDGETS);
  const [showCustom, setShowCustom] = useState(false);
  const [modalScan,  setModalScan]  = useState(null);
  const [distChart,  setDistChart]  = useState('pie');
  const [sortCol,    setSortCol]    = useState('Date');
  const [sortDir,    setSortDir]    = useState('desc');
  const [selected,   setSelected]   = useState(new Set());  // selected row keys
  const [selecting,  setSelecting]  = useState(false);      // selection mode on/off
  const [displayCount, setDisplayCount] = useState(20);

  // Persist widget layout — also migrates older saved layouts that
  // predate a widget being added (e.g. 'digest'), so it shows up for
  // existing users too instead of silently never appearing until they
  // hit "Reset to default".
  React.useEffect(() => {
    try {
      const s = localStorage.getItem('sg_widgets');
      if (s) {
        const saved = JSON.parse(s);
        const savedIds = new Set(saved.map(w => w.id));
        const missing = DEFAULT_WIDGETS.filter(w => !savedIds.has(w.id));
        setWidgets(missing.length ? [...missing, ...saved] : saved);
      }
    } catch {}
  }, []);
  React.useEffect(() => {
    try { localStorage.setItem('sg_widgets', JSON.stringify(widgets)); } catch {}
  }, [widgets]);

  if (!scanHistory.length) return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', flex:1, gap:14, color:'var(--text-muted)' }}>
      <div style={{ width:72, height:72, borderRadius:'50%', background:'var(--accent-glow)', border:'1px solid var(--accent-border)', display:'flex', alignItems:'center', justifyContent:'center' }}>
        <Shield size={30} color="var(--accent)" style={{ opacity:0.5 }}/>
      </div>
      <div style={{ textAlign:'center' }}>
        <p style={{ fontSize:15, fontWeight:600, marginBottom:6, color:'var(--text-secondary)' }}>No scan data yet</p>
        <p style={{ fontSize:13 }}>Scan emails in the Inbox to populate your dashboard</p>
      </div>
    </div>
  );

  // ── Derived data ──────────────────────────────────────────
  const total   = scanHistory.length;
  const high    = scanHistory.filter(s=>s.risk_level==='HIGH').length;
  const medium  = scanHistory.filter(s=>s.risk_level==='MEDIUM').length;
  const low     = scanHistory.filter(s=>s.risk_level==='LOW').length;
  const flagged = high + medium;
  const avg     = Math.round(scanHistory.reduce((a,s)=>a+(s.risk_score||0),0)/total);

  const pieData = [
    { name:'High',   value:high,   color:'#f87171' },
    { name:'Medium', value:medium, color:'#fbbf24' },
    { name:'Low',    value:low,    color:'#4ade80' },
  ].filter(d=>d.value>0);

  const radarData = [
    { subject:'High',   value:high   },
    { subject:'Medium', value:medium },
    { subject:'Low',    value:low    },
  ];

  // Fix 4: category safe vs unsafe with breakdown
  const catMap = {};
  scanHistory.forEach(s => {
    const cat = s.category || 'Unknown';
    if (!catMap[cat]) catMap[cat] = { safe:0, unsafe:0, breakdown:{} };
    if (s.risk_level==='LOW') {
      catMap[cat].safe++;
    } else {
      catMap[cat].unsafe++;
      const rk = s.risk_level||'Unknown';
      catMap[cat].breakdown[rk] = (catMap[cat].breakdown[rk]||0) + 1;
    }
  });
  const barData = Object.entries(catMap)
    .map(([name, v]) => ({ name, safe:v.safe, unsafe:v.unsafe, breakdown:v.breakdown }))
    .sort((a,b) => (b.safe+b.unsafe)-(a.safe+a.unsafe));

  // Trend data
  const dateMap = {};
  [...scanHistory].sort((a,b)=>new Date(a.ts)-new Date(b.ts)).forEach(s=>{
    const d = new Date(s.ts).toLocaleDateString('en-MY',{day:'numeric',month:'short'});
    if(!dateMap[d]) dateMap[d]={date:d,High:0,Medium:0,Low:0};
    dateMap[d][s.risk_level==='HIGH'?'High':s.risk_level==='MEDIUM'?'Medium':'Low']++;
  });
  const trendData = Object.values(dateMap).slice(-14);

  const avgProb = scanHistory.filter(s=>s.ml_details?.email_scam_probability!=null)
    .reduce((a,s,_,arr)=>a+s.ml_details.email_scam_probability/arr.length, 0);

  // Fix 5: sorted history
  const handleSort = (col) => {
    if (sortCol===col) setSortDir(d => d==='asc'?'desc':'asc');
    else { setSortCol(col); setSortDir('desc'); }
  };
  const sortedHistory = [...scanHistory].sort((a,b) => {
    let av, bv;
    switch(sortCol) {
      case 'Subject':  av=a.subject||'';  bv=b.subject||'';  break;
      case 'Category': av=a.category||''; bv=b.category||''; break;
      case 'Risk':     av={HIGH:3,MEDIUM:2,LOW:1}[a.risk_level]||0; bv={HIGH:3,MEDIUM:2,LOW:1}[b.risk_level]||0; break;
      case 'Score':    av=a.risk_score||0; bv=b.risk_score||0; break;
      default:         av=new Date(a.ts||0).getTime(); bv=new Date(b.ts||0).getTime();
    }
    if (typeof av==='string') return sortDir==='asc'?av.localeCompare(bv):bv.localeCompare(av);
    return sortDir==='asc'?av-bv:bv-av;
  });

  const renderWidget = (w) => {
    if (!w.visible) return null;
    switch(w.id) {

      case 'digest': return <DigestCard key="digest" />;

      // ── Fix 2: Stats — proper desktop layout, no wasted space ──
      case 'stats': return (
        <div key="stats" style={{ marginBottom:16 }}>
          {/* Row 1: 3 large feature cards */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,220px),1fr))', gap:10, marginBottom:10 }}>
            {/* Total */}
            <div style={{ background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:10, padding:'16px 18px', display:'flex', alignItems:'center', gap:14 }}>
              <div style={{ width:42, height:42, borderRadius:10, background:'var(--accent-glow)', border:'1px solid var(--accent-border)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                <Mail size={20} color="var(--accent)"/>
              </div>
              <div>
                <div style={{ fontSize:26, fontWeight:800, color:'var(--accent-light)', lineHeight:1 }}>{total}</div>
                <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:3 }}>Total Scanned</div>
              </div>
            </div>
            {/* Threats */}
            <div style={{ background:'rgba(248,113,113,0.07)', border:'1px solid rgba(248,113,113,0.2)', borderRadius:10, padding:'16px 18px', display:'flex', alignItems:'center', gap:14 }}>
              <div style={{ width:42, height:42, borderRadius:10, background:'rgba(248,113,113,0.12)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                <XCircle size={20} color="#f87171"/>
              </div>
              <div>
                <div style={{ fontSize:26, fontWeight:800, color:'#f87171', lineHeight:1 }}>{flagged}</div>
                <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:3 }}>Threats Detected</div>
                <div style={{ fontSize:10, color:'rgba(248,113,113,0.7)', marginTop:2 }}>{high} high · {medium} medium</div>
              </div>
            </div>
            {/* Clean */}
            <div style={{ background:'rgba(74,222,128,0.07)', border:'1px solid rgba(74,222,128,0.2)', borderRadius:10, padding:'16px 18px', display:'flex', alignItems:'center', gap:14 }}>
              <div style={{ width:42, height:42, borderRadius:10, background:'rgba(74,222,128,0.12)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                <CheckCircle size={20} color="#4ade80"/>
              </div>
              <div>
                <div style={{ fontSize:26, fontWeight:800, color:'#4ade80', lineHeight:1 }}>{low}</div>
                <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:3 }}>Clean Emails</div>
                <div style={{ fontSize:10, color:'rgba(74,222,128,0.7)', marginTop:2 }}>{total ? Math.round(low/total*100) : 0}% safe rate</div>
              </div>
            </div>
          </div>
          {/* Row 2: 3 metric chips */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10 }}>
            {[
              { label:'Avg Risk Score', val:avg,    sub:'out of 100',                              color:'var(--accent-light)' },
              { label:'High Risk',      val:high,   sub:`${total?Math.round(high/total*100):0}% of scans`,   color:'#f87171'            },
              { label:'Medium Risk',    val:medium, sub:`${total?Math.round(medium/total*100):0}% of scans`, color:'#fbbf24'            },
            ].map((s,i) => (
              <div key={i} style={{ background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', borderRadius:10, padding:'12px 16px' }}>
                <div style={{ fontSize:10, color:'var(--text-muted)', marginBottom:4, textTransform:'uppercase', letterSpacing:0.5 }}>{s.label}</div>
                <div style={{ fontSize:22, fontWeight:800, color:s.color, lineHeight:1 }}>{s.val}</div>
                <div style={{ fontSize:10, color:'var(--text-muted)', marginTop:3 }}>{s.sub}</div>
              </div>
            ))}
          </div>
        </div>
      );

      case 'ml': return (
        <div key="ml" className="card" style={{ marginBottom:16, borderColor:'var(--accent-border)', background:'var(--accent-glow)' }}>
          <div style={{ display:'flex', alignItems:'center', gap:12, flexWrap:'wrap' }}>
            <div style={{ display:'flex', alignItems:'center', gap:10 }}>
              <Brain size={20} color="var(--accent)"/>
              <div>
                <div style={{ fontSize:13, fontWeight:600, color:'var(--accent-light)' }}>ML Model Status</div>
                <div style={{ fontSize:11, color:'var(--text-muted)' }}>TF-IDF + Logistic Regression · Random Forest</div>
              </div>
            </div>
            <div style={{ display:'flex', gap:20, marginLeft:'auto', flexWrap:'wrap' }}>
              {[
                { val:'97.4%', label:'Email accuracy'   },
                { val:'88.9%', label:'URL accuracy'     },
                { val:total,   label:'Emails scanned'   },
                { val:`${avgProb.toFixed(1)}%`, label:'Avg scam prob' },
              ].map((m,i) => (
                <div key={i} style={{ textAlign:'center' }}>
                  <div style={{ fontSize:17, fontWeight:700, color:'var(--accent-light)' }}>{m.val}</div>
                  <div style={{ fontSize:10, color:'var(--text-muted)' }}>{m.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );

      case 'trend': return trendData.length>1 ? (
        <div key="trend" className="card" style={{ marginBottom:16 }}>
          <h3 style={{ fontSize:13, fontWeight:600, marginBottom:14, color:'var(--text-secondary)' }}>Threat Trend Over Time</h3>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={trendData} margin={{top:0,right:10,left:-20,bottom:0}}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-border)"/>
              <XAxis dataKey="date" tick={{fontSize:10,fill:'var(--text-muted)'}}/>
              <YAxis tick={{fontSize:10,fill:'var(--text-muted)'}} allowDecimals={false}/>
              <Tooltip content={<T/>}/>
              <Legend wrapperStyle={{fontSize:11}}/>
              <Area type="monotone" dataKey="High"   stroke="#f87171" fill="rgba(248,113,113,0.15)" strokeWidth={2}/>
              <Area type="monotone" dataKey="Medium" stroke="#fbbf24" fill="rgba(251,191,36,0.15)"  strokeWidth={2}/>
              <Area type="monotone" dataKey="Low"    stroke="#4ade80" fill="rgba(74,222,128,0.15)"  strokeWidth={2}/>
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : null;

      // ── Fix 3: Risk Distribution with chart type switcher ──
      case 'pie': return (
        <div key="pie" className="card" style={{ marginBottom:16 }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:14 }}>
            <h3 style={{ fontSize:13, fontWeight:600, color:'var(--text-secondary)' }}>Risk Distribution</h3>
            {/* Chart type switcher */}
            <div style={{ display:'flex', gap:4 }}>
              {[
                { id:'pie',   label:'Pie'   },
                { id:'donut', label:'Donut' },
                { id:'bar',   label:'Bar'   },
                { id:'radar', label:'Radar' },
              ].map(opt => (
                <button key={opt.id} onClick={() => setDistChart(opt.id)}
                  style={{ padding:'3px 9px', borderRadius:6, fontSize:10, fontWeight:600, cursor:'pointer', border:'1px solid',
                    borderColor: distChart===opt.id ? 'var(--accent-border)' : 'var(--bg-border)',
                    background:  distChart===opt.id ? 'var(--accent-glow)'   : 'transparent',
                    color:       distChart===opt.id ? 'var(--accent-light)'  : 'var(--text-muted)',
                  }}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          {/* Quick-read summary row — makes the chart legible at a glance
              without needing to study legend colours */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
            {[
              { label: 'High', value: high, color: '#f87171' },
              { label: 'Medium', value: medium, color: '#fbbf24' },
              { label: 'Low', value: low, color: '#4ade80' },
            ].map(s => (
              <div key={s.label} style={{
                flex: 1, minWidth: 70, background: 'var(--bg-elevated)', borderRadius: 8,
                padding: '8px 10px', border: `1px solid ${s.color}33`,
              }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</div>
                <div style={{ fontSize: 9.5, color: 'var(--text-muted)', marginTop: 3, textTransform: 'uppercase', letterSpacing: 0.4 }}>{s.label}</div>
              </div>
            ))}
          </div>
          <div style={{ position: 'relative' }}>
          <ResponsiveContainer width="100%" height={220}>
            {distChart==='pie' ? (
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" outerRadius={85} dataKey="value"
                  label={({name,percent})=>`${name} ${(percent*100).toFixed(0)}%`} labelLine={false}
                  animationBegin={0} animationDuration={500}>
                  {pieData.map((e,i)=><Cell key={i} fill={e.color} stroke="var(--bg-base)" strokeWidth={2}/>)}
                </Pie>
                <Tooltip content={<T/>}/><Legend wrapperStyle={{fontSize:11}}/>
              </PieChart>
            ) : distChart==='donut' ? (
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={58} outerRadius={85} dataKey="value"
                  label={({name,percent})=>`${name} ${(percent*100).toFixed(0)}%`} labelLine={false}
                  animationBegin={0} animationDuration={500}>
                  {pieData.map((e,i)=><Cell key={i} fill={e.color} stroke="var(--bg-base)" strokeWidth={2}/>)}
                </Pie>
                <Tooltip content={<T/>}/><Legend wrapperStyle={{fontSize:11}}/>
              </PieChart>
            ) : distChart==='radar' ? (
              <RadarChart cx="50%" cy="50%" outerRadius={70} data={radarData}>
                <PolarGrid stroke="var(--bg-border)"/>
                <PolarAngleAxis dataKey="subject" tick={{fontSize:10,fill:'var(--text-muted)'}}/>
                <Radar name="Count" dataKey="value" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.25} strokeWidth={2}/>
                <Tooltip content={<T/>}/>
              </RadarChart>
            ) : (
              <BarChart data={pieData} margin={{top:0,right:0,left:-20,bottom:0}}>
                <XAxis dataKey="name" tick={{fontSize:10,fill:'var(--text-muted)'}}/>
                <YAxis tick={{fontSize:10,fill:'var(--text-muted)'}} allowDecimals={false}/>
                <Tooltip content={<T/>}/>
                <Bar dataKey="value" radius={[4,4,0,0]} name="Count">
                  {pieData.map((e,i)=><Cell key={i} fill={e.color}/>)}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
          {distChart === 'donut' && (
            <div style={{
              position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -55%)',
              textAlign: 'center', pointerEvents: 'none',
            }}>
              <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
                {scanHistory.length}
              </div>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                Total scans
              </div>
            </div>
          )}
          </div>
        </div>
      );

      // ── Fix 4: Category chart — Safe vs Unsafe stacked bar ──
      case 'bar': return (
        <div key="bar" className="card" style={{ marginBottom:16 }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:6 }}>
            <h3 style={{ fontSize:13, fontWeight:600, color:'var(--text-secondary)' }}>Threat Categories</h3>
            <div style={{ display:'flex', gap:12, fontSize:11 }}>
              <span style={{ display:'flex', alignItems:'center', gap:4, color:'var(--green)' }}>
                <span style={{ width:8, height:8, borderRadius:2, background:'var(--green)', display:'inline-block' }}/> Safe
              </span>
              <span style={{ display:'flex', alignItems:'center', gap:4, color:'var(--red)' }}>
                <span style={{ width:8, height:8, borderRadius:2, background:'var(--red)', display:'inline-block' }}/> Unsafe
              </span>
            </div>
          </div>
          <p style={{ fontSize:11, color:'var(--text-muted)', marginBottom:12 }}>Hover the unsafe portion to see risk breakdown</p>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={barData} margin={{top:0,right:0,left:-20,bottom:0}}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-border)" vertical={false}/>
              <XAxis dataKey="name" tick={{fontSize:10,fill:'var(--text-muted)'}}/>
              <YAxis tick={{fontSize:10,fill:'var(--text-muted)'}} allowDecimals={false}/>
              <Tooltip content={<CategoryTooltip/>}/>
              <Bar dataKey="safe"   name="Safe"   fill="#4ade80" radius={[0,0,0,0]} stackId="a"/>
              <Bar dataKey="unsafe" name="Unsafe" fill="#f87171" radius={[4,4,0,0]} stackId="a"/>
            </BarChart>
          </ResponsiveContainer>
        </div>
      );

      case 'history': return (
        <div key="history" className="card">
          {/* Header row */}
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:14, flexWrap:'wrap', gap:8 }}>
            <h3 style={{ fontSize:13, fontWeight:600, color:'var(--text-secondary)' }}>
              Scan History{' '}
              <span style={{ fontSize:11, color:'var(--text-muted)', fontWeight:400 }}>
                {selecting ? '— tick rows to select' : '— click row to view'}
              </span>
            </h3>
            <div style={{ display:'flex', gap:6, alignItems:'center' }}>
              <select value={displayCount} onChange={e => setDisplayCount(Number(e.target.value))}
                style={{ width: 'auto', fontSize: 11, padding: '5px 8px' }}>
                {[20, 50, 100].map(n => <option key={n} value={n}>Show {n}</option>)}
                <option value={Infinity}>Show all</option>
              </select>
              {selecting && selected.size > 0 && (
                <button className="btn btn-secondary"
                  onClick={() => {
                    if (!window.confirm(`Delete ${selected.size} selected item${selected.size>1?'s':''}?`)) return;
                    const ids = sortedHistory.filter((_,i)=>selected.has(i)).map(s=>s.email_id).filter(Boolean);
                    const tss = sortedHistory.filter((_,i)=>selected.has(i)).map(s=>s.ts).filter(Boolean);
                    if (onDeleteItems) onDeleteItems(ids, tss);
                    setSelected(new Set()); setSelecting(false);
                  }}
                  style={{ fontSize:11, padding:'5px 10px', color:'var(--red)', borderColor:'rgba(248,113,113,0.3)' }}>
                  <Trash2 size={12}/> Delete {selected.size}
                </button>
              )}
              <button className="btn btn-secondary"
                onClick={() => { setSelecting(s=>!s); setSelected(new Set()); }}
                style={{ fontSize:11, padding:'5px 10px',
                  color: selecting ? 'var(--accent-light)' : 'var(--text-muted)',
                  borderColor: selecting ? 'var(--accent-border)' : 'var(--bg-border)',
                  background: selecting ? 'var(--accent-glow)' : 'transparent',
                }}>
                {selecting ? 'Cancel' : 'Select'}
              </button>
              <span style={{ fontSize:11, color:'var(--text-muted)' }}>{scanHistory.length} records</span>
            </div>
          </div>

          {/* Select-all bar — only shown in selection mode */}
          {selecting && (
            <div style={{ display:'flex', alignItems:'center', gap:10, padding:'7px 10px',
              background:'var(--bg-elevated)', borderRadius:7, marginBottom:10,
              border:'1px solid var(--bg-border)', fontSize:11 }}>
              <input type="checkbox"
                checked={selected.size === Math.min(sortedHistory.length, displayCount)}
                onChange={e => {
                  if (e.target.checked) setSelected(new Set([...Array(Math.min(sortedHistory.length, displayCount)).keys()]));
                  else setSelected(new Set());
                }}
                style={{ width:14, height:14, accentColor:'var(--accent)', cursor:'pointer' }}
              />
              <span style={{ color:'var(--text-secondary)' }}>
                {selected.size === 0
                  ? 'Select all visible'
                  : `${selected.size} of ${Math.min(sortedHistory.length, displayCount)} selected`}
              </span>
              {selected.size > 0 && (
                <button onClick={() => setSelected(new Set())}
                  style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', fontSize:11, marginLeft:'auto' }}>
                  Clear selection
                </button>
              )}
            </div>
          )}

          <div style={{ overflowX:'auto', WebkitOverflowScrolling:'touch' }}>
            <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12 }}>
              <thead>
                <tr style={{ borderBottom:'1px solid var(--bg-border)' }}>
                  {selecting && <th style={{ padding:'8px 10px', width:32 }}/>}
                  {['Subject','Category','Risk','Score','Date'].map(h => (
                    <th key={h} style={{ padding:'8px 10px', textAlign:'left' }}>
                      <SortBtn col={h} current={sortCol} dir={sortDir} onClick={handleSort}/>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedHistory.slice(0, displayCount).map((s,i) => {
                  const isSelected = selected.has(i);
                  return (
                    <tr key={i}
                      onClick={() => {
                        if (selecting) {
                          setSelected(prev => {
                            const next = new Set(prev);
                            next.has(i) ? next.delete(i) : next.add(i);
                            return next;
                          });
                        } else {
                          setModalScan(s);
                        }
                      }}
                      style={{ borderBottom:'1px solid var(--bg-border)', cursor:'pointer',
                        background: isSelected ? 'var(--accent-glow)' : 'transparent',
                        transition:'background 0.1s' }}
                      onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background='var(--bg-hover)'; }}
                      onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background='transparent'; }}>
                      {selecting && (
                        <td style={{ padding:'9px 10px', width:32 }} onClick={e=>e.stopPropagation()}>
                          <input type="checkbox" checked={isSelected}
                            onChange={() => setSelected(prev => {
                              const next = new Set(prev);
                              next.has(i) ? next.delete(i) : next.add(i);
                              return next;
                            })}
                            style={{ width:14, height:14, accentColor:'var(--accent)', cursor:'pointer' }}
                          />
                        </td>
                      )}
                      <td style={{ padding:'9px 10px', maxWidth:200, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{s.subject}</td>
                      <td style={{ padding:'9px 10px', color:'var(--text-secondary)', fontSize:11 }}>{s.category}</td>
                      <td style={{ padding:'9px 10px' }}>
                        <span className={`badge badge-${(s.risk_level||'low').toLowerCase()}`}>{s.risk_level}</span>
                      </td>
                      <td style={{ padding:'9px 10px', fontWeight:700, color:RISK_COLORS[s.risk_level]||'var(--text-muted)' }}>{s.risk_score}</td>
                      <td style={{ padding:'9px 10px', color:'var(--text-muted)', fontSize:11, whiteSpace:'nowrap' }}>
                        {s.ts ? (() => { try { return new Date(s.ts).toLocaleDateString('en-MY',{day:'numeric',month:'short'}); } catch { return '—'; } })() : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {scanHistory.length > 30 && (
              <div style={{ padding:'10px', textAlign:'center', fontSize:11, color:'var(--text-muted)', borderTop:'1px solid var(--bg-border)' }}>
                Showing 30 of {scanHistory.length} — use sort to surface what matters most
              </div>
            )}
          </div>
        </div>
      );

      default: return null;
    }
  };

  return (
    <div style={{ flex:1, overflowY:'auto', padding:'clamp(12px,3vw,22px)', position:'relative' }}>
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
        <h2 style={{ fontSize:17, fontWeight:700, color:'var(--text-primary)' }}>{t('security_dashboard')}</h2>
        <div style={{ display:'flex', gap:8 }}>
          <button className="btn btn-secondary" onClick={() => setShowCustom(true)}
            style={{ fontSize:12, padding:'6px 12px', color:'var(--accent-light)' }}>
            <Settings size={13}/> {t('customise')}
          </button>
        </div>
      </div>

      {/* Render widgets in order */}
      {widgets.map(w => renderWidget(w))}

      {/* Modals */}
      {showCustom && <CustomisePanel widgets={widgets} setWidgets={setWidgets} onClose={() => setShowCustom(false)}/>}
      {modalScan  && <EmailModal scan={modalScan} onClose={() => setModalScan(null)}/>}
    </div>
  );
}
