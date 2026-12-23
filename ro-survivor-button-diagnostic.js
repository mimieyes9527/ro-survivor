// 按鈕診斷：各階段按鈕到底是什麼元素、點不點得動
// 用法：在遊戲頁面按 F12 開 Console，貼上整段按 Enter（先前已打過 allow pasting）。
// 只做三件事：(1) 讀畫面上按鈕的種類與可見狀態；(2) 對目前畫面的按鈕點一次；
// (3) 1.5 秒後回報畫面有沒有變。不讀帳密、不傳送任何資料。
// 判讀：
//   - 「button 元素」有找到 → 按鈕是真的 <button>，問題在點的事件；
//   - 只有 DIV/其他標籤 → 按鈕是 div 做的，腳本的 //button 選擇器永遠找不到，要改找法；
//   - 點完畫面變了 → 點按鈕有效，問題在腳本沒找到它；點完畫面沒變 → 連真人點擊序列都沒用，
//     可能是遊戲檢查 isTrusted，只能用真滑鼠點。
(() => {
  const stages = ['進入遊戲！', '開始遊戲', '離線玩', '和船長說話', '出發', '前往野外'];
  for (const t of stages) {
    const btns = [...document.querySelectorAll('button')].filter(b => (b.textContent || '').includes(t));
    const leaf = [...document.querySelectorAll('body *')]
      .filter(e => e.children.length === 0 && (e.textContent || '').trim().startsWith(t) && e.getBoundingClientRect().width > 0)
      .pop();
    console.log(`「${t}」：button 元素 ${btns.length} 個；可見的文字元素：`,
      leaf ? `${leaf.tagName}（role=${leaf.getAttribute('role') || '無'}）` : '無');
  }
  console.log('頁面 iframe 數量：', document.querySelectorAll('iframe').length, '｜網址：', location.href);
  // 對目前畫面找得到的第一個階段按鈕點一次，看畫面變不變
  const target = stages.find(t =>
    [...document.querySelectorAll('body *')].some(e =>
      e.children.length === 0 && (e.textContent || '').trim().startsWith(t) && e.getBoundingClientRect().width > 0));
  if (!target) { console.log('目前畫面沒有任何階段按鈕可點'); return; }
  const leaf = [...document.querySelectorAll('body *')]
    .filter(e => e.children.length === 0 && (e.textContent || '').trim().startsWith(target) && e.getBoundingClientRect().width > 0)
    .pop();
  console.log(`準備點「${target}」（${leaf.tagName}），1.5 秒後檢查畫面…`);
  const opts = { bubbles: true, cancelable: true, view: window };
  leaf.dispatchEvent(new PointerEvent('pointerdown', opts));
  leaf.dispatchEvent(new MouseEvent('mousedown', opts));
  leaf.dispatchEvent(new MouseEvent('mouseup', opts));
  leaf.dispatchEvent(new MouseEvent('click', opts));
  setTimeout(() => {
    const still = [...document.querySelectorAll('body *')].some(e =>
      e.children.length === 0 && (e.textContent || '').trim().startsWith(target) && e.getBoundingClientRect().width > 0);
    console.log(`1.5 秒後「${target}」還在嗎：`, still ? '還在 → 點按鈕沒用' : '不在了 → 點按鈕有效');
  }, 1500);
})();
