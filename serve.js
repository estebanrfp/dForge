/** Static server for local development: `bun serve.js` (PORT defaults to 5177). */
const root = import.meta.dir
const port = Number(process.env.PORT ?? 5177)

Bun.serve({
  port,
  hostname: 'localhost',
  async fetch (request) {
    const path = decodeURIComponent(new URL(request.url).pathname)
    if (path.includes('..')) return new Response('Bad request', { status: 400 })
    const file = Bun.file(`${root}${path === '/' ? '/index.html' : path}`)
    return (await file.exists()) ? new Response(file) : new Response('Not found', { status: 404 })
  }
})
console.log(`Forja on http://localhost:${port}/`)
