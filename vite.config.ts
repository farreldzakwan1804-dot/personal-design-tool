import { defineConfig } from 'vite';

/** Buat service worker berisi daftar file hasil build, supaya aplikasi jalan tanpa internet. */
export default defineConfig({
  base: './',
  plugins: [{
    name: 'offline',
    generateBundle(_, bundle) {
      const files = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', ...Object.keys(bundle).filter(f => f !== 'index.html')];
      const cache = `pdt-${Date.now()}`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const C='${cache}',F=${JSON.stringify(files)};
addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F))));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('pdt-')&&x!==C).map(x=>caches.delete(x))))));
addEventListener('fetch',e=>{if(e.request.method==='GET')e.respondWith(caches.match(e.request,{ignoreSearch:true,ignoreVary:true}).then(r=>r||fetch(e.request)))});` });
    },
  }],
});
