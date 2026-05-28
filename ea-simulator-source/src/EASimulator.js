import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, ComposedChart } from "recharts";

const MONTHS_MAX = 24;

const defaultState = {
  eaInitial: 10,
  eaMonthlyRate: 15,
  months: 24,
  // 裁量: シンプル3項目
  discInitial: 5,        // 初期資金（万円）
  discMonthlyTopup: 3,   // 毎月の追加入金（万円）
  discLevel: 1,          // 経験レベル 1=初心者, 2=中級者, 3=経験者
};

// 経験レベルから裏パラメータを自動算出
const DISC_PRESETS = {
  1: { lossRate: -20, profitStart: 25, transition: 4, profitRate: 3, label: "初心者", desc: "月-20%の損失が続き、安定まで2年以上" },
  2: { lossRate: -10, profitStart: 13, transition: 4, profitRate: 5, label: "中級者", desc: "月-10%の損失、1年ほどで安定化" },
  3: { lossRate: -5,  profitStart: 7,  transition: 3, profitRate: 8, label: "経験者", desc: "月-5%程度、半年ほどで安定化" },
};

function formatYen(v) {
  if (v >= 10000) return `${(v / 10000).toFixed(1)}億`;
  if (v >= 1) return `${v.toFixed(0)}万`;
  if (v >= 0.1) return `${(v * 10).toFixed(0)}千`;
  return `${(v * 10000).toFixed(0)}円`;
}

function formatYenFull(v) {
  if (v >= 10000) return `${(v / 10000).toFixed(2)}億円`;
  return `${v.toFixed(1)}万円`;
}

// --- Animated Counter ---
function AnimatedNumber({ value, color, fontSize = 28 }) {
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);
  const raf = useRef(null);

  useEffect(() => {
    const from = prev.current;
    const to = value;
    const duration = 500;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * ease);
      if (t < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    prev.current = to;
    return () => cancelAnimationFrame(raf.current);
  }, [value]);

  return (
    <span style={{
      color, fontSize, fontWeight: 800,
      fontFamily: "'DM Mono', 'JetBrains Mono', monospace",
      letterSpacing: -0.5,
    }}>
      {formatYen(display)}
    </span>
  );
}

// --- Design Tokens (Banking / Trust) ---
const T = {
  bg: "#f7f8fa",
  card: "#ffffff",
  cardBorder: "#e5e7ec",
  cardShadow: "0 1px 4px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.02)",
  navy: "#0f2b4a",
  navyLight: "#1a3d62",
  text: "#1a2332",
  textSub: "#5a6a7e",
  textMuted: "#9ba7b6",
  eaCompound: "#0066cc",
  eaSimple: "#66aaee",
  disc: "#c4550a",
  discLight: "#e8720c",
  green: "#0a8a50",
  red: "#cc2233",
  gold: "#b8860b",
  accent: "#0066cc",
  accentBg: "rgba(0,102,204,0.06)",
  radius: 10,
};

function Panel({ children, style = {} }) {
  return (
    <div style={{
      background: T.card, border: `1px solid ${T.cardBorder}`,
      borderRadius: T.radius, padding: 24,
      boxShadow: T.cardShadow, ...style,
    }}>
      {children}
    </div>
  );
}

function SectionTitle({ icon, title, color }) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 10, marginBottom: 20,
      paddingBottom: 14, borderBottom: `2px solid ${color}15`,
    }}>
      <div style={{
        width: 32, height: 32, borderRadius: 8,
        background: `${color}10`, display: "flex",
        alignItems: "center", justifyContent: "center",
        fontSize: 16,
      }}>{icon}</div>
      <span style={{ fontSize: 15, fontWeight: 700, color: T.text }}>{title}</span>
    </div>
  );
}

function SliderInput({ label, value, onChange, min, max, step = 1, unit = "", formatDisplay, color, hint }) {
  const display = formatDisplay ? formatDisplay(value) : `${value}${unit}`;
  const c = color || T.accent;
  return (
    <div style={{ marginBottom: 22 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
        <span style={{ color: T.textSub, fontSize: 13, fontWeight: 500 }}>{label}</span>
        <span style={{
          color: c, fontSize: 15, fontWeight: 700,
          fontFamily: "'DM Mono', monospace",
        }}>{display}</span>
      </div>
      {hint && <div style={{ color: T.textMuted, fontSize: 11, marginBottom: 6 }}>{hint}</div>}
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="slider" style={{ "--accent": c }}
      />
    </div>
  );
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div style={{
      background: "#fff", border: `1px solid ${T.cardBorder}`, borderRadius: 8,
      padding: "12px 16px", boxShadow: "0 4px 16px rgba(0,0,0,0.1)",
      minWidth: 180,
    }}>
      <div style={{ color: T.navy, fontSize: 13, marginBottom: 8, fontWeight: 700 }}>
        {label}ヶ月目
      </div>
      {payload.map((entry, i) => (
        <div key={i} style={{
          display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 4,
          paddingBottom: 4, borderBottom: i < payload.length - 1 ? "1px solid #f0f0f0" : "none",
        }}>
          <span style={{ color: entry.color, fontSize: 12, fontWeight: 600 }}>{entry.name}</span>
          <span style={{
            color: T.text, fontSize: 13, fontWeight: 700,
            fontFamily: "'DM Mono', monospace",
          }}>{formatYenFull(entry.value)}</span>
        </div>
      ))}
    </div>
  );
}

// --- Monthly Table ---
function MonthlyTable({ data }) {
  const [expanded, setExpanded] = useState(false);
  const visibleData = expanded ? data : data.slice(0, 7);

  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{
        width: "100%", borderCollapse: "collapse", fontSize: 13,
        fontFamily: "'DM Mono', 'JetBrains Mono', monospace",
      }}>
        <thead>
          <tr style={{ borderBottom: `2px solid ${T.navy}15` }}>
            {["月", "EA（複利）", "EA（単利）", "裁量残高", "裁量 累計投入"].map((h, i) => (
              <th key={i} style={{
                padding: "10px 8px", textAlign: i === 0 ? "center" : "right",
                color: T.textSub, fontSize: 11, fontWeight: 600,
                letterSpacing: 0.3, whiteSpace: "nowrap",
              }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visibleData.map((row, i) => {
            const isNeg = row.discretionary < row.invested;
            return (
              <tr key={i} style={{
                borderBottom: "1px solid #f2f3f5",
                background: i % 2 === 0 ? "#fafbfc" : "#fff",
                transition: "background 0.15s",
              }}
                onMouseEnter={(e) => e.currentTarget.style.background = `${T.accent}06`}
                onMouseLeave={(e) => e.currentTarget.style.background = i % 2 === 0 ? "#fafbfc" : "#fff"}
              >
                <td style={{ padding: "9px 8px", textAlign: "center", color: T.textSub, fontWeight: 600 }}>{row.month}</td>
                <td style={{ padding: "9px 8px", textAlign: "right", color: T.eaCompound, fontWeight: 600 }}>{formatYenFull(row.eaCompound)}</td>
                <td style={{ padding: "9px 8px", textAlign: "right", color: T.eaSimple, fontWeight: 600 }}>{formatYenFull(row.eaSimple)}</td>
                <td style={{ padding: "9px 8px", textAlign: "right", color: isNeg ? T.red : T.green, fontWeight: 600 }}>{formatYenFull(row.discretionary)}</td>
                <td style={{ padding: "9px 8px", textAlign: "right", color: T.textMuted }}>{formatYenFull(row.invested)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {data.length > 7 && (
        <button onClick={() => setExpanded(!expanded)} style={{
          display: "block", margin: "12px auto 0", background: T.accentBg,
          border: `1px solid ${T.accent}20`, color: T.accent,
          borderRadius: 6, padding: "6px 20px", fontSize: 13, fontWeight: 600,
          cursor: "pointer", transition: "all 0.15s",
        }}>
          {expanded ? "折りたたむ ▲" : `全${data.length}ヶ月を表示 ▼`}
        </button>
      )}
    </div>
  );
}

// ===================== MAIN =====================
export default function EASimulator() {
  const [s, setS] = useState(defaultState);
  const [tab, setTab] = useState("both");
  const [showTable, setShowTable] = useState(false);

  const upd = useCallback((field, val) => setS((p) => ({ ...p, [field]: val })), []);

  const data = useMemo(() => {
    const p = DISC_PRESETS[s.discLevel];
    const rows = [];
    let eaCompound = s.eaInitial;
    let discBal = s.discInitial;
    let discTotalInvested = s.discInitial;

    for (let m = 0; m <= s.months; m++) {
      if (m > 0) {
        eaCompound *= 1 + s.eaMonthlyRate / 100;
        // 裁量: 毎月追加入金
        if (s.discMonthlyTopup > 0) {
          discBal += s.discMonthlyTopup;
          discTotalInvested += s.discMonthlyTopup;
        }
        const lossEnd = p.profitStart - 1;
        const transEnd = lossEnd + p.transition;
        if (m <= lossEnd) {
          discBal *= 1 + p.lossRate / 100;
          if (discBal < 0.01) discBal = 0.01;
        } else if (m <= transEnd) {
          const progress = (m - lossEnd) / p.transition;
          const rate = p.lossRate + (p.profitRate - p.lossRate) * progress;
          discBal *= 1 + rate / 100;
        } else {
          discBal *= 1 + p.profitRate / 100;
        }
      }
      const eaSimple = s.eaInitial + s.eaInitial * (s.eaMonthlyRate / 100) * m;
      rows.push({
        month: m, eaCompound: Math.round(eaCompound * 100) / 100,
        eaSimple: Math.round(eaSimple * 100) / 100,
        discretionary: Math.round(discBal * 100) / 100,
        invested: discTotalInvested,
      });
    }
    return rows;
  }, [s]);

  const last = data[data.length - 1] || {};
  const finalCompound = last.eaCompound || 0;
  const finalSimple = last.eaSimple || 0;
  const finalDisc = last.discretionary || 0;
  const totalInvested = last.invested || 0;
  const discPL = finalDisc - totalInvested;

  const tabs = [
    { id: "both", label: "比較チャート" },
    { id: "ea", label: "EA単体" },
    { id: "disc", label: "裁量単体" },
  ];

  return (
    <div style={{
      minHeight: "100vh", background: T.bg, color: T.text,
      fontFamily: "'Noto Sans JP', -apple-system, sans-serif",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@300;400;500;600;700;800;900&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet" />

      {/* ===== Header ===== */}
      <div style={{
        background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 100%)`,
        padding: "40px 20px 48px", textAlign: "center",
        borderBottom: `3px solid ${T.gold}`,
      }}>
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 12,
          background: "rgba(255,255,255,0.08)", borderRadius: 20,
          padding: "5px 14px",
        }}>
          <div style={{
            width: 7, height: 7, borderRadius: "50%",
            background: "#4ade80", boxShadow: "0 0 8px #4ade80",
            animation: "pulse 2s infinite",
          }} />
          <span style={{ fontSize: 11, fontWeight: 600, color: "rgba(255,255,255,0.7)", letterSpacing: 2 }}>SIMULATION TOOL</span>
        </div>
        <h1 style={{
          fontSize: "clamp(26px, 5vw, 40px)", fontWeight: 900,
          color: "#ffffff", margin: "0 0 8px", letterSpacing: 0.5,
        }}>
          EA資金シミュレーター
        </h1>
        <p style={{
          color: "rgba(255,255,255,0.55)", fontSize: 14, margin: 0, fontWeight: 400,
        }}>
          EA自動売買と裁量トレード、24ヶ月後の資金差をシミュレーション
        </p>
      </div>

      <div style={{ maxWidth: 960, margin: "0 auto", padding: "28px 16px 60px" }}>

        {/* ===== Stat Cards ===== */}
        <div style={{
          display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 14, marginBottom: 24, marginTop: -36,
        }}>
          {[
            { label: "EA 複利（最終）", val: finalCompound, color: T.eaCompound, sub: `初期${s.eaInitial}万 → ${(finalCompound / s.eaInitial).toFixed(1)}倍` },
            { label: "EA 単利（最終）", val: finalSimple, color: T.eaSimple, sub: `毎月 +${(s.eaInitial * s.eaMonthlyRate / 100).toFixed(1)}万円ずつ` },
            { label: "裁量トレード（最終）", val: finalDisc, color: T.disc, sub: `累計投入 ${totalInvested.toFixed(0)}万円  ${discPL >= 0 ? "▲" : "▼"}${formatYen(Math.abs(discPL))}` },
          ].map((c, i) => (
            <Panel key={i} style={{ padding: "20px 22px", position: "relative", overflow: "hidden" }}>
              <div style={{
                position: "absolute", top: 0, left: 0, right: 0, height: 3,
                background: c.color, opacity: 0.7,
              }} />
              <div style={{ color: T.textMuted, fontSize: 11, fontWeight: 600, marginBottom: 6, letterSpacing: 0.5 }}>
                {c.label}
              </div>
              <AnimatedNumber value={c.val} color={c.color} />
              <div style={{ color: T.textSub, fontSize: 11, marginTop: 6 }}>{c.sub}</div>
            </Panel>
          ))}
        </div>

        {/* ===== Chart ===== */}
        <Panel style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", gap: 4 }}>
              {tabs.map((t) => (
                <button key={t.id} onClick={() => setTab(t.id)} style={{
                  background: tab === t.id ? T.navy : "transparent",
                  color: tab === t.id ? "#fff" : T.textMuted,
                  border: `1px solid ${tab === t.id ? T.navy : T.cardBorder}`,
                  borderRadius: 6, padding: "6px 14px", fontSize: 12, fontWeight: 600,
                  cursor: "pointer", transition: "all 0.2s",
                }}>
                  {t.label}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 16 }}>
              {[
                { color: T.eaCompound, label: "EA複利", dash: false },
                { color: T.eaSimple, label: "EA単利", dash: true },
                { color: T.disc, label: "裁量", dash: false },
              ].map((l, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <div style={{
                    width: 16, height: l.dash ? 0 : 3,
                    borderTop: l.dash ? `2px dashed ${l.color}` : "none",
                    background: l.dash ? "none" : l.color, borderRadius: 1,
                  }} />
                  <span style={{ fontSize: 11, color: T.textMuted }}>{l.label}</span>
                </div>
              ))}
            </div>
          </div>

          <ResponsiveContainer width="100%" height={400}>
            <ComposedChart data={data} margin={{ top: 10, right: 12, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="gC" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={T.eaCompound} stopOpacity={0.15} />
                  <stop offset="100%" stopColor={T.eaCompound} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gS" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={T.eaSimple} stopOpacity={0.1} />
                  <stop offset="100%" stopColor={T.eaSimple} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gD" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={T.disc} stopOpacity={0.12} />
                  <stop offset="100%" stopColor={T.disc} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8eaed" />
              <XAxis dataKey="month" stroke="#d0d5dd"
                tick={{ fill: T.textMuted, fontSize: 11 }}
                tickFormatter={(v) => `${v}M`}
              />
              <YAxis stroke="#d0d5dd"
                tick={{ fill: T.textMuted, fontSize: 11 }}
                tickFormatter={formatYen} width={58}
              />
              <Tooltip content={<CustomTooltip />} />
              {(tab === "both" || tab === "ea") && (
                <Area type="monotone" dataKey="eaCompound" stroke={T.eaCompound}
                  strokeWidth={2.5} fill="url(#gC)" name="EA（複利）"
                  dot={false} activeDot={{ r: 5, fill: T.eaCompound, stroke: "#fff", strokeWidth: 2 }}
                />
              )}
              {(tab === "both" || tab === "ea") && (
                <Area type="monotone" dataKey="eaSimple" stroke={T.eaSimple}
                  strokeWidth={2} strokeDasharray="6 3" fill="url(#gS)" name="EA（単利）"
                  dot={false} activeDot={{ r: 4, fill: T.eaSimple, stroke: "#fff", strokeWidth: 2 }}
                />
              )}
              {(tab === "both" || tab === "disc") && (
                <Area type="monotone" dataKey="discretionary" stroke={T.disc}
                  strokeWidth={2.5} fill="url(#gD)" name="裁量トレード"
                  dot={false} activeDot={{ r: 5, fill: T.disc, stroke: "#fff", strokeWidth: 2 }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </Panel>

        {/* ===== Monthly Table Toggle ===== */}
        <Panel style={{ marginBottom: 20 }}>
          <div style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            cursor: "pointer",
          }} onClick={() => setShowTable(!showTable)}>
            <SectionTitle icon="📊" title="月次収益テーブル" color={T.navy} />
            <span style={{
              color: T.accent, fontSize: 13, fontWeight: 600,
              transition: "transform 0.2s",
              transform: showTable ? "rotate(180deg)" : "none",
            }}>▼</span>
          </div>
          {showTable && <MonthlyTable data={data.slice(1)} />}
        </Panel>

        {/* ===== Settings ===== */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, marginBottom: 20 }}>
          <Panel>
            <SectionTitle icon="🤖" title="EA自動売買の設定" color={T.eaCompound} />
            <SliderInput label="初期資金" value={s.eaInitial}
              onChange={(v) => upd("eaInitial", v)}
              min={10} max={1000} step={10}
              formatDisplay={(v) => `${v}万円`} color={T.eaCompound}
              hint="EAの最低運用資金は10万円〜"
            />
            <SliderInput label="月利" value={s.eaMonthlyRate}
              onChange={(v) => upd("eaMonthlyRate", v)}
              min={1} max={50} step={0.5} unit="%" color={T.eaCompound}
              hint="当EAの想定月利は15%です"
            />
            <SliderInput label="シミュレーション期間" value={s.months}
              onChange={(v) => upd("months", v)}
              min={1} max={MONTHS_MAX} step={1}
              formatDisplay={(v) => `${v}ヶ月（${(v / 12).toFixed(1)}年）`} color={T.eaCompound}
            />
          </Panel>

          <Panel>
            <SectionTitle icon="📈" title="裁量トレードの設定" color={T.disc} />
            <SliderInput label="初期資金" value={s.discInitial}
              onChange={(v) => upd("discInitial", v)}
              min={1} max={500} step={1}
              formatDisplay={(v) => `${v}万円`} color={T.disc}
              hint="裁量の最低資金は1万円〜"
            />
            <SliderInput label="毎月の追加入金" value={s.discMonthlyTopup}
              onChange={(v) => upd("discMonthlyTopup", v)}
              min={0} max={50} step={1}
              formatDisplay={(v) => v === 0 ? "なし" : `${v}万円 / 月`} color={T.disc}
              hint="負けを補填するために毎月いくら入金しますか？"
            />
            {/* トレード経験レベル */}
            <div style={{ marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
                <span style={{ color: T.textSub, fontSize: 13, fontWeight: 500 }}>トレード経験</span>
                <span style={{
                  color: T.disc, fontSize: 14, fontWeight: 700,
                  fontFamily: "'DM Mono', monospace",
                }}>{DISC_PRESETS[s.discLevel].label}</span>
              </div>
              <div style={{ color: T.textMuted, fontSize: 11, marginBottom: 10 }}>
                あなたの裁量トレード経験に近いものを選んでください
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                {[1, 2, 3].map((lv) => {
                  const pr = DISC_PRESETS[lv];
                  const active = s.discLevel === lv;
                  return (
                    <button key={lv} onClick={() => upd("discLevel", lv)} style={{
                      flex: 1, padding: "12px 8px", borderRadius: 8, cursor: "pointer",
                      background: active ? `${T.disc}0d` : "#fafbfc",
                      border: `2px solid ${active ? T.disc : T.cardBorder}`,
                      transition: "all 0.2s",
                    }}>
                      <div style={{
                        fontSize: 13, fontWeight: 700, marginBottom: 4,
                        color: active ? T.disc : T.text,
                      }}>{pr.label}</div>
                      <div style={{
                        fontSize: 10, color: T.textMuted, lineHeight: 1.4,
                      }}>{pr.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </Panel>
        </div>

        {/* ===== Guide ===== */}
        <Panel style={{ borderLeft: `4px solid ${T.navy}` }}>
          <div style={{ fontSize: 13, color: T.textSub, lineHeight: 2.0 }}>
            <div style={{ fontWeight: 700, color: T.navy, marginBottom: 8, fontSize: 14 }}>このシミュレーターの見方</div>
            <span style={{ color: T.eaCompound, fontWeight: 700 }}>● EA（複利）</span>
            ：毎月の利益を元本に組み込み、複利で資金が加速的に増えるモデル。長期ほど効果が大きくなります。
            <br />
            <span style={{ color: T.eaSimple, fontWeight: 700 }}>● EA（単利）</span>
            ：毎月の利益を出金し、常に初期資金ベースで運用する堅実モデル。毎月一定額の利益を手元に確保できます。
            <br />
            <span style={{ color: T.disc, fontWeight: 700 }}>● 裁量トレード</span>
            ：最初の1年はほぼ利益ゼロ〜マイナス。追加入金を繰り返しながら経験を積み、安定化後にようやく利益が出始めるモデルです。
            <br /><br />
            <span style={{ color: T.textMuted, fontSize: 12 }}>
              ※ 本シミュレーションは簡易モデルです。実際の運用成績を保証するものではありません。投資は自己責任でお願いいたします。
            </span>
          </div>
        </Panel>

        {/* Footer */}
        <div style={{ textAlign: "center", padding: "32px 0 0", color: T.textMuted, fontSize: 11 }}>
          EA資金シミュレーター © {new Date().getFullYear()}
        </div>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
        .slider {
          width: 100%;
          height: 6px;
          border-radius: 3px;
          appearance: none;
          -webkit-appearance: none;
          background: #e8eaed;
          outline: none;
          transition: background 0.15s;
        }
        .slider::-webkit-slider-thumb {
          appearance: none;
          -webkit-appearance: none;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: var(--accent, ${T.accent});
          cursor: pointer;
          box-shadow: 0 1px 4px rgba(0,0,0,0.15), 0 0 0 3px rgba(0,102,204,0.1);
          transition: box-shadow 0.15s;
        }
        .slider::-webkit-slider-thumb:hover {
          box-shadow: 0 1px 6px rgba(0,0,0,0.2), 0 0 0 5px rgba(0,102,204,0.12);
        }
        .slider::-moz-range-thumb {
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: var(--accent, ${T.accent});
          cursor: pointer;
          border: none;
          box-shadow: 0 1px 4px rgba(0,0,0,0.15);
        }
        .num-input {
          background: #fff;
          border: 1px solid ${T.cardBorder};
          border-radius: 5px;
          padding: 3px 5px;
          font-size: 13px;
          text-align: center;
          font-family: 'DM Mono', monospace;
          outline: none;
          transition: border-color 0.15s;
        }
        .num-input:focus {
          border-color: ${T.disc};
        }
        table tr { transition: background 0.1s; }
      `}</style>
    </div>
  );
}
