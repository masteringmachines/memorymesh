/**
 * ai-engine.js — AI connection discovery for MemoryMesh
 *
 * Design principles:
 *  - Incremental: only analyze new note vs existing graph (not O(n²) all-pairs)
 *  - Validated output: strict JSON schema, graceful parse failures
 *  - Fallback: keyword-based heuristic when no API key is set
 *  - Rate-aware: debounce rapid additions
 */

const SYSTEM_PROMPT = `You are a knowledge graph assistant. Given a new note and a list of existing notes,
find meaningful semantic connections.

Respond ONLY with valid JSON matching this schema — no markdown, no explanation:
{
  "connections": [
    {
      "targetId": "<id of existing note>",
      "strength": <0.1 to 1.0>,
      "reason": "<one short sentence explaining the connection>"
    }
  ]
}

Rules:
- Only include genuine thematic, conceptual, or causal connections
- Strength >= 0.7 means strong, direct connection
- Strength 0.4-0.7 means related but indirect
- Skip trivial word-overlap connections
- Return at most 5 connections
- If no meaningful connections exist, return { "connections": [] }`;

export class AIEngine {
  constructor({ apiKey = null, onStatus } = {}) {
    this.apiKey = apiKey;
    this.onStatus = onStatus ?? (() => {});
    this._queue = Promise.resolve();
  }

  setApiKey(key) { this.apiKey = key.trim(); }

  /**
   * Analyze a new node against existing nodes.
   * Returns array of { targetId, strength, reason, source }
   */
  async findConnections(newNode, existingNodes) {
    if (existingNodes.length === 0) return [];

    // Incremental: only compare new note to existing — O(n) per addition
    if (this.apiKey) {
      return this._aiConnections(newNode, existingNodes);
    } else {
      return this._keywordConnections(newNode, existingNodes);
    }
  }

  // ─── AI Path ────────────────────────────────────────────────────────────────

  async _aiConnections(newNode, existingNodes) {
    this.onStatus('🤔 AI is finding connections…');

    const userMessage = `New note (id: "${newNode.id}"):
"${newNode.text}"

Existing notes:
${existingNodes.slice(-40).map(n => `- id: "${n.id}" | "${n.text}"`).join('\n')}`;

    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-opus-4-5',
          max_tokens: 512,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: userMessage }],
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error?.message ?? `HTTP ${response.status}`);
      }

      const data = await response.json();
      const text = data.content?.find(b => b.type === 'text')?.text ?? '{}';
      const parsed = JSON.parse(text);

      if (!Array.isArray(parsed.connections)) throw new Error('Invalid schema');

      this.onStatus('✅ Connections found via AI');
      return parsed.connections
        .filter(c => existingNodes.find(n => n.id === c.targetId))
        .map(c => ({ ...c, source: 'ai' }));

    } catch (e) {
      this.onStatus(`⚠️ AI error: ${e.message} — using keyword fallback`);
      return this._keywordConnections(newNode, existingNodes);
    }
  }

  // ─── Keyword Fallback ────────────────────────────────────────────────────────

  _keywordConnections(newNode, existingNodes) {
    this.onStatus('🔍 Using keyword matching…');

    const STOPWORDS = new Set(['the','a','an','is','in','on','at','to','for',
      'of','and','or','but','i','it','this','that','with','as','be','was','are']);

    const tokenize = (text) =>
      text.toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 3 && !STOPWORDS.has(w));

    const newTokens = new Set(tokenize(newNode.text));
    const results = [];

    for (const node of existingNodes) {
      const tokens = tokenize(node.text);
      const shared = tokens.filter(t => newTokens.has(t));
      if (shared.length === 0) continue;

      // Jaccard similarity
      const union = new Set([...newTokens, ...tokens]).size;
      const strength = Math.min(0.95, shared.length / union + 0.1);

      if (strength >= 0.15) {
        results.push({
          targetId: node.id,
          strength: Math.round(strength * 100) / 100,
          reason: `Shared concepts: ${shared.slice(0, 3).join(', ')}`,
          source: 'keyword',
        });
      }
    }

    this.onStatus(results.length ? `🔗 Found ${results.length} keyword connections` : '');
    return results.sort((a, b) => b.strength - a.strength).slice(0, 5);
  }
}
