// Serves one built folder to the browser for the length of one run, so a site whose pages are built by a script can be checked without the developer starting a server. It answers this machine only, hands out files and nothing else, and never reaches outside the folder.
import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, sep } from 'node:path'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
}

export interface Served {
  /** Where the folder is being served, for example "http://127.0.0.1:53211". */
  origin: string
  close: () => Promise<void>
}

function refuse(response: ServerResponse, status: number, words: string): void {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' })
  response.end(words)
}

/**
 * What a request is for: a file, a folder to visit with its "/" (so the page's own relative links load
 * from the right place), or nothing. The real path of whatever is found must sit inside the real path of
 * the folder, so neither "../" nor a link that points elsewhere can reach outside it.
 *
 * Pages are found the way hosts find them: the file itself; a folder's index.html; the same name with
 * ".html" ("/about" is about.html, as a static export writes it). Only when none of those exists is an
 * address with no file ending a page of the app, answered with the app's index.html, as a host does for
 * a single-page app; `app` says so, so a run can say which page it really read.
 */
export type Found = { file: string; app?: boolean } | { redirect: string } | undefined

export function find(root: string, pathname: string): Found {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return undefined
  }
  if (decoded.includes('\0')) return undefined
  const inside = (path: string) => {
    if (!existsSync(path)) return undefined
    const real = realpathSync(path)
    return real === root || real.startsWith(root + sep) ? real : undefined
  }
  const file = (path: string) => {
    const real = inside(path)
    return real && statSync(real).isFile() ? real : undefined
  }
  const asked = inside(join(root, decoded))
  if (asked && statSync(asked).isFile()) return { file: asked }
  if (asked && statSync(asked).isDirectory()) {
    const index = file(join(asked, 'index.html'))
    if (index && !decoded.endsWith('/')) return { redirect: `${pathname}/` }
    if (index) return { file: index }
  }
  const trimmed = decoded.replace(/\/+$/, '')
  if (trimmed && extname(trimmed) === '') {
    const named = file(join(root, `${trimmed}.html`))
    if (named) return { file: named }
  }
  // A page of the app, not a file: only when nothing with a file ending was asked for.
  if (extname(decoded) === '') {
    const app = file(join(root, 'index.html'))
    return app ? { file: app, app: decoded !== '/' } : undefined
  }
  return undefined
}

/** Starts serving `folder` on a free port of this machine's own address. Nothing else on the network can reach it. */
export function serveFolder(folder: string): Promise<Served> {
  const root = realpathSync(folder)
  let host = ''
  const answer = (request: IncomingMessage, response: ServerResponse) => {
    // Reads only. And only when asked for by this address: a page elsewhere cannot use a made-up name to reach it.
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return refuse(response, 405, 'Reads only.')
    if (request.headers.host !== host) return refuse(response, 403, 'Not for this address.')
    const url = new URL(request.url ?? '/', `http://${host}`)
    const found = find(root, url.pathname)
    if (!found) return refuse(response, 404, 'Nothing here.')
    if ('redirect' in found) {
      response.writeHead(301, { location: `${found.redirect}${url.search}` })
      return response.end()
    }
    const file = found.file
    response.writeHead(200, {
      'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    })
    if (request.method === 'HEAD') return response.end()
    // A file that cannot be read (its rights, or it went away) ends this answer, never the run.
    createReadStream(file)
      .on('error', () => response.destroy())
      .pipe(response)
  }
  // Whatever a request holds, a bad one is answered and the run goes on.
  const server = createServer((request, response) => {
    try {
      answer(request, response)
    } catch {
      if (response.headersSent) response.destroy()
      else refuse(response, 400, 'Not understood.')
    }
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      host = `127.0.0.1:${(server.address() as AddressInfo).port}`
      resolve({
        origin: `http://${host}`,
        close: () =>
          new Promise((done) => {
            server.closeAllConnections()
            server.close(() => done())
          }),
      })
    })
  })
}
