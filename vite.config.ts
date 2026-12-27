import { defineConfig } from 'vite';

/** Buat service worker: halaman selalu dicoba dari internet dulu, file lain dari cache. */
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) },
  plugins: [{
    name: 'offline',
    generateBundle(_, bundle) {
      const files = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', ...Object.keys(bundle).filter(f => f !== 'index.html')];
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const C='pdt-${Date.now()}',F=${JSON.stringify(files)},O={ignoreSearch:true,ignoreVary:true};
addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('pdt-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET')return;const cached=()=>caches.match(q,O);
e.respondWith(q.mode==='navigate'?fetch(q).catch(()=>cached().then(r=>r||caches.match('./',O))):cached().then(r=>r||fetch(q)))});` });
    },
  }],
});
