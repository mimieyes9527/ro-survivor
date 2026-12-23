// RO 倖存者 - 掛機練等自動化 v2.4（Chrome 擴充功能版 content.js）
// 由書籤版 v2.4 轉換：控制邏輯不變，差別只有：
//   (1) 面板不在遊戲畫面裡，改放在瀏覽器側邊欄（圖 2 的樣子：左邊遊戲、右邊面板）；
//   (2) 設定由側邊面板經 chrome.runtime 訊息傳進來；狀態與 log 回傳給面板顯示。
//   (3) 只在遊戲網域執行（manifest 限定 ro.hans-webgametw.com），不會在其他頁面亂跑。
// v2.3 重要更正：BUILD_CONFIG 是依照 3 轉的時候設計的，目前角色只有 1 轉，不應該套用該權重
//   （2026-12-19 使用者糾正）。因此 handleLevelUp 預設停用算分，改回舊規則
//   （稀有度高優先，範圍＞區域＞單體；施毒／毒彈可正常選，毒系黑名單停用）。
//   等角色真的到 3 轉，再把面板「選技階段」切到 post_3rd 才會啟用算分。
//   天賦樹規劃器不受影響（它本來就是按 job_tier 分池），一轉天賦方案照舊。
// v2.2 新增：天賦樹規劃器 TALENT_TREE_PLANNER（2026-12-19 使用者提供，Python 原稿翻譯為 JS，
//   另存 JSON 匯出檔 workspace/goals/ro-console/files/talent-tree-planner.json）。
//   拆成兩層：(1) 節點拓撲／前置條件（trees：branch、tier、max_lv、prereq、maps_to）；
//   (2) 流派權重＋解鎖順序（BUILD_CONFIG 權重 × branch_weights、must_unlock_order 硬保底）。
//   為什麼不能只寫一張權重表：前置與階層門檻（沒點滿上一排／前置，高分終極技根本不能點）、
//   轉職池隔離（1st 滿了才切 2nd、3rd，避免跨階算分誤判）、點數預算（分支點滿或互斥鎖死時
//   剩餘點數自動退回副線，例如 1 轉補二刀連擊或迴避）。
//   抓取限制（已驗證）：FanWiki 技能頁 https://hans-ro-fanwiki.github.io/?page=skills&sj=guillotine_cross&sr=1
//   是前端動態渲染 SPA，靜態抓回來的只有標題殼，沒有各轉職節點 ID、前置連線與最大點數明細。
//   因此下方 trees 是可替換的佔位骨架：等使用者從 FanWiki 貼出／匯入節點資料（id、branch、tier、
//   max_lv、prereq、maps_to），直接換掉 nodes 就能鎖死，planTalentUpgrades 邏輯不用改。
//   切換 job_tier 時同步覆蓋 phase，讓局內選技與局外天賦共用同一份 BUILD_CONFIG。
// v2.1 新增：選技算分 BUILD_CONFIG（2026-12-19 使用者提供，Python 字典原稿翻譯為 JS，
//   另存 JSON 匯出檔 workspace/goals/ro-console/files/build-config.json）。
//   階段權重切換：pre_3rd 三轉前刀扇過渡、post_3rd 三轉後雙技成型、boss_mode 打王微調（可疊加覆蓋）。
//   黑名單與條件：stealth 隱匿／偽裝互蓋、poison 毒系排除、weapon_lock 拳刃綁定技、stop_loss 刀扇止損。
//   選技時先用算分（黑名單、已持有上限、剩餘槽位）；三張卡都沒對上算分表時，才退回舊規則
//   （稀有度／範圍＞區域＞單體）。寶箱三選一不走算分，仍按稀有度選。
//   技能 ID 對齊：下方 id_aliases 是中文卡名 → 語意鍵名映射，施毒／毒彈對到毒系黑名單是依
//   使用者提供的 config 推定（施毒=毒刃 venom_knife、毒彈=毒雲 poison_cloud），若實測發現
//   中文名對錯，請改這張表就好，不用改算分邏輯。
// v2.0 新增：局外天賦樹升級順序，寫死為預設方案（2026-12-19 使用者提供，見下方 TALENT_PLAN）。
//   天賦樹 UI 的節點選擇器尚未實測驗證，腳本目前只把方案寫進設定與面板，不自動點天賦；
//   實際點天賦由瀏覽器照方案手動執行，待天賦頁 DOM 驗證後再寫自動點法。
// v1.7 改寫：移動掃蕩改成比較像人走路。v1.4/v1.5 的固定右→上→左→下輪替太像人機，
//   就算時間加了浮動，方向順序還是死的。現在改成：70% 繼續同一個方向（有慣性）、30% 換方向；
//   30% 的步伐直接跳過、站著打怪；偶爾多走或多停一下。注意：腳本看不到掉落物位置，
//   所以這只是「比較不規律的亂走」，真正像人的是瀏覽器用截圖看掉落物、往有東西的方向走。
// v1.5 新增：(1) 移動按鍵持續時間與延遲時間都可在面板調整（自行輸入，上下鍵以 50ms 為單位），
//   並且每次都加上隨機浮動，避免固定節奏被系統偵測出人機操作；
//   (2) Canvas 像素讀取測試按鈕：試著讀最大 Canvas 的像素，確認能不能偵測金幣／寶石位置。
//   更正：角色不會自動追怪，之前看起來會動是因為選到會瞬移到怪物旁邊攻擊的技能（2026-12-19 使用者糾正）。
// v1.4 新增：自動移動掃蕩撿拾。2026-12-19 瀏覽器實測確認三種移動都有效：
//   方向鍵單下約移動 2 座標單位（ArrowRight (200,200)→(202,200)、ArrowUp (202,200)→(202,202)）、
//   W 同樣有效、點空地會朝點擊方向走（(211,219)→(201,217)）且途中撿金幣 326z→384z；向上是 Y 增加。
//   之前「方向鍵無效」是誤判：彈窗開著時遊戲暫停、按鍵沒作用，加上單下移動量小看不出來。
//   注意：實測用的是瀏覽器真鍵盤事件；本腳本送的是合成鍵盤事件，尚未驗證遊戲是否接受，
//   第一次貼上請看小地圖座標有沒有變，沒變就代表合成事件被擋，需要改用其他方式。
// v1.3 新增：卡片三選一改用數字鍵 1／2／3 選擇（2026-12-19 10:15 使用者提醒，卡片左上角有標數字，瀏覽器實測有效）；
//   Console 送出的是合成鍵盤事件，尚未驗證遊戲是否接受，若彈窗沒關下一次會自動改回點擊。
// 2026-12-19 實測修正：方向鍵 / WASD / 點地面移動全部無效，角色只會自動走位追怪、原地撿拾。
// v1.0 新增：進副本後確認並開啟 2 倍速（遊戲速度按鈕，僅單人遠征可開 2x；按鈕 1x/2x 切換尚未實測驗證，見 ensureGameSpeed2x 註解）。
// v1.1 新增：回城後只有 Base Lv 升級才開狀態欄檢查 STR／加點，Base Lv 沒升級就跳過狀態欄。
// v1.2 新增：(1) 死亡結算自動點「回到角色」再開一局（結算面板文字「Base Lv N」可讀出升級與否）；
//   (2) 連線人數已滿只點「關閉」，絕不點「重新連線」；(3) 新版本提示只點「稍後」，絕不點「重新整理」；
//   (4) 回城 STR 自動加點（未驗證，見 allocateStrIfNeeded 註解：找不到 STR 列的 + 按鈕時會直接跳過、不亂點）。
// v0.9 拿掉方向鍵掃蕩，改成只負責：清升等彈窗、清寶箱彈窗、監控背包與停止時間。
// 金幣／經驗寶石為 Canvas 掉落，走過去即自動撿，不需按鍵、不需定位。
(() => {
  if (!location.hostname.endsWith('ro.hans-webgametw.com')) return;
  if (window.__roAuto) { console.log('RO 自動化已在執行中'); return; }
  window.__roAuto = true;
  const CONFIG = { characterName: '如果走路會痛痛怎麼辦', stopTime: '12:00', checkIntervalMs: 2000, strTarget: 150 }; // 2026-12-23 截圖確認：新帳號 dogjian0520 的盜賊，舊角小H半套哥的帳號已停權
  // 擴充功能版：設定由側邊面板傳進來，預設值與 v2.4 面板相同。
  // 面板顯示在瀏覽器側邊欄（圖 2 的樣子：左邊遊戲、右邊面板），控制邏輯全部在這裡執行。
  const settings = { stopTime: '12:00', stopBag: true, flipOff: true, moveSweep: true,
    hold: 600, delay: 800, jitter: 150, equipMode: 'gs', phase: 'job1', bossMode: false };
  let statusText = '未開始', bagText = '-';
  function postToPanel(msg) { try { chrome.runtime.sendMessage(msg); } catch (e) { /* 面板沒開時忽略 */ } }
  function postStatus() { postToPanel({ type: 'ro-status', status: statusText, stage, bag: bagText }); }
  // 選技算分 BUILD_CONFIG（使用者提供，v1.0.0，archetype: assassin_physical_burst，weapon: dual_dagger）
  const BUILD_CONFIG = {
    meta: { game: 'RO_Survivors', server: 'Hans_SoyMilk', archetype: 'assassin_physical_burst', weapon_type: 'dual_dagger', version: '1.0.0' },
    phases: {
      pre_3rd: {
        active_skills: { camouflage: 120, fan_of_knives: 110, shadow_step: 85, fan_basic_atk: 65, cross_ripper: 95, whirlwind: 95, stealth: 20, venom_knife: -999, poison_cloud: -999, sonic_blow: -999, phantom_fang: -999 },
        passives: { cdr_haste: 100, crit_rate: 88, crit_dmg: 84, atk_pct: 78, aoe_range: 74, move_speed: 62, lifesteal_hp: 58 },
      },
      post_3rd: {
        active_skills: { whirlwind: 130, camouflage: 120, cross_ripper: 118, shadow_step: 82, fan_of_knives: 15, fan_basic_atk: -50, stealth: -999, venom_knife: -999, poison_cloud: -999, sonic_blow: -999, phantom_fang: -999 },
        passives: { cdr_haste: 105, crit_dmg: 95, crit_rate: 90, atk_pct: 82, boss_dmg: 80, aoe_range: 72, lifesteal_hp: 60 },
      },
      boss_mode: {
        active_skills: { cross_ripper: 135, camouflage: 125, whirlwind: 95, shadow_step: 95 },
        passives: { boss_dmg: 105, crit_dmg: 100, cdr_haste: 98, aoe_range: 35 },
      },
    },
    rules: {
      max_active_slots: 6, max_skill_level: 5, ban_threshold: -500,
      mutually_exclusive: [{ group: 'stealth_override', winner: 'camouflage', blocked: ['stealth'] }],
      weapon_restrictions: { dual_dagger: ['sonic_blow', 'phantom_fang'], katar: [] },
      stop_loss: [{ phase: 'post_3rd', skill_id: 'fan_of_knives', min_owned_level: 1, override_score: -999 }],
    },
  };
  // 中文卡名 → 語意鍵名。施毒／毒彈對到毒系黑名單為依 config 的推定映射，實測有誤請改這張表。
  const ID_ALIASES = {
    '偽裝': 'camouflage', '刀扇': 'fan_of_knives', '影步': 'shadow_step',
    '十字撕裂斬': 'cross_ripper', '迴旋斬': 'whirlwind', '隱匿': 'stealth',
    '施毒': 'venom_knife', '毒彈': 'poison_cloud', '音速投擲': 'sonic_blow', '幻影牙': 'phantom_fang',
    '攻擊：大駒短劍': 'fan_basic_atk',
    '冷卻縮減': 'cdr_haste', '急速': 'cdr_haste', '暴擊率': 'crit_rate', '暴擊傷害': 'crit_dmg',
    '物理攻擊': 'atk_pct', '範圍擴大': 'aoe_range', '移速': 'move_speed', '吸血': 'lifesteal_hp',
    '對首領增傷': 'boss_dmg', '對精英增傷': 'boss_dmg',
  };
  // 天賦樹規劃器：節點拓撲／前置條件 與 流派權重＋解鎖順序 分開。
  // 佔位骨架，等 FanWiki 真實節點資料（id、branch、tier、max_lv、prereq、maps_to）灌進來再換 nodes。
  const TALENT_TREE_PLANNER = {
    job_tier_to_phase: { '1st': 'pre_3rd', '2nd': 'pre_3rd', '3rd': 'post_3rd' },
    trees: {
      '1st': {
        point_budget: 50,
        branch_weights: { left: 0.4, center: 0.7, right: 1.3 },
        nodes: {
          t1_right_tier1: { branch: 'right', tier: 1, max_lv: 5, prereq: [], maps_to: 'crit_rate' },
          t1_right_tier2: { branch: 'right', tier: 2, max_lv: 5, prereq: ['t1_right_tier1'], maps_to: 'atk_pct' },
          t1_ambush: { branch: 'right', tier: 7, max_lv: 1, prereq: ['t1_right_tier2'], maps_to: 'camouflage' },
          t1_double_atk: { branch: 'center', tier: 1, max_lv: 5, prereq: [], maps_to: 'cdr_haste' },
        },
        must_unlock_order: ['t1_right_tier1', 't1_right_tier2', 't1_ambush'],
      },
      '2nd': {
        point_budget: 50,
        branch_weights: { left: 0.8, center: 1.0, right: 1.0 },
        nodes: {
          t2_cloak_core: { branch: 'center', tier: 1, max_lv: 5, prereq: [], maps_to: 'camouflage' },
          t2_cloak_cdr: { branch: 'center', tier: 2, max_lv: 5, prereq: ['t2_cloak_core'], maps_to: 'cdr_haste' },
        },
        must_unlock_order: ['t2_cloak_core', 't2_cloak_cdr'],
      },
      '3rd': {
        point_budget: 50,
        branch_weights: { left: 1.35, center: 0.7, right: 0.5 },
        nodes: {
          t3_left_whirl: { branch: 'left', tier: 1, max_lv: 5, prereq: [], maps_to: 'whirlwind' },
          t3_left_ripper: { branch: 'left', tier: 2, max_lv: 5, prereq: ['t3_left_whirl'], maps_to: 'cross_ripper' },
        },
        must_unlock_order: ['t3_left_whirl', 't3_left_ripper'],
      },
    },
  };
  // 依目前轉職階級與既有技能權重，產出剩餘點數的建議升級序列。
  // 1) 先走強制解鎖路徑（1 轉伏擊、2 轉偽裝、3 轉左邊雙技），避免純權重算分把核心技延後；
  // 2) 其餘點數用「技能權重 × 分支權重 − 已投點數 × 5」打分，點滿或互斥鎖死時自動退回副線。
  function planTalentUpgrades(jobTier, allocated, buildConfig = BUILD_CONFIG, planner = TALENT_TREE_PLANNER, isBoss = false) {
    const tree = planner.trees[jobTier];
    const phase = planner.job_tier_to_phase[jobTier];
    const phaseCfg = buildConfig.phases[phase];
    const weights = { ...phaseCfg.active_skills, ...phaseCfg.passives };
    if (isBoss && buildConfig.phases.boss_mode) {
      Object.assign(weights, buildConfig.phases.boss_mode.active_skills || {}, buildConfig.phases.boss_mode.passives || {});
    }
    const state = { ...allocated };
    let spent = Object.values(state).reduce((a, b) => a + b, 0);
    const budget = tree.point_budget;
    const plan = [];
    const canTake = (nid, node) => {
      if ((state[nid] || 0) >= node.max_lv) return false;
      return node.prereq.every(pr => (state[pr] || 0) >= tree.nodes[pr].max_lv);
    };
    while (spent < budget) {
      const forced = tree.must_unlock_order.find(nid => canTake(nid, tree.nodes[nid]));
      if (forced) { state[forced] = (state[forced] || 0) + 1; spent++; plan.push(forced); continue; }
      const candidates = [];
      for (const [nid, node] of Object.entries(tree.nodes)) {
        if (!canTake(nid, node)) continue;
        const skillW = Math.max(weights[node.maps_to] || 0, 0);
        const branchW = tree.branch_weights[node.branch] || 1.0;
        candidates.push([skillW * branchW - (state[nid] || 0) * 5, nid]);
      }
      if (!candidates.length) break;
      candidates.sort((a, b) => b[0] - a[0]);
      const best = candidates[0][1];
      state[best] = (state[best] || 0) + 1; spent++; plan.push(best);
    }
    return plan;
  }
  // 本局已持有主動技能 {語意id: 等級}，選到卡時更新；回城新一局開始時清空。
  const ownedActives = {};
  function pickBestOption(options, state, config = BUILD_CONFIG) {
    const phase = state.phase, weapon = config.meta.weapon_type;
    const owned = state.owned_actives || {}, slotsUsed = state.active_slots_used || 0;
    const maxSlots = config.rules.max_active_slots, maxLv = config.rules.max_skill_level;
    const base = config.phases[phase];
    const activeW = { ...base.active_skills }, passiveW = { ...base.passives };
    if (state.is_boss && config.phases.boss_mode) {
      Object.assign(activeW, config.phases.boss_mode.active_skills || {});
      Object.assign(passiveW, config.phases.boss_mode.passives || {});
    }
    const banned = new Set(config.rules.weapon_restrictions[weapon] || []);
    for (const r of config.rules.mutually_exclusive) if (owned[r.winner] > 0) r.blocked.forEach(b => banned.add(b));
    const stopLoss = {};
    for (const sl of config.rules.stop_loss) if (sl.phase === phase && (owned[sl.skill_id] || 0) >= sl.min_owned_level) stopLoss[sl.skill_id] = sl.override_score;
    const scored = [];
    for (const opt of options) {
      const oid = opt.id, kind = opt.kind;
      if (banned.has(oid)) continue;
      let score;
      if (kind === 'active') {
        const curLv = owned[oid] || 0;
        if (curLv >= maxLv) continue;
        if (curLv === 0 && slotsUsed >= maxSlots) continue;
        score = stopLoss[oid] !== undefined ? stopLoss[oid] : (activeW[oid] ?? 0);
        if (oid === 'camouflage' && curLv === 0 && slotsUsed <= 2) score += 25;
      } else {
        score = passiveW[oid] ?? 0;
      }
      if (score <= config.rules.ban_threshold) continue;
      scored.push([score, opt]);
    }
    if (!scored.length) return null;
    scored.sort((a, b) => b[0] - a[0]);
    return scored[0][1];
  }
  // 局外天賦樹升級順序（預設方案，使用者 2026-12-19 定下）：
  // 一轉每累計投入 5 點解鎖下一排，累計 30 點解鎖第 7 排最終天賦。
  const TALENT_PLAN = {
    job1_盜賊_共50點_右側暗影刺殺線: [
      '第 1～30 點：全部投右側分支，優先迴避、移速、暴擊率、潛行／背刺增傷節點；湊滿 30 點後第一時間點第 7 排最終天賦「伏擊」（潛行攻擊觸發高額破甲與暴擊爆發，三轉十字撕裂斬的核心乘區）',
      '第 31～40 點：回頭補滿右側分支中物理攻擊、暴擊傷害、潛行冷卻／持續時間相關的剩餘節點',
      '第 41～50 點：轉往戰鬥分支（中／左排）第一排點滿「二刀連擊」（雙重觸發機率，放大普攻與部分技能頻率），剩餘點數補基礎物理攻擊或迴避',
    ],
    job2_刺客_共50點_過渡與功能解鎖: [
      '前 15～20 點：選包含「偽裝」的專精分支，優先解鎖「偽裝」本體，並點滿冷卻縮減、持續時間延長、潛行移速加成（確保頻繁進潛行觸發「伏擊」）',
      '第 21～50 點：補滿該分支內的基礎物理攻擊、暴擊率、暴擊傷害或生存節點即可',
    ],
    job3_十字刺客_共50點_左側物理直傷線: [
      '第 1～30 點：全部投左側分支，優先解鎖並強化「迴旋斬」（範圍擴大、傷害提升）與「十字撕裂斬」（單體破防、吃偽裝連攜倍率）',
      '第 31～50 點：補滿左側分支的冷卻縮減（CDR）、暴擊傷害、對首領／精英增傷節點',
    ],
  };
  const RARITY = ['傳說', '史詩', '稀有', '優良', '普通'];
  let running = false, timer = null, stage = '等待開始';
  let lastBaseLv = 1; // 2026-12-23 截圖確認：新角色 Base Lv 1（舊角基準 Lv 8 已不適用）
  let pendingStrCheck = false;
  const $x = xp => document.evaluate(xp, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
  const $xa = xp => { const r = document.evaluate(xp, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null); const a = []; for (let i = 0; i < r.snapshotLength; i++) a.push(r.snapshotItem(i)); return a; };
  // 2026-12-23 修正：遊戲是 SPA，升等／寶箱／結算等彈窗的按鈕可能一直掛在 DOM 裡、
  // 只是用 CSS 藏起來。舊寫法只比文字，藏起來的按鈕也會被找到、點下去（實測：
  // 登入畫面按開始後立刻印「寶箱已選：傳說：已點擊第 5 張」，但畫面上根本沒有寶箱）。
  // 現在所有找按鈕的入口都只認「看得見、沒 disabled」的按鈕。
  function isVisible(el) {
    if (!el || el.disabled) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    return true;
  }
  const btn = t => $xa(`//button[normalize-space()='${t}']`).find(isVisible) || null;
  // 2026-12-23 修正：原本的 click() 只送一個 click 事件，若遊戲的按鈕是吃 pointerdown/mousedown
  // 或藏起來的按鈕，點了等於沒點（實測：回到角色每 2 秒重複印一次、結算畫面關不掉）。
  // 改成照真人點擊的完整事件序列 pointerdown→mousedown→mouseup→click，
  // 且只點「看得見、沒 disabled」的按鈕。
  function clickReal(el) {
    if (!el || el.disabled) return false;
    const opts = { bubbles: true, cancelable: true, view: window };
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.dispatchEvent(new MouseEvent('click', opts));
    return true;
  }
  function visibleButtons(t) {
    return $xa(`//button[normalize-space()='${t}']`).filter(isVisible);
  }
  const btnContains = t => $xa(`//button[contains(.,'${t}')]`).find(isVisible) || null;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function log(m) { const t = new Date().toLocaleTimeString('zh-TW'); console.log('[RO-AUTO]', m); postToPanel({ type: 'ro-log', time: t, msg: m }); }
  function setStatus(s, st) { statusText = s; if (st) { stage = st; } postStatus(); }
  function getBag() {
    const t = document.body.innerText || '';
    const m1 = t.match(/背包\D*(\d+)\s*[／\/]\s*250/);
    const m2 = t.match(/裝備\D*(\d+)\s*[／\/]\s*150/);
    const s = [m1 ? `背包 ${m1[1]}/250` : '', m2 ? `場內 ${m2[1]}/150` : ''].filter(Boolean).join(' ');
    if (s) { bagText = s; postStatus(); }
    return { lobby: m1 ? +m1[1] : null, field: m2 ? +m2[1] : null };
  }
  function isBackpackFull() {
    if (!settings.stopBag) return false;
    const b = getBag();
    if ((b.lobby !== null && b.lobby >= 250) || (b.field !== null && b.field >= 150)) return true;
    return (document.body.innerText || '').includes('背包已滿');
  }
  function isStopTimeReached() {
    const v = settings.stopTime; if (!v) return false;
    const [h, m] = v.split(':').map(Number);
    const now = new Date(), stop = new Date(now); stop.setHours(h, m, 0, 0);
    if (stop <= now) stop.setDate(stop.getDate() + 1);
    return now >= stop;
  }
  // v1.3：卡片三選一優先用數字鍵 1／2／3 選擇（卡片順序即 DOM 順序，左上角標 1-3）。
  // Console 送的是合成事件，未驗證；若按完彈窗還在，下一次（3 秒內）自動改回點擊。
  let lastCardKeyAttempt = 0;
  function pickCard(cards, chosen, label) {
    const idx = cards.indexOf(chosen);
    const now = Date.now();
    if (idx >= 0 && idx < 3 && now - lastCardKeyAttempt > 3000) {
      lastCardKeyAttempt = now;
      const key = String(idx + 1);
      document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      document.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
      log(`${label}：已按數字鍵 ${key} 選第 ${idx + 1} 張`);
    } else {
      clickReal(chosen);
      log(`${label}：已點擊第 ${idx + 1} 張`);
    }
  }
  function handleChest() {
    const cards = $xa(`//button[contains(.,'普通') or contains(.,'優良') or contains(.,'稀有') or contains(.,'史詩') or contains(.,'傳說')]`).filter(isVisible);
    if (!cards.length) return false;
    for (const r of RARITY) {
      const c = cards.find(b => (b.textContent || '').includes(r));
      if (c) { pickCard(cards, c, '寶箱已選：' + r); return true; }
    }
    // 同稀有度時以生存優先（例如生機之神回血）
    const hp = cards.find(b => (b.textContent || '').includes('HP') || (b.textContent || '').includes('生機'));
    if (hp) { pickCard(cards, hp, '寶箱同稀有度，選生存向'); return true; }
    pickCard(cards, cards[0], '寶箱已選第 1 個'); return true;
  }
  // 進副本後確認 2 倍速：按鈕文字含「遊戲速度」，預期 1x→點一次→2x。
  // 注意：1x/2x 切換尚未實測驗證，本函數只是假設點一次可切換；實測時須先讀按鈕文字、點完再讀一次確認。
  // v1.8：2 倍速改用快捷鍵 V 切換（2026-12-19 使用者提醒，遊戲速度按鈕上本來就寫著 V）。
  // 先關提示再按 V；按完下一次檢查時會再讀按鈕文字，若還是 1x 就改回點擊按鈕。
  // 合成鍵盤事件已確認接受（2026-12-19 使用者親自確認：角色移動都可以用合成鍵盤事件）。
  let speedKeyTried = false;
  function ensureGameSpeed2x() {
    const pageText = document.body.innerText || '';
    if (pageText.includes('連線人數已滿') || pageText.includes('新版本')) return false;
    const speedBtn = btnContains('遊戲速度');
    if (!speedBtn) return false;
    const txt = speedBtn.textContent || '';
    if (txt.includes('2x')) { speedKeyTried = false; return true; }
    if (txt.includes('1x')) {
      if (!speedKeyTried) {
        speedKeyTried = true;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keyup', { key: 'v', bubbles: true }));
        log('遊戲速度已按 V 鍵，待確認是否變成 2x（未驗證）');
      } else {
        clickReal(speedBtn);
        log('V 鍵沒切過去，改點遊戲速度按鈕');
      }
      return true;
    }
    return false;
  }
  // v1.2：提示彈窗優先處理（每一步最先跑，彈窗會蓋住升等／寶箱畫面）
  function handlePrompts() {
    const text = document.body.innerText || '';
    if (text.includes('連線人數已滿')) {
      const closeBtn = btn('關閉');
      if (closeBtn) { clickReal(closeBtn); log('連線人數已滿：已點關閉（不點重新連線）'); return true; }
    }
    if (text.includes('新版本')) {
      const later = btn('稍後');
      if (later) { clickReal(later); log('新版本提示：已點稍後（不重新整理、不重新登入）'); return true; }
    }
    return false;
  }
  // v1.2：死亡結算 → 點「回到角色」再開一局。結算面板會寫「Base Lv N」，先讀出升級與否再點。
  // 2026-12-23 修正：找不到按鈕時 handleDeath 本來就回傳 false、什麼都不印，
  // 所以 log 一直印代表按鈕「有找到」、DOM 抓到了，問題是點了沒反應。
  // 現在只點看得見的按鈕，找不到看得見的就直接明說（數量、是否 disabled 都印出來），
  // 點完由 step() 驗證結算畫面是否關掉，連續 3 次點不掉就停手、改等手動點。
  let deathStuck = false, deathFailCount = 0, deathHiddenLogged = false;
  function handleDeath() {
    if (deathStuck) return false;
    const all = $xa(`//button[normalize-space()='回到角色']`);
    if (!all.length) { deathFailCount = 0; deathHiddenLogged = false; return false; }
    const visible = visibleButtons('回到角色');
    if (!visible.length) {
      // 2026-12-23 修正：登入畫面也有 1 個藏起來的回到角色按鈕，這裡不能鎖死 deathStuck，
      // 否則之後真的陣亡時也不會再點。只印一次就好，下次按鈕消失再出現時才重印。
      if (!deathHiddenLogged) {
        log(`陣亡結算：找到回到角色按鈕 ${all.length} 個，但全部看不見或 disabled（結算畫面沒真的開著），先跳過`);
        deathHiddenLogged = true;
      }
      return false;
    }
    deathHiddenLogged = false;
    const text = document.body.innerText || '';
    const m = text.match(/Base Lv\s*(\d+)/);
    if (m) {
      const lv = +m[1];
      if (lv > lastBaseLv) { pendingStrCheck = true; log(`結算 Base Lv ${lastBaseLv}→${lv}，回城後檢查 STR`); }
      else { log(`結算 Base Lv 仍為 ${lv}，回城不開狀態欄`); }
      lastBaseLv = lv;
    }
    log('陣亡結算：點回到角色，準備再開一局');
    clickReal(visible[0]);
    return true;
  }
  // v1.2：回城 STR 自動加點（未驗證，第一次實測請盯著看）。
  // 為什麼之前沒寫：狀態欄的 STR 列／+ 按鈕沒有實測過的選擇器，而且 + 只是裸文字「+」，
  // 畫面上有很多個（技能欄也有），點錯會加到別的屬性；每點花費還會變（STR 20 時 3 點、21 時 4 點），
  // 不能直接連點 N 下，必須每點一次就重讀 STR 與剩餘點數、確認真的 +1 才繼續。
  // 所以這裡用嚴格防呆：只在大廳（出現「離線玩」）且結算 Base Lv 真的有升級時才做；
  // 只認「往上 4 層內文字含 STR 的那個 + 按鈕」，找不到就直接跳過、不亂點；
  // 每點一次驗證 STR 真的 +1，沒變就停手；STR 到 150 或 + 按鈕 disabled 就停。
  function readStr() {
    const text = document.body.innerText || '';
    const m = text.match(/STR[^0-9]{0,12}(\d+)/);
    return m ? +m[1] : null;
  }
  function findStrPlusBtn() {
    const plusBtns = $xa(`//button[normalize-space()='+']`).filter(isVisible);
    for (const b of plusBtns) {
      let el = b;
      for (let i = 0; i < 4 && el; i++) {
        el = el.parentElement;
        if (el && (el.textContent || '').includes('STR')) return b;
      }
    }
    return null;
  }
  async function allocateStrIfNeeded() {
    if (!pendingStrCheck) return false;
    pendingStrCheck = false;
    if (!btn('離線玩')) { log('STR 檢查：不在大廳，跳過'); return false; }
    const charBtn = btnContains('角色');
    if (!charBtn) { log('STR 檢查：找不到角色按鈕，未執行加點'); return false; }
    clickReal(charBtn); await sleep(1200);
    let str = readStr();
    if (str === null) { log('STR 檢查：角色面板沒讀到 STR，未執行加點'); return false; }
    log(`STR 檢查：目前 STR ${str}，目標 ${CONFIG.strTarget}`);
    for (let i = 0; i < 10 && str < CONFIG.strTarget; i++) {
      const plus = findStrPlusBtn();
      if (!plus || plus.disabled) { log('STR 加點：找不到 STR 的 + 按鈕或已 disabled，停手'); break; }
      clickReal(plus); await sleep(700);
      const after = readStr();
      if (after === null || after !== str + 1) { log(`STR 加點：點完 STR 沒變（${str}→${after}），停手`); break; }
      str = after; log(`STR 已加到 ${str}`);
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(500);
    log(`STR 檢查完成：STR ${str}`);
    return true;
  }
  // v1.7：自動移動掃蕩（比較像人走路的版本）。戰鬥中按住方向鍵走一段，
  // 讓角色走動撿地上的金幣／寶石／裝備（角色不會自動追怪，會瞬移是技能效果）。
  // 按鍵持續時間與延遲時間都可在面板調整（自行輸入，上下鍵以 50ms 為單位），
  // 每次實際時間 = 設定值 ± 隨機浮動，避免固定節奏被系統偵測出人機操作。
  // 方向不再固定輪替：70% 繼續同方向、30% 換方向；約 30% 的步伐跳過不走、站著打怪；
  // 偶爾（15%）多走一段或多停一下。人走路不會每次都走同樣的方形路線。
  // 合成鍵盤事件已確認接受（2026-12-19 使用者確認）。
  const MOVE_DIRS = ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'];
  let moveDir = 'ArrowRight', moving = false, lastMoveEnd = 0;
  const jittered = (base, jitter) => Math.max(50, Math.round(base + (Math.random() * 2 - 1) * jitter));
  async function moveSweep() {
    if (moving) return;
    if (!settings.moveSweep) return;
    const holdBase = +(settings.hold || 600);
    const delayBase = +(settings.delay || 800);
    const jitter = +(settings.jitter || 150);
    if (Date.now() - lastMoveEnd < jittered(delayBase, jitter)) return;
    // 約 30% 跳過這次移動，站著打怪
    if (Math.random() < 0.3) { lastMoveEnd = Date.now(); return; }
    // 70% 繼續同方向，30% 隨機換方向
    if (Math.random() < 0.3) moveDir = MOVE_DIRS[Math.floor(Math.random() * MOVE_DIRS.length)];
    moving = true;
    let hold = jittered(holdBase, jitter);
    if (Math.random() < 0.15) hold = Math.round(hold * 1.8); // 偶爾多走一段
    document.dispatchEvent(new KeyboardEvent('keydown', { key: moveDir, bubbles: true }));
    await sleep(hold);
    document.dispatchEvent(new KeyboardEvent('keyup', { key: moveDir, bubbles: true }));
    lastMoveEnd = Date.now();
    moving = false;
  }
  // v1.5：Canvas 像素讀取測試。找最大的 Canvas，試著用 2D context 讀像素；
  // 若是 WebGL 或有跨來源限制會讀不到，會在 log 明說。讀得到的話，粗算金黃色／粉紅色像素數，
  // 當作金幣／寶石偵測的第一步驗證（還不是正式偵測，顏色門檻需要再校準）。
  function testCanvasPixels() {
    const canvases = [...document.querySelectorAll('canvas')];
    if (!canvases.length) { log('Canvas 測試：頁面上沒有 canvas'); return; }
    const c = canvases.sort((a, b) => b.width * b.height - a.width * a.height)[0];
    log(`Canvas 測試：共 ${canvases.length} 個，最大 ${c.width}x${c.height}`);
    try {
      const ctx = c.getContext('2d');
      if (!ctx) { log('Canvas 測試：拿不到 2D context，可能是 WebGL，像素讀取需要另一種方式'); return; }
      const w = Math.min(c.width, 400), h = Math.min(c.height, 300);
      const data = ctx.getImageData(Math.max(0, (c.width - w) / 2), Math.max(0, (c.height - h) / 2), w, h).data;
      let gold = 0, pink = 0, total = 0;
      for (let i = 0; i < data.length; i += 16) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        total++;
        if (r > 180 && g > 130 && g < 210 && b < 90) gold++;
        if (r > 180 && g < 150 && b > 120) pink++;
      }
      log(`Canvas 測試：像素可讀，中央取樣 ${total} 點，金黃色 ${gold} 點、粉紅色 ${pink} 點（顏色門檻未校準，僅供參考）`);
    } catch (e) {
      log('Canvas 測試：讀像素失敗（' + e.message + '），可能有跨來源限制');
    }
  }
  function handleLevelUp() {
    if (!document.body.innerText.includes('Level Up')) return false;
    setStatus('執行中', '選技能');
    const flip = $x(`//*[normalize-space()='翻牌特效關閉']`);
    if (flip && flip.tagName === 'INPUT' && !flip.checked) clickReal(flip);
    const popupBtns = $xa(`//button[contains(.,'範圍') or contains(.,'區域') or contains(.,'單體')]`).filter(isVisible);
    // v2.3：BUILD_CONFIG 是 3 轉設計，1 轉不套用。只有面板選 post_3rd（真的到 3 轉）才算分，
    // 其餘階段直接跳過算分、走舊規則（稀有度、範圍＞區域＞單體）。
    const phaseVal = settings.phase || 'job1';
    if (phaseVal === 'post_3rd') {
      const state = {
        phase: 'post_3rd',
        is_boss: !!settings.bossMode,
        owned_actives: ownedActives,
        active_slots_used: Object.keys(ownedActives).length,
      };
    const options = popupBtns.map(b => {
      const txt = b.textContent || '';
      let id = null, kind = 'active';
      for (const [name, sid] of Object.entries(ID_ALIASES)) {
        if (txt.includes(name)) {
          id = sid;
          if (['cdr_haste', 'crit_rate', 'crit_dmg', 'atk_pct', 'aoe_range', 'move_speed', 'lifesteal_hp', 'boss_dmg'].includes(sid)) kind = 'passive';
          break;
        }
      }
      return { id: id || txt.trim().slice(0, 20), kind, el: b };
    });
    const best = pickBestOption(options.filter(o => ID_ALIASES && Object.values(ID_ALIASES).includes(o.id)), state);
    if (best) {
      const cur = ownedActives[best.id] || 0;
      ownedActives[best.id] = cur + 1;
      pickCard(popupBtns, best.el, 'Level Up 算分已選：' + best.id + '（階段 ' + state.phase + (state.is_boss ? '＋打王' : '') + '）');
      return true;
    }
    } // 非 post_3rd 時跳過算分，走下方舊規則
    for (const r of RARITY) {
      const c = popupBtns.find(b => (b.textContent || '').includes(r));
      if (c) { pickCard(popupBtns, c, 'Level Up 已選稀有度：' + r); return true; }
    }
    const by = kw => popupBtns.find(b => (b.textContent || '').includes(kw));
    const chosen = by('範圍') || by('區域') || by('單體');
    if (chosen) { pickCard(popupBtns, chosen, 'Level Up 已選：' + chosen.textContent.trim().slice(0, 30)); return true; }
    return false;
  }
  async function step() {
    if (!running) return;
    if (isStopTimeReached()) return stopAuto('到達停止時間');
    if (isBackpackFull()) return stopAuto('背包滿了');
    getBag();
    if (handlePrompts()) { await sleep(1000); return; }
    if (handleDeath()) {
      deathFailCount++;
      if (deathFailCount >= 3) {
        deathStuck = true;
        log('回到角色連點 3 次結算畫面還在，停止自動點，改等你手動點回到角色再按開始');
        return stopAuto('回到角色點不掉，等手動處理');
      }
      await sleep(1500); return;
    }
    deathFailCount = 0;
    if (pendingStrCheck && btn('離線玩')) { await allocateStrIfNeeded(); await sleep(800); return; }
    if (handleChest()) { await sleep(1000); return; }
    if (handleLevelUp()) { await sleep(1000); return; }
    const text = document.body.innerText || '';
    if (document.querySelector('input[type="password"]')) { setStatus('等待登入', '登入畫面'); return; }
    if (btn('進入遊戲！')) { clickReal(btn('進入遊戲！')); await sleep(1200); return; }
    if (text.includes(CONFIG.characterName) && btn('開始遊戲')) {
      const c = btnContains(CONFIG.characterName); if (c) clickReal(c);
      await sleep(600); clickReal(btn('開始遊戲')); await sleep(1500); return;
    }
    if (btn('離線玩')) { clickReal(btn('離線玩')); await sleep(1200); return; }
    const captain = btnContains('和船長說話');
    if (captain) { clickReal(captain); await sleep(1200); return; }
    if (btn('第一章')) {
      const open = $xa(`//button[contains(.,'開放中')]`).filter(isVisible);
      if (!open.length || text.includes('吉芬地下迷宮')) { clickReal(btn('第一章')); await sleep(1000); return; }
      clickReal(open[open.length - 1]); await sleep(1000); return;
    }
    if (btn('前往野外')) { clickReal(btn('前往野外')); await sleep(1500); return; }
    const depart = btn('出發');
    if (depart) { if (depart.disabled) return; clickReal(depart); log('已點：出發'); setStatus('掛機中', '掛機中'); await sleep(1500); return; }
    // 進副本後確認 2 倍速（只在戰鬥畫面、無出發按鈕時檢查）
    ensureGameSpeed2x();
    // 撿取務必為全部：若不是，點一次切換
    const pickup = btnContains('撿取：');
    if (pickup && !pickup.textContent.includes('全部')) { clickReal(pickup); log('撿取已改回：全部'); }
    // 戰鬥中（有撿取按鈕＝在野外）就按住方向鍵走一段掃蕩撿拾
    if (pickup) await moveSweep();
    setStatus('掛機中', '掛機中');
  }
  function startAuto() {
    if (running) return; running = true; setStatus('執行中', stage);
    log('開始 v2.4：不走位，只清彈窗、監控背包與時間，進副本確認 2x；死亡自動回到角色再開，提示只點關閉／稍後');
    timer = setInterval(step, CONFIG.checkIntervalMs); step();
  }
  function stopAuto(r) { running = false; clearInterval(timer); setStatus('已停止', stage); log('已停止：' + r); }
  // 擴充功能版：開始／停止／測試由側邊面板發訊息進來，不再綁頁內按鈕。
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === 'ro-start') {
      Object.assign(settings, msg.settings || {});
      log('側邊面板已連接，設定已套用');
      startAuto();
      sendResponse({ ok: true, running });
    } else if (msg.type === 'ro-stop') {
      stopAuto('面板手動停止');
      sendResponse({ ok: true, running });
    } else if (msg.type === 'ro-settings') {
      Object.assign(settings, msg.settings || {});
      sendResponse({ ok: true });
    } else if (msg.type === 'ro-canvas-test') {
      testCanvasPixels();
      sendResponse({ ok: true });
    } else if (msg.type === 'ro-ping') {
      postStatus();
      sendResponse({ ok: true, running, status: statusText, stage, bag: bagText });
    }
    return true;
  });
  log('v2.4 已載入。移動掃蕩撿拾已開啟，持續時間與延遲可在面板調整。');
})();
