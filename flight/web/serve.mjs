import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const file=new URL('../dist/index.html',import.meta.url)
const port=Number(process.env.PORT||58106)
createServer(async(req,res)=>{
  if(req.url!=='/' && req.url!=='/index.html')return res.writeHead(404).end()
  if(req.method!=='GET' && req.method!=='HEAD')return res.writeHead(405).end()
  try{
    const body=await readFile(file)
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':body.length,'Cache-Control':'no-store'})
    res.end(req.method==='HEAD'?undefined:body)
  }catch{res.writeHead(503).end('Run flight/build.sh first.')}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'))
