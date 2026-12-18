;/* agy-zh external locale 0.2.8-beta: read-only fixed path */
(() => {
  'use strict';
  const {ipcMain,app}=require('electron');
  const fs=require('node:fs'),path=require('node:path');
  const {isAuthorizedHubMainFrameEvent}=require('./wcvIpcHandlers');
  const LIMIT=4*1024*1024;
  const authorized=event=>{
    try{const u=new URL(event.senderFrame.url);return process.platform==='darwin'&&isAuthorizedHubMainFrameEvent(event)&&(u.protocol==='http:'||u.protocol==='https:')&&['127.0.0.1','localhost','[::1]'].includes(u.hostname);}
    catch{return false;}
  };
  ipcMain.handle('agy-zh:read-locale:024',async(event,...args)=>{
    if(args.length||!authorized(event))return {status:'denied'};
    let f;
    try{
      const dir=path.join(app.getPath('home'),'Library','Application Support','Antigravity-ZH','locales');
      const parent=path.dirname(dir);
      for(const p of [parent,dir]){const st=await fs.promises.lstat(p);if(!st.isDirectory()||st.isSymbolicLink())throw Error('Invalid locale directory');}
      f=await fs.promises.open(path.join(dir,'zh-CN.json'),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
      const st=await f.stat();if(!st.isFile()||st.size>LIMIT)throw Error('Invalid locale file');
      const buf=Buffer.alloc(LIMIT+1);let n=0;
      while(n<buf.length){const r=await f.read(buf,n,buf.length-n,n);if(!r.bytesRead)break;n+=r.bytesRead;}
      if(n>LIMIT)throw Error('Locale too large');
      const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,n)));
      if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid locale object');
      const entries=Object.entries(data);if(entries.length>10000)throw Error('Too many locale entries');
      for(const [k,v] of entries){if(!k.trim()||k.length>4096||['__proto__','constructor','prototype'].includes(k)||typeof v!=='string'||!v.trim()||v.length>8192||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(k+v))throw Error('Invalid locale entry');}
      if(!authorized(event))return {status:'denied'};
      return {status:'ok',entries:data};
    }catch(e){return {status:e?.code==='ENOENT'?'missing':'invalid'};}
    finally{if(f)await f.close().catch(()=>{});}
  });
})();
