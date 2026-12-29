import {build} from 'esbuild';
import {rm,mkdir,cp,copyFile,readFile} from 'node:fs/promises';
const config=JSON.parse(await readFile('wrangler.jsonc','utf8'));
if(!/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(config.vars.GOOGLE_CLIENT_ID))
  throw Error('A Google Web client ID for https://tiedchain.com is required before deployment.');
if(config.vars.AUTH_METHOD!=='google'||!config.assets.run_worker_first||config.assets.directory!=='./dist')
  throw Error('Production requires the protected sign-in flow.');
await rm('dist',{recursive:true,force:true});
await mkdir('dist/assets',{recursive:true});
await mkdir('dist/pdfjs',{recursive:true});
await cp('public/sample','dist/sample',{recursive:true});
await cp('public/assets/tutorials','dist/assets/tutorials',{recursive:true});
await copyFile('public/privacy.html','dist/privacy.html');
await copyFile('public/terms.html','dist/terms.html');
await copyFile('app/index.html','dist/index.html');
await cp('public/marketing','dist/marketing',{recursive:true});
await copyFile('public/marketing.css','dist/marketing.css');
await copyFile('public/marketing-video.js','dist/marketing-video.js');
await copyFile('public/intro-player.css','dist/intro-player.css');
await copyFile('public/robots.txt','dist/robots.txt');
await copyFile('public/sitemap.xml','dist/sitemap.xml');
await copyFile('assets/xlsx.full.min.js','dist/assets/xlsx.full.min.js');
for(const f of ['file-tools.mjs','data.mjs','tiedchain-logo.jpg','passage.webp','distribution.webp','distribution-sm.webp','discover-tiedchain.mp4','discover-tiedchain.jpg','dm-sans-400Regular.woff','dm-sans-700Bold.woff','dm-sans-license.txt','icons.svg','mark.svg','sheetjs-license.txt','lucide-license.txt']){
  await copyFile('public/assets/'+f,'dist/assets/'+f);
}
const pdf='node_modules/pdfjs-dist/';
for(const f of ['pdf.min.mjs','pdf.worker.min.mjs'])await copyFile(pdf+'legacy/build/'+f,'dist/pdfjs/'+f);
await cp(pdf+'standard_fonts','dist/pdfjs/standard_fonts',{recursive:true});
await copyFile(pdf+'LICENSE','dist/pdfjs/LICENSE');
await build({
  entryPoints:['app/login.tsx','app/workspace.tsx','app/demo.mjs'],bundle:true,minify:true,format:'esm',target:'es2022',
  outdir:'dist',loader:{'.html':'text'},external:['/assets/*'],define:{'process.env.NODE_ENV':'"production"'},
  legalComments:'eof'
});
console.log('Built the sign-in page and protected workspace.');
