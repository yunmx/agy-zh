
;/* agy-zh-local-file-actions 0.2.8-beta */
(() => {
  const {ipcMain, Menu, dialog, shell, clipboard, app} = require('electron');
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const {fileURLToPath}=require('node:url');
  const {execFile}=require('node:child_process');
  const {isAuthorizedHubMainFrameEvent}=require('./wcvIpcHandlers');
  const {resolveHubWindowFromWebContents}=require('./utils');
  const LIMIT=2*1024*1024;
  const editorNames=[['VS Code','Visual Studio Code.app'],['Cursor','Cursor.app'],['IntelliJ IDEA','IntelliJ IDEA.app'],['Sublime Text','Sublime Text.app'],['文本编辑','TextEdit.app']];
  function editors(){const roots=['/Applications',path.join(os.homedir(),'Applications'),'/System/Applications'];return editorNames.flatMap(([label,name])=>{const p=roots.map(r=>path.join(r,name)).find(p=>fs.existsSync(p));return p?[{label,p}]:[];});}
  function localOrigin(raw){try{const u=new URL(raw);return (u.protocol==='http:'||u.protocol==='https:')&&['127.0.0.1','localhost','[::1]'].includes(u.hostname);}catch{return false;}}
  ipcMain.handle('agy-zh:local-file-menu:020', async (event, uri)=>{
    if(process.platform!=='darwin'||!isAuthorizedHubMainFrameEvent(event)||!localOrigin(event.senderFrame.url)||typeof uri!=='string'||uri.length>8192)return false;
    const win=resolveHubWindowFromWebContents(event.sender);
    if(!win||win.isDestroyed())return false;
    let p;try{const u=new URL(uri);if(u.protocol!=='file:'||(u.hostname&&u.hostname!=='localhost')||u.search)return false;p=fileURLToPath(u);if(!path.isAbsolute(p)||p.includes('\0'))return false;}catch{return false;}
    let st;try{st=await fs.promises.stat(p);}catch{}
    const isFile=!!st?.isFile(), exists=!!(isFile||st?.isDirectory());
    if(win.isDestroyed()||!isAuthorizedHubMainFrameEvent(event)||!localOrigin(event.senderFrame.url))return false;
    const action=fn=>()=>{if(win.isDestroyed())return;Promise.resolve().then(fn).catch(e=>{if(!win.isDestroyed())void dialog.showMessageBox(win,{type:'warning',title:'文件操作',message:String(e?.message||e),buttons:['确定']});});};
    const open=async()=>{const err=await shell.openPath(p);if(err)throw Error(err);};
    const openWith=editor=>new Promise((res,rej)=>execFile('/usr/bin/open',['-a',editor,p],{timeout:10000},e=>e?rej(e):res()));
    const copyContent=async()=>{const f=await fs.promises.open(p,fs.constants.O_RDONLY|fs.constants.O_NONBLOCK);try{const stat=await f.stat();if(!stat.isFile()||stat.size>LIMIT)throw Error('只支持 2MB 以内的 UTF-8 文本');const b=Buffer.alloc(LIMIT+1);let n=0;while(n<b.length){const r=await f.read(b,n,b.length-n,n);if(!r.bytesRead)break;n+=r.bytesRead;}if(n>LIMIT)throw Error('文件超过 2MB');const text=new TextDecoder('utf-8',{fatal:true}).decode(b.subarray(0,n));if(text.includes('\0'))throw Error('不支持二进制文件');clipboard.writeText(text);}finally{await f.close();}};
    const items=[
      {label:path.basename(p)||p,enabled:false},
      {label:'打开文件',enabled:exists,click:action(open)},
      {label:'打开方式',enabled:exists,submenu:[{label:'系统默认应用',click:action(open)},...editors().map(e=>({label:e.label,click:action(()=>openWith(e.p))})),{label:'选择其他应用…',click:action(async()=>{const r=await dialog.showOpenDialog(win,{title:'选择应用',defaultPath:'/Applications',properties:['openFile'],filters:[{name:'macOS 应用',extensions:['app']}]});if(!r.canceled&&r.filePaths[0]?.endsWith('.app'))await openWith(r.filePaths[0]);})}]},
      {type:'separator'},
      {label:'另存为…',enabled:isFile,click:action(async()=>{const r=await dialog.showSaveDialog(win,{title:'另存为',defaultPath:path.join(app.getPath('downloads'),path.basename(p))});if(r.canceled||!r.filePath)return;if(path.resolve(r.filePath)===path.resolve(p))return;const stat=await fs.promises.stat(p);if(!stat.isFile())throw Error('源文件已变化');await fs.promises.copyFile(p,r.filePath);})},
      {label:'复制文件路径',click:action(()=>clipboard.writeText(p))},
      {label:'复制文件内容',enabled:isFile&&st.size<=LIMIT,click:action(copyContent)},
      {label:'在 Finder 中显示',enabled:exists,click:action(()=>shell.showItemInFolder(p))}
    ];
    Menu.buildFromTemplate(items).popup({window:win});return true;
  });
})();

