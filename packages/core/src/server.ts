import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { loadProjectState, setLocaleValue, deleteLocaleValue } from './project.js';
import { suggestTranslation, loadGlossary, glossaryFor, createProvider } from './assist.js';
import { loadLocales } from './project.js';

function sendJson(res: import('node:http').ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' });
  res.end(payload);
}

async function readBody(req: import('node:http').IncomingMessage): Promise<string> {
  let data = '';
  for await (const chunk of req) data += chunk;
  return data;
}

export function createLocalizeServer(rootDir: string) {
  const root = resolve(rootDir);
  return createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/api/state') {
        const state = await loadProjectState(root, url.searchParams.get('source') ?? undefined);
        return sendJson(res, 200, state);
      }
      if (req.method === 'POST' && url.pathname === '/api/value') {
        const body = JSON.parse(await readBody(req));
        const { locale, key, value, delete: del } = body ?? {};
        if (typeof locale !== 'string' || typeof key !== 'string') {
          return sendJson(res, 400, { error: 'locale and key (strings) are required' });
        }
        const state = del === true
          ? await deleteLocaleValue(root, locale, key)
          : await setLocaleValue(root, locale, key, typeof value === 'string' ? value : '');
        return sendJson(res, 200, state);
      }
      if (req.method === 'POST' && url.pathname === '/api/suggest') {
        const body = JSON.parse(await readBody(req));
        const { key, locale, sourceText } = body ?? {};
        if (typeof key !== 'string' || typeof locale !== 'string') {
          return sendJson(res, 400, { error: 'key and locale (strings) are required' });
        }
        const { locales } = await loadLocales(root);
        const sourceName = Object.keys(locales).find((n) => /(^|\/)en(-|\.|$)/i.test(n)) ?? Object.keys(locales)[0];
        const srcText = typeof sourceText === 'string' && sourceText
          ? sourceText
          : locales[sourceName]?.entries.find((e) => e.key === key)?.value ?? '';
        const glossary = await loadGlossary(root);
        const result = await suggestTranslation({ key, sourceText: srcText, targetLocale: locale, glossary: glossaryFor(glossary, locale) }, createProvider());
        return sendJson(res, 200, result);
      }
      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  });
}

export function startServer(rootDir: string, port: number): Promise<{ server: ReturnType<typeof createLocalizeServer>; port: number }> {
  return new Promise((resolvePromise, rejectPromise) => {
    const server = createLocalizeServer(rootDir);
    server.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        rejectPromise(new Error(`Port ${port} is already in use — is another localize serve running? Try --port <n>.`));
      } else {
        rejectPromise(err);
      }
    });
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      const actual = typeof addr === 'object' && addr ? addr.port : port;
      resolvePromise({ server, port: actual });
    });
  });
}
