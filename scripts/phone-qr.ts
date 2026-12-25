import QRCode from 'qrcode';
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';

/** Home routers mostly hand out 192.168.x.x; the others are often VPNs or containers. */
const rank = (url: string) => ['//192.168.', '//10.', '//172.'].findIndex((prefix) => url.includes(prefix)) >>> 0;

/** Prints a QR code for this computer's wifi address each time the server starts. */
export function phoneQr(): Plugin {
  const attach = (server: ViteDevServer | PreviewServer) => {
    const printUrls = server.printUrls.bind(server);
    server.printUrls = () => {
      printUrls();
      const [url] = (server.resolvedUrls?.network ?? []).toSorted((a, b) => rank(a) - rank(b));
      if (!url) return console.log('\n  No wifi address found, so there is no QR code for phones.\n');
      QRCode.toString(url, { type: 'terminal', small: true }, (error, code) => {
        if (error) return console.error(error);
        console.log(`\n  Scan to open on a phone (same wifi): ${url}\n\n${code}`);
      });
    };
  };
  return { name: 'phone-qr', configureServer: attach, configurePreviewServer: attach };
}
