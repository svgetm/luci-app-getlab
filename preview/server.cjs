const http=require('node:http'), fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..','htdocs','luci-static','resources','getlab');
const files={'/':path.join(__dirname,'index.html'),'/preview.js':path.join(__dirname,'preview.js'),
 '/style.css':path.join(root,'dashboard.css'),'/ru.po':path.join(__dirname,'..','po','ru','getlab.po')};
for(const f of ['icons.html','icons.js']) files['/'+f]=path.join(__dirname,f);
for(const dir of ['','widgets/'])
 for(const f of fs.readdirSync(path.join(root,dir)))
  if(f.endsWith('.js')) files['/'+dir+f]=path.join(root,dir,f);
const server=http.createServer((req,res)=>{
 const url=req.url.split('?')[0];
 if(!Object.hasOwn(files,url)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',({'/icons.html':'text/html','/':'text/html','/style.css':'text/css','/ru.po':'text/plain'})[url]||'text/javascript' );
 res.setHeader('Cache-Control','no-store');
 res.end(fs.readFileSync(files[url]));
});
if(require.main===module) server.listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173/'));
module.exports=server;
