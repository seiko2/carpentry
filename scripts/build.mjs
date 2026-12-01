import fs from 'node:fs/promises';
import path from 'node:path';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const files={};
async function collect(dir){
  for(const entry of await fs.readdir(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name);
    if(entry.isDirectory()){await collect(file);continue;}
    const url='/'+path.relative('public',file).split(path.sep).join('/');
    files[url]=[mime[path.extname(file)]||'application/octet-stream',(await fs.readFile(file)).toString('base64')];
  }
}
await collect('public');
const staticHandler=`const files=${JSON.stringify(files)};
function asset(path,method){
  const item=files[path]||files[path.replace(/\\/$/,'')+'/index.html'];
  if(!item)return new Response('Page not found',{status:404});
  const headers={'Content-Type':item[0],'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'};
  return new Response(method==='HEAD'?null:Uint8Array.from(atob(item[1]),c=>c.charCodeAt(0)),{headers});
}`;
const modules={};
for(const name of ['auth','customer','shop','admin','assets','worker']){
  const code=name==='assets'?staticHandler:await fs.readFile(name+'.js','utf8');
  const names=name==='assets'?['asset']:[...code.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)].map(m=>m[1]);
  const bundled=code.replace(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/(\w+)\.js['"];?/g,'const {$1}=mod_$2;').replace(/export (?=(?:async )?function)/g,'').replace('export default','return');
  modules[name]='const mod_'+name+'=(()=>{\n'+bundled+'\n'+(name==='worker'?'':'return {'+names.join(',')+'};')+'\n})();';
}
await fs.mkdir('dist/server',{recursive:true});
await fs.mkdir('dist/.openai',{recursive:true});
await fs.copyFile('.openai/hosting.json','dist/.openai/hosting.json');
await fs.writeFile('dist/server/index.js',Object.values(modules).join('\n')+'\nexport default mod_worker;\n');
