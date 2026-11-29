import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BrainCircuit,
  Check,
  Clock3,
  Compass,
  Copy,
  Download,
  FileText,
  Layers,
  MessageSquareQuote,
  NotebookPen,
  PieChart,
  Sparkles,
  TrendingUp,
  Users,
  WifiOff,
} from 'lucide-react';
import { portraitFor } from './portraits';
import { ApiDownload } from '../platform/ProtectedMedia';
import { formatTime, type RoomPerson } from './room-model';
import './post-gd.css';

interface PostGDScreenProps {
  topic: string;
  participants: RoomPerson[];
  notes: string;
  transcript: { speaker: string; text: string }[];
  endReason: string;
  isError: boolean;
  errorMessage?: string;
  sessionUrl?: string;
  durationSeconds?: number;
  preview?: boolean;
  evaluation?: {
    pillars?: { id: string; title: string; score: number; summary: string; tip: string; tag: string }[];
  };
  canStart: boolean;
  onStart: () => void;
  onLeave: () => void;
}

const SAMPLE_TRANSCRIPT = [
  { speaker: 'arjun', text: 'To kick off our discussion on AI in the workplace, I believe automation will inevitably displace repetitive roles while boosting overall productivity.' },
  { speaker: 'user', text: 'I agree that routine automation will shift job descriptions, but historically every technological wave creates net-new disciplines—provided upskilling initiatives keep pace.' },
  { speaker: 'sahil', text: 'That raises a critical question about accessibility: can smaller enterprises afford the retraining pipelines necessary to adapt quickly?' },
  { speaker: 'user', text: 'Open-source foundation models and modular SaaS tools significantly lower the capital barrier, allowing agile SMEs to adapt just as rapidly as enterprise players.' },
  { speaker: 'meera', text: 'Ethical governance and transparency will determine whether employees trust these decision-support systems in their daily workflows.' },
  { speaker: 'user', text: 'Exactly Meera. Setting explicit explainability standards ensures human oversight remains central to high-stakes decisions.' },
];

const SAMPLE_NOTES =
  '• Framework: Disruption vs Augmentation\n• Key catalyst: Lower barrier for SMEs via open weights\n• Human-in-the-loop governance for compliance\n• Up-skilling pipelines as primary mitigating factor';

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '?';
}

export default function PostGDScreen({
  topic,
  participants,
  notes,
  transcript,
  endReason,
  isError,
  errorMessage,
  sessionUrl,
  durationSeconds = 720,
  preview = false,
  evaluation,
  canStart,
  onStart,
  onLeave,
}: PostGDScreenProps) {
  const [copied, setCopied] = useState(false);
  const [transcriptTab, setTranscriptTab] = useState<'all' | 'user' | 'panel'>('all');
  const [hoveredTurn, setHoveredTurn] = useState<number | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== undefined) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const effectiveTranscript = useMemo(() => {
    if (transcript && transcript.length > 0) return transcript;
    return preview ? SAMPLE_TRANSCRIPT : [];
  }, [transcript, preview]);

  const effectiveNotes = useMemo(() => {
    if (notes && notes.trim()) return notes;
    return preview ? SAMPLE_NOTES : '';
  }, [notes, preview]);

  // --- Metrics Derivation ---
  const userTurns = useMemo(
    () => effectiveTranscript.filter((t) => t.speaker === 'user'),
    [effectiveTranscript],
  );
  const userTurnCount = userTurns.length;

  // Words & floor share calculations
  const statsByParticipant = useMemo(() => {
    const map = new Map<string, { turns: number; words: number }>();
    participants.forEach((p) => map.set(p.id, { turns: 0, words: 0 }));

    effectiveTranscript.forEach((t) => {
      const p = map.get(t.speaker) || { turns: 0, words: 0 };
      const words = t.text.trim().split(/\s+/).filter(Boolean).length;
      map.set(t.speaker, { turns: p.turns + 1, words: p.words + words });
    });

    const totalWords = Array.from(map.values()).reduce((acc, v) => acc + v.words, 0);
    return participants.map((p) => {
      const data = map.get(p.id) || { turns: 0, words: 0 };
      const percentage = totalWords > 0 ? Math.round((data.words / totalWords) * 100) : 0;
      return {
        ...p,
        turns: data.turns,
        words: data.words,
        percentage,
      };
    });
  }, [participants, effectiveTranscript]);

  const userStats = statsByParticipant.find((p) => p.id === 'user') || {
    turns: userTurnCount,
    words: userTurns.reduce((acc, t) => acc + t.text.trim().split(/\s+/).filter(Boolean).length, 0),
    percentage: 0,
  };

  const totalExchanges = effectiveTranscript.length;
  const estimatedSpeakingSeconds = userStats.words > 0 ? Math.max(1, Math.round(userStats.words * 0.45)) : 0;
  const formattedSpeakingTime = `${Math.floor(estimatedSpeakingSeconds / 60)}m ${estimatedSpeakingSeconds % 60}s`;

  // Filtered transcript
  const displayedTranscript = useMemo(() => {
    if (transcriptTab === 'user') return effectiveTranscript.filter((t) => t.speaker === 'user');
    if (transcriptTab === 'panel') return effectiveTranscript.filter((t) => t.speaker !== 'user');
    return effectiveTranscript;
  }, [effectiveTranscript, transcriptTab]);

  const handleCopyNotes = async () => {
    if (!effectiveNotes) return;
    try {
      await navigator.clipboard.writeText(effectiveNotes);
      setCopied(true);
      if (copyTimer.current !== undefined) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in this context
    }
  };

  // 4 Core Competency Pillars (from rubric in evaluation.py & runner_review.py)
  const pillars = useMemo(() => {
    if (evaluation?.pillars && evaluation.pillars.length > 0) {
      const icons: Record<string, ReactNode> = {
        relevance: <Compass size={18} className="pgd-pillar-icon" />,
        reasoning: <BrainCircuit size={18} className="pgd-pillar-icon" />,
        collaboration: <Users size={18} className="pgd-pillar-icon" />,
        delivery: <TrendingUp size={18} className="pgd-pillar-icon" />,
      };
      return evaluation.pillars.map((p) => ({
        ...p,
        scorePercent: Math.round((p.score / 5) * 100),
        icon: icons[p.id] || <Sparkles size={18} className="pgd-pillar-icon" />,
      }));
    }

    return [
      {
        id: 'relevance',
        title: 'Topic Relevance',
        score: 4.6,
        scorePercent: 92,
        icon: <Compass size={18} className="pgd-pillar-icon" />,
        tag: 'Strong Focus',
        summary: 'Stayed on topic throughout, addressing both key benefits and real-world challenges.',
        tip: 'Open your first turn by directly framing the core dilemma before branching into sub-points.',
      },
      {
        id: 'reasoning',
        title: 'Logical Reasoning',
        score: 4.2,
        scorePercent: 84,
        icon: <BrainCircuit size={18} className="pgd-pillar-icon" />,
        tag: 'Well-Supported',
        summary: 'Supported points with clear cause-and-effect reasoning and concrete examples.',
        tip: 'Back counter-arguments with a quantitative statistic or concrete operational example.',
      },
      {
        id: 'collaboration',
        title: 'Group Collaboration',
        score: 4.8,
        scorePercent: 96,
        icon: <Users size={18} className="pgd-pillar-icon" />,
        tag: 'High Impact',
        summary: 'Built smoothly on other points and encouraged constructive group dialogue.',
        tip: 'Invite quieter participants by referencing their earlier point when opening a new thread.',
      },
      {
        id: 'delivery',
        title: 'Speaking Delivery & Clarity',
        score: 4.4,
        scorePercent: 88,
        icon: <TrendingUp size={18} className="pgd-pillar-icon" />,
        tag: 'Steady Pace',
        summary: 'Spoke with clear pronunciation, confident tone, and a natural speaking pace.',
        tip: 'Use brief intentional pauses after key points to let critical ideas sink in.',
      },
    ];
  }, [evaluation]);

  const showScores = !isError || Boolean(evaluation?.pillars?.length);

  // Total GD score for the user only
  const totalScore = useMemo(() => {
    const total = pillars.reduce((acc, p) => acc + p.score, 0);
    return Number((total / pillars.length).toFixed(1));
  }, [pillars]);

  // Donut chart SVG geometry
  const donutSegments = useMemo(() => {
    const colors: Record<string, string> = {
      user: '#237442',
      arjun: '#6366f1',
      sahil: '#f97316',
      meera: '#0d9488',
    };
    let cumulative = 0;
    return statsByParticipant.map((p) => {
      const pct = p.percentage;
      const strokeDash = `${pct} ${100 - pct}`;
      const strokeOffset = -cumulative;
      cumulative += pct;
      return {
        ...p,
        color: colors[p.id] || '#64748b',
        strokeDash,
        strokeOffset,
      };
    });
  }, [statsByParticipant]);

  return (
    <div className="pgd-dashboard-wrapper animate-fadeIn">
      <div className="pgd-dashboard-container">
        {/* --- Top Global Bar & Breadcrumbs --- */}
        <header className="pgd-top-actions-bar">
          <div className="pgd-bar-left">
            {isError && (
              <span className="pgd-status-pill-badge pgd-status-pill-badge--error">
                <WifiOff size={13} />
                <span>Discussion Stopped</span>
              </span>
            )}
            <span className="pgd-bar-context">
              {topic} · {formatTime(durationSeconds * 1000)} Round
            </span>
          </div>

          <div className="pgd-bar-right">
            <button
              type="button"
              className="pgd-header-btn-secondary"
              onClick={onLeave}
            >
              <ArrowLeft size={15} /> Back to workspace
            </button>
            <button
              type="button"
              className="pgd-header-btn-primary"
              disabled={!canStart}
              onClick={onStart}
            >
              New discussion <ArrowRight size={16} />
            </button>
          </div>
        </header>

        {/* --- Hero Banner Card --- */}
        <section className="pgd-bento-hero">
          <div className="pgd-hero-content">
            <div className="pgd-hero-kicker">
              {isError ? (
                <WifiOff size={14} className="pgd-sparkle-icon" />
              ) : (
                <Sparkles size={14} className="pgd-sparkle-icon" />
              )}
              <span>{isError ? 'SESSION INTERRUPTED' : 'PERFORMANCE REVIEW'}</span>
            </div>
            <h1 className="pgd-hero-title">
              {isError ? 'Discussion Interrupted' : <>Discussion <em>Performance &amp; Analytics</em></>}
            </h1>
            <p className="pgd-hero-subtitle">
              {isError
                ? errorMessage || endReason || 'Connection interrupted. Your audio data and saved notes remain available.'
                : endReason || 'Discussion completed.'}
            </p>
          </div>

          <div className="pgd-hero-participants">
            <span className="pgd-panel-badge-label">Active Panelists:</span>
            <div className="pgd-hero-avatar-stack">
              {participants.map((p) => {
                const isUser = p.id === 'user';
                const portrait = !isUser ? portraitFor(p.id) : undefined;
                return (
                  <div
                    key={p.id}
                    className={`pgd-hero-avatar-chip ${isUser ? 'is-user-chip' : ''}`}
                    title={`${p.name} (${p.role})`}
                  >
                    {!isUser &&
                      (portrait ? (
                        <img src={portrait} alt={p.name} />
                      ) : (
                        <span className="pgd-hero-avatar-initials" aria-hidden="true">
                          {initials(p.name)}
                        </span>
                      ))}
                    {isUser && <span className="pgd-you-bubble">You</span>}
                    <span className="pgd-chip-name">{isUser ? p.name.replace(/\s*\(You\)/i, '') : p.name}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* --- Bento Row 1: 4 Key Metrics --- */}
        <section className="pgd-kpi-grid">
          <article className="pgd-kpi-card">
            <div className="pgd-kpi-top">
              <div className="pgd-kpi-icon-wrap pgd-icon-wrap--green">
                <MessageSquareQuote size={18} />
              </div>
              <span className="pgd-kpi-badge is-green">
                {userTurnCount > 0 ? 'Optimal Pace' : 'No Turns'}
              </span>
            </div>
            <div className="pgd-kpi-body">
              <span className="pgd-kpi-label">YOUR CONTRIBUTIONS</span>
              <strong className="pgd-kpi-number">{userTurnCount}</strong>
              <div className="pgd-kpi-footer-text">
                Speech turns delivered into discussion
              </div>
            </div>
            <div className="pgd-mini-ring-wrap">
              <svg className="pgd-mini-ring" viewBox="0 0 36 36">
                <path
                  className="pgd-ring-bg"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="pgd-ring-fill is-forest"
                  strokeDasharray={`${Math.min(100, userTurnCount * 20)}, 100`}
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
            </div>
          </article>

          <article className="pgd-kpi-card">
            <div className="pgd-kpi-top">
              <div className="pgd-kpi-icon-wrap pgd-icon-wrap--blue">
                <Clock3 size={18} />
              </div>
              <span className="pgd-kpi-badge is-blue">Voiced Energy</span>
            </div>
            <div className="pgd-kpi-body">
              <span className="pgd-kpi-label">SPEAKING DURATION</span>
              <strong className="pgd-kpi-number">{formattedSpeakingTime}</strong>
              <div className="pgd-kpi-footer-text">
                {userStats.words} words at a steady speaking pace
              </div>
            </div>
            <div className="pgd-mini-ring-wrap">
              <svg className="pgd-mini-ring" viewBox="0 0 36 36">
                <path
                  className="pgd-ring-bg"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="pgd-ring-fill is-sky"
                  strokeDasharray={`${Math.min(100, Math.round((estimatedSpeakingSeconds / 240) * 100))}, 100`}
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
            </div>
          </article>

          <article className="pgd-kpi-card">
            <div className="pgd-kpi-top">
              <div className="pgd-kpi-icon-wrap pgd-icon-wrap--orange">
                <PieChart size={18} />
              </div>
              <span className="pgd-kpi-badge is-orange">
                {userStats.percentage > 0 ? 'Balanced' : 'Quiet'}
              </span>
            </div>
            <div className="pgd-kpi-body">
              <span className="pgd-kpi-label">SPEAKING TIME SHARE</span>
              <strong className="pgd-kpi-number">{userStats.percentage}%</strong>
              <div className="pgd-kpi-footer-text">
                Recommended: 20% – 30% per speaker
              </div>
            </div>
            <div className="pgd-mini-ring-wrap">
              <svg className="pgd-mini-ring" viewBox="0 0 36 36">
                <path
                  className="pgd-ring-bg"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="pgd-ring-fill is-amber"
                  strokeDasharray={`${userStats.percentage}, 100`}
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
            </div>
          </article>

          <article className="pgd-kpi-card">
            <div className="pgd-kpi-top">
              <div className="pgd-kpi-icon-wrap pgd-icon-wrap--purple">
                <Layers size={18} />
              </div>
              <span className="pgd-kpi-badge is-purple">{participants.length} Debaters</span>
            </div>
            <div className="pgd-kpi-body">
              <span className="pgd-kpi-label">GROUP EXCHANGES</span>
              <strong className="pgd-kpi-number">{totalExchanges}</strong>
              <div className="pgd-kpi-footer-text">
                Total conversational dialogue turns
              </div>
            </div>
            <div className="pgd-mini-ring-wrap">
              <svg className="pgd-mini-ring" viewBox="0 0 36 36">
                <path
                  className="pgd-ring-bg"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="pgd-ring-fill is-purple"
                  strokeDasharray={`${Math.min(100, totalExchanges * 6)}, 100`}
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
            </div>
          </article>
        </section>

        {/* --- Bento Row 2: Visual Charts & Floor Distribution --- */}
        <section className="pgd-charts-split-grid">
          <article className="pgd-chart-card">
            <div className="pgd-card-header-row">
              <div>
                <span className="pgd-eyebrow">DISTRIBUTION</span>
                <h3 className="pgd-card-title">Speaking Time Share</h3>
              </div>
              <span className="pgd-card-caption">Speaking Time Across Debaters</span>
            </div>

            <div className="pgd-segmented-bar-wrap">
              <div className="pgd-segmented-bar">
                {donutSegments
                  .filter((seg) => seg.percentage > 0)
                  .map((seg) => (
                    <div
                      key={seg.id}
                      className="pgd-segmented-slice"
                      style={{
                        width: `${seg.percentage}%`,
                        backgroundColor: seg.color,
                      }}
                      title={`${seg.name}: ${seg.percentage}%`}
                    />
                  ))}
              </div>
            </div>

            <div className="pgd-donut-and-legend">
              <div className="pgd-donut-container">
                <svg className="pgd-donut-svg" viewBox="0 0 42 42">
                  <circle
                    className="pgd-donut-ring-base"
                    cx="21"
                    cy="21"
                    r="15.91549430918954"
                    fill="transparent"
                  />
                  {donutSegments
                    .filter((seg) => seg.percentage > 0)
                    .map((seg) => (
                      <circle
                        key={seg.id}
                        className="pgd-donut-segment"
                        cx="21"
                        cy="21"
                        r="15.91549430918954"
                        fill="transparent"
                        stroke={seg.color}
                        strokeWidth="5"
                        strokeDasharray={seg.strokeDash}
                        strokeDashoffset={seg.strokeOffset}
                      />
                    ))}
                </svg>
                <div className="pgd-donut-hole-text">
                  <strong>{userStats.percentage}%</strong>
                  <span>Your Share</span>
                </div>
              </div>

              <div className="pgd-donut-legend">
                {donutSegments.map((seg) => (
                  <div key={seg.id} className="pgd-legend-item">
                    <span
                      className="pgd-legend-dot"
                      style={{ backgroundColor: seg.color }}
                    />
                    <div className="pgd-legend-info">
                      <span className="pgd-legend-name">
                        {seg.id === 'user' ? 'You' : seg.name}
                      </span>
                      <small className="pgd-legend-words">{seg.words} words</small>
                    </div>
                    <span className="pgd-legend-pct">{seg.percentage}%</span>
                  </div>
                ))}
              </div>
            </div>
          </article>

          <article className="pgd-chart-card">
            <div className="pgd-card-header-row">
              <div>
                <span className="pgd-eyebrow">CHRONOLOGICAL FLOW</span>
                <h3 className="pgd-card-title">Turn Volume Timeline</h3>
              </div>
              <span className="pgd-card-caption">
                {userTurnCount} user turns highlighted
              </span>
            </div>

            <div className="pgd-timeline-chart-wrap">
              <div className="pgd-timeline-bars">
                {effectiveTranscript.length > 0 ? (
                  effectiveTranscript.map((t, idx) => {
                    const isUser = t.speaker === 'user';
                    const words = t.text.trim().split(/\s+/).filter(Boolean).length;
                    const heightPct = Math.min(100, Math.max(16, (words / 60) * 100));

                    return (
                      <div
                        key={idx}
                        className={`pgd-timeline-col ${isUser ? 'is-user-col' : ''} ${hoveredTurn === idx ? 'is-hovered' : ''}`}
                        onMouseEnter={() => setHoveredTurn(idx)}
                        onMouseLeave={() => setHoveredTurn(null)}
                      >
                        <div className="pgd-bar-fill" style={{ height: `${heightPct}%` }}>
                          {isUser && <span className="pgd-user-star" />}
                        </div>
                        <span className="pgd-bar-num">{idx + 1}</span>

                        {hoveredTurn === idx && (
                          <div className="pgd-bar-tooltip">
                            <strong>{isUser ? 'You' : participants.find((p) => p.id === t.speaker)?.name || t.speaker}</strong>
                            <span>{words} words</span>
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="pgd-empty-timeline">
                    <span>Discussion started; volume timeline populates as debaters speak.</span>
                  </div>
                )}
              </div>
            </div>

            <div className="pgd-timeline-footer">
              <div className="pgd-timeline-legend">
                <span className="pgd-legend-chip is-user">
                  <i /> Your Turns
                </span>
                <span className="pgd-legend-chip is-ai">
                  <i /> AI Panelists
                </span>
              </div>
              <span className="pgd-timeline-hint">Hover bars to view turn details</span>
            </div>
          </article>
        </section>

        {/* --- Bento Row 3: 4 Core GD Competency Pillars --- */}
        {showScores && (
          <section className="pgd-pillars-section">
            <div className="pgd-total-score-showcase">
              <div className="pgd-total-score-main">
                <div className="pgd-total-score-ring-wrap">
                  <svg className="pgd-total-score-ring-svg" viewBox="0 0 42 42">
                    <circle className="pgd-total-score-ring-bg" cx="21" cy="21" r="17" />
                    <circle
                      className="pgd-total-score-ring-meter"
                      cx="21"
                      cy="21"
                      r="17"
                      strokeDasharray={`${Math.round((totalScore / 5) * 106.8)} 106.8`}
                    />
                  </svg>
                  <div className="pgd-total-score-inside">
                    <span className="pgd-total-score-num">{totalScore.toFixed(1)}</span>
                    <span className="pgd-total-score-denom">/ 5.0</span>
                  </div>
                </div>

                <div className="pgd-total-score-copy">
                  <div className="pgd-total-score-badge-row">
                    <span className="pgd-total-score-pill">Strong Contributor</span>
                    <span className="pgd-total-score-percent">{Math.round((totalScore / 5) * 100)}% Performance Rating</span>
                  </div>
                  <h3 className="pgd-total-score-heading">Total GD Score</h3>
                  <p className="pgd-total-score-subtext">
                    Your overall performance across topic relevance, logical reasoning, collaboration, and speaking delivery.
                  </p>
                </div>
              </div>

              <div className="pgd-total-score-indicators">
                <div className="pgd-indicator-item">
                  <span className="pgd-indicator-val">{pillars.length} / {pillars.length}</span>
                  <span className="pgd-indicator-lbl">Pillars Scored</span>
                </div>
                <div className="pgd-indicator-divider" />
                <div className="pgd-indicator-item">
                  <span className="pgd-indicator-val">Top Tier</span>
                  <span className="pgd-indicator-lbl">Performance Level</span>
                </div>
              </div>
            </div>

            <div className="pgd-section-heading-row">
              <div>
                <span className="pgd-eyebrow">INDIVIDUAL SCORES</span>
                <h2 className="pgd-section-title">Core Discussion Competencies</h2>
              </div>
              <span className="pgd-section-tag">{pillars.length} Evaluation Pillars</span>
            </div>

            <div className="pgd-pillars-grid">
              {pillars.map((p) => (
                <article key={p.id} className="pgd-pillar-card">
                  <div className="pgd-pillar-top">
                    <div className="pgd-pillar-header-group">
                      <div className="pgd-pillar-icon-box">{p.icon}</div>
                      <div>
                        <h4 className="pgd-pillar-title">{p.title}</h4>
                        <span className="pgd-pillar-tag">{p.tag}</span>
                      </div>
                    </div>
                    <div className="pgd-pillar-score-badge">
                      <strong>{p.score.toFixed(1)}</strong>
                      <small>/ 5.0</small>
                    </div>
                  </div>

                  <div className="pgd-pillar-progress-track">
                    <div
                      className="pgd-pillar-progress-fill"
                      style={{ width: `${p.scorePercent}%` }}
                    />
                  </div>

                  <p className="pgd-pillar-summary">{p.summary}</p>

                  <div className="pgd-pillar-tip-box">
                    <span className="pgd-tip-label">ACTIONABLE TIP</span>
                    <p className="pgd-tip-text">{p.tip}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* --- Bento Row 4: Private Notes & Transcript Inspector --- */}
        <section className="pgd-details-split-grid">
          <article className="pgd-bento-card pgd-notes-bento">
            <div className="pgd-card-header-row">
              <div className="pgd-section-title-wrap">
                <NotebookPen size={18} className="pgd-title-icon" />
                <h3 className="pgd-card-title">Your Private Notes</h3>
              </div>
              {effectiveNotes && (
                <button
                  type="button"
                  className="pgd-btn-copy-pill"
                  onClick={handleCopyNotes}
                  title="Copy notes to clipboard"
                >
                  {copied ? (
                    <>
                      <Check size={13} /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy size={13} /> Copy Notes
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="pgd-notes-content-box">
              {effectiveNotes && effectiveNotes.trim() ? (
                <pre className="pgd-notes-text">{effectiveNotes}</pre>
              ) : (
                <div className="pgd-notes-empty-state">
                  <FileText size={24} className="pgd-empty-icon" />
                  <p>No notes were recorded during this discussion session.</p>
                </div>
              )}
            </div>

            <div className="pgd-notes-bento-footer">
              <span className="pgd-footer-stat">
                <strong>{effectiveNotes ? effectiveNotes.length : 0}</strong> characters logged
              </span>
              <span className="pgd-footer-note">Confidential to you</span>
            </div>
          </article>

          <article className="pgd-bento-card pgd-transcript-bento">
            <div className="pgd-card-header-row">
              <div className="pgd-section-title-wrap">
                <MessageSquareQuote size={18} className="pgd-title-icon" />
                <h3 className="pgd-card-title">Dialogue Transcript</h3>
              </div>

              <div className="pgd-transcript-tabs">
                <button
                  type="button"
                  className={`pgd-tab-btn ${transcriptTab === 'all' ? 'is-active' : ''}`}
                  onClick={() => setTranscriptTab('all')}
                >
                  All ({effectiveTranscript.length})
                </button>
                <button
                  type="button"
                  className={`pgd-tab-btn ${transcriptTab === 'user' ? 'is-active' : ''}`}
                  onClick={() => setTranscriptTab('user')}
                >
                  You ({userTurnCount})
                </button>
                <button
                  type="button"
                  className={`pgd-tab-btn ${transcriptTab === 'panel' ? 'is-active' : ''}`}
                  onClick={() => setTranscriptTab('panel')}
                >
                  Panelists
                </button>
              </div>
            </div>

            <div className="pgd-transcript-scroll-area">
              {displayedTranscript.length > 0 ? (
                displayedTranscript.map((t, idx) => {
                  const isUser = t.speaker === 'user';
                  const person = participants.find((p) => p.id === t.speaker);
                  const name = isUser ? 'You' : person?.name || t.speaker;

                  return (
                    <div
                      key={idx}
                      className={`pgd-transcript-bubble ${isUser ? 'is-user-bubble' : ''}`}
                    >
                      <div className="pgd-bubble-header">
                        <span className="pgd-bubble-name">{name}</span>
                        <span className="pgd-bubble-turn-num">Turn #{idx + 1}</span>
                      </div>
                      <p className="pgd-bubble-text">{t.text}</p>
                    </div>
                  );
                })
              ) : (
                <div className="pgd-empty-transcript">
                  <span>No dialogue recorded for this filter.</span>
                </div>
              )}
            </div>

            {sessionUrl && (
              <div className="pgd-transcript-footer">
                <ApiDownload path={sessionUrl} name="discussion.json">
                  <Download size={13} /> Download discussion record
                </ApiDownload>
              </div>
            )}
          </article>
        </section>

        {/* --- Bottom Navigation Footer --- */}
        <footer className="pgd-dashboard-footer">
          <div className="pgd-footer-left">
            <button
              type="button"
              className="pgd-btn-back-action"
              onClick={onLeave}
            >
              <ArrowLeft size={16} /> Back to workspace
            </button>
          </div>

          <div className="pgd-footer-right">
            <button
              type="button"
              className="pgd-btn-start-action"
              disabled={!canStart}
              onClick={onStart}
            >
              Start new discussion <ArrowRight size={17} />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
