# 🧠 MemoryMesh

> *Your thoughts, connected.*

MemoryMesh is a local-first **AI-powered knowledge graph** that discovers hidden connections between your notes in real time. Write atomic thoughts — the AI finds the threads.

---

## ✨ What It Does

1. **You write** — drop in short notes, ideas, or observations
2. **AI thinks** — Claude finds semantic connections you didn't explicitly create
3. **Graph renders** — an interactive force-directed web shows your mind's structure
4. **You explore** — click nodes, follow edges, discover unexpected links

---

## 🏗️ System Design

```
┌─────────────────────────────────────────────────────────────┐
│                        MemoryMesh                           │
│                                                             │
│  ┌──────────┐    ┌──────────────┐    ┌───────────────────┐ │
│  │  Note    │───▶│  AI Engine   │───▶│   Graph Store     │ │
│  │  Input   │    │  (Claude)    │    │  (in-memory JSON) │ │
│  └──────────┘    └──────────────┘    └────────┬──────────┘ │
│                         │                     │            │
│                   Connection                  │            │
│                   Detection                   ▼            │
│                         │            ┌───────────────────┐ │
│                         └───────────▶│  Force Graph UI   │ │
│                                      │  (D3 / Canvas)    │ │
│                                      └───────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### Key Design Principles

| Principle | Implementation |
|-----------|---------------|
| **Event-driven** | Each note addition fires an async AI analysis job |
| **Separation of concerns** | Storage, AI, and rendering are fully decoupled modules |
| **Local-first** | All data lives in `localStorage` — no backend needed |
| **Incremental processing** | AI only analyzes new notes against existing graph |
| **Graceful degradation** | Works without API key (manual tags mode) |

---

## 🚀 Quick Start

### Option A: Open directly (no install)
```bash
open index.html
```

### Option B: Local server (recommended)
```bash
npx serve .
# or
python3 -m http.server 8080
```

### Option C: With live AI connections
1. Get a free API key from [console.anthropic.com](https://console.anthropic.com)
2. Enter it in the app's settings panel
3. Notes will auto-connect via Claude's semantic understanding

---

## 📁 Project Structure

```
memorymesh/
├── index.html          # Single-file app (HTML + CSS + JS)
├── src/
│   ├── graph.js        # Graph data structure & traversal
│   ├── ai-engine.js    # Claude API integration
│   └── renderer.js     # D3 force simulation & canvas rendering
├── README.md
└── package.json        # Optional: for serving with npm
```

---

## 🧩 AI Engineer Principles Applied

- **Prompt engineering**: Structured prompts with JSON output schemas for reliable parsing
- **Graceful fallback**: Keyword-based connection detection when AI is unavailable  
- **Incremental context**: Each AI call includes only the delta (new note + existing nodes), not full history
- **Output validation**: AI responses are schema-validated before graph mutation
- **Human-in-the-loop**: AI suggests connections; user can accept/reject/prune

---

## 🎨 Features

- ✅ Interactive force-directed graph
- ✅ AI-powered connection discovery
- ✅ Click nodes to highlight neighborhoods
- ✅ Search & filter notes
- ✅ Export graph as JSON
- ✅ Dark/light mode
- ✅ Mobile responsive
- ✅ Zero dependencies (vanilla JS + D3 via CDN)

---

## 🔮 Extending MemoryMesh

Ideas for contributors:

- **Temporal view**: Animate how the graph grew over time
- **Cluster detection**: Auto-group related nodes into named clusters
- **Import**: Ingest Obsidian vault, Notion export, or plain `.txt` files
- **Embeddings**: Replace keyword fallback with local embeddings (via Transformers.js)
- **Multiplayer**: Sync graphs between users via CRDTs

---

## 📜 License

MIT — use it, fork it, build on it.
