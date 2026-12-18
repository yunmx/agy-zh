// ===== Antigravity-ZH 2.42.0 Codex 风格用户消息 =====
(() => {
  if(window.top!==window||!['127.0.0.1','localhost','[::1]'].includes(location.hostname))return;
  const STYLE_ID = 'agy-zh-codex-user-bubbles-v022';
  const css = `
    :root { --agy-zh-user-bubble-bg: #e7f2ff; --agy-zh-user-bubble-border: #cfe3fa; }
    html.dark, html[data-theme="dark"], body.dark, body.theme-dark, body[data-agy-theme].dark {
      --agy-zh-user-bubble-bg: #19364b; --agy-zh-user-bubble-border: #2a526f;
    }
    .agy-user-bubble-frame:has(> [data-testid="user-message-bubble"]) {
      background: transparent !important; padding: 0 !important; border-radius: 18px !important;
    }
    .agy-user-bubble::before, [data-testid="user-message-bubble"]::before {
      display: none !important; content: none !important;
    }
    [data-testid="user-message-bubble"] {
      background-color: var(--agy-zh-user-bubble-bg) !important;
      border: 1px solid var(--agy-zh-user-bubble-border) !important;
      border-radius: 18px !important; padding: 10px 14px !important;
      box-shadow: none !important;
    }
    [data-testid="user-message-content"] { overflow-wrap: anywhere; }
    @media (max-width: 640px) {
      [data-testid="user-message-bubble"] { padding: 8px 12px !important; }
    }
  `;
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const parent = document.head || document.documentElement;
    if (!parent) return;
    const el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = css;
    parent.appendChild(el);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installStyle, {once:true});
  } else {
    installStyle();
  }
})();
