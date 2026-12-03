'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const mode = process.argv[2];
const input = process.argv[3];
const other = process.argv[4];
const output = process.argv[5];
const preloadPath = 'dist/preload.js';
const mainPath = 'dist/main.js';
const targets = [preloadPath, 'dist/ipcHandlers.js', mainPath];
const sha256 = x => crypto.createHash('sha256').update(x).digest('hex');
function parseAsar(p) {
  const bytes = fs.readFileSync(p);
  if (bytes.length < 16 || bytes.readUInt32LE(0) !== 4) throw Error('无法识别 ASAR 的 Pickle 头部');
  const headerPickleSize = bytes.readUInt32LE(4);
  const payloadLen = bytes.readUInt32LE(8);
  const jsonLen = bytes.readUInt32LE(12);
  const base = 8 + headerPickleSize;
  if (jsonLen < 2 || jsonLen > 30*1024*1024 || base > bytes.length ||
      headerPickleSize !== 8 + Math.ceil(jsonLen / 4) * 4 ||
      payloadLen !== headerPickleSize - 4 || 16+jsonLen > base) {
    throw Error('ASAR 头部长度校验失败，已停止');
  }
  const headerJson=bytes.subarray(16,16+jsonLen);
  const root=JSON.parse(headerJson.toString('utf8'));
  return {bytes,base,root,headerHash:sha256(headerJson)};
}
function getFile(root, filename) {
  let node=root;
  for (const part of filename.split('/')) {
    node=node?.files?.[part];
    if (!node) throw Error('ASAR 索引中不存在 '+filename);
  }
  return node;
}
function allFiles(root, prefix='') {
  const result=[];
  for (const [name, node] of Object.entries(root.files||{})) {
    const p=prefix ? prefix+'/'+name : name;
    if (node.files) result.push(...allFiles(node,p));
    else if (!node.link) result.push([p,node]);
  }
  return result;
}
function checkUnpacked(file, parsed) {
  const dir = file+'.unpacked';
  let count=0;
  for(const [name,node] of allFiles(parsed.root)) {
    if(!node.unpacked) continue;
    count++;
    const actual=path.join(dir,...name.split('/'));
    if(!fs.existsSync(actual)) throw Error('原版缺少未打包文件：'+actual);
    if(fs.statSync(actual).size!==node.size) throw Error('原版未打包文件大小不一致：'+actual);
  }
  console.log('保留未打包文件索引：'+count+' 个；原始旁路文件无需修改');
  return count;
}
function readPackedFile(parsed, name) {
  const entry = getFile(parsed.root,name);
  if(entry.unpacked || entry.link) throw Error(name+' 非常规内嵌文件，无法安全注入');
  if(!Number.isSafeInteger(entry.size) || entry.size < 1 || !/^\d+$/.test(String(entry.offset))) throw Error(name+' 元数据异常');
  const offset=BigInt(entry.offset);
  if(offset>BigInt(Number.MAX_SAFE_INTEGER)) throw Error(name+' 偏移过大');
  const begin=parsed.base+Number(offset);
  if(begin<parsed.base || begin+entry.size>parsed.bytes.length) throw Error(name+' 文件区域越界');
  return parsed.bytes.subarray(begin,begin+entry.size);
}
function updateIntegrity(entry, bytes) {
  if(!entry.integrity) return;
  if(entry.integrity.algorithm!=='SHA256') throw Error('未知文件完整性算法');
  const blockSize=entry.integrity.blockSize;
  if(!Number.isInteger(blockSize) || blockSize<256 || blockSize>100*1024*1024) throw Error('未知文件块大小');
  entry.integrity.hash=sha256(bytes);
  entry.integrity.blocks=[];
  for(let i=0;i<bytes.length;i+=blockSize) entry.integrity.blocks.push(sha256(bytes.subarray(i,i+blockSize)));
}
function packHeader(root){
  const json=Buffer.from(JSON.stringify(root),'utf8');
  const aligned=Math.ceil(json.length/4)*4;
  const hdr=Buffer.alloc(8+aligned);
  hdr.writeUInt32LE(4+aligned,0);
  hdr.writeUInt32LE(json.length,4);
  json.copy(hdr,8);
  const size=Buffer.alloc(8);
  size.writeUInt32LE(4,0);
  size.writeUInt32LE(hdr.length,4);
  return {size,hdr,hash:sha256(json)};
}
function expectedMain(original) {
  const text=original.toString('utf8');
  const before="        buttons: ['Cancel', 'Quit'],\n        defaultId: 1,\n        cancelId: 0,\n        title: 'Confirm Quit',\n        message: 'Are you sure you want to quit?',\n        detail: 'There may be agents or background tasks running.',";
  const after="        buttons: ['取消', '退出'],\n        defaultId: 1,\n        cancelId: 0,\n        title: '确认退出',\n        message: '确定要退出吗？',\n        detail: '可能仍有智能体或后台任务正在运行。',";
  const first=text.indexOf(before);
  if(first<0||text.indexOf(before,first+before.length)>=0)throw Error('退出确认框结构不符，停止安装');
  return Buffer.from(text.slice(0,first)+after+text.slice(first+before.length),'utf8');
}
function validateTarget(name,original,patched){
  if(name===mainPath){if(!patched.equals(expectedMain(original)))throw Error(name+' 退出框之外的内容发生变化');return;}
  if(patched.length<=original.length||!patched.subarray(0,original.length).equals(original))throw Error(name+' 不符合仅追加原则');
}
function main(){
  const src=parseAsar(input);
  checkUnpacked(input,src);
  const oldPreload=readPackedFile(src,preloadPath);
  const originals = new Map(targets.map(name=>[name,readPackedFile(src,name)]));
  if(mode==='extract'){
    const pkg=JSON.parse(readPackedFile(src,'package.json').toString('utf8'));
    if(pkg.name!=='antigravity'||pkg.version!==process.env.AG_EXPECTED_VERSION) throw Error('package.json 应用名称或版本不符');
    if(typeof pkg.main!=='string') throw Error('package.json 缺少主进程入口');
    readPackedFile(src,pkg.main.replace(/^\.\//,''));
    const preload=oldPreload.toString('utf8');
    if(!/contextBridge/.test(preload)||!/ipcRenderer/.test(preload)) throw Error('预加载接口结构发生变化，需要人工适配');
    if(preload.includes('Antigravity 中文')||preload.includes('AG_ZH')||preload.includes('agy-zh-localization')) throw Error('官方源文件疑似已有汉化补丁');
    const candidates=allFiles(src.root).filter(([name,entry])=>name.startsWith('dist/')&&name.endsWith('.js')&&name!==preloadPath&&!entry.unpacked);
    const host=candidates.find(([name])=>{const t=readPackedFile(src,name).toString('utf8');return /preload\s*:/.test(t)&&/preload\.js/.test(t)&&/contextIsolation\s*:\s*true/.test(t);});
    if(!host) throw Error('未找到启用 contextIsolation 的 preload.js 引用，需要人工适配');
    console.log('预加载入口引用：'+host[0]);
    const ipc=originals.get(targets[1]).toString('utf8');
    if(!ipc.includes('isAuthorizedHubMainFrameEvent') || !ipc.includes('resolveHubWindowFromWebContents') && !ipc.includes('require("./utils")')) throw Error('IPC 授权结构变化，停止');
    for(const [name,bytes] of originals){fs.writeFileSync(path.join(other,path.basename(name)),name===mainPath?expectedMain(bytes):bytes);console.log('提取 '+name+'：'+bytes.length+' 字节'+(name===mainPath?'（仅替换退出确认框文案）':''));}
    return;
  }
  if(mode!=='patch' && mode!=='verify') throw Error('未知模式：'+mode);
  if(mode==='patch'){
    const patches=[];
    let nextOffset=src.bytes.length-src.base;
    for(const [name,original] of originals){
      const patched=fs.readFileSync(path.join(other,path.basename(name)));
      validateTarget(name,original,patched);
      const entry=getFile(src.root,name);
      entry.offset=String(nextOffset); entry.size=patched.length; updateIntegrity(entry,patched);
      nextOffset+=patched.length; patches.push([name,patched]);
    }
    const header=packHeader(src.root);
    fs.writeFileSync(output,Buffer.concat([header.size,header.hdr,src.bytes.subarray(src.base),...patches.map(x=>x[1])]));
    const dest=parseAsar(output);
    if(dest.headerHash!==header.hash)throw Error('新头部哈希不一致');
    for(const [name,patched] of patches)if(!readPackedFile(dest,name).equals(patched))throw Error(name+' 校验失败');
    console.log('新头部 SHA256：'+header.hash);
    return;
  }
  const modified=parseAsar(other);
  const originalNames=allFiles(src.root).map(x=>x[0]).sort();
  const newNames=allFiles(modified.root).map(x=>x[0]).sort();
  assert.deepStrictEqual(newNames,originalNames,'新旧文件索引不一致');
  const origBody=src.bytes.subarray(src.base);
  const newBody=modified.bytes.subarray(modified.base,modified.base+origBody.length);
  if(!newBody.equals(origBody)) throw Error('原始 ASAR 主体被意外修改');
  for(const [name,oldEntry] of allFiles(src.root)) {
    if(targets.includes(name)) continue;
    assert.deepStrictEqual(getFile(modified.root,name),oldEntry,'非汉化文件元数据变化：'+name);
  }
  const normalized=JSON.parse(JSON.stringify(modified.root));
  for(const [name,original] of originals){
    const dstEntry=getFile(normalized,name);
    for(const key of Object.keys(dstEntry))delete dstEntry[key];
    Object.assign(dstEntry,getFile(src.root,name));
    const patched=readPackedFile(modified,name);
    validateTarget(name,original,patched);
    const entry=getFile(modified.root,name);
    const computed=JSON.parse(JSON.stringify(entry));updateIntegrity(computed,patched);
    assert.deepStrictEqual(entry.integrity,computed.integrity,name+' 文件与块哈希不一致');
  }
  assert.deepStrictEqual(normalized,src.root,'ASAR 完整索引存在非预期差异');
  console.log('ASAR 结构验证通过：仅变更 '+targets.join('、')+'，其他索引和原始主体完整保留');
}
try {main()} catch(e) {console.error('ASAR 检验失败：'+e.message);process.exit(1)}
