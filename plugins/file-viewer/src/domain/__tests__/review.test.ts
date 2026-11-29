import {expect,it} from "vitest";
import {createComment,isStale,formatReview,reviewScope} from "../review.js";
const file={path:"src/main.ts",hash:"a",content:"first\nsecond\n"};
it("anchors full-file comments to their exact content and keeps context in the batch",()=>{
  const comment={...createComment("one",file,2),body:"Check this."};
  expect(comment).toMatchObject({path:file.path,line:2,excerpt:"second",hash:"a"});
  expect(isStale(comment,{...file,hash:"b"})).toBe(true);
  expect(isStale(comment,undefined)).toBe(true);
  expect(isStale(comment,file)).toBe(false);
  expect(formatReview([comment])).toContain('"src/main.ts":2\nContent SHA-256: a\n> second\nCheck this.');
});
it("rejects invalid anchors and isolates session/project scopes",()=>{
  for(const line of [0,-1,99,1.5]) expect(()=>createComment("one",file,line)).toThrow();
  expect(reviewScope("one","/a")).not.toBe(reviewScope("two","/a"));
  expect(reviewScope("one","/a")).not.toBe(reviewScope("one","/b"));
});
