import { useState } from "react";
import { ActionIcon, Badge, Button, Modal, Text } from "@mantine/core";
import { IconChevronRight, IconClipboardCheck, IconFileText, IconListDetails, IconRefresh, IconSquareRoundedLetterP } from "@tabler/icons-react";
import { cases, type Claim, type ReviewCase } from "./cases";

const marks = ["Gap", "New request", "Unclear"] as const;
type Mark = typeof marks[number];

function Explanation({ item, mark, onMark }: { item: ReviewCase; mark?: Mark; onMark: (mark: Mark) => void }) {
  const [evidence, setEvidence] = useState<{ claim: string; source: number } | "all" | null>(null);
  const claims: [string, Claim][] = [
    ["Expected", item.expected], ["Observed", item.observed], ["What the checks missed", item.coverage], ["Smallest useful prevention", item.prevention],
  ];

  return <article className="draft" data-element="explanation-card">
    <div className="draft-heading">
      <div>
        <Text size="xs" c="dimmed" className="eyebrow">{item.worktree}</Text>
        <h2>{item.title}</h2>
      </div>
      <ActionIcon aria-label="Open evidence" aria-expanded={evidence !== null} variant="subtle" color="gray"
        onClick={() => setEvidence(evidence === "all" ? null : "all")}><IconFileText size={18} /></ActionIcon>
    </div>
    <dl className="claims">
      {claims.map(([name, claim]) => {
        const selected = evidence && evidence !== "all" && evidence.claim === name ? evidence.source : null;
        return <div key={name}>
        <dt>{name}{claim.inferred && <Badge size="xs" variant="light" color="gray">Inference</Badge>}</dt>
        <dd>{claim.text} {claim.sources?.map((index) =>
          <button type="button" className="citation" key={index} aria-label={`Open source ${index + 1}: ${item.evidence[index].kind}`}
            aria-expanded={selected === index || evidence === "all"}
            onClick={() => setEvidence(selected === index ? null : { claim: name, source: index })}>{index + 1}</button>)}</dd>
        {selected !== null && <div className="sources" aria-label="Source excerpt">
          <EvidenceExcerpt source={item.evidence[selected]} index={selected} />
        </div>}
        </div>;
      })}
    </dl>
    {evidence === "all" && <div className="sources" id="review-evidence" aria-label="Source excerpts">
      {item.evidence.map((source, index) => <EvidenceExcerpt source={source} index={index} key={index} />)}
    </div>}
    <div className="mark-bar" data-element="manual-review-actions">
      <Text size="xs" c="dimmed">Mark as</Text>
      {marks.map((option) => <Button key={option} size="compact-sm" aria-pressed={mark === option}
        variant={mark === option ? "light" : "default"} onClick={() => onMark(option)}>{option}</Button>)}
    </div>
  </article>;
}

function EvidenceExcerpt({ source, index }: { source: ReviewCase["evidence"][number]; index: number }) {
  return <blockquote>
    <cite>{index + 1}. {source.kind} <span>Line {source.line}</span></cite>
    <p>{source.quote}</p>
  </blockquote>;
}

function BatchApproval({ open, onClose, onApprove }: { open: boolean; onClose: () => void; onApprove: () => void }) {
  return <Modal opened={open} onClose={onClose} title="Approve the review batch" centered size="md">
    <div className="batch-details" data-element="batch-approval">
      <Text size="sm">5 follow-ups found locally in <strong>this worktree</strong>. Nothing has been sent.</Text>
      <dl>
        <dt>Jev via OpenRouter</dt>
        <dd>5 packets of bounded request, handoff, verification, and feedback excerpts.</dd>
        <dt>Configured explanation model</dt>
        <dd>Up to 5 ranked cases, with relevant supporting evidence and later fixes when found. No full sessions.</dd>
      </dl>
      <details>
        <summary>Preview sample excerpts</summary>
        <div className="approval-excerpts">{cases[0].evidence.map((source, index) => <EvidenceExcerpt source={source} index={index} key={index} />)}</div>
      </details>
      <Text size="xs" c="dimmed">Excerpts are unredacted. This preview does not contact either provider.</Text>
      <div className="batch-actions">
        <Button size="sm" variant="default" onClick={onClose}>Cancel</Button>
        <Button size="sm" onClick={onApprove}>Approve & generate drafts</Button>
      </div>
    </div>
  </Modal>;
}

function ChatBackdrop() {
  return <section className="chat-sample" aria-label="Sample Pi Chat workspace">
    <div className="sample-transcript">
      <p className="sample-user">Implement Merge and remove. Removing the worktree should archive the current session.</p>
      <p>Merge and remove is ready to review. It closes the affected sessions and returns to Home.</p>
      <div className="sample-check"><IconClipboardCheck size={15} /> Pipeline passed</div>
    </div>
    <div className="sample-composer" aria-hidden="true">Message Pi…</div>
  </section>;
}

export function ReviewMockup({ initialState }: { initialState: string | null }) {
  const [state, setState] = useState(initialState === "empty" || initialState === "error" ? initialState : "review");
  const [open, setOpen] = useState(initialState === "approval");
  const [current, setCurrent] = useState(cases[0]);
  const [reviewed, setReviewed] = useState<Partial<Record<string, Mark>>>({});
  const failure = state === "error" && current.id === cases[0].id;

  return <div className="workspace">
    <header className="shell">
      <IconSquareRoundedLetterP size={23} stroke={1.6} aria-hidden />
      <Text size="sm" fw={600}>Pi Chat</Text>
      <span className="shell-divider" />
      <Text size="sm" c="dimmed">Worktree lifecycle</Text>
    </header>
    <main className="workspace-body">
      <ChatBackdrop />
      <section className="review-panel" aria-label="Follow-up review" data-element="follow-up-review-panel">
        <header className="panel-heading">
          <IconListDetails size={18} stroke={1.7} aria-hidden />
          <h1>Follow-up review</h1>
          <ActionIcon aria-label="Scan worktree" variant="subtle" color="gray" onClick={() => setOpen(true)}><IconRefresh size={17} /></ActionIcon>
        </header>
        {state === "empty" ? <div className="blank">
          <Text size="sm">No follow-ups to review.</Text>
          <Button size="compact-sm" variant="default" onClick={() => setOpen(true)}>Scan worktree</Button>
        </div> : <div className="panel-scroll">
          {failure ? <div className="draft blank" role="status">
            <Text size="sm" fw={600}>{current.title}</Text>
            <Text size="sm" c="dimmed">Jev ranked this reply, but its explanation couldn’t be generated.</Text>
            <Button size="compact-sm" variant="default" onClick={() => setOpen(true)}>Review batch</Button>
          </div> : <Explanation key={current.id} item={current} mark={reviewed[current.id]}
            onMark={(mark) => setReviewed((existing) => ({ ...existing, [current.id]: mark }))} />}
          <div className="queue" data-element="review-queue">
            <div className="queue-heading"><h2>Queue</h2><Text size="xs" c="dimmed" aria-live="polite">{Object.keys(reviewed).length} of {cases.length} reviewed</Text></div>
            {cases.map((item, index) => <button key={item.id} type="button" className="queue-row"
              aria-current={current.id === item.id ? "true" : undefined} onClick={() => setCurrent(item)}>
              <span className="queue-rank">{index + 1}</span><span>{item.title}</span>
              {reviewed[item.id] && <Badge variant="light" color="gray" size="xs">{reviewed[item.id]}</Badge>}
              <IconChevronRight size={14} aria-hidden />
            </button>)}
          </div>
        </div>}
      </section>
    </main>
    <BatchApproval open={open} onClose={() => setOpen(false)} onApprove={() => { setOpen(false); setState("review"); setCurrent(cases[0]); }} />
  </div>;
}
