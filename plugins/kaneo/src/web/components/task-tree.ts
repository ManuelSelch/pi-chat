import type { KaneoTask } from "../../contract.js";

export interface TaskNode {
  task: KaneoTask;
  contextOnly: boolean;
  children: TaskNode[];
}

/** Project matches and their ancestor paths into a single status section. */
export function taskTree(tasks: KaneoTask[], byId: ReadonlyMap<string, KaneoTask>, members: ReadonlySet<string>): TaskNode[] {
  const visible = new Set(members);
  for (const id of members) {
    let parentId = byId.get(id)?.parentId;
    while (parentId && !visible.has(parentId)) {
      visible.add(parentId);
      parentId = byId.get(parentId)?.parentId;
    }
  }

  const nodes = new Map<string, TaskNode>();
  for (const task of tasks) {
    if (visible.has(task.id)) nodes.set(task.id, { task, contextOnly: !members.has(task.id), children: [] });
  }
  const roots: TaskNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.task.parentId ? nodes.get(node.task.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}
