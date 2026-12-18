---
schema_version: 3
nodes_hash: 'sha256:5d6ae33bea711b358b2f6cd37a9f92388917c8eb6ee5ee85710c9601f91796f5'
node_count: 16
---
# kenkeep

> kenkeep navigation: the injected body above is the root index node, the top-level catalog of branches and root-level leaves. Do not expect the whole knowledge base here; descend on demand. Read the root index node, pick one or more branches whose intent and tags match your task (several branches can be relevant), and read those branch `index.md` nodes. Descend further only where the task needs it, opening only the leaves you have confirmed are relevant. Follow each leaf's `relates_to` and `depends_on` cross edges to reach related leaves in other branches. You decide how deep to go per branch.

## Branches
- Load [`deployment/`](nodes/deployment/index.md) for more information on the deployment wizard, release tags, the generated plugin package and how users connect their Worker; read before changing CI releases, the wizard or connector setup.
- Load [`privacy/`](nodes/privacy/index.md) for more information on rules that keep client credentials and invoice data private; read before handling credentials, adding a shared service or capturing screenshots.
- Load [`widgets/`](nodes/widgets/index.md) for more information on widget layout, styling and the accountant-first setup experience; read before building or restyling a widget or a setup step.
- Load [`worker/`](nodes/worker/index.md) for more information on the per-user KSeF Worker, its storage, alerts, language setting, logging and local verification; read before changing Worker code, D1 state or MCP tools.
