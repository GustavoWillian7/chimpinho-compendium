import { api } from '../../lib/api';

export type TopicNode = {
  id: string;
  parentId: string | null;
  title: string;
  icon: string | null;
  color: string | null;
  position: string;
  favorite?: boolean;
  children: TopicNode[];
};

export function findNode(nodes: TopicNode[], id: string): TopicNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = findNode(n.children, id);
    if (found) return found;
  }
  return undefined;
}

export const listTree =() => api<TopicNode[]>('GET', '/api/v1/nodes');
export const createNode = (title: string, parentId: string | null) =>
  api('POST', '/api/v1/nodes', { title, parentId });
export const renameNode = (id: string, title: string) =>
  api('PATCH', `/api/v1/nodes/${id}`, { title });
export const deleteNode = (id: string) => api('DELETE', `/api/v1/nodes/${id}`);
