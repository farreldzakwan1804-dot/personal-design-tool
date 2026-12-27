import { $ } from './state';

/** Tiap entri: nama,domain,keterangan. Domain cukup ditulis sekali; tanpa domain = tautan pencarian. */
const CATEGORIES: [string, string][] = [
  ['Gudang serba ada', 'Freepik,freepik.com,vektor · foto · PSD|Vecteezy,vecteezy.com,vektor · video|Pixabay,pixabay.com,foto · vektor · musik|Rawpixel,rawpixel.com,grafis · tekstur|Unblast,unblast.com,mockup · font · ikon|GraphicBurger,graphicburger.com,PSD · UI kit'],
  ['Background', 'Transparent Textures,transparenttextures.com,tekstur transparan|SVG Backgrounds,svgbackgrounds.com,background SVG|BGJar,bgjar.com,generator|Haikei,haikei.app,abstrak|Cool Backgrounds,coolbackgrounds.io,modern|MagicPattern,magicpattern.design,pattern|Gradient Magic,gradientmagic.com,gradient|WebGradients,webgradients.com,koleksi gradient|SVG Patterns,,pattern SVG|Pexels,pexels.com,foto|Unsplash,unsplash.com,foto|Pixabay,,foto'],
  ['Ilustrasi', 'unDraw,undraw.co,minimalis|Storyset,storyset.com,berbagai gaya|ManyPixels,manypixels.co,vektor|Icons8 Illustrations,icons8.com/illustrations,karakter|DrawKit,drawkit.com,profesional|IRA Design,iradesign.io,gradient|Open Peeps,openpeeps.com,manusia|Humaaans,humaaans.com,manusia|Blush,blush.design,bisa dikustom|Open Doodles,opendoodles.com,doodle|Pixeltrue,pixeltrue.com,digital|Lukasz Adam,lukaszadam.com,SVG'],
  ['Ikon', 'Flaticon,flaticon.com,sangat banyak|Icons8,icons8.com,berbagai gaya|Iconoir,iconoir.com,minimalis|Lucide,lucide.dev,outline|Tabler Icons,tabler.io/icons,modern|Heroicons,heroicons.com,UI|Phosphor Icons,phosphoricons.com,banyak ketebalan|Material Symbols,fonts.google.com/icons,Google|Remix Icon,remixicon.com,digital|Iconify,icon-sets.iconify.design,banyak koleksi|SVG Repo,svgrepo.com,SVG|Iconfinder,iconfinder.com,ikon · ilustrasi'],
  ['Foto stok', 'Pexels,,foto · video|Unsplash,,artistik|Pixabay,,foto · vektor|FreeImages,freeimages.com,stok|StockSnap,stocksnap.io,kualitas tinggi|Burst,burst.shopify.com,produk · bisnis|Kaboompics,kaboompics.com,lifestyle|Gratisography,gratisography.com,unik|Foodiesfeed,foodiesfeed.com,makanan|Picjumbo,picjumbo.com,umum|Rawpixel,,foto|Flickr Creative Commons,flickr.com/creativecommons,CC|Openverse,openverse.org,lisensi terbuka|Wikimedia Commons,commons.wikimedia.org,dokumentasi|Life of Pix,lifeofpix.com,artistik'],
  ['Vektor', 'Freepik,,vektor · PSD|Vecteezy,,vektor|SVG Repo,,elemen SVG|Vectorportal,vectorportal.com,koleksi|Public Domain Vectors,publicdomainvectors.org,domain publik|VectorStock,vectorstock.com,koleksi|Rawpixel,,dekorasi|FreeVectors.net,freevectors.net,gratis|ClipartMax,clipartmax.com,clipart|Openclipart,openclipart.org,domain publik'],
  ['Font', 'Google Fonts,fonts.google.com,gratis|DaFont,dafont.com,berbagai gaya|FontSpace,fontspace.com,kreatif|Fontshare,fontshare.com,berkualitas|Font Squirrel,fontsquirrel.com,lisensi komersial|1001 Fonts,1001fonts.com,kategori|Abstract Fonts,abstractfonts.com,dekoratif|BeFonts,befonts.com,display|Fontfabric,fontfabric.com,profesional|Urban Fonts,urbanfonts.com,kreatif|1001 Free Fonts,1001freefonts.com,gratis|Uncut,uncut.wtf,open-source'],
  ['Mockup', 'Mockup World,mockupworld.co,PSD|Mockups Design,mockups-design.com,realistis|Unblast,,aset desain|GraphicBurger,,PSD|LS Graphics,ls.graphics,profesional|Pixeden,pixeden.com,branding|PixelBuddha,pixelbuddha.net,desain|Free Mockup,,berbagai objek|PSD Mockups,,PSD|Placeit,placeit.net,generator|Shots,shots.so,layar digital|Mockuuups Studio,mockuuups.studio,perangkat'],
  ['Tekstur', 'Texturelabs,texturelabs.org,kualitas tinggi|ambientCG,ambientcg.com,material|Poly Haven,polyhaven.com,realistis|Transparent Textures,,transparan|Textures.com,textures.com,material|CGBookcase,cgbookcase.com,material|3D Textures,3dtextures.me,PBR|Brusheezy,brusheezy.com,tekstur · brush|Subtle Patterns,toptal.com/designers/subtlepatterns,pattern halus'],
  ['Pattern', 'Hero Patterns,heropatterns.com,SVG|Pattern Monster,pattern.monster,generator|Patterninja,patterninja.com,custom|MagicPattern,,background|SVG Backgrounds,,motif|PatternPad,patternpad.com,geometris|Haikei,,abstrak|Transparent Textures,,berulang'],
  ['Brush Photoshop', 'Brusheezy,,brush|DeviantArt,deviantart.com,komunitas|Obsidian Dawn,obsidiandawn.com,brush · pattern|FBrushes,fbrushes.com,brush|BrushLovers,brushlovers.com,kreatif|My Photoshop Brushes,myphotoshopbrushes.com,koleksi|GetBrushes,getbrushes.com,digital'],
  ['Ornamen', 'Freepik,,vektor|Envato Elements,elements.envato.com,sebagian berbayar|SVG Repo,,dekoratif|Vecteezy,,vektor|Rawpixel,,dekorasi|Public Domain Vectors,,domain publik|ManyPixels,,ilustratif|HiClipart,hiclipart.com,PNG'],
  ['PNG transparan', 'PNGWing,pngwing.com,PNG|CleanPNG,cleanpng.com,cutout|PNG All,pngall.com,objek|StickPNG,stickpng.com,PNG|PNGMart,pngmart.com,objek|HiClipart,,clipart|PNGFind,pngfind.com,pencarian|Pixabay,,PNG · ilustrasi'],
  ['Aset 3D', 'Poly Haven,,model · HDRI|Sketchfab,sketchfab.com,model|BlenderKit,blenderkit.com,Blender|Kenney,kenney.nl,game|Mixamo,mixamo.com,karakter · animasi|ambientCG,,material|CGTrader,cgtrader.com,model|TurboSquid,turbosquid.com,model|3D Scans,threedscans.com,hasil pindai|Spline,spline.design,3D interaktif'],
  ['Warna & gradient', 'Coolors,coolors.co,palet|Color Hunt,colorhunt.co,kombinasi|UI Gradients,uigradients.com,gradient|WebGradients,,gradient|Gradient Hunt,gradienthunt.com,populer|Gradienta,gradienta.io,modern|ColorSpace,mycolor.space,generator|Realtime Colors,realtimecolors.com,simulasi|Huemint,huemint.com,generator|Happy Hues,happyhues.co,inspirasi'],
  ['Template', 'Canva,canva.com,template|Figma Community,figma.com/community,file desain|Adobe Express,adobe.com/express,grafis|Freepik,,PSD · AI|Visme,visme.co,presentasi|SlidesCarnival,slidescarnival.com,presentasi|Slidesgo,slidesgo.com,slide|PosterMyWall,postermywall.com,poster|TemplateMaker,templatemaker.nl,kemasan|Behance,behance.net,referensi'],
  ['Efek teks', 'TextStudio,textstudio.com,generator|FlamingText,flamingtext.com,logo teks|Photopea,photopea.com,editor PSD|Canva,,tipografi|Freepik,,template|GraphicBurger,,PSD|PixelBuddha,,PSD'],
  ['Video & motion', 'Pexels Videos,pexels.com/videos,video|Pixabay Videos,pixabay.com/videos,stok|Mixkit,mixkit.co,video · template|Coverr,coverr.co,background|Videvo,videvo.net,footage|Life of Vids,lifeofvids.com,kreatif|Mazwai,mazwai.com,sinematik|Motion Places,motionplaces.com,lokasi'],
  ['Noise & overlay', 'Grainy Gradients,grainy-gradients.vercel.app,grain|Noise Texture Generator,,noise|Transparent Textures,,overlay|Texturelabs,,grunge|Photopea,,olah tekstur|SVG Backgrounds,,tekstur'],
  ['Logo & brand', 'Brands of the World,brandsoftheworld.com,referensi|WorldVectorLogo,worldvectorlogo.com,vektor|Seeklogo,seeklogo.com,koleksi|Logo Wine,logo.wine,brand|LogoPond,logopond.com,inspirasi|Behance,,identitas|LogoMoose,logomoose.com,inspirasi'],
  ['Frame & shape', 'Shape Divider,shapedivider.app,pembatas|Blobmaker,blobmaker.app,abstrak|Get Waves,getwaves.io,gelombang|SVG Shape Generator,,bentuk SVG|fffuel,fffuel.co,generator|ShapeFest,shapefest.com,bentuk 3D|Humaaans,,karakter'],
  ['Peta & infografis', 'MapChart,mapchart.net,peta|diagrams.net,diagrams.net,diagram|Mermaid,mermaid.live,diagram teks|Canva Charts,canva.com/graphs,grafik|Infogram,infogram.com,infografis|Datawrapper,datawrapper.de,data|Flourish,flourish.studio,interaktif'],
  ['QR & barcode', 'QR Code Monkey,qrcode-monkey.com,custom|QR Code Generator,qr-code-generator.com,QR|GoQR,goqr.me,sederhana|TEC-IT Barcode,barcode.tec-it.com,barcode|The QR Code Generator,the-qrcode-generator.com,QR'],
  ['Alat pendukung', 'Remove.bg,remove.bg,hapus background|Cleanup Pictures,cleanup.pictures,hapus objek|Photopea,,editor PSD|iLoveIMG,iloveimg.com,olah gambar|Squoosh,squoosh.app,kompres|Vectorizer,vectorizer.ai,gambar ke vektor|Upscale.media,upscale.media,resolusi|Font Matcherator,fontspring.com/matcherator,kenali font|Image Color Picker,imagecolorpicker.com,ambil warna|WhatFontIs,whatfontis.com,cari font'],
];

const domains = new Map<string, string>();
const data = CATEGORIES.map(([title, list]) => [title, list.split('|').map(item => {
  const [name, domain, note] = item.split(',');
  if (domain) domains.set(name, domain);
  return { name, note };
})] as const);
const urlOf = (name: string) => domains.has(name) ? `https://${domains.get(name)}` : `https://duckduckgo.com/?q=${encodeURIComponent(name)}`;

export function initSites() {
  const dialog = document.createElement('dialog');
  dialog.id = 'sites';
  dialog.innerHTML = `<form method="dialog"><strong>Situs Aset</strong>
    <small>Gratis belum tentu boleh untuk komersial. Cek lisensi tiap aset, terutama untuk proyek klien dan branding.</small>
    <input type="search" placeholder="Cari: ikon, mockup, font…"><div id="site-list"></div><button>Tutup</button></form>`;
  document.body.append(dialog);
  const search = dialog.querySelector('input')!, box = dialog.querySelector('#site-list')!;
  const render = () => {
    const q = search.value.trim().toLowerCase();
    box.replaceChildren(...data.flatMap(([title, sites]) => {
      const found = title.toLowerCase().includes(q) ? sites : sites.filter(s => `${s.name} ${s.note}`.toLowerCase().includes(q));
      if (!found.length) return [];
      const d = document.createElement('details'), head = document.createElement('summary'), grid = document.createElement('div');
      head.textContent = `${title} (${found.length})`; d.open = !!q;
      grid.append(...found.map(s => {
        const a = document.createElement('a'), small = document.createElement('small');
        a.href = urlOf(s.name); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = s.name; small.textContent = s.note; a.append(small);
        return a;
      }));
      d.append(head, grid);
      return [d];
    }));
    if (!box.children.length) box.textContent = 'Tidak ketemu.';
  };
  search.oninput = render;
  search.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  $('#sites-open').onclick = () => { search.value = ''; render(); dialog.showModal(); };
}
