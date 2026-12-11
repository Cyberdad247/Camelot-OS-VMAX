# Camelot-OS: Sovereign Spire (01_KERNEL)

Migrated Node.js (Express + Vite + React) runtime for the Camelot OS Sovereign Core (`01_KERNEL`).

## Quick Start

```bash
npm install
npm run dev
```

The dev server runs on `http://0.0.0.0:3000`.

## Core API Endpoints

- `GET /health` — Kernel heartbeat (`Merlin_Omega`)
- `GET /system/health` — Full engine status & metrics (`RADIANT`)
- `POST /command` — Route natural language intents through `Merlin_Omega`
- `POST /agent/dispatch` — Dispatch tasks to Knight Swarm agents (`MERLIN`, `LANCELOT`, `MORGANA`, `ANYA`, `GARETH`)
- `GET /memory/query?q=...` — Query the in-memory Ouroboros GraphRAG vault
- `POST /memory/store` — Persist a memory node in the in-memory vault
- `GET /api/manifest` — System manifest and Singularity Lattice Roster
- `GET /api/ledger` — Provenance Ledger audit log
- `GET /api/notebooks` / `POST /api/notebooks` — Open Notebook Brain store
