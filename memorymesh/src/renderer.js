/**
 * renderer.js — Force-directed graph renderer for MemoryMesh
 *
 * Uses D3 force simulation with Canvas 2D for performance.
 * Supports: hover, click-to-highlight, drag, zoom/pan.
 */

export class GraphRenderer {
  constructor(canvas, graph) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.graph = graph;
    this.simulation = null;
    this.nodes = [];
    this.edges = [];
    this.hoveredNode = null;
    this.selectedNode = null;
    this.transform = { x: 0, y: 0, k: 1 };
    this._drag = { active: false, node: null, startX: 0, startY: 0 };
    this._pan = { active: false, startX: 0, startY: 0, ox: 0, oy: 0 };

    this._bindEvents();
    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(canvas.parentElement);
    this._resize();
  }

  // ─── Public API ──────────────────────────────────────────────────────────────

  sync() {
    const nodeMap = new Map(this.nodes.map(n => [n.id, n]));
    const freshNodes = this.graph.getNodes();
    const freshEdges = this.graph.getEdges();

    // Preserve positions of existing nodes
    this.nodes = freshNodes.map(n => {
      const existing = nodeMap.get(n.id);
      return existing
        ? { ...n, x: existing.x, y: existing.y, vx: existing.vx ?? 0, vy: existing.vy ?? 0 }
        : { ...n, x: n.x ?? Math.random() * this.canvas.width, y: n.y ?? Math.random() * this.canvas.height, vx: 0, vy: 0 };
    });

    this.edges = freshEdges;
    this._buildSimulation();
  }

  highlight(nodeId) {
    this.selectedNode = nodeId;
    this._render();
  }

  clearHighlight() {
    this.selectedNode = null;
    this._render();
  }

  destroy() {
    if (this.simulation) this.simulation.stop();
    this._resizeObserver.disconnect();
  }

  // ─── Simulation ──────────────────────────────────────────────────────────────

  _buildSimulation() {
    if (this.simulation) this.simulation.stop();
    if (!window.d3) return;

    const d3 = window.d3;
    const nodeById = new Map(this.nodes.map(n => [n.id, n]));

    const links = this.edges
      .map(e => ({ source: nodeById.get(e.id1), target: nodeById.get(e.id2), strength: e.strength, reason: e.reason }))
      .filter(l => l.source && l.target);

    this.simulation = d3.forceSimulation(this.nodes)
      .force('link', d3.forceLink(links).id(n => n.id).distance(d => 120 - d.strength * 60).strength(d => d.strength * 0.4))
      .force('charge', d3.forceManyBody().strength(-200))
      .force('center', d3.forceCenter(this.canvas.width / 2, this.canvas.height / 2))
      .force('collision', d3.forceCollide(32))
      .on('tick', () => this._render());
  }

  // ─── Rendering ───────────────────────────────────────────────────────────────

  _render() {
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;
    const t = this.transform;

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.scale(t.k, t.k);

    const reachable = this.selectedNode
      ? this.graph.reachable(this.selectedNode, 1)
      : null;

    // Draw edges
    for (const edge of this.edges) {
      const src = this.nodes.find(n => n.id === edge.id1);
      const tgt = this.nodes.find(n => n.id === edge.id2);
      if (!src || !tgt) continue;

      const isHighlighted = reachable && reachable.has(src.id) && reachable.has(tgt.id);
      const alpha = reachable ? (isHighlighted ? 0.9 : 0.08) : 0.35;

      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(tgt.x, tgt.y);
      ctx.strokeStyle = edge.source === 'ai'
        ? `rgba(129, 236, 199, ${alpha})`
        : `rgba(180, 160, 220, ${alpha})`;
      ctx.lineWidth = 1 + edge.strength * 2;
      ctx.stroke();
    }

    // Draw nodes
    for (const node of this.nodes) {
      const isSelected = node.id === this.selectedNode;
      const isHovered = node.id === this.hoveredNode;
      const isReachable = reachable ? reachable.has(node.id) : true;
      const alpha = isReachable ? 1 : 0.2;

      const r = 10 + Math.min(this.graph.neighbors(node.id).length, 8) * 2;

      // Glow for selected/hovered
      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 8, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? 'rgba(129, 236, 199, 0.2)' : 'rgba(255,255,255,0.1)';
        ctx.fill();
      }

      // Node circle
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      const gradient = ctx.createRadialGradient(node.x - r * 0.3, node.y - r * 0.3, 0, node.x, node.y, r);
      gradient.addColorStop(0, `rgba(200, 180, 255, ${alpha})`);
      gradient.addColorStop(1, `rgba(90, 60, 160, ${alpha})`);
      ctx.fillStyle = gradient;
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#81ecc7' : `rgba(180, 150, 255, ${alpha})`;
      ctx.lineWidth = isSelected ? 2.5 : 1;
      ctx.stroke();

      // Label
      const label = node.text.length > 28 ? node.text.slice(0, 26) + '…' : node.text;
      ctx.font = isSelected ? 'bold 11px "DM Mono", monospace' : '10.5px "DM Mono", monospace';
      ctx.fillStyle = `rgba(220, 210, 255, ${alpha})`;
      ctx.textAlign = 'center';
      ctx.fillText(label, node.x, node.y + r + 13);
    }

    ctx.restore();
  }

  // ─── Events ──────────────────────────────────────────────────────────────────

  _worldPos(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const t = this.transform;
    return {
      x: (clientX - rect.left - t.x) / t.k,
      y: (clientY - rect.top - t.y) / t.k,
    };
  }

  _nodeAt(wx, wy) {
    return this.nodes.find(n => {
      const r = 10 + Math.min(this.graph.neighbors(n.id).length, 8) * 2;
      return Math.hypot(n.x - wx, n.y - wy) <= r + 4;
    }) ?? null;
  }

  _bindEvents() {
    this.canvas.addEventListener('mousemove', e => {
      const { x, y } = this._worldPos(e.clientX, e.clientY);
      const hit = this._nodeAt(x, y);

      if (this._drag.active && this._drag.node) {
        this._drag.node.x = x;
        this._drag.node.y = y;
        this._drag.node.fx = x;
        this._drag.node.fy = y;
        this._render();
        return;
      }
      if (this._pan.active) {
        this.transform.x = this._pan.ox + (e.clientX - this._pan.startX);
        this.transform.y = this._pan.oy + (e.clientY - this._pan.startY);
        this._render();
        return;
      }

      const prev = this.hoveredNode;
      this.hoveredNode = hit?.id ?? null;
      this.canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (this.hoveredNode !== prev) this._render();

      if (hit) {
        this.canvas.title = hit.text;
      }
    });

    this.canvas.addEventListener('mousedown', e => {
      const { x, y } = this._worldPos(e.clientX, e.clientY);
      const hit = this._nodeAt(x, y);
      if (hit) {
        this._drag = { active: true, node: hit };
        if (this.simulation) this.simulation.alphaTarget(0.1).restart();
      } else {
        this._pan = { active: true, startX: e.clientX, startY: e.clientY, ox: this.transform.x, oy: this.transform.y };
        this.canvas.style.cursor = 'grabbing';
      }
    });

    window.addEventListener('mouseup', e => {
      if (this._drag.active) {
        if (this._drag.node) {
          this._drag.node.fx = null;
          this._drag.node.fy = null;
        }
        if (this.simulation) this.simulation.alphaTarget(0);
        this._drag = { active: false, node: null };
      }
      this._pan.active = false;
    });

    this.canvas.addEventListener('click', e => {
      if (this._drag.moved) return;
      const { x, y } = this._worldPos(e.clientX, e.clientY);
      const hit = this._nodeAt(x, y);
      const newSelected = hit?.id ?? null;
      this.selectedNode = this.selectedNode === newSelected ? null : newSelected;
      this._render();
      this.canvas.dispatchEvent(new CustomEvent('node:select', { detail: hit, bubbles: true }));
    });

    this.canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const delta = e.deltaY < 0 ? 1.1 : 0.9;
      const newK = Math.max(0.2, Math.min(4, this.transform.k * delta));
      this.transform.x = cx - (cx - this.transform.x) * (newK / this.transform.k);
      this.transform.y = cy - (cy - this.transform.y) * (newK / this.transform.k);
      this.transform.k = newK;
      this._render();
    }, { passive: false });
  }

  _resize() {
    const parent = this.canvas.parentElement;
    this.canvas.width = parent.clientWidth;
    this.canvas.height = parent.clientHeight;
    this._render();
    if (this.simulation) this.simulation.force('center', window.d3?.forceCenter(this.canvas.width / 2, this.canvas.height / 2));
  }
}
