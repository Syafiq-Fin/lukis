import sys,time,math,base64,subprocess,tempfile,os,statistics,json
from pathlib import Path
here=Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(dir=here) as d:
 with subprocess.Popen([here/"lukis","mcp","--workspace",d],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as p:
  seq=0
  def send(method,params,ack=True):
   global seq
   seq+=1
   req=dict(jsonrpc='2.0',method=method,params=params)
   if ack:req['id']=seq
   t=time.perf_counter()
   p.stdin.write(json.dumps(req)+'\n')
   p.stdin.flush()
   if not ack:return
   r=json.loads(p.stdout.readline())
   dt=1000*(time.perf_counter()-t)
   assert r['id']==seq and 'result' in r and not r['result'].get('isError'),r.keys()
   return r['result'],dt
  send("initialize",{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"lukis-bench","version":"1"}})
  send("notifications/initialized",{},False)
  results={}
  for name in ('inspect','preview'):
   samples=[]
   for i in range(33):
    args={'design':'K17-ms-story'}
    if name=='preview':args['changes']={'price_myr':'10.90' if i%2 else '11.90','layer':'title','y':234}
    r,ms=send('tools/call',dict(name='lukis_'+name,arguments=args))
    if name=='inspect':assert r['structuredContent']['designs']==180
    else:assert base64.b64decode(r['content'][1]['data']).startswith(b'\x89PNG')
    if i>=3:samples.append(ms)
   results[name]=dict(n=len(samples),median_ms=round(statistics.median(samples),3),p95_ms=round(sorted(samples)[math.ceil(.95*len(samples))-1],3))
  p.stdin.close();p.wait(timeout=2)
print(results)
(here/('mcp-'+sys.argv[2]+'.json')).write_text(json.dumps(results,indent=2))
