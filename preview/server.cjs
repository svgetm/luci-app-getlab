const http=require('node:http'), fs=require('node:fs'),path=require('node:path');
const modules=path.join(__dirname,'..','modules');
const files={'/':path.join(__dirname,'index.html'),'/ru.po':path.join(modules,'luci-app-getlab/po/ru/getlab.po')};
function collect(dir,prefix){
 if(!fs.existsSync(dir)) return;
 for(const f of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,f.name),url=prefix+f.name;
  if(f.isDirectory()) collect(file,url+'/');
  else if(/\.(js|html|css)$/.test(f.name)) files[url]=file;
 }
}
collect(__dirname,'/');
for(const name of fs.readdirSync(modules))
 collect(path.join(modules,name,'htdocs/luci-static/resources/getlab'),'/');
for(const url of Object.keys(files)) if(url.startsWith('/common/')) files[url.slice(7)]=files[url];
files['/style.css']=files['/dashboard.css'];
const server=http.createServer((req,res)=>{
 const url=req.url.split('?')[0];
 if(!Object.hasOwn(files,url)){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',url.endsWith('.css')?'text/css':url.endsWith('.html')?'text/html':({'/icons.html':'text/html','/':'text/html','/style.css':'text/css','/ru.po':'text/plain'})[url]||'text/javascript' );
 res.setHeader('Cache-Control','no-store');
 res.end(fs.readFileSync(files[url]));
});
if(require.main===module) server.listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173/'));
module.exports=server;
