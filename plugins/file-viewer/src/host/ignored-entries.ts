import { execFile } from "node:child_process";

/** Ask Git once per bounded listing, preserving nested/global rules and negations. */
export function ignoredEntries(cwd:string,names:string[]):Promise<Set<string>> {
  if(!names.length) return Promise.resolve(new Set());
  return new Promise((resolve,reject)=>{
    const child=execFile("/usr/bin/git",["check-ignore","-z","--stdin"],{
      cwd,encoding:"utf8",timeout:10000,maxBuffer:1024*1024,
      env:{...process.env,GIT_OPTIONAL_LOCKS:"0",GIT_TERMINAL_PROMPT:"0",LC_ALL:"C"},
    },(error,stdout,stderr)=>{
      if(!error || error.code===1) return resolve(new Set(stdout.split("\0").filter(Boolean)));
      if(error.code==="ENOENT" || (error.code===128 && stderr.includes("not a git repository"))) return resolve(new Set());
      reject(new Error("Unable to check ignored files."));
    });
    child.stdin?.on("error",()=>{}); // Early Git exit (e.g. outside a repository) can close stdin.
    child.stdin?.end(names.join("\0")+"\0");
  });
}
