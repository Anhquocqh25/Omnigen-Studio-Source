import type { WorkflowEdge, WorkflowNode } from '../types';

export function topologicalSort(nodes: WorkflowNode[], edges: WorkflowEdge[]) {
  const nodeIds = new Set(nodes.map((node) => node.id));
  const indegree = new Map(nodes.map((node) => [node.id, 0]));
  const outgoing = new Map(nodes.map((node) => [node.id, [] as string[]]));

  edges.forEach((edge) => {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) return;
    outgoing.get(edge.source)?.push(edge.target);
    indegree.set(edge.target, (indegree.get(edge.target) || 0) + 1);
  });

  const queue = nodes.filter((node) => (indegree.get(node.id) || 0) === 0).map((node) => node.id);
  const sorted: string[] = [];

  while (queue.length) {
    const current = queue.shift() as string;
    sorted.push(current);
    outgoing.get(current)?.forEach((target) => {
      indegree.set(target, (indegree.get(target) || 0) - 1);
      if ((indegree.get(target) || 0) === 0) queue.push(target);
    });
  }

  if (sorted.length !== nodes.length) {
    throw new Error('Workflow contains a cycle. Remove circular connections before running.');
  }

  return sorted.map((id) => nodes.find((node) => node.id === id)).filter(Boolean) as WorkflowNode[];
}
