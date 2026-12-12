# GoodScool-SaaS

## Intelligence-Machine (prototype)

A working prototype of an AI product (working name "Aptly") that interviews a professional, maps where AI could help in their job, builds structured capabilities from their real work, deploys them into the AI they already use (Claude first), and evaluates and improves them. One engine, any profession.

Everything is in [`Intelligence-Machine/`](Intelligence-Machine/). Start with its [README](Intelligence-Machine/README.md), then [PROJECT-STATE](Intelligence-Machine/PROJECT-STATE.md), which says exactly what is verified, simulated, untested or blocked.

Run it locally (Node 22.13 or newer, no key needed):

```bash
cd Intelligence-Machine
npm install
npm run build
npm start
```

Then open http://127.0.0.1:8787.

Status: prototype. Not deployed. Not yet run against a live model or a real Claude account. Billing is simulated.
