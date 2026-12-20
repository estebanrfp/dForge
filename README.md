# dForge

A workshop ERP for small made-to-order manufacturing — bills of materials, stock
valued lot by lot, customer orders, material requirements planning, suppliers
nearby and the whole product structure in 3D — built as a **distributed
application**: no backend, no server to trust, no account to create. The data is
a graph replicated between the devices of the workshop.

**[Try it →](https://estebanrfp.github.io/dForge/)** · **[The article →](https://genosdb.com/dforge-enterprise-resource-planning-genosdb)**

![dForge — the overview of a workshop: inventory value, open orders, margin, what to build and buy](docs/overview.png)

The page is the whole application: **one HTML file**, with its CSS, its
JavaScript and its WebGPU shaders inside, and a single import — GenosDB, from
the CDN. Open it, sign in as *Owner (demo)*, press *Load sample workshop*, then
copy the invite link from the top bar and open it on another device as *Alice
(demo)*: the second one is not talking to a server, it is talking to the first —
and it can read everything but sign nothing until the owner says so.

> **What it is for.** dForge exists to show what GenosDB can carry when an
> application is more than a list of records: a graph traversed at any depth, a
> query language that searches text, dates and distances, values derived from
> the history rather than stored, every device a full replica that keeps
> working offline, and every write signed by someone whose role allows it. Each panel that runs a query has a `{ }` toggle showing the
> exact GenosDB query behind it.

## How it works with no server

An ERP normally needs a server for six jobs: serving the application, storing
the data, carrying changes between devices, deciding what is true when two
people change something at once, deciding who may do what, and doing the
calculations. In dForge the browsers do every one of them.

1. **Serving the application.** GitHub Pages hands out one HTML file, the way it
   would hand out an image. It runs nothing and never sees a record. Any static
   host will do, a laptop included.
2. **Storing the data.** Every browser keeps a full copy of the workshop's graph
   on its own disk, in OPFS, the browser's private file system. No copy is the
   official one: they are all equal.
3. **Carrying changes.** Devices meet through Nostr relays, which only introduce
   two browsers to each other. After that they talk directly, browser to
   browser, over WebRTC. Every change travels as an operation the others apply
   to their copy. A device that was off catches up when it comes back, and
   works offline meanwhile.
4. **Resolving simultaneous changes.** This is solved at two levels:
   - **The engine.** Every operation carries a logical timestamp, and every
     device applies the same rule to decide which one wins, so all copies end up
     identical whatever order the operations arrive in.
   - **The data model.** Stock is never a counter that two devices could
     decrement at once, losing one of the writes. Each receipt is a lot and each
     withdrawal a new node, and stock is always derived from that history.
     Nobody edits anybody else's records, so there is nothing to overwrite.
5. **Deciding who may do what.** Every person is a key pair on their own device,
   and everything they write is signed with it. Every device checks the
   signature and the author's role before it accepts anything. The rules — who
   the owner is, what each role may sign — ship inside the file, the same
   everywhere, and cannot be changed from outside. A promotion is one more
   record, signed by the owner, that everyone verifies. So no server has to say
   "this user is allowed": every peer checks, and nobody can lie without the key.
6. **The calculations.** Rolled-up costs, FIFO, material requirements and margins
   are computed in each browser from the same data, so every device reaches the
   same result.

### Why GenosDB makes it possible

Each of those pieces exists on its own. Building this by hand would mean
combining a database in the browser, WebRTC sync with signalling, an algorithm
that makes copies converge, identity with signatures, permissions verified at
every peer, and a query language — and then making all of it coherent and
secure. GenosDB is all of it in one import:

- `gdb('room', { rtc: true, sm: { … } })` opens the database, joins the other
  devices and turns security on;
- `put`, `link` and `map` write, link and query, and the query stays live;
- `$edge`, `$near`, `$text` and `$between` run against the local copy, asking
  nobody;
- the Security Manager signs and verifies every operation, and governance
  promotes roles automatically.

### What going without a server costs

- **Nothing stops the last unit being sold twice.** If two people ship the last
  actuator at once with no connection between them, both succeed. Once they
  sync, the books agree and show the shortfall, but no authority prevented it
  at the time. That is the price of working offline.
- **If everyone closes at once, nobody syncs.** The data is still on every
  device, but nobody is there to hand it to a new one. GenosDB's fallback
  server (`genossrv`) exists for that: one more peer, always on, that adds
  availability and no authority.
- **Every device holds everything.** That suits a workshop; for millions of
  records the graph would be divided with `db.scope`.

## The sample workshop

A maker of standing desks and workbenches in Madrid: twelve raw materials, six
parts, three assemblies and three products, five levels deep; eight suppliers
across Spain; open, ready and shipped orders; and a month of stock history.
Everything below is computed from it as you change it — on every device.

## What GenosDB does in it

### The bill of materials is a graph

A desk is made of a frame, a drive kit and a top; a frame of two lifting legs and
a crossbar; a lifting leg of a column, a foot and an actuator. An edge carries no
data, so **each line of a bill of materials is a node of its own** — it holds the
quantity — linked `item → line → component` with `db.link`.

- **Everything below an item**, at any depth, is one query with `$edge`:
  ```js
  db.map({ query: { id: 'item:sample-arc', $edge: { type: 'item' } } })
  ```
- **No loops.** Before a component is added, the same operator asks whether the
  component already contains the item somewhere below it. If it does, the line
  is refused: an item can never end up inside itself.
  ```js
  db.map({ query: { id: componentId, $edge: { id: itemId } } })
  ```
- **Where used** is the reverse lookup over the line nodes:
  `{ type: 'bom', child: id }`.

### Costs roll up the structure

The standard cost of anything made is its materials plus its labour, at the
workshop's hourly rate and overhead, summed level by level. Change the price of
steel tube, or the labour rate in *Settings*, and every part, assembly and
product that contains it is re-costed at once, on every device: the one `db.map`
subscription that feeds the app delivers the change, and the model is derived
again in the next frame.

### Stock is never a counter

A counter that two devices decrement at the same time loses one of the two
writes. So there is no counter:

- every receipt is a **lot**, a node with its quantity, unit cost and date;
- every withdrawal is an **issue**, a node naming what it took;
- the stock of an item is its lots minus its issues, and which lots are left is
  decided **first in, first out**, by date.

Two devices building from the same lot at once both write their issues, and
every peer converges on the same stock. The value of the inventory and the
margin of every shipped order come from the real cost of the lots consumed, not
from a standard price. An item's lots, oldest first, are one query:

```js
db.map({ query: { type: 'lot', item: id }, field: 'at', order: 'asc' })
```

### Planning: what to build, what to buy

**Material requirements planning** explodes the open orders level by level
(low-level codes, derived from the graph), nets each item against its free stock
and what is already on order, and says what to build and what to buy. A purchase
order goes to the nearest supplier that carries the material; receiving it
creates a lot. Reorder points come from the last thirty days of consumption and
the suppliers' lead times.

*Produce* on an order builds whatever is missing on the way — a lifting leg from
its column, foot and actuator, before the frame that needs it — and reserves the
result. *Ship* consumes it first in, first out and records the real margin.

![A product: its bill of materials, its cost split into materials and labour, and every raw material in one unit](docs/catalog.png)

### The query language, in the open

| Where | GenosDB query |
| --- | --- |
| Catalog search | `$or` of `$text` (accent- and case-insensitive), `$like` and `$startsWith`, `$in` on the kind, ordered by `field: 'name'` |
| Orders | `status: { $in }`, `dueAt: { $lt }` for the late ones, `$between` for the next 7 or 30 days, ordered by `dueAt` |
| Suppliers | `location: { $near: { latitude, longitude, radius } }` with `supplies: { $in: [material] }` |
| Structure | `$edge` at any depth, both ways |
| Stock | `field: 'at'`, `order: 'asc'` — first in, first out |

### One graph, every device

The database name is the room: `?room=<name>` is a workshop, and the invite link
carries it. Every device holds the whole graph in the browser (OPFS), syncs it
peer to peer over WebRTC, and keeps working with no connection, catching up when
it comes back. The status bar shows how many devices are connected right now.

## Who may sign what

A workshop's books are only worth something if you know who wrote them. dForge
runs GenosDB's **Security Manager**: every person is a key pair on their own
device, every write is signed with it, and every peer checks the signature and
the signer's role before it applies anything. There is no server to ask.

![The Team view: the ladder of roles, the governance engine, the people of the workshop and what they asked for](docs/team.png)

| Role | Signs | How you get it |
| --- | --- | --- |
| **guest** | nothing — reads the whole workshop | any new identity |
| **member** | stock counts, a request for a trade | governance, after 8 s |
| **operator** | builds, receipts, orders made ready | the owner signs it |
| **sales** | customer orders, shipments | the owner signs it |
| **owner** | the catalog, costs, suppliers, purchases, roles | the constitution |

The constitution — who the owner is, the roles and their verbs, the governance
rule — is shipped in the file, the same on every device, and never read from the
graph or the link:

```js
const db = await gdb(`dforge-${room}`, { rtc: true, sm: {
  superAdmins: [OWNER],
  customRoles: ROLES,
  governanceRules: [{ if: { role: 'guest' }, offsetTimestamp: 8000, then: { assignRole: 'user' } }]
} })
```

### Two gates

- **GenosDB's own gate**, in every peer, on every operation: a signature that
  does not verify, a guest's write, or a write to a node owned by someone else
  is refused and never stored. Every node lives under its author's address —
  `0x…:lot:…` — so nobody can write into another person's records, and the
  workshop's settings, catalog and bills of materials live under the owner's.
- **The books' gate**, in every honest peer, when it derives the stock, the
  orders and the costs: a signed fact counts only if its author's role carries
  its verb. A member's shipment is stored — the engine only knows *write* — but
  the books refuse it, on every device, the same way. The Team view says how
  many facts in the replica are not counted.

Changes of state are facts of their own, signed by whoever made them: an order
is not edited to *ready* or *shipped*; an operator signs a `ready` event and
sales signs a `shipment`. So every line on the screen can say who did it.

### Governance — what it is for, and what it is not

Governance is GenosDB's rule engine: it runs in the owner's window and signs a
role for anyone who matches a rule. dForge uses it for the one thing no client
can fake — **time**: an identity watched unchanged for 8 seconds becomes a
member. Trades are not earned by rules, because everything a person writes on
their own node is self-declared; a rule on it would let anyone promote
themselves. The owner signs trades by hand, from the requests in the Team view.

Promotion needs the owner's window open: nobody else holds the key that signs
it.

### Revoking keeps the books

Every peer judges an operation by its author's role *as that peer holds it*, so
a device that syncs after someone is revoked would refuse everything they ever
signed. Before any role change takes a verb away, the owner **seals** what that
person signed under it — an owner-signed copy of each fact, counted in its place
— so the books are the same on every device, those that join later included.

### Tested against a tampered client

The suite runs a modified client — a second GenosDB instance in the attacker's
page, the real constitution, the attacker's real key, no interface in the way —
that forges a shipment, an order, a lot in the owner's name and a write to the
workshop's settings. On the owner's screen nothing moves: the forged settings
never arrive, and the four facts that do are named as not counted. Two devices
that join from nothing, before and after a revoke, read the same books as the
owner.

> **The demo keys are public.** *Owner*, *Alice* and *Bob* are the GenosDB
> ecosystem's throwaway identities, so anyone can be the owner of a demo room.
> A real workshop sets `SUPERADMIN` to its own address in the file before
> publishing it.

## The structure in 3D

The *Structure* view draws every bill of materials as one graph, directly on the
**native WebGPU API**: hand-written WGSL, no 3-D engine. Items are instanced
spheres coloured by kind and laid out by level; edges pulse from component to
product; anything below its reorder point glows red. Drag to orbit, scroll to
zoom, click an item to isolate everything it is made of, or focus one product.
Where WebGPU is not available, the same structure is an animated CSS tree.

![Every bill of materials as one graph, drawn on native WebGPU](docs/structure.png)

## Run it locally

Any static server will do. Storage (OPFS) needs `http://localhost` or HTTPS, so
the browser refuses the file opened directly.

```bash
bun serve.js          # http://localhost:5177/
```

Tests run in Playwright, every device in its own browser context with its own
storage, every run in a fresh room:

```bash
pnpm install && pnpm test
```

- `tests/forge.spec.js` loads the sample workshop, checks the material plan
  against numbers worked out by hand, searches, edits a bill of materials,
  ships, builds, searches suppliers by distance, draws the structure on WebGPU,
  then opens a second device that catches up and creates an order the first one
  sees live.
- `tests/roles.spec.js` onboards a guest through governance, has the owner sign
  a trade, checks a third peer reads the same role, runs the tampered client,
  revokes, and opens two devices from nothing to check they read the same books.

## What comes next

dForge has the functional scope of a demonstration. What a real workshop would
still need — invoicing, accounting, taxes, warehouses, reports — and the limits
that come from having no server are listed in [ROADMAP.md](ROADMAP.md).

## Built with

[GenosDB](https://github.com/estebanrfp/gdb), a peer-to-peer graph database for
the browser. Vanilla JavaScript, no framework, no build.

## Author

Esteban Fuster Pozzi (@estebanrfp) - Full Stack JavaScript Developer
