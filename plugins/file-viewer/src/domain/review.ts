import { formatReviewPrompt } from "@manuelselch/pi-code-review/review-prompt";
import type { FileSnapshot } from "../contract.js";
export interface FileComment {id:string;path:string;hash:string;line:number;excerpt:string;body:string}
export interface CommentEditor {id:string;body:string}
export function reviewScope(sessionId:string,projectPath:string) {return JSON.stringify([sessionId,projectPath]);}
export function createComment(id:string,file:FileSnapshot,line:number):FileComment {
  const lines=file.content.split("\n");
  if(line<1 || !Number.isInteger(line) || line>lines.length) throw new Error("This line is no longer available.");
  return {id,path:file.path,hash:file.hash,line,excerpt:lines[line-1]!,body:""};
}
export function isStale(comment:FileComment,file:FileSnapshot|undefined) {return !file || comment.hash!==file.hash;}
export function formatReview(comments:readonly FileComment[]) {
  return formatReviewPrompt({
    kind: "file",
    source: "current working-tree files (not a Git diff)",
    comments: comments.map(({path,line,hash,excerpt,body})=>({path,line,contentSha256:hash,excerpt,body})),
  });
}
