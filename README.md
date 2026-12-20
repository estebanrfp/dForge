# dForja

A workshop ERP for small made-to-order manufacturing — bills of materials, stock
valued lot by lot, customer orders, material requirements planning, suppliers
nearby and the whole product structure in 3D — built as a **distributed
application**: no backend, no server to trust, no account to create. The data is
a graph replicated between the devices of the workshop.

**[Try it →](https://estebanrfp.github.io/dForja/)** · **[The article →](https://genosdb.com/dforja-enterprise-resource-planning-genosdb)**

![dForja — the overview of a workshop: inventory value, open orders, margin, what to build and buy](docs/overview.png)

The page is the whole application: **one HTML file**, with its CSS, its
JavaScript and its WebGPU shaders inside, and a single import — GenosDB, from
the CDN. Open it, press *Load sample workshop*, then copy the invite link from
the top bar and open it on another device: the second one is not talking to a
server, it is talking to the first.

> **What it is for.** dForja exists to show what GenosDB can carry when an
> application is more than a list of records: a graph traversed at any depth, a
> query language that searches text, dates and distances, values derived from
> the history rather than stored, and every device a full replica that keeps
> working offline. Each panel that runs a query has a `{ }` toggle showing the
> exact GenosDB query behind it.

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

The suite loads the sample workshop, checks the material plan against numbers
worked out by hand, searches, edits a bill of materials, ships, builds, searches
suppliers by distance, draws the structure on WebGPU, then opens a second device
that catches up and creates an order the first one sees live.

## Not in this version

Roles: anyone with the room's link can write. GenosDB's Security Manager —
signed identities, roles granted by governance, ownership and ACLs — is the next
step: an owner who approves purchases, an operator who reports production, a
salesperson who takes orders.

## Built with

[GenosDB](https://github.com/estebanrfp/gdb), a peer-to-peer graph database for
the browser. Vanilla JavaScript, no framework, no build.

## Author

Esteban Fuster Pozzi (@estebanrfp) - Full Stack JavaScript Developer
