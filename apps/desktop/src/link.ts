import { randomBytes, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Lang, translate } from '@minelens/core';
import { webOrigin } from '@minelens/core/firebase';

const page = (title: string, text: string) =>
  `<!doctype html><meta charset="utf-8"><title>${title}</title><style>body{font:18px system-ui;background:#1d1b22;color:#eee;display:grid;place-content:center;height:100vh;margin:0;text-align:center}</style><h1>${title}</h1><p>${text}</p>`;

/**
 * Google refuses sign-in inside embedded browsers, so the user signs in on our web page, in their own browser, and
 * the page posts the Google token back to a one-shot server on this computer. `state` proves it answers our request.
 */
export function requestGoogleToken(
  openBrowser: (url: string) => void,
  lang: Lang,
  purpose: 'connect' | 'delete' = 'connect',
  timeoutMs = 5 * 60_000,
): Promise<string> {
  const state = randomBytes(24).toString('hex');
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const { port } = server.address() as AddressInfo;
      if (req.method !== 'POST' || req.url !== '/callback' || req.headers.host !== `127.0.0.1:${port}`) {
        res.writeHead(404).end();
        return;
      }
      let body = '';
      req.on('data', (c) => {
        body += c;
        if (body.length > 20_000) req.destroy();
      });
      req.on('end', () => {
        const form = new URLSearchParams(body);
        const got = Buffer.from(form.get('state') ?? '');
        const token = form.get('id_token');
        res.setHeader('content-type', 'text/html; charset=utf-8');
        if (got.length !== state.length || !timingSafeEqual(got, Buffer.from(state)) || !token) {
          res.writeHead(400).end(page(translate(lang, 'linkFailed'), translate(lang, 'linkFailedText')));
          return;
        }
        const [title, text] = purpose === 'delete' ? (['deleteDone', 'deleteDoneText'] as const) : (['linkDone', 'linkDoneText'] as const);
        res.end(page(translate(lang, title), translate(lang, text)));
        finish(() => resolve(token));
      });
    });
    const timer = setTimeout(() => finish(() => reject(new Error('timeout'))), timeoutMs);
    const finish = (done: () => void) => {
      clearTimeout(timer);
      server.close();
      done();
    };
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      openBrowser(`${webOrigin}/#/conectar?port=${port}&state=${state}&lang=${lang}${purpose === 'delete' ? '&para=borrar' : ''}`);
    });
  });
}
