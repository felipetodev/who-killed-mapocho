export interface XPost {
  id: string;
  url: string;
  handle: string;
  publishedAt: string;
  author?: string;
  text?: string;
}

type Extra = { url: string; author?: string; text?: string };

const POST_URL = /https:\/\/(?:x|twitter)\.com\/(\w+)\/status\/(\d+)/g;

/** Publicaciones de X enlazadas en el dataset más las de x_posts.json, sin repetir y de la más nueva a la más antigua. */
export function collectXPosts(dataset: unknown, extra: Extra[]): XPost[] {
  const posts = new Map<string, XPost>();
  for (const [url, handle, id] of JSON.stringify([extra, dataset]).matchAll(POST_URL)) {
    if (posts.has(id)) continue;
    const copy = extra.find((item) => item.url.includes(`/status/${id}`));
    // El id de X contiene la hora exacta de publicación (milisegundos desde 1288834974657).
    const publishedAt = new Date(Number((BigInt(id) >> 22n) + 1288834974657n)).toISOString();
    posts.set(id, { id, url, handle, publishedAt, author: copy?.author, text: copy?.text });
  }
  return [...posts.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
