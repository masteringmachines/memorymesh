/**
 * graph.js — Core graph data structure for MemoryMesh
 *
 * Responsibilities:
 *  - Store nodes (notes) and edges (connections)
 *  - Persist to localStorage
 *  - Provide traversal & query utilities
 *  - Emit events when graph mutates (observer pattern)
 */

export class MemoryGraph {
  constructor() {
    this.nodes = new Map(); // id -> { id, text, tags, createdAt, x, y }
    this.edges = new Set(); // Set of "id1::id2" canonical keys
    this.edgeMeta = new Map(); // "id1::id2" -> { strength, reason, source }
    this.listeners = [];
    this._load();
  }

  // ─── Mutations ──────────────────────────────────────────────────────────────

  addNote(text, tags = []) {
    const id = `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const node = {
      id,
      text: text.trim(),
      tags,
      createdAt: new Date().toISOString(),
      x: Math.random() * 600 + 100,
      y: Math.random() * 400 + 100,
    };
    this.nodes.set(id, node);
    this._persist();
    this._emit('node:added', node);
    return node;
  }

  addEdge(id1, id2, meta = {}) {
    if (id1 === id2) return false;
    const key = this._edgeKey(id1, id2);
    if (this.edges.has(key)) return false;

    this.edges.add(key);
    this.edgeMeta.set(key, {
      strength: meta.strength ?? 0.5,
      reason: meta.reason ?? '',
      source: meta.source ?? 'manual', // 'ai' | 'keyword' | 'manual'
    });
    this._persist();
    this._emit('edge:added', { id1, id2, ...this.edgeMeta.get(key) });
    return true;
  }

  removeNode(id) {
    if (!this.nodes.has(id)) return;
    // Remove all edges touching this node
    for (const key of this.edges) {
      if (key.includes(id)) {
        this.edges.delete(key);
        this.edgeMeta.delete(key);
      }
    }
    this.nodes.delete(id);
    this._persist();
    this._emit('node:removed', { id });
  }

  removeEdge(id1, id2) {
    const key = this._edgeKey(id1, id2);
    this.edges.delete(key);
    this.edgeMeta.delete(key);
    this._persist();
    this._emit('edge:removed', { id1, id2 });
  }

  clear() {
    this.nodes.clear();
    this.edges.clear();
    this.edgeMeta.clear();
    this._persist();
    this._emit('graph:cleared', {});
  }

  // ─── Queries ─────────────────────────────────────────────────────────────────

  getNodes() {
    return Array.from(this.nodes.values());
  }

  getEdges() {
    return Array.from(this.edges).map(key => {
      const [id1, id2] = key.split('::');
      return { id1, id2, ...this.edgeMeta.get(key) };
    });
  }

  neighbors(id) {
    const result = [];
    for (const key of this.edges) {
      const [a, b] = key.split('::');
      if (a === id) result.push(this.nodes.get(b));
      else if (b === id) result.push(this.nodes.get(a));
    }
    return result.filter(Boolean);
  }

  /** BFS from a node, returns reachable node ids within `depth` hops */
  reachable(startId, depth = 2) {
    const visited = new Set([startId]);
    let frontier = [startId];
    for (let d = 0; d < depth; d++) {
      const next = [];
      for (const id of frontier) {
        for (const neighbor of this.neighbors(id)) {
          if (!visited.has(neighbor.id)) {
            visited.add(neighbor.id);
            next.push(neighbor.id);
          }
        }
      }
      frontier = next;
    }
    return visited;
  }

  search(query) {
    const q = query.toLowerCase();
    return this.getNodes().filter(
      n => n.text.toLowerCase().includes(q) || n.tags.some(t => t.toLowerCase().includes(q))
    );
  }

  export() {
    return JSON.stringify({
      nodes: this.getNodes(),
      edges: this.getEdges(),
      exportedAt: new Date().toISOString(),
    }, null, 2);
  }

  // ─── Events ──────────────────────────────────────────────────────────────────

  on(fn) { this.listeners.push(fn); }
  off(fn) { this.listeners = this.listeners.filter(l => l !== fn); }
  _emit(type, data) { this.listeners.forEach(fn => fn({ type, data })); }

  // ─── Persistence ─────────────────────────────────────────────────────────────

  _edgeKey(a, b) { return [a, b].sort().join('::'); }

  _persist() {
    try {
      localStorage.setItem('memorymesh:graph', JSON.stringify({
        nodes: Array.from(this.nodes.entries()),
        edges: Array.from(this.edges),
        edgeMeta: Array.from(this.edgeMeta.entries()),
      }));
    } catch (e) { /* quota exceeded — ignore */ }
  }

  _load() {
    try {
      const raw = localStorage.getItem('memorymesh:graph');
      if (!raw) return;
      const { nodes, edges, edgeMeta } = JSON.parse(raw);
      this.nodes = new Map(nodes);
      this.edges = new Set(edges);
      this.edgeMeta = new Map(edgeMeta);
    } catch (e) { /* corrupted — start fresh */ }
  }
}
