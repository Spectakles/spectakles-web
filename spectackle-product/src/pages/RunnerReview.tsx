import { useEffect, useRef, useState } from 'react';
import { usePlatform } from '../platform/context';

const skills = {
  relevance: 'Relevance', reasoning: 'Reasoning', collaboration: 'Collaboration', delivery: 'Delivery',
};
type Skill = keyof typeof skills;
const skillOrder = Object.keys(skills) as Skill[];
const scale = [1, 2, 3, 4, 5];

type SkillReview = { skill: Skill; score: number; finding: string; next_step: string };
type Moment = {
  id: string;
  panelist: string;
  panel_summary: string;
  learner_summary: string;
  suggested_reply: string;
  why: string;
  follow_up_summary?: string;
};
type Review = {
  status?: 'scored' | 'insufficient_evidence';
  summary: string;
  overall_score: number | null;
  skills: SkillReview[];
  limitations: string[];
  moments?: Moment[];
};
const terminalMessages = {
  uncertain: 'We couldn’t confirm your review. Contact the Spectakles team for help.',
  failed: 'We couldn’t prepare a review for this discussion.',
  expired: 'The discussion evidence expired before a review could be prepared.',
  unavailable: 'No review is available for this discussion.',
};
type TranscriptInfo = { round_id: string; status: 'available' | 'partial' | 'expired' };
type ReviewResponse = (
  | { status: 'ready'; review: Review | null; round_id?: string }
  | { status: 'pending' | keyof typeof terminalMessages }
) & { transcript?: TranscriptInfo };
type ReviewState = (
  | { status: 'ready'; review: Review; round_id?: string }
  | { status: 'loading' | 'pending' | 'error' | keyof typeof terminalMessages }
) & { transcript?: TranscriptInfo };

function firstSentence(value: string) {
  return value.trim().split(/(?<=[.!?])\s+(?=[A-Z])/u, 1)[0];
}

function ReviewDetails({ review }: { review: Review }) {
  return <details className="runner-review-details">
    <summary>Review details</summary>
    {review.summary && <p>{review.summary}</p>}
    {skillOrder.map(skill => {
      const result = review.skills.find(entry => entry.skill === skill);
      return result && <section key={skill}>
        <h3>{skills[skill]} · {result.score}/5</h3>
        <p>{result.finding}</p>
        <p><strong>Try next</strong> {result.next_step}</p>
      </section>;
    })}
    {review.limitations.length > 0 && <>
      <h3>Limitations</h3>
      <ul>{review.limitations.map((limit, index) => <li key={index}>{limit}</li>)}</ul>
    </>}
  </details>;
}

function MomentEvidence({ roundId, momentId }: { roundId: string; momentId: string }) {
  const { request } = usePlatform();
  const [result, setResult] = useState<{ turns: { speaker: string; text: string }[] } | 'unavailable' | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const path = `/api/runner/reviews/${encodeURIComponent(roundId)}/moments/${encodeURIComponent(momentId)}`;
        const response = await request(path, { signal: controller.signal });
        if (!response.ok) throw new Error('Exchange evidence is unavailable');
        const evidence = await response.json() as { turns: { speaker: string; text: string }[] };
        if (!controller.signal.aborted) setResult(evidence);
      } catch {
        if (!controller.signal.aborted) setResult('unavailable');
      }
    })();
    return () => controller.abort();
  }, [request, roundId, momentId]);

  if (!result) return <p role="status">Loading exchange evidence…</p>;
  if (result === 'unavailable') return <p role="status">Exchange evidence is unavailable.</p>;
  return <dl className="runner-moment-excerpts">
    {result.turns.map((turn, index) => <div key={index}>
      <dt>{turn.speaker}</dt>
      <dd>{turn.text}</dd>
    </div>)}
  </dl>;
}

function MomentCard({ roundId, moment }: { roundId: string; moment: Moment }) {
  const [expanded, setExpanded] = useState(false);
  return <li className="runner-review-card runner-moment">
    <p><strong>{moment.panelist}</strong> {moment.panel_summary}</p>
    <p><strong>You</strong> {moment.learner_summary}</p>
    {moment.follow_up_summary && <p><strong>What happened next</strong> {moment.follow_up_summary}</p>}
    <div className="runner-moment-suggestion">
      <h3>What you could say</h3>
      <blockquote>{moment.suggested_reply}</blockquote>
      <p>{moment.why}</p>
    </div>
    <details onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary>View exchange evidence</summary>
      {expanded && <MomentEvidence roundId={roundId} momentId={moment.id} />}
    </details>
  </li>;
}

function ReadyReview({ review, roundId }: { review: Review; roundId?: string }) {
  const [selection, setSelection] = useState<Skill>();
  const results = skillOrder.flatMap(skill => review.skills.filter(entry => entry.skill === skill));
  const recommended = results.reduce<SkillReview | undefined>(
    (lowest, entry) => !lowest || entry.score < lowest.score ? entry : lowest, undefined,
  );
  const selected = results.find(entry => entry.skill === selection) ?? recommended;

  if (review.status === 'insufficient_evidence' || (!selected && review.overall_score === null)) {
    return <>
      <section className="runner-review-card">
        <h2>Insufficient evidence</h2>
        <p>{review.summary || 'There was too little usable discussion evidence to give a score.'}</p>
        <p><strong>Try next</strong> In your next discussion, make one clear point and support it with an example.</p>
      </section>
      {review.limitations.length > 0 && <ReviewDetails review={review} />}
    </>;
  }

  return <>
    <div className="runner-review-grid">
      <section className="runner-review-card">
        <div className="runner-review-chart-heading">
          <h2>Skill scores</h2>
          {review.overall_score !== null && <span>Overall <strong>{review.overall_score}/5</strong></span>}
        </div>
        <div className="runner-review-row runner-review-axis" aria-hidden="true">
          <span />
          <span className="runner-review-scale">{scale.map(value => <span key={value}>{value}</span>)}</span>
          <span />
        </div>
        {skillOrder.map(skill => {
          const result = results.find(entry => entry.skill === skill);
          const dots = <span className="runner-review-scale" aria-hidden="true">
            {scale.map(value => <span key={value} className={value === result?.score ? 'is-score' : ''} />)}
          </span>;
          return result ? <button key={skill} type="button" className="runner-review-row"
            aria-pressed={skill === selected?.skill} aria-controls="runner-review-practice"
            onClick={() => setSelection(skill)}>
            <span>{skills[skill]}</span>{dots}<strong>{result.score}/5</strong>
          </button> : <div key={skill} className="runner-review-row">
            <span>{skills[skill]}</span>{dots}<span>—<span className="runner-review-sr"> Unavailable</span></span>
          </div>;
        })}
      </section>
      <section className="runner-review-card runner-review-practice" id="runner-review-practice" aria-live="polite">
        <h2>Next practice</h2>
        {selected ? <>
          <h3>{skills[selected.skill]}</h3>
          <p>{firstSentence(selected.finding)}</p>
          <p><strong>Try next</strong> {selected.next_step}</p>
        </> : <p>No skill coaching is available for this review.</p>}
      </section>
    </div>
    {review.summary && review.summary.length <= 150 && <p className="runner-review-summary">{review.summary}</p>}
    {roundId && !!review.moments?.length && <section className="runner-review-moments">
      <h2>Key moments</h2>
      <ol role="list">
        {review.moments.map(moment => <MomentCard key={moment.id} roundId={roundId} moment={moment} />)}
      </ol>
    </section>}
    <ReviewDetails review={review} />
  </>;
}

function TranscriptDownload({ transcript }: { transcript?: TranscriptInfo }) {
  const { request } = usePlatform();
  const [activity, setActivity] = useState<'idle' | 'downloading' | 'error' | 'expired' | 'unavailable'>('idle');
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);

  const download = async (roundId: string) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setActivity('downloading');
    try {
      const response = await request(`/api/runner/rounds/${encodeURIComponent(roundId)}/transcript`, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 410 || response.status === 404) {
        setActivity(response.status === 410 ? 'expired' : 'unavailable');
        return;
      }
      if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/plain')) {
        throw new Error('Transcript request failed');
      }
      const file = await response.blob();
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'spectakles-discussion-transcript.txt';
      try { link.click(); }
      finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
      setActivity('idle');
    } catch {
      if (!controller.signal.aborted) setActivity('error');
    } finally {
      pending.current = undefined;
    }
  };

  if (transcript?.status === 'expired' || activity === 'expired') {
    return <p className="runner-review-transcript" role="status">Transcript expired.</p>;
  }
  if (!transcript || activity === 'unavailable') {
    return <p className="runner-review-transcript" role="status">Transcript unavailable.</p>;
  }
  return <div className="runner-review-transcript">
    {transcript.status === 'partial' && <p>Partial transcript. Some speech may be missing.</p>}
    <button type="button" disabled={activity === 'downloading'} onClick={() => void download(transcript.round_id)}>
      {activity === 'downloading' ? 'Downloading…' : 'Download transcript'}
    </button>
    {activity === 'error' && <p role="alert">Could not download your transcript. Try again.</p>}
  </div>;
}

type ReviewProps = { roundId?: string };

export default function RunnerReview(props: ReviewProps) {
  const { user } = usePlatform();
  return <ReviewScreen key={JSON.stringify([user?.uid, props.roundId])} {...props} />;
}

function ReviewScreen({ roundId }: ReviewProps) {
  const { request } = usePlatform();
  const [state, setState] = useState<ReviewState>({ status: 'loading' });
  const [retry, setRetry] = useState(0);
  const region = useRef<HTMLElement>(null);

  useEffect(() => { region.current?.focus(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    let next: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const response = await request(`/api/runner/reviews/${roundId ? encodeURIComponent(roundId) : 'latest'}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Review request failed');
        const result = await response.json() as ReviewResponse;
        if (controller.signal.aborted) return;
        if (result.status === 'ready') {
          setState(result.review ? { ...result, review: result.review }
            : { status: 'unavailable', transcript: result.transcript });
        } else if (result.status === 'pending') {
          setState(result);
          next = setTimeout(poll, 4000);
        } else if (Object.prototype.hasOwnProperty.call(terminalMessages, result.status)) {
          setState(result);
        } else {
          setState(previous => ({ status: 'error', transcript: previous.transcript }));
        }
      } catch {
        if (!controller.signal.aborted) setState(previous => ({ status: 'error', transcript: previous.transcript }));
      }
    };
    void poll();
    return () => { controller.abort(); clearTimeout(next); };
  }, [request, roundId, retry]);

  const stagesVisible = state.status === 'pending' || (state.status === 'loading' && !!roundId);
  const status = state.status === 'ready'
    ? state.review.overall_score === null && state.review.skills.length === 0
      ? 'Review available. Insufficient evidence to score.' : 'Your review is ready.'
    : stagesVisible ? 'Discussion complete. Preparing your review.'
      : state.status === 'loading' ? 'Loading your review…'
        : state.status === 'error' || state.status === 'pending' ? '' : terminalMessages[state.status];

  return <section className="runner-review" ref={region} tabIndex={-1} aria-label="Discussion review">
    <p role="status" className={stagesVisible || state.status === 'ready' ? 'runner-review-sr' : undefined}>{status}</p>
    {stagesVisible && <ol className="runner-review-stages">
      <li><span aria-hidden="true">✓</span> Discussion complete</li>
      <li><span aria-hidden="true">…</span> Preparing your review</li>
    </ol>}
    {state.status === 'ready' && <ReadyReview key={state.round_id} review={state.review} roundId={state.round_id} />}
    {state.status === 'error' && <>
      <p role="alert">Could not load your review.</p>
      <button type="button" onClick={() => {
        region.current?.focus();
        setState(previous => ({ status: 'loading', transcript: previous.transcript }));
        setRetry(value => value + 1);
      }}>Retry</button>
    </>}
    {(state.transcript || (state.status !== 'loading' && state.status !== 'error')) &&
      <TranscriptDownload key={state.transcript?.round_id} transcript={state.transcript} />}
  </section>;
}
