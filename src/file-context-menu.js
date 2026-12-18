
;/* agy-zh-file-context 0.2.8-beta */
(() => {
  if (process.platform !== 'darwin' || isRemoteWindow || window.top!==window) return;
  if (!['127.0.0.1','localhost','[::1]'].includes(location.hostname)) return;
  window.addEventListener('contextmenu', ev => {
    if(!ev.isTrusted || !(ev.target instanceof Element))return;
    const pill=ev.target.closest('.inline-pill[data-uri],[data-quotable-inline="true"][data-uri],a[href^="file:"]');
    if(!pill)return;
    const uri=pill.getAttribute('data-uri') || pill.getAttribute('href');
    if(!uri || uri.length>8192)return;
    try {const u=new URL(uri);if(u.protocol!=='file:'||(u.hostname&&u.hostname!=='localhost')||u.search)return;}catch{return;}
    ev.preventDefault();ev.stopImmediatePropagation();
    void electron_1.ipcRenderer.invoke('agy-zh:local-file-menu:020',uri).catch(e=>console.warn('[Antigravity-ZH] 文件菜单失败',e?.message));
  },true);
})();

