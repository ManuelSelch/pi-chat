import { Button, Text } from "@mantine/core";
import type { FileComment } from "../../domain/review.js";
interface Props {comments:FileComment[];stale:FileComment[];error:string|null;sending:boolean;canSend:boolean;waiting:boolean;onSend():void;onRemove(id:string):void}
export function ReviewFooter(props:Props) {
  return <footer className="shrink-0 border-t border-(--mantine-color-default-border) px-3 py-2">
    {!!props.stale.length && <div role="alert" className="mb-2 text-xs text-(--mantine-color-dimmed)">Files changed or became unavailable. Remove outdated comments and select the current lines.
      {props.stale.map(comment=><div key={comment.id} className="flex items-center justify-between gap-2"><span className="min-w-0 wrap-anywhere">{comment.path}:{comment.line} — {comment.body}</span><Button size="compact-xs" color="gray" variant="subtle" disabled={props.sending} onClick={()=>props.onRemove(comment.id)}>Delete</Button></div>)}
    </div>}
    {props.error && <Text role="alert" size="xs" c="red" mb={6}>{props.error}</Text>}
    <div className="flex items-center justify-between gap-2"><Text size="xs" c="dimmed">{props.comments.filter(comment=>comment.body).length} comments{props.waiting ? " — wait for the agent to finish" : ""}</Text><Button size="xs" variant="light" color="gray" disabled={!props.canSend} loading={props.sending} onClick={props.onSend}>Send comments</Button></div>
  </footer>;
}
