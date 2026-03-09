import { useState, useMemo } from "react";

const TIMEFRAMES = ["1m", "5m", "15m", "30m", "1H", "4H", "D", "W"];
const BREAKOUTS = ["Bull Flag", "Bear Flag", "Cup & Handle", "Ascending Triangle", "Descending Triangle", "Wedge", "Head & Shoulders", "Double Top", "Double Bottom", "Range Breakout", "VWAP Reclaim", "Support/Resistance"];
const DIRECTIONS = ["Long", "Short"];
const SETUP_TYPES = ["Breakout", "Pullback", "Range", "Momentum", "Reversal"];
const EXECUTIONS = ["Good", "Early", "Late"];
const EMOTIONS = ["Calm", "FOMO", "Hesitation"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

const defaultForm = {
  date: new Date().toISOString().slice(0, 10),
  ticker: "", direction: "Long", setupType: "Breakout",
  entry: "", exit: "", stopLoss: "", positionSize: "",
  profitPct: "", exitPct: "", timeframe: "1H", breakout: "Bull Flag",
  notes: "", outcome: "Win", execution: "Good", emotion: "Calm",
  followedPlan: "Yes", reviewNotes: "",
};

const SETUP_COLORS = { Breakout: "#2a9d8f", Pullback: "#e9c46a", Range: "#a78bfa", Momentum: "#f4a261", Reversal: "#e76f51" };
const EXEC_COLORS = { Good: "#2a9d8f", Early: "#e9c46a", Late: "#e76f51" };
const EMOTION_COLORS = { Calm: "#2a9d8f", FOMO: "#e76f51", Hesitation: "#e9c46a" };

function calcProfit(entry, exit, direction) {
  const e = parseFloat(entry), x = parseFloat(exit);
  if (!e || !x) return "";
  return (direction === "Long" ? ((x - e) / e) * 100 : ((e - x) / e) * 100).toFixed(2);
}
function calcRR(entry, exit, stop) {
  const e = parseFloat(entry), x = parseFloat(exit), s = parseFloat(stop);
  if (!e || !x || !s || !Math.abs(e - s)) return null;
  return (Math.abs(x - e) / Math.abs(e - s)).toFixed(2);
}
function calcDollarPnl(positionSize, profitPct) {
  const p = parseFloat(positionSize), pct = parseFloat(profitPct);
  if (!p || !pct) return null;
  return ((p * pct) / 100).toFixed(2);
}
function getWeekKey(dateStr) {
  const d = new Date(dateStr);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const mon = new Date(d.setDate(diff));
  return mon.toISOString().slice(0, 10);
}
function formatWeekLabel(weekKey) {
  const start = new Date(weekKey);
  const end = new Date(weekKey);
  end.setDate(end.getDate() + 4);
  return `${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

function PillToggle({ options, value, onChange, colorMap }) {
  return (
    <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
      {options.map(opt => {
        const active = value === opt;
        const color = colorMap?.[opt] || "#2a9d8f";
        return (
          <button key={opt} onClick={() => onChange(opt)} style={{
            background: active ? `${color}20` : "transparent",
            border: `1px solid ${active ? color : "#1e2530"}`,
            color: active ? color : "#4a5568",
            padding: "6px 13px", fontFamily: "'IBM Plex Mono', monospace",
            fontSize: 11, letterSpacing: 1, cursor: "pointer", transition: "all 0.15s",
            fontWeight: active ? 600 : 400,
          }}>{opt}</button>
        );
      })}
    </div>
  );
}

// Mini sparkline bar chart
function MiniBar({ value, max, color, height = 28 }) {
  const pct = max ? Math.min(Math.abs(value) / Math.abs(max), 1) * 100 : 0;
  return (
    <div style={{ display: "flex", alignItems: "flex-end", height, width: "100%" }}>
      <div style={{ width: "100%", height: `${pct}%`, minHeight: pct > 0 ? 2 : 0, background: color, borderRadius: "2px 2px 0 0", transition: "height 0.4s" }} />
    </div>
  );
}

// Radial arc gauge
function ArcGauge({ value, max = 100, color, size = 80, label }) {
  const pct = Math.min(value / max, 1);
  const r = (size / 2) - 8;
  const circ = Math.PI * r;
  const dash = pct * circ;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <svg width={size} height={size / 2 + 10} style={{ overflow: "visible" }}>
        <path d={`M 8 ${size/2} A ${r} ${r} 0 0 1 ${size-8} ${size/2}`} fill="none" stroke="#0d1015" strokeWidth={6} />
        <path d={`M 8 ${size/2} A ${r} ${r} 0 0 1 ${size-8} ${size/2}`} fill="none" stroke={color} strokeWidth={6}
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" style={{ transition: "stroke-dasharray 0.6s ease" }} />
        <text x={size/2} y={size/2 + 2} textAnchor="middle" fill={color}
          style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 18, letterSpacing: 1 }}>{value}{max === 100 ? "%" : ""}</text>
      </svg>
      <span style={{ fontSize: 8, letterSpacing: 1.5, color: "#2d3748", textTransform: "uppercase" }}>{label}</span>
    </div>
  );
}

export default function TradingLogbook() {
  const [trades, setTrades] = useState([]);
  const [form, setForm] = useState(defaultForm);
  const [view, setView] = useState("log");
  const [editId, setEditId] = useState(null);
  const [filterDir, setFilterDir] = useState("All");
  const [filterTF, setFilterTF] = useState("All");
  const [filterSetup, setFilterSetup] = useState("All");
  const [expandedId, setExpandedId] = useState(null);
  const [selectedWeek, setSelectedWeek] = useState(null);

  const handleChange = (field, value) => {
    setForm(f => {
      const updated = { ...f, [field]: value };
      if (["entry", "exit", "direction"].includes(field)) {
        const auto = calcProfit(
          field === "entry" ? value : updated.entry,
          field === "exit" ? value : updated.exit,
          field === "direction" ? value : updated.direction
        );
        updated.profitPct = auto;
        updated.outcome = parseFloat(auto) >= 0 ? "Win" : "Loss";
      }
      return updated;
    });
  };

  const handleSubmit = () => {
    if (!form.ticker || !form.entry) return;
    if (editId !== null) {
      setTrades(t => t.map(tr => tr.id === editId ? { ...form, id: editId } : tr));
      setEditId(null);
    } else {
      setTrades(t => [...t, { ...form, id: Date.now() }]);
    }
    setForm(defaultForm);
  };

  const handleEdit = (trade) => { setForm({ ...trade }); setEditId(trade.id); setView("log"); setExpandedId(null); };
  const handleDelete = (id) => { setTrades(t => t.filter(tr => tr.id !== id)); if (expandedId === id) setExpandedId(null); };

  const filtered = useMemo(() => trades.filter(t =>
    (filterDir === "All" || t.direction === filterDir) &&
    (filterTF === "All" || t.timeframe === filterTF) &&
    (filterSetup === "All" || t.setupType === filterSetup)
  ), [trades, filterDir, filterTF, filterSetup]);

  // Compute per-week data
  const weeklyData = useMemo(() => {
    if (!trades.length) return [];
    const map = {};
    trades.forEach(t => {
      const wk = getWeekKey(t.date);
      if (!map[wk]) map[wk] = [];
      map[wk].push(t);
    });
    return Object.entries(map).sort((a, b) => a[0].localeCompare(b[0])).map(([wk, wTrades]) => {
      const wins = wTrades.filter(t => t.outcome === "Win");
      const losses = wTrades.filter(t => t.outcome === "Loss");
      const totalPnl = wTrades.reduce((s, t) => s + (parseFloat(t.profitPct) || 0), 0);
      const avgWin = wins.length ? wins.reduce((s, t) => s + (parseFloat(t.profitPct) || 0), 0) / wins.length : 0;
      const avgLoss = losses.length ? Math.abs(losses.reduce((s, t) => s + (parseFloat(t.profitPct) || 0), 0) / losses.length) : 0;
      const grossWin = wins.reduce((s, t) => s + (parseFloat(t.profitPct) || 0), 0);
      const grossLoss = Math.abs(losses.reduce((s, t) => s + (parseFloat(t.profitPct) || 0), 0));
      const profitFactor = grossLoss > 0 ? (grossWin / grossLoss).toFixed(2) : grossWin > 0 ? "∞" : "0";
      // best setup
      const setupWins = {};
      SETUP_TYPES.forEach(s => {
        const st = wTrades.filter(t => t.setupType === s);
        if (st.length) setupWins[s] = (st.filter(t => t.outcome === "Win").length / st.length) * 100;
      });
      const bestSetup = Object.entries(setupWins).sort((a, b) => b[1] - a[1])[0];
      // day-by-day pnl
      const dayPnl = {};
      wTrades.forEach(t => {
        const d = new Date(t.date);
        const dayName = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()];
        if (!dayPnl[dayName]) dayPnl[dayName] = 0;
        dayPnl[dayName] += parseFloat(t.profitPct) || 0;
      });
      return {
        weekKey: wk, label: formatWeekLabel(wk), trades: wTrades,
        total: wTrades.length, wins: wins.length, losses: losses.length,
        winRate: wTrades.length ? ((wins.length / wTrades.length) * 100).toFixed(1) : "0",
        totalPnl: totalPnl.toFixed(2), avgWin: avgWin.toFixed(2), avgLoss: avgLoss.toFixed(2),
        profitFactor, bestSetup: bestSetup ? bestSetup[0] : "—",
        dayPnl,
      };
    });
  }, [trades]);

  const activeWeek = useMemo(() => {
    if (!weeklyData.length) return null;
    if (selectedWeek) return weeklyData.find(w => w.weekKey === selectedWeek) || weeklyData[weeklyData.length - 1];
    return weeklyData[weeklyData.length - 1];
  }, [weeklyData, selectedWeek]);

  const globalStats = useMemo(() => {
    if (!trades.length) return null;
    const wins = trades.filter(t => t.outcome === "Win");
    const losses = trades.filter(t => t.outcome === "Loss");
    const totalPnl = trades.reduce((s, t) => s + (parseFloat(t.profitPct) || 0), 0);
    const avgWin = wins.length ? wins.reduce((s, t) => s + (parseFloat(t.profitPct) || 0), 0) / wins.length : 0;
    const avgLoss = losses.length ? Math.abs(losses.reduce((s, t) => s + (parseFloat(t.profitPct) || 0), 0) / losses.length) : 0;
    const grossWin = wins.reduce((s, t) => s + (parseFloat(t.profitPct) || 0), 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + (parseFloat(t.profitPct) || 0), 0));
    const profitFactor = grossLoss > 0 ? (grossWin / grossLoss).toFixed(2) : grossWin > 0 ? "∞" : "0";
    const setupWins = {};
    SETUP_TYPES.forEach(s => {
      const st = trades.filter(t => t.setupType === s);
      if (st.length) setupWins[s] = { wr: (st.filter(t => t.outcome === "Win").length / st.length) * 100, n: st.length };
    });
    const bestSetup = Object.entries(setupWins).sort((a, b) => b[1].wr - a[1].wr)[0];
    return {
      total: trades.length, wins: wins.length, losses: losses.length,
      winRate: ((wins.length / trades.length) * 100).toFixed(1),
      totalPnl: totalPnl.toFixed(2), avgWin: avgWin.toFixed(2), avgLoss: avgLoss.toFixed(2),
      profitFactor, bestSetup: bestSetup ? bestSetup[0] : "—",
      followedPlanPct: ((trades.filter(t => t.followedPlan === "Yes").length / trades.length) * 100).toFixed(0),
      calmPct: ((trades.filter(t => t.emotion === "Calm").length / trades.length) * 100).toFixed(0),
      goodExecPct: ((trades.filter(t => t.execution === "Good").length / trades.length) * 100).toFixed(0),
    };
  }, [trades]);

  const previewRR = calcRR(form.entry, form.exit, form.stopLoss);
  const previewDp = calcDollarPnl(form.positionSize, form.profitPct);

  const S = {
    label: { fontSize: 9, letterSpacing: 2, textTransform: "uppercase", color: "#2d3748", marginBottom: 7, display: "block" },
    input: { background: "#111620", border: "1px solid #1e2530", color: "#e2e8f0", padding: "9px 12px", fontFamily: "inherit", fontSize: 12, width: "100%", transition: "border 0.2s" },
    select: { background: "#111620", border: "1px solid #1e2530", color: "#e2e8f0", padding: "9px 12px", fontFamily: "inherit", fontSize: 12, width: "100%", appearance: "none", cursor: "pointer" },
    sectionHead: { fontSize: 9, letterSpacing: 3, color: "#1e2a38", marginBottom: 13, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 8 },
  };

  return (
    <div style={{ minHeight: "100vh", background: "#0a0c0f", fontFamily: "'IBM Plex Mono', 'Courier New', monospace", color: "#e2e8f0" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@300;400;500;600&family=Bebas+Neue&display=swap');
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; height: 4px; }
        ::-webkit-scrollbar-track { background: #080b0f; }
        ::-webkit-scrollbar-thumb { background: #2a9d8f; border-radius: 2px; }
        input, select, textarea { outline: none; }
        input:focus, select:focus, textarea:focus { border-color: #2a9d8f !important; box-shadow: 0 0 0 2px rgba(42,157,143,0.12) !important; }
        .trow { border-bottom: 1px solid #0d1015; transition: background 0.12s; }
        .trow:hover { background: #0c0f14; }
        .sc { background: #0e1118; border: 1px solid #141c28; padding: 18px 20px; }
        .bnum { font-family: 'Bebas Neue', sans-serif; font-size: 36px; letter-spacing: 2px; line-height: 1; }
        .bnum-lg { font-family: 'Bebas Neue', sans-serif; font-size: 48px; letter-spacing: 2px; line-height: 1; }
        .chip { display: inline-block; padding: 2px 7px; background: #111620; border: 1px solid #1e2530; font-size: 9px; color: #4a5568; letter-spacing: 1px; }
        .tab-btn { background: none; border: none; cursor: pointer; padding: 10px 22px; font-family: inherit; font-size: 10px; letter-spacing: 2.5px; text-transform: uppercase; transition: all 0.2s; }
        .tab-btn.active { color: #2a9d8f; border-bottom: 2px solid #2a9d8f; }
        .tab-btn:not(.active) { color: #2d3748; border-bottom: 2px solid transparent; }
        .tab-btn:hover:not(.active) { color: #718096; }
        .btn-p { background: #2a9d8f; color: #060810; border: none; padding: 9px 24px; font-family: inherit; font-size: 10px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; cursor: pointer; transition: all 0.2s; }
        .btn-p:hover { background: #32b8a8; }
        .btn-s { background: transparent; color: #2d3748; border: 1px solid #141c28; padding: 5px 10px; font-family: inherit; font-size: 9px; letter-spacing: 1px; cursor: pointer; transition: all 0.2s; }
        .btn-s:hover { color: #e2e8f0; border-color: #4a5568; }
        .btn-d { background: transparent; color: #742020; border: 1px solid #1e1010; padding: 5px 10px; font-family: inherit; font-size: 9px; cursor: pointer; transition: all 0.2s; }
        .btn-d:hover { color: #fc8181; background: #1e1010; }
        .xrow { background: #080b0e; border-bottom: 1px solid #0d1015; }
        .filt-btn { background: transparent; border: 1px solid #111820; color: #2d3748; padding: 3px 9px; font-family: inherit; font-size: 9px; letter-spacing: 1px; cursor: pointer; transition: all 0.15s; }
        .filt-btn.on { background: #111e2a; border-color: #2a9d8f; color: #2a9d8f; }
        .week-card { background: #0c0f16; border: 1px solid #141c28; padding: 14px 16px; cursor: pointer; transition: all 0.18s; }
        .week-card:hover { border-color: #2a9d8f40; background: #0e1220; }
        .week-card.active { border-color: #2a9d8f; background: #0e1822; }
        .metric-card { background: #0c0f16; border: 1px solid #141c28; padding: 20px 22px; position: relative; overflow: hidden; }
        .metric-card::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 2px; }
        .metric-card.green::before { background: linear-gradient(90deg, #2a9d8f, transparent); }
        .metric-card.yellow::before { background: linear-gradient(90deg, #e9c46a, transparent); }
        .metric-card.red::before { background: linear-gradient(90deg, #e76f51, transparent); }
        .metric-card.purple::before { background: linear-gradient(90deg, #a78bfa, transparent); }
        .metric-card.orange::before { background: linear-gradient(90deg, #f4a261, transparent); }
        .day-bar-wrap { display: flex; flex-direction: column; align-items: center; gap: 4; flex: 1; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .animate-in { animation: fadeIn 0.3s ease forwards; }
      `}</style>

      {/* HEADER */}
      <div style={{ borderBottom: "1px solid #0d1015", padding: "0 32px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "#080b0e" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, padding: "16px 0" }}>
          <span style={{ fontFamily: "'Bebas Neue'", fontSize: 24, letterSpacing: 6, color: "#2a9d8f" }}>TRADE</span>
          <span style={{ fontFamily: "'Bebas Neue'", fontSize: 24, letterSpacing: 6, color: "#c8d6e5" }}>LOGBOOK</span>
          <span style={{ fontSize: 8, color: "#1e2530", letterSpacing: 2, marginLeft: 4 }}>v3.0</span>
        </div>
        <div style={{ display: "flex" }}>
          {[["log","Journal"],["weekly","Weekly"],["dashboard","Stats"],["review","Review"]].map(([v,l]) => (
            <button key={v} className={`tab-btn ${view===v?"active":""}`} onClick={() => setView(v)}>{l}</button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 1320, margin: "0 auto", padding: "24px 32px" }}>

        {/* ========== JOURNAL ========== */}
        {view === "log" && (<>
          <div style={{ background: "#0c0f16", border: "1px solid #141c28", padding: "22px 26px", marginBottom: 24 }}>
            <div style={{ fontSize: 9, letterSpacing: 3, color: "#2a9d8f", marginBottom: 20, textTransform: "uppercase" }}>
              {editId !== null ? "▸ Editing Trade" : "▸ New Trade Entry"}
            </div>
            <div style={S.sectionHead}><span style={{ color: "#2a9d8f" }}>A</span> Identity</div>
            <div style={{ display: "grid", gridTemplateColumns: "160px 1fr 1fr 1fr 1fr", gap: 13, marginBottom: 22 }}>
              <div><label style={S.label}>Date</label><input style={S.input} type="date" value={form.date} onChange={e => handleChange("date", e.target.value)} /></div>
              <div><label style={S.label}>Ticker</label><input style={S.input} placeholder="e.g. TSLA" value={form.ticker} onChange={e => handleChange("ticker", e.target.value.toUpperCase())} /></div>
              <div><label style={S.label}>Direction</label><div style={{ marginTop: 1 }}><PillToggle options={DIRECTIONS} value={form.direction} onChange={v => handleChange("direction", v)} colorMap={{ Long: "#2a9d8f", Short: "#fc8181" }} /></div></div>
              <div><label style={S.label}>Timeframe</label><select style={S.select} value={form.timeframe} onChange={e => handleChange("timeframe", e.target.value)}>{TIMEFRAMES.map(tf => <option key={tf}>{tf}</option>)}</select></div>
              <div><label style={S.label}>Breakout Pattern</label><select style={S.select} value={form.breakout} onChange={e => handleChange("breakout", e.target.value)}>{BREAKOUTS.map(b => <option key={b}>{b}</option>)}</select></div>
            </div>
            <div style={S.sectionHead}><span style={{ color: "#2a9d8f" }}>B</span> Setup Type</div>
            <div style={{ marginBottom: 22 }}><PillToggle options={SETUP_TYPES} value={form.setupType} onChange={v => handleChange("setupType", v)} colorMap={SETUP_COLORS} /></div>
            <div style={S.sectionHead}><span style={{ color: "#2a9d8f" }}>C</span> Prices & Position</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 13, marginBottom: 10 }}>
              <div><label style={S.label}>Entry Price</label><input style={S.input} type="number" placeholder="0.00" value={form.entry} onChange={e => handleChange("entry", e.target.value)} /></div>
              <div><label style={S.label}>Exit Price</label><input style={S.input} type="number" placeholder="0.00" value={form.exit} onChange={e => handleChange("exit", e.target.value)} /></div>
              <div><label style={S.label}>Stop Loss</label><input style={S.input} type="number" placeholder="0.00" value={form.stopLoss} onChange={e => handleChange("stopLoss", e.target.value)} /></div>
              <div><label style={S.label}>Position Size ($)</label><input style={S.input} type="number" placeholder="Capital allocated" value={form.positionSize} onChange={e => handleChange("positionSize", e.target.value)} /></div>
              <div><label style={S.label}>Exit % (partial)</label><input style={S.input} type="number" placeholder="e.g. 50" value={form.exitPct} onChange={e => handleChange("exitPct", e.target.value)} /></div>
            </div>
            <div style={{ display: "flex", gap: 20, padding: "8px 14px", background: "#07090d", border: "1px solid #0d1015", marginBottom: 22, fontSize: 11, flexWrap: "wrap" }}>
              <span style={{ color: "#1e2530", letterSpacing: 1 }}>AUTO</span>
              <span>P&L: <strong style={{ color: parseFloat(form.profitPct) >= 0 ? "#2a9d8f" : "#fc8181" }}>{form.profitPct ? `${parseFloat(form.profitPct) >= 0 ? "+" : ""}${form.profitPct}%` : "—"}</strong></span>
              {previewRR && <span>R:R: <strong style={{ color: "#c8d6e5" }}>{previewRR}R</strong></span>}
              {previewDp && <span>$ P&L: <strong style={{ color: parseFloat(previewDp) >= 0 ? "#2a9d8f" : "#fc8181" }}>{parseFloat(previewDp) >= 0 ? "+" : ""}${previewDp}</strong></span>}
            </div>
            <div style={S.sectionHead}><span style={{ color: "#2a9d8f" }}>D</span> Trade Review</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 2fr", gap: 18, marginBottom: 20 }}>
              <div><label style={S.label}>Execution</label><PillToggle options={EXECUTIONS} value={form.execution} onChange={v => handleChange("execution", v)} colorMap={EXEC_COLORS} /></div>
              <div><label style={S.label}>Emotion</label><PillToggle options={EMOTIONS} value={form.emotion} onChange={v => handleChange("emotion", v)} colorMap={EMOTION_COLORS} /></div>
              <div><label style={S.label}>Followed Plan?</label><PillToggle options={["Yes","No"]} value={form.followedPlan} onChange={v => handleChange("followedPlan", v)} colorMap={{ Yes: "#2a9d8f", No: "#e53e3e" }} /></div>
              <div><label style={S.label}>Post-Trade Notes</label><input style={S.input} placeholder="What worked? What to improve?" value={form.reviewNotes} onChange={e => handleChange("reviewNotes", e.target.value)} /></div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 14, alignItems: "end" }}>
              <div><label style={S.label}>Trade Thesis</label><input style={S.input} placeholder="Why this setup? Confluences..." value={form.notes} onChange={e => handleChange("notes", e.target.value)} /></div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn-p" onClick={handleSubmit}>{editId !== null ? "Update" : "+ Log Trade"}</button>
                {editId !== null && <button className="btn-s" onClick={() => { setEditId(null); setForm(defaultForm); }}>Cancel</button>}
              </div>
            </div>
          </div>

          {trades.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12, alignItems: "center" }}>
              {[
                { lbl: "DIR", opts: ["All","Long","Short"], val: filterDir, set: setFilterDir },
                { lbl: "TF", opts: ["All",...TIMEFRAMES], val: filterTF, set: setFilterTF },
                { lbl: "SETUP", opts: ["All",...SETUP_TYPES], val: filterSetup, set: setFilterSetup },
              ].map(({ lbl, opts, val, set }) => (
                <div key={lbl} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <span style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530" }}>{lbl}:</span>
                  {opts.map(o => <button key={o} className={`filt-btn ${val===o?"on":""}`} onClick={() => set(o)}>{o}</button>)}
                  <span style={{ color: "#0e1520", marginLeft: 2, fontSize: 10 }}>│</span>
                </div>
              ))}
            </div>
          )}

          {trades.length === 0 ? (
            <div style={{ textAlign: "center", padding: "64px 0", color: "#141c28", fontSize: 10, letterSpacing: 3 }}>NO TRADES LOGGED — FILL THE FORM ABOVE</div>
          ) : (
            <div style={{ border: "1px solid #141c28", overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, minWidth: 1100 }}>
                <thead>
                  <tr style={{ background: "#080b0e", borderBottom: "1px solid #141c28" }}>
                    {["","Date","Ticker","Dir","Setup","TF","Pattern","Entry","Exit","Size","P&L%","$P&L","R:R","Exec","Emotion","Plan",""].map(h => (
                      <th key={h} style={{ padding: "8px 11px", textAlign: "left", fontSize: 8, letterSpacing: 2, color: "#1e2530", fontWeight: 500, whiteSpace: "nowrap" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(t => {
                    const pnl = parseFloat(t.profitPct);
                    const rr = calcRR(t.entry, t.exit, t.stopLoss);
                    const dp = calcDollarPnl(t.positionSize, t.profitPct);
                    const expanded = expandedId === t.id;
                    return (<>
                      <tr key={t.id} className="trow">
                        <td style={{ padding: "9px 10px" }}><button onClick={() => setExpandedId(expanded ? null : t.id)} style={{ background: "none", border: "none", color: "#2d3748", cursor: "pointer", fontSize: 9, padding: 0 }}>{expanded ? "▼" : "▶"}</button></td>
                        <td style={{ padding: "9px 11px", color: "#2d3748", whiteSpace: "nowrap" }}>{t.date}</td>
                        <td style={{ padding: "9px 11px", fontWeight: 600, letterSpacing: 1, color: "#c8d6e5" }}>{t.ticker}</td>
                        <td style={{ padding: "9px 11px" }}><span style={{ background: t.direction==="Long"?"rgba(42,157,143,0.10)":"rgba(252,129,129,0.10)", color: t.direction==="Long"?"#2a9d8f":"#fc8181", padding: "2px 6px", fontSize: 9 }}>{t.direction}</span></td>
                        <td style={{ padding: "9px 11px" }}><span style={{ color: SETUP_COLORS[t.setupType], fontSize: 10 }}>{t.setupType}</span></td>
                        <td style={{ padding: "9px 11px" }}><span className="chip">{t.timeframe}</span></td>
                        <td style={{ padding: "9px 11px", color: "#2d3748", fontSize: 10 }}>{t.breakout}</td>
                        <td style={{ padding: "9px 11px", color: "#8899aa" }}>{t.entry}</td>
                        <td style={{ padding: "9px 11px", color: "#8899aa" }}>{t.exit||"—"}</td>
                        <td style={{ padding: "9px 11px", color: "#4a5568" }}>{t.positionSize?`$${Number(t.positionSize).toLocaleString()}`:"—"}</td>
                        <td style={{ padding: "9px 11px", fontWeight: 600, color: pnl>=0?"#2a9d8f":"#fc8181" }}>{t.profitPct?`${pnl>=0?"+":""}${t.profitPct}%`:"—"}</td>
                        <td style={{ padding: "9px 11px", color: dp?(parseFloat(dp)>=0?"#2a9d8f":"#fc8181"):"#2d3748" }}>{dp?`${parseFloat(dp)>=0?"+":""}$${dp}`:"—"}</td>
                        <td style={{ padding: "9px 11px", color: "#4a5568" }}>{rr?`${rr}R`:"—"}</td>
                        <td style={{ padding: "9px 11px" }}><span style={{ color: EXEC_COLORS[t.execution], fontSize: 10 }}>{t.execution}</span></td>
                        <td style={{ padding: "9px 11px" }}><span style={{ color: EMOTION_COLORS[t.emotion], fontSize: 10 }}>{t.emotion}</span></td>
                        <td style={{ padding: "9px 11px" }}><span style={{ color: t.followedPlan==="Yes"?"#2a9d8f":"#e53e3e", fontSize: 10, fontWeight: 600 }}>{t.followedPlan}</span></td>
                        <td style={{ padding: "9px 11px" }}>
                          <div style={{ display: "flex", gap: 4 }}>
                            <button className="btn-s" onClick={() => handleEdit(t)}>Edit</button>
                            <button className="btn-d" onClick={() => handleDelete(t.id)}>Del</button>
                          </div>
                        </td>
                      </tr>
                      {expanded && (
                        <tr key={`${t.id}-x`} className="xrow">
                          <td colSpan={17} style={{ padding: "14px 24px 18px 44px" }}>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
                              <div><div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 7 }}>TRADE THESIS</div><div style={{ fontSize: 11, color: "#4a5568", lineHeight: 1.8 }}>{t.notes||"No thesis recorded."}</div></div>
                              <div><div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 7 }}>POST-TRADE REVIEW</div><div style={{ fontSize: 11, color: "#4a5568", lineHeight: 1.8 }}>{t.reviewNotes||"No review notes."}</div></div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>);
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>)}

        {/* ========== WEEKLY DASHBOARD ========== */}
        {view === "weekly" && (<>
          <div style={{ fontSize: 9, letterSpacing: 3, color: "#2a9d8f", marginBottom: 22, textTransform: "uppercase" }}>▸ Weekly Performance Dashboard</div>

          {weeklyData.length === 0 ? (
            <div style={{ textAlign: "center", padding: "80px 0", color: "#141c28", fontSize: 10, letterSpacing: 3 }}>NO TRADES LOGGED — ADD TRADES IN THE JOURNAL TAB</div>
          ) : (<>

            {/* WEEK SELECTOR */}
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 10 }}>SELECT WEEK</div>
              <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
                {weeklyData.map(w => (
                  <div key={w.weekKey} className={`week-card ${(activeWeek?.weekKey===w.weekKey)?"active":""}`}
                    onClick={() => setSelectedWeek(w.weekKey)}
                    style={{ minWidth: 160 }}>
                    <div style={{ fontSize: 8, color: "#2d3748", marginBottom: 5, letterSpacing: 1 }}>{w.label}</div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                      <span style={{ fontFamily: "'Bebas Neue'", fontSize: 22, color: parseFloat(w.totalPnl)>=0?"#2a9d8f":"#fc8181" }}>
                        {parseFloat(w.totalPnl)>=0?"+":""}{w.totalPnl}%
                      </span>
                    </div>
                    <div style={{ fontSize: 9, color: "#2d3748", marginTop: 3 }}>{w.total} trade{w.total!==1?"s":""} · {w.winRate}% WR</div>
                  </div>
                ))}
              </div>
            </div>

            {activeWeek && (<div className="animate-in">

              {/* WEEK HEADER */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, padding: "14px 18px", background: "#0c0f16", border: "1px solid #1a2438" }}>
                <div>
                  <div style={{ fontSize: 8, color: "#2d3748", letterSpacing: 2, marginBottom: 4 }}>WEEK OF</div>
                  <div style={{ fontFamily: "'Bebas Neue'", fontSize: 20, letterSpacing: 3, color: "#c8d6e5" }}>{activeWeek.label}</div>
                </div>
                <div style={{ display: "flex", gap: 32, alignItems: "center" }}>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 8, color: "#2d3748", marginBottom: 2 }}>WEEKLY P&L</div>
                    <div style={{ fontFamily: "'Bebas Neue'", fontSize: 36, color: parseFloat(activeWeek.totalPnl)>=0?"#2a9d8f":"#fc8181", letterSpacing: 2 }}>
                      {parseFloat(activeWeek.totalPnl)>=0?"+":""}{activeWeek.totalPnl}%
                    </div>
                  </div>
                </div>
              </div>

              {/* 6 KEY METRICS */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 12, marginBottom: 16 }}>

                {/* Total Trades */}
                <div className="metric-card green">
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#2d3748", marginBottom: 8, textTransform: "uppercase" }}>Total Trades</div>
                  <div style={{ fontFamily: "'Bebas Neue'", fontSize: 44, color: "#c8d6e5", lineHeight: 1 }}>{activeWeek.total}</div>
                  <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                    <span style={{ fontSize: 9, color: "#2a9d8f" }}>{activeWeek.wins}W</span>
                    <span style={{ fontSize: 9, color: "#fc8181" }}>{activeWeek.losses}L</span>
                  </div>
                </div>

                {/* Win Rate */}
                <div className="metric-card green">
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#2d3748", marginBottom: 8, textTransform: "uppercase" }}>Win Rate</div>
                  <div style={{ fontFamily: "'Bebas Neue'", fontSize: 44, lineHeight: 1, color: parseFloat(activeWeek.winRate)>=50?"#2a9d8f":"#fc8181" }}>
                    {activeWeek.winRate}<span style={{ fontSize: 18, color: "#1e2530" }}>%</span>
                  </div>
                  <div style={{ marginTop: 10, height: 3, background: "#0d1015", borderRadius: 2 }}>
                    <div style={{ height: "100%", width: `${activeWeek.winRate}%`, background: parseFloat(activeWeek.winRate)>=50?"#2a9d8f":"#fc8181", borderRadius: 2, transition: "width 0.5s" }} />
                  </div>
                </div>

                {/* Avg Win */}
                <div className="metric-card green">
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#2d3748", marginBottom: 8, textTransform: "uppercase" }}>Avg Win</div>
                  <div style={{ fontFamily: "'Bebas Neue'", fontSize: 44, color: "#2a9d8f", lineHeight: 1 }}>
                    +{activeWeek.avgWin}<span style={{ fontSize: 18, color: "#1e2530" }}>%</span>
                  </div>
                  <div style={{ marginTop: 10, fontSize: 9, color: "#1e2530" }}>per winning trade</div>
                </div>

                {/* Avg Loss */}
                <div className="metric-card red">
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#2d3748", marginBottom: 8, textTransform: "uppercase" }}>Avg Loss</div>
                  <div style={{ fontFamily: "'Bebas Neue'", fontSize: 44, color: "#fc8181", lineHeight: 1 }}>
                    -{activeWeek.avgLoss}<span style={{ fontSize: 18, color: "#1e2530" }}>%</span>
                  </div>
                  <div style={{ marginTop: 10, fontSize: 9, color: "#1e2530" }}>per losing trade</div>
                </div>

                {/* Profit Factor */}
                <div className="metric-card yellow">
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#2d3748", marginBottom: 8, textTransform: "uppercase" }}>Profit Factor</div>
                  <div style={{ fontFamily: "'Bebas Neue'", fontSize: 44, lineHeight: 1, color: parseFloat(activeWeek.profitFactor)>=1?"#e9c46a":"#fc8181" }}>
                    {activeWeek.profitFactor}
                  </div>
                  <div style={{ marginTop: 10, fontSize: 9, color: parseFloat(activeWeek.profitFactor)>=1?"#e9c46a40":"#2d3748" }}>
                    {parseFloat(activeWeek.profitFactor)>=1?"gross positive":"needs work"}
                  </div>
                </div>

                {/* Best Setup */}
                <div className="metric-card purple">
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#2d3748", marginBottom: 8, textTransform: "uppercase" }}>Best Setup</div>
                  <div style={{ fontFamily: "'Bebas Neue'", fontSize: 28, lineHeight: 1.1, color: SETUP_COLORS[activeWeek.bestSetup] || "#a78bfa", letterSpacing: 2 }}>
                    {activeWeek.bestSetup}
                  </div>
                  <div style={{ marginTop: 10, fontSize: 9, color: "#1e2530" }}>highest win rate</div>
                </div>
              </div>

              {/* DAY-BY-DAY + TRADE LIST (2 col) */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: 12, marginBottom: 12 }}>

                {/* Day-by-day chart */}
                <div style={{ background: "#0c0f16", border: "1px solid #141c28", padding: "18px 20px" }}>
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 16, textTransform: "uppercase" }}>Daily P&L Breakdown</div>
                  <div style={{ display: "flex", gap: 10, alignItems: "flex-end", height: 100 }}>
                    {DAYS.map(day => {
                      const val = activeWeek.dayPnl[day] || 0;
                      const maxAbsDay = Math.max(...DAYS.map(d => Math.abs(activeWeek.dayPnl[d] || 0)), 1);
                      const barH = Math.max((Math.abs(val) / maxAbsDay) * 76, val !== 0 ? 3 : 0);
                      const color = val > 0 ? "#2a9d8f" : val < 0 ? "#e76f51" : "#1e2530";
                      return (
                        <div key={day} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                          <div style={{ fontSize: 9, color: val>=0?"#2a9d8f":"#fc8181", letterSpacing: 0 }}>{val!==0?`${val>=0?"+":""}${val.toFixed(1)}%`:""}</div>
                          <div style={{ display: "flex", alignItems: "flex-end", height: 76, width: "100%" }}>
                            <div style={{ width: "100%", height: barH, background: color, borderRadius: "2px 2px 0 0", transition: "height 0.5s ease" }} />
                          </div>
                          <div style={{ fontSize: 9, color: "#2d3748", letterSpacing: 1 }}>{day}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Psych gauges */}
                <div style={{ background: "#0c0f16", border: "1px solid #141c28", padding: "18px 20px" }}>
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 16, textTransform: "uppercase" }}>Psychology Score</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 14 }}>
                    {[
                      { label: "Plan", pct: Math.round((activeWeek.trades.filter(t=>t.followedPlan==="Yes").length/activeWeek.total)*100), color: "#2a9d8f" },
                      { label: "Calm", pct: Math.round((activeWeek.trades.filter(t=>t.emotion==="Calm").length/activeWeek.total)*100), color: "#e9c46a" },
                      { label: "Exec", pct: Math.round((activeWeek.trades.filter(t=>t.execution==="Good").length/activeWeek.total)*100), color: "#a78bfa" },
                    ].map(g => (
                      <div key={g.label} style={{ textAlign: "center" }}>
                        <ArcGauge value={g.pct} color={g.color} size={90} label={g.label} />
                      </div>
                    ))}
                  </div>
                  <div style={{ height: 1, background: "#0d1015", margin: "10px 0" }} />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                    {[
                      { label: "Followed Plan", count: activeWeek.trades.filter(t=>t.followedPlan==="Yes").length, color: "#2a9d8f" },
                      { label: "Calm Trades", count: activeWeek.trades.filter(t=>t.emotion==="Calm").length, color: "#e9c46a" },
                      { label: "Good Exec", count: activeWeek.trades.filter(t=>t.execution==="Good").length, color: "#a78bfa" },
                    ].map(s => (
                      <div key={s.label} style={{ textAlign: "center" }}>
                        <div style={{ fontFamily: "'Bebas Neue'", fontSize: 26, color: s.color }}>{s.count}<span style={{ fontSize: 12, color: "#1e2530" }}>/{activeWeek.total}</span></div>
                        <div style={{ fontSize: 8, color: "#1e2530", letterSpacing: 1 }}>{s.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Setup breakdown + cumulative equity */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>

                {/* Setup breakdown */}
                <div style={{ background: "#0c0f16", border: "1px solid #141c28", padding: "18px 20px" }}>
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 14, textTransform: "uppercase" }}>Setup Performance This Week</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {SETUP_TYPES.map(s => {
                      const st = activeWeek.trades.filter(t => t.setupType === s);
                      if (!st.length) return null;
                      const wr = ((st.filter(t => t.outcome==="Win").length / st.length)*100).toFixed(0);
                      const color = SETUP_COLORS[s];
                      return (
                        <div key={s}>
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                            <span style={{ fontSize: 10, color }}>{s}</span>
                            <span style={{ fontSize: 10, color: parseInt(wr)>=50?"#2a9d8f":"#fc8181" }}>{wr}% WR <span style={{ color: "#1e2530" }}>({st.length})</span></span>
                          </div>
                          <div style={{ height: 4, background: "#0d1015", borderRadius: 2 }}>
                            <div style={{ height: "100%", width: `${wr}%`, background: color, borderRadius: 2, opacity: 0.7, transition: "width 0.5s" }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Cumulative P&L curve */}
                <div style={{ background: "#0c0f16", border: "1px solid #141c28", padding: "18px 20px" }}>
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 14, textTransform: "uppercase" }}>Cumulative P&L Curve</div>
                  {(() => {
                    const sorted = [...activeWeek.trades].sort((a,b) => new Date(a.date)-new Date(b.date));
                    let cum = 0;
                    const points = [0, ...sorted.map(t => { cum += parseFloat(t.profitPct)||0; return cum; })];
                    const minV = Math.min(...points); const maxV = Math.max(...points);
                    const range = maxV - minV || 1;
                    const W = 320, H = 80;
                    const pts = points.map((v, i) => `${(i/(points.length-1||1))*W},${H - ((v-minV)/range)*H}`).join(" ");
                    const finalColor = cum >= 0 ? "#2a9d8f" : "#e76f51";
                    return (
                      <div>
                        <svg width="100%" viewBox={`0 0 ${W} ${H+10}`} style={{ overflow: "visible" }}>
                          <defs>
                            <linearGradient id="curveFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={finalColor} stopOpacity="0.3" />
                              <stop offset="100%" stopColor={finalColor} stopOpacity="0" />
                            </linearGradient>
                          </defs>
                          <polygon points={`0,${H} ${pts} ${W},${H}`} fill="url(#curveFill)" />
                          <polyline points={pts} fill="none" stroke={finalColor} strokeWidth="2" strokeLinejoin="round" />
                          {points.map((v, i) => (
                            <circle key={i} cx={(i/(points.length-1||1))*W} cy={H - ((v-minV)/range)*H} r="3" fill={finalColor} opacity="0.8" />
                          ))}
                          <line x1={0} y1={H - ((0-minV)/range)*H} x2={W} y2={H - ((0-minV)/range)*H} stroke="#1e2530" strokeWidth="1" strokeDasharray="4,4" />
                        </svg>
                        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
                          <span style={{ fontSize: 9, color: "#1e2530" }}>Trade 0</span>
                          <span style={{ fontSize: 9, color: finalColor }}>{cum>=0?"+":""}{cum.toFixed(2)}% total</span>
                          <span style={{ fontSize: 9, color: "#1e2530" }}>Trade {sorted.length}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Trade list for this week */}
              <div style={{ background: "#0c0f16", border: "1px solid #141c28", padding: "18px 20px" }}>
                <div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 14, textTransform: "uppercase" }}>Trades This Week ({activeWeek.total})</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {activeWeek.trades.map(t => {
                    const pnl = parseFloat(t.profitPct);
                    return (
                      <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 12px", background: "#080b0e", border: "1px solid #0d1015" }}>
                        <span style={{ fontSize: 9, color: "#2d3748", width: 80, flexShrink: 0 }}>{t.date}</span>
                        <span style={{ fontWeight: 700, letterSpacing: 1, width: 60, color: "#c8d6e5", fontSize: 12 }}>{t.ticker}</span>
                        <span style={{ color: t.direction==="Long"?"#2a9d8f":"#fc8181", fontSize: 9, width: 36 }}>{t.direction}</span>
                        <span style={{ color: SETUP_COLORS[t.setupType], fontSize: 9, width: 70 }}>{t.setupType}</span>
                        <span className="chip" style={{ fontSize: 9 }}>{t.timeframe}</span>
                        <div style={{ flex: 1, height: 2, background: "#0d1015" }}>
                          <div style={{ height: "100%", width: `${Math.min(Math.abs(pnl)*8, 100)}%`, background: pnl>=0?"#2a9d8f":"#e76f51" }} />
                        </div>
                        <span style={{ fontFamily: "'Bebas Neue'", fontSize: 16, color: pnl>=0?"#2a9d8f":"#fc8181", minWidth: 60, textAlign: "right" }}>
                          {t.profitPct?`${pnl>=0?"+":""}${t.profitPct}%`:"—"}
                        </span>
                        <span style={{ color: EXEC_COLORS[t.execution], fontSize: 9, width: 44 }}>{t.execution}</span>
                        <span style={{ color: t.followedPlan==="Yes"?"#2a9d8f":"#e53e3e", fontSize: 9, fontWeight: 600 }}>{t.followedPlan==="Yes"?"✓":"✗"}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>)}
          </>)}
        </>)}

        {/* ========== REVIEW ========== */}
        {view === "review" && (<>
          <div style={{ fontSize: 9, letterSpacing: 3, color: "#2a9d8f", marginBottom: 24, textTransform: "uppercase" }}>▸ Trade Review Journal</div>
          {trades.length === 0 ? (
            <div style={{ textAlign: "center", padding: "64px 0", color: "#141c28", fontSize: 10, letterSpacing: 3 }}>NO TRADES TO REVIEW YET</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[...trades].reverse().map(t => {
                const pnl = parseFloat(t.profitPct);
                const dp = calcDollarPnl(t.positionSize, t.profitPct);
                const rr = calcRR(t.entry, t.exit, t.stopLoss);
                return (
                  <div key={t.id} style={{ background: "#0c0f16", border: `1px solid ${t.outcome==="Win"?"#112420":"#201212"}`, padding: "16px 20px" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                        <span style={{ fontFamily: "'Bebas Neue'", fontSize: 22, letterSpacing: 4, color: "#c8d6e5" }}>{t.ticker}</span>
                        <span style={{ fontSize: 9, color: "#2d3748" }}>{t.date}</span>
                        <span style={{ color: SETUP_COLORS[t.setupType], fontSize: 9, letterSpacing: 1 }}>{t.setupType?.toUpperCase()}</span>
                        <span className="chip">{t.timeframe}</span>
                        <span style={{ color: t.direction==="Long"?"#2a9d8f":"#fc8181", fontSize: 9 }}>{t.direction}</span>
                      </div>
                      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                        {rr && <span style={{ fontSize: 10, color: "#4a5568" }}>{rr}R</span>}
                        {dp && <span style={{ fontSize: 11, color: parseFloat(dp)>=0?"#2a9d8f":"#fc8181" }}>{parseFloat(dp)>=0?"+":""}${dp}</span>}
                        <span style={{ fontFamily: "'Bebas Neue'", fontSize: 26, color: pnl>=0?"#2a9d8f":"#fc8181" }}>{t.profitPct?`${pnl>=0?"+":""}${t.profitPct}%`:"—"}</span>
                      </div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, padding: "12px 0", borderTop: "1px solid #0d1015", borderBottom: "1px solid #0d1015", marginBottom: 14 }}>
                      <div><div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 5 }}>EXECUTION</div><span style={{ color: EXEC_COLORS[t.execution], fontSize: 14, fontWeight: 500 }}>{t.execution}</span></div>
                      <div><div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 5 }}>EMOTION</div><span style={{ color: EMOTION_COLORS[t.emotion], fontSize: 14, fontWeight: 500 }}>{t.emotion}</span></div>
                      <div><div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 5 }}>FOLLOWED PLAN</div><span style={{ color: t.followedPlan==="Yes"?"#2a9d8f":"#e53e3e", fontSize: 14, fontWeight: 700 }}>{t.followedPlan}</span></div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                      <div><div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 5 }}>THESIS</div><div style={{ fontSize: 11, color: "#2d3748", lineHeight: 1.8 }}>{t.notes||<span style={{ color: "#141c28" }}>No thesis.</span>}</div></div>
                      <div><div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 5 }}>REVIEW NOTES</div><div style={{ fontSize: 11, color: "#4a5568", lineHeight: 1.8 }}>{t.reviewNotes||<span style={{ color: "#141c28" }}>No review notes.</span>}</div></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>)}

        {/* ========== STATS ========== */}
        {view === "dashboard" && (<>
          <div style={{ fontSize: 9, letterSpacing: 3, color: "#2a9d8f", marginBottom: 24, textTransform: "uppercase" }}>▸ All-Time Performance</div>
          {!globalStats ? (
            <div style={{ textAlign: "center", padding: "64px 0", color: "#141c28", fontSize: 10, letterSpacing: 3 }}>NO DATA — LOG SOME TRADES FIRST</div>
          ) : (<>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 12, marginBottom: 12 }}>
              {[
                { l:"Total Trades", v: globalStats.total, u:"", c:"#c8d6e5" },
                { l:"Win Rate", v: globalStats.winRate, u:"%", c: parseFloat(globalStats.winRate)>=50?"#2a9d8f":"#fc8181" },
                { l:"Avg Win", v:`+${globalStats.avgWin}`, u:"%", c:"#2a9d8f" },
                { l:"Avg Loss", v:`-${globalStats.avgLoss}`, u:"%", c:"#fc8181" },
                { l:"Profit Factor", v: globalStats.profitFactor, u:"", c: parseFloat(globalStats.profitFactor)>=1?"#e9c46a":"#fc8181" },
                { l:"Best Setup", v: globalStats.bestSetup, u:"", c: SETUP_COLORS[globalStats.bestSetup]||"#a78bfa", small: true },
              ].map(s => (
                <div key={s.l} className="sc">
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 10, textTransform: "uppercase" }}>{s.l}</div>
                  <div style={{ fontFamily: "'Bebas Neue'", fontSize: s.small ? 26 : 38, letterSpacing: 2, lineHeight: 1, color: s.c }}>{s.v}<span style={{ fontSize: 14, color: "#1e2530" }}>{s.u}</span></div>
                </div>
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 12 }}>
              {[
                { l:"Followed Plan", v: globalStats.followedPlanPct, c: parseInt(globalStats.followedPlanPct)>=70?"#2a9d8f":"#e76f51" },
                { l:"Calm Mindset", v: globalStats.calmPct, c: parseInt(globalStats.calmPct)>=70?"#2a9d8f":"#e9c46a" },
                { l:"Good Execution", v: globalStats.goodExecPct, c: parseInt(globalStats.goodExecPct)>=70?"#2a9d8f":"#e76f51" },
              ].map(s => (
                <div key={s.l} className="sc">
                  <div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 10, textTransform: "uppercase" }}>{s.l}</div>
                  <div className="bnum" style={{ color: s.c }}>{s.v}<span style={{ fontSize: 14, color: "#1e2530" }}>%</span></div>
                  <div style={{ marginTop: 10, height: 2, background: "#0d1015", borderRadius: 2 }}>
                    <div style={{ height: "100%", width: `${s.v}%`, background: s.c, borderRadius: 2 }} />
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div className="sc">
                <div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 12, textTransform: "uppercase" }}>Setup Win Rate (All-Time)</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {SETUP_TYPES.filter(s => trades.some(t => t.setupType===s)).map(s => {
                    const st = trades.filter(t => t.setupType===s);
                    const wr = ((st.filter(t=>t.outcome==="Win").length/st.length)*100).toFixed(0);
                    return (
                      <div key={s}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                          <span style={{ fontSize: 10, color: SETUP_COLORS[s] }}>{s}</span>
                          <span style={{ fontSize: 10, color: parseInt(wr)>=50?"#2a9d8f":"#fc8181" }}>{wr}% <span style={{ color: "#1e2530" }}>({st.length})</span></span>
                        </div>
                        <div style={{ height: 3, background: "#0d1015", borderRadius: 2 }}>
                          <div style={{ height: "100%", width: `${wr}%`, background: SETUP_COLORS[s], borderRadius: 2, opacity: 0.7 }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="sc">
                <div style={{ fontSize: 8, letterSpacing: 2, color: "#1e2530", marginBottom: 12, textTransform: "uppercase" }}>Weekly P&L Summary</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {weeklyData.map(w => (
                    <div key={w.weekKey} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ fontSize: 8, color: "#1e2530", width: 120, flexShrink: 0 }}>{w.label.split("–")[0].trim()}</span>
                      <div style={{ flex: 1, height: 3, background: "#0d1015" }}>
                        <div style={{ height: "100%", width: `${Math.min(Math.abs(parseFloat(w.totalPnl))*10, 100)}%`, background: parseFloat(w.totalPnl)>=0?"#2a9d8f":"#e76f51" }} />
                      </div>
                      <span style={{ fontSize: 9, color: parseFloat(w.totalPnl)>=0?"#2a9d8f":"#fc8181", width: 55, textAlign: "right" }}>{parseFloat(w.totalPnl)>=0?"+":""}{w.totalPnl}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>)}
        </>)}

      </div>
    </div>
  );
}
