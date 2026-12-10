// ===== تابلوی دو منبعه: دنیز گلد و هاشمی نیک =====
// هر منبع سوکت و کانال خودش را دارد و هر دو هم‌زمان وصل‌اند؛
// سوییچ بالای صفحه فقط مشخص می‌کند قیمت کدام منبع نمایش داده شود.
// کمیسیون هر منبع جدا ذخیره می‌شود (szp_commissions_deniz / szp_commissions_hashemi).

const SOURCES = {
  deniz: {
    id: 'deniz',
    label: 'دنیز گلد',
    logo: 'logo-deniz.png',
    wsUrl: 'wss://pusher.goldab.ir:443/app/app-key?protocol=7&client=js&version=8.6.0&flash=false',
    channel: 'deniz.app',
    moltenTitle: 'آبشده نقدی', // مثقال ۱۸ — عنوان فعلی؛ گلداب دو بار عوضش کرد («آبشده نقدی 24 ساعت» ← «آبشده نقدی جابجایی شنبه» ← «آبشده نقدی»)
    moltenAliases: ['آبشده نقدی 24 ساعت', 'آبشده نقدی جابجایی شنبه'], // عنوان‌های قبلی مثقال
    // شناسه‌های عددی ثابت (پروب مستقیم ۲۰۲۶-۱۲-۱۰): مثقال همیشه ۱ است؛
    // ردیف کهنه‌ی هم‌عنوان «آبشده نقدی» شناسه‌ی ۲ دارد و هرگز مثقال نیست.
    moltenId: 1,
    coinIds: { f: 5, h: 7, q: 9 }, // تمام امامی86، نیم سکه86، ربع سکه86
    coinTitles: {
      f: ['تمام امامی86', 'تمام امامی۸۶'],
      h: ['نیم امامی86', 'نیم امامی۸۶'],
      q: ['ربع امامی86', 'ربع امامی۸۶']
    },
    coinLabels: { f: 'تمام سکه امامی', h: 'نیم سکه امامی', q: 'ربع سکه امامی' }
  },
  hashemi: {
    id: 'hashemi',
    label: 'هاشمی نیک',
    logo: 'logo-hashemi.png',
    wsUrl: 'wss://pusher.goldab.ir:443/app/app-key?protocol=7&client=js&version=8.5.0&flash=false',
    channel: 'hasheminik.app',
    moltenTitle: 'نقدی 24', // مثقال ۱۸ (معادل آبشده ۲۴)
    moltenAliases: [],
    moltenId: 1, // مثقال — مثل دنیز (پروب مستقیم ۲۰۲۶-۱۲-۱۰)
    coinIds: { f: 17, h: 18, q: 19 }, // تمام/نیم/ربع سکه
    coinTitles: {
      f: ['تمام سکه طرح جدید'],
      h: ['نیم بهار آزادی'],
      q: ['ربع بهار آزادی']
    },
    coinLabels: { f: 'تمام سکه طرح جدید', h: 'نیم سکه بهار آزادی', q: 'ربع سکه بهار آزادی' }
  }
};

// گرم ۱۸ عیار دیگر از فید خوانده نمی‌شود؛ همیشه از مثقال مشتق می‌شود (÷ ۴٫۳۳۱۸) — عین تابلوی صندوق.
// پس «گرم طلا» در نقشه نیست و گرم در شاخه مثقال ساخته می‌شود.
const GRAM_DIVISOR = 4.3318;

// نگاشت title به کلید داخلی، برای هر منبع جدا ساخته می‌شود
function buildTitleMaps(src) {
  const molten = {};
  molten[src.moltenTitle] = { buy: 'm_buy', sell: 'm_sell' };
  (src.moltenAliases || []).forEach(t => { molten[t] = { buy: 'm_buy', sell: 'm_sell' }; });
  const coin = {};
  ['f', 'h', 'q'].forEach(prefix => {
    src.coinTitles[prefix].forEach(title => {
      coin[title] = { buy: prefix + '_buy', sell: prefix + '_sell' };
    });
  });
  return { molten, coin };
}
Object.values(SOURCES).forEach(src => { src.maps = buildTitleMaps(src); });

// عنوان مثقال دنیز ممکن است دوباره عوض شود؛ هر عنوانی که با «آبشده نقدی» شروع شود مثقال است (فقط دنیز).
function resolveMoltenMap(src, title) {
  const map = src.maps.molten[title];
  if (map) return map;
  if (src.id === 'deniz' && typeof title === 'string' && title.startsWith('آبشده نقدی')) {
    return { buy: 'm_buy', sell: 'm_sell' };
  }
  return undefined;
}

// شناسه عددی یک آیتم — عدد صحیح یا رشته‌ی عددی؛ بقیه → undefined (یعنی شناسه ندارد).
function toIdNumber(raw) {
  if (typeof raw === 'number' && Number.isInteger(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw);
    if (Number.isInteger(n)) return n;
  }
  return undefined;
}

// نگاشت شناسه عددی به کلید داخلی (پروب مستقیم ۲۰۲۶-۱۲-۱۰):
// مثقال هر دو منبع ۱؛ سکه‌های دنیز ۵/۷/۹، سکه‌های هاشمی ۱۷/۱۸/۱۹.
function resolveIdMap(src, id) {
  if (id === src.moltenId) return { buy: 'm_buy', sell: 'm_sell' };
  if (id === src.coinIds.f) return { buy: 'f_buy', sell: 'f_sell' };
  if (id === src.coinIds.h) return { buy: 'h_buy', sell: 'h_sell' };
  if (id === src.coinIds.q) return { buy: 'q_buy', sell: 'q_sell' };
  return undefined;
}

// نگاشت یک آیتم به کلید داخلی — اول شناسه عددی، بعد عنوان.
// اگر آیتم شناسه عددی دارد، شناسه هویت آن است: شناسه‌ی ناشناس یعنی کالای ناشناس
// و عنوانش خوانده نمی‌شود (ردیف کهنه‌ی دنیز id=2 با همین عنوان «آبشده نقدی» نمونه‌اش است).
// عنوان فقط وقتی خوانده می‌شود که آیتم اصلاً شناسه نداشته باشد.
function resolveItemMap(src, item) {
  const id = toIdNumber(item.id);
  if (id !== undefined) return resolveIdMap(src, id);
  return resolveMoltenMap(src, item.title) || src.maps.coin[item.title];
}

// پرچم معامله (مثل سرور): true/1 → باز، false/0 → بسته، غیره/غایب → بدون تغییر.
// top-level اول، بعد features_data (برای prices_updated فقط top-level هست).
function readTradeFlag(data, features, key) {
  const v = (data && data[key] !== undefined) ? data[key] : (features ? features[key] : undefined);
  if (v === true || v === 1) return true;
  if (v === false || v === 0) return false;
  return undefined;
}

// امتیاز زنده بودن یک آیتم: چند طرفش باز است (buy_status + sell_status)
function liveScore(item) {
  const s = v => (v === 1 || v === true) ? 1 : 0;
  return s(item.buy_status) + s(item.sell_status);
}

// حذف تکراری‌ها بر اساس عنوان در یک پکت (۲۰۲۶-۱۲-۱۰: گلداب عنوان مثقال دنیز را
// دو بار می‌فرستد — اول زنده، بعد کهنه با وضعیت ۰/۰). زنده‌ترین کپی می‌برد؛
// تساوی → اولین کپی می‌ماند، پس پکت تماماً-۰ به ردیف اول می‌رسد و تابلو درست «---» نشان می‌دهد.
// آیتم بدون عنوان رشته‌ای دست‌نخورده می‌ماند.
function dedupItems(items) {
  const best = new Map();
  const out = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const title = typeof item.title === 'string' ? item.title : '';
    if (title === '') { out.push(item); continue; }
    const score = liveScore(item);
    const prev = best.get(title);
    if (!prev) {
      best.set(title, { item, score });
      out.push(item);
    } else if (score > prev.score) {
      // کپی زنده‌تر جای قبلی را می‌گیرد و جایش را نگه می‌دارد.
      const idx = out.indexOf(prev.item);
      if (idx >= 0) out[idx] = item;
      best.set(title, { item, score });
    }
    // score <= prev.score: کپی قبلی می‌ماند (تساوی → اولین کپی).
  }
  return out;
}

// اعمال پرچم‌های وضعیت بازار از یک پکت؛ غایب → بدون تغییر. true یعنی تغییر.
function applyMarketFlags(src, st, msgData, features) {
  const moltenFlag = readTradeFlag(msgData, features, 'molten_trade_status');
  const coinFlag = readTradeFlag(msgData, features, 'coin_trade_status');
  let changed = false;
  if (moltenFlag !== undefined && st.marketStatus.molten !== moltenFlag) {
    st.marketStatus.molten = moltenFlag;
    changed = true;
  }
  if (coinFlag !== undefined && st.marketStatus.coin !== coinFlag) {
    st.marketStatus.coin = coinFlag;
    changed = true;
  }
  if (changed && src.id === currentSource) {
    processMarketStatus(!st.marketStatus.molten, !st.marketStatus.coin);
  }
  return changed;
}

// اعمال یک آیتم فید روی وضعیت منبع — مسیر مشترک home_data و prices_updated.
// گرم ۱۸ از مثقال مشتق می‌شود؛ «گرم طلا» خوانده نمی‌شود. ناشناس نادیده گرفته می‌شود.
// شناسایی اول با شناسه عددی است؛ عنوان فقط برای آیتم بدون شناسه خوانده می‌شود.
function applyBoardItem(src, st, item) {
  if (!item || typeof item !== 'object' || !item.title) return false;
  if (item.title === 'گرم طلا') return false;
  const p_buy = parseFloat(item.buy_price) || 0;
  const p_sell = parseFloat(item.sell_price) || 0;
  const b_stat = (item.buy_status === 1 || item.buy_status === true) ? 1 : 0;
  const s_stat = (item.sell_status === 1 || item.sell_status === true) ? 1 : 0;

  // اول شناسه عددی، بعد عنوان (عنوان فقط برای پکت‌های بدون شناسه).
  const map = resolveItemMap(src, item);
  if (!map) return false;
  let changed = setPrice(st, map.buy, map.sell, p_buy, p_sell, b_stat, s_stat);
  if (map.buy === 'm_buy') {
    if (setPrice(st, 'g_buy', 'g_sell', p_buy / GRAM_DIVISOR, p_sell / GRAM_DIVISOR, b_stat, s_stat)) changed = true;
  }
  return changed;
}

function freshState() {
  return {
    // قیمت‌های خام (به ریال)
    rawPrices: { g_buy: 0, g_sell: 0, m_buy: 0, m_sell: 0, f_buy: 0, f_sell: 0, h_buy: 0, h_sell: 0, q_buy: 0, q_sell: 0 },
    // وضعیت باز/بسته بودن تک‌تک آیتم‌ها (1 = باز، 0 = بسته)
    itemStatuses: { g_buy: 1, g_sell: 1, m_buy: 1, m_sell: 1, f_buy: 1, f_sell: 1, h_buy: 1, h_sell: 1, q_buy: 1, q_sell: 1 },
    // آیا تا به حال قیمت واقعی برای این آیتم دریافت شده؟
    priceEverReceived: { g: false, m: false, f: false, h: false, q: false },
    // وضعیت کلی بازار
    marketStatus: { molten: true, coin: true },
    serverConnected: false,
    socket: null,
    pingInterval: null,
    firstRealDataReceived: false,
    lastUpdateTs: 0,
    lastChangeDate: null, // تاریخ تهرانی آخرین تغییر شناخته‌شده (برای مسلح شدن نگهبان در روز جاری)
    watchdogFired: false,
    watchdogReason: ''
  };
}
const states = { deniz: freshState(), hashemi: freshState() };

// کمیسیون‌های پیش‌فرض هر آیتم (قابل تنظیم از پنل تنظیمات) — واحد: ریال
function defaultCommissions() {
  return {
    g_buy: 0, g_sell: -1500000,
    m_buy: 0, m_sell: -6500000,
    f_buy: 15000000, f_sell: -15000000,
    h_buy: 10000000, h_sell: -10000000,
    q_buy: 10000000, q_sell: -10000000
  };
}
const commissions = { deniz: defaultCommissions(), hashemi: defaultCommissions() };

// ===== نگهبان قیمت (آستانه اختلاف + کهنگی) — بدون آژیر؛ فقط «معاملات غیرفعال» =====
const WATCHDOG_BOTH_FROZEN_MINUTES = 60; // اگر هیچ منبعی ۶۰ دقیقه به‌روز نشد → غیرفعال
const watchdog = {
  maxSpreadRial: '', // خالی = قانون اختلاف غیرفعال (فقط پشتیبان «هر دو ثابت» کار می‌کند)
  staleMinutes: { deniz: 5, hashemi: 5 } // حداکثر زمان ثابت ماندن قیمت هر منبع (دقیقه)
};

let currentSource = 'deniz';
let currentSizes = { lgTitle: 7.0, lgPrice: 10.5, mqTitle: 6.0, mqPrice: 9.0, smTitle: 3.2, smPrice: 5.0 };
let githubConnected = true;
let firstMessageReceived = false;

const priceAudio = new Audio('notification.mp3');

function playChangeSound() {
    try {
        priceAudio.currentTime = 0;
        priceAudio.volume = 0.5;
        priceAudio.play().catch(err => { console.log("مانع پخش صدا توسط مرورگر:", err); });
    } catch (e) { console.log("خطا در پخش صدا:", e); }
}

function formatAndPersianize(num) {
  if (num === undefined || num === null || num === '---' || String(num).includes('---')) return '---';
  let val = Math.round(parseFloat(num.toString().replace(/,/g, '')));
  if (isNaN(val)) return '---';
  return new Intl.NumberFormat('fa-IR', { useGrouping: true }).format(val);
}

function toPersianDigits(str) {
  const farsi = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return str.replace(/[0-9]/g, d => farsi[parseInt(d)]);
}

function addSocketLog(text, type = 'info') {
  const container = document.getElementById('socket-log-container');
  if (!container) return;
  const now = new Date();
  const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
  const p = document.createElement('p');
  p.className = `log-line ${type}`;
  p.innerText = `[${timeStr}] ${text}`;
  container.appendChild(p);
  container.scrollTop = container.scrollHeight;
}

function updateSocketStateLabel(state, color) {
  const lbl = document.getElementById('socket-state-lbl');
  if (lbl) {
    lbl.innerText = state;
    lbl.style.backgroundColor = color;
  }
}

// هر ۵ ثانیه: چک اینترنت، GitHub Pages، و آپدیت قیمت‌ها (منبع فعلی)
setInterval(async () => {
  const st = states[currentSource];
  if (!st.socket || st.socket.readyState !== WebSocket.OPEN) {
    st.serverConnected = false;
    const sDot = document.getElementById('server-dot');
    if (sDot) sDot.style.backgroundColor = '#ff4757';
  }

  try {
    const response = await fetch('index.html', { cache: 'no-store', method: 'HEAD' });
    githubConnected = response.ok;
  } catch (e) {
    githubConnected = false;
  }

  const ghDot = document.getElementById('github-dot');
  if (ghDot) {
    ghDot.style.backgroundColor = githubConnected ? '#2ed573' : '#ff4757';
    ghDot.style.boxShadow = githubConnected ? '0 0 14px #2ed573' : '0 0 14px #ff4757';
  }

  checkWatchdog();
  renderCalculatedPrices();
  calculatePassedTime();
}, 5000);

// اتصال یک منبع به Pusher WebSocket (هر منبع سوکت خودش را دارد)
function connectSource(src) {
  const st = states[src.id];
  if (st.pingInterval) {
    clearTimeout(st.pingInterval);
    st.pingInterval = null;
  }
  if (st.socket) {
    st.socket.onopen = null;
    st.socket.onclose = null;
    st.socket.onmessage = null;
    st.socket.onerror = null;
    try { st.socket.close(); } catch(e) {}
    st.socket = null;
  }

  if (src.id === currentSource) updateSocketStateLabel("CONNECTING", "#f1c40f");
  addSocketLog(`[${src.label}] Attempting to connect to Pusher WebSocket server...`, "info");

  st.socket = new WebSocket(src.wsUrl);

  st.socket.onopen = () => {
    st.serverConnected = true;
    if (src.id === currentSource) {
      const sDot = document.getElementById('server-dot');
      if (sDot) sDot.style.backgroundColor = '#2ed573';
      updateSocketStateLabel("CONNECTED", "#2ed573");
    }

    addSocketLog(`[${src.label}] WebSocket Connection Established successfully.`, "success");

    st.socket.send(JSON.stringify({"event": "pusher:subscribe", "data": {"auth": "", "channel": src.channel}}));
    addSocketLog(`[${src.label}] Sent: pusher:subscribe to channel '${src.channel}'`, "info");

    // پینگ هر ۳۰ ثانیه
    const setupFixedPing = () => {
      st.pingInterval = setTimeout(() => {
        if (st.socket && st.socket.readyState === WebSocket.OPEN) {
          st.socket.send(JSON.stringify({"event": "pusher:ping", "data": {}}));
          addSocketLog(`[${src.label}] Sent: pusher:ping (Heartbeat packet)`, "info");
          setupFixedPing();
        }
      }, 30000);
    };
    setupFixedPing();
  };

  st.socket.onerror = (error) => {
    addSocketLog(`[${src.label}] WebSocket Error occurred. Network or SSL issue suspected.`, "error");
  };

  st.socket.onclose = (event) => {
    st.serverConnected = false;
    if (src.id === currentSource) {
      const sDot = document.getElementById('server-dot');
      if (sDot) sDot.style.backgroundColor = '#ff4757';
      updateSocketStateLabel("CLOSED", "#ff4757");
    }
    if (st.pingInterval) clearTimeout(st.pingInterval);

    let reason = `Code: ${event.code}. `;
    if (event.code === 1006) {
      reason += "Abnormal Closure (Server dropped connection, network lost, or ping timeout).";
    } else if (event.code === 1000) {
      reason += "Normal Closure.";
    } else if (event.code === 1001) {
      reason += "Going Away (Server is shutting down or client navigated away).";
    } else {
      reason += event.reason || "Unknown reason.";
    }

    addSocketLog(`[${src.label}] Socket Connection Disconnected! Reason: ${reason}`, "warning");
    addSocketLog(`[${src.label}] Scheduling reconnection in 3000ms...`, "info");

    setTimeout(() => connectSource(src), 3000);
  };

  st.socket.onmessage = (event) => {
    window.lastIncomingEvent = event;
    let packet;
    try {
      packet = JSON.parse(event.data);
    } catch (e) {
      addSocketLog(`[${src.label}] Failed to parse packet: ${e.message}`, "error");
      return;
    }

    if (packet.event === "pusher:pong") {
      addSocketLog(`[${src.label}] Received: pusher:pong (Heartbeat response acknowledged)`, "success");
    }

    if (!firstMessageReceived) {
      firstMessageReceived = true;
      const shutter = document.getElementById('first-load-shutter');
      if (shutter) {
        shutter.style.opacity = '0';
        setTimeout(() => shutter.remove(), 600);
      }
    }

    // فقط رویدادهای app و new-panel رو پردازش کن
    if (packet.event === "app" || packet.event === "new-panel") {
      let payload;
      try {
        payload = JSON.parse(packet.data || "{}");
      } catch (e) {
        addSocketLog(`[${src.label}] Failed to parse packet.data: ${e.message}`, "error");
        return;
      }
      const msg = payload.message || {};
      const p_type = msg.type;

      // === پکت ۱: home_data (قیمت اولیه + وضعیت بازار) ===
      if (p_type === "home_data") {
        addSocketLog(`[${src.label}] Received Event: home_data`, "info");
        const features = msg.data?.features_data || {};
        const pricingChanged = handleHomeData(src, features, msg.data);
        if (pricingChanged) {
          if (!st.firstRealDataReceived) st.firstRealDataReceived = true;
          st.lastUpdateTs = Date.now();
          st.lastChangeDate = tehranDateStr();
          if (src.id === currentSource) {
            calculatePassedTime();
            renderCalculatedPrices();
          }
        }
      }

      // === پکت ۲: prices_updated (هاشمی نیک از ۲۰۲۶-۱۲-۱۰ به‌جای home_data) ===
      else if (p_type === "prices_updated") {
        addSocketLog(`[${src.label}] Received Event: prices_updated`, "info");
        const pricingChanged = handlePricesUpdated(src, msg.data);
        if (pricingChanged) {
          if (!st.firstRealDataReceived) st.firstRealDataReceived = true;
          st.lastUpdateTs = Date.now();
          st.lastChangeDate = tehranDateStr();
          if (src.id === currentSource) {
            calculatePassedTime();
            renderCalculatedPrices();
          }
        }
      }

      // === پکت ۳: instant_molten_price_updated (قیمت لحظه‌ای گرم طلا) ===
      else if (p_type === "instant_molten_price_updated") {
        addSocketLog(`[${src.label}] Received Event: instant_molten_price_updated`, "success");
        const m = msg.data?.molten;
        if (m && m.title) {
          const changed = handleInstantMolten(src, m);
          if (changed) {
            if (!st.firstRealDataReceived) st.firstRealDataReceived = true;
            st.lastUpdateTs = Date.now();
            st.lastChangeDate = tehranDateStr();
            if (src.id === currentSource) {
              calculatePassedTime();
              renderCalculatedPrices();
            }
          }
        }
      }
    }
  };
}

// پردازش پکت home_data — آیتم‌ها اول بر اساس عنوان حذف تکراری می‌شوند
// (زنده‌ترین کپی می‌برد) و بعد از مسیر مشترک اعمال می‌شوند.
function handleHomeData(src, features, msgData) {
  const st = states[src.id];
  let priceChanged = false;

  // ۱. وضعیت کلی بازار
  if (applyMarketFlags(src, st, msgData, features)) priceChanged = true;

  // ۲. آیتم‌های طلا و سکه — اول حذف تکراری، بعد اعمال
  const items = dedupItems([...(features.molten || []), ...(features.coin || [])]);
  items.forEach(item => {
    if (applyBoardItem(src, st, item)) priceChanged = true;
  });

  return priceChanged;
}

// پردازش پکت prices_updated (هاشمی نیک از ۲۰۲۶-۱۲-۱۰ به‌جای home_data این را می‌فرستد):
// قیمت‌ها از data.currencies[] خوانده می‌شوند و از همان مسیر اعمال home_data می‌گذرند؛
// data.category_prices[] و global_prices هرگز خوانده نمی‌شوند.
// پرچم‌ها اینجا عددی‌اند (۱/۰) و readTradeFlag آن‌ها را می‌پذیرد.
function handlePricesUpdated(src, msgData) {
  const st = states[src.id];
  let priceChanged = false;

  if (applyMarketFlags(src, st, msgData, undefined)) priceChanged = true;

  const currencies = Array.isArray(msgData?.currencies) ? msgData.currencies : [];
  dedupItems(currencies).forEach(item => {
    if (applyBoardItem(src, st, item)) priceChanged = true;
  });

  return priceChanged;
}

// پردازش پکت instant_molten_price_updated (لحظه‌ای - فقط گرم)
function handleInstantMolten(src, m) {
  const st = states[src.id];
  const map = resolveItemMap(src, m);
  if (!map) return false;

  let p_buy = parseFloat(m.buy_price) || 0;
  let p_sell = parseFloat(m.sell_price) || 0;
  let b_stat = (m.buy_status === 1 || m.buy_status === true) ? 1 : 0;
  let s_stat = (m.sell_status === 1 || m.sell_status === true) ? 1 : 0;

  let changed = setPrice(st, map.buy, map.sell, p_buy, p_sell, b_stat, s_stat);
  if (map.buy === 'm_buy') {
    if (setPrice(st, 'g_buy', 'g_sell', p_buy / GRAM_DIVISOR, p_sell / GRAM_DIVISOR, b_stat, s_stat)) changed = true;
  }
  return changed;
}

// تنظیم قیمت + وضعیت، برگشت true اگه تغییر کرده
// رندسازی ۴ رقمی: خرید سقف و فروش کف به ۱۰۰۰۰ ریال (خرید به بالا، فروش به پایین)
function setPrice(st, keyBuy, keySell, buyVal, sellVal, buyStatus, sellStatus) {
  // گرد کردن به ۱۰۰۰۰ ریال
  let buyRound = buyVal > 0 ? Math.ceil(buyVal / 10000.0) * 10000 : 0;
  let sellRound = sellVal > 0 ? Math.floor(sellVal / 10000.0) * 10000 : 0;

  const changed =
    st.rawPrices[keyBuy] !== buyRound ||
    st.rawPrices[keySell] !== sellRound ||
    st.itemStatuses[keyBuy] !== buyStatus ||
    st.itemStatuses[keySell] !== sellStatus;

  if (changed) {
    st.rawPrices[keyBuy] = buyRound;
    st.rawPrices[keySell] = sellRound;
    st.itemStatuses[keyBuy] = buyStatus;
    st.itemStatuses[keySell] = sellStatus;

    // ثبت کن که برای این آیتم قیمت واقعی دریافت شده
    const prefix = keyBuy.split('_')[0]; // g, m, f, h, q
    st.priceEverReceived[prefix] = true;

    return true;
  }
  return false;
}

// ===== نگهبان قیمت: ساعت بازار، مسلح شدن، و قانون کهنگی =====
function tehranParts() {
  const parts = {};
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false })
    .formatToParts(new Date()).forEach(p => { parts[p.type] = p.value; });
  return parts;
}
function tehranDateStr() {
  const p = tehranParts();
  return p.year + '-' + p.month + '-' + p.day;
}
function inMarketHours() {
  const p = tehranParts();
  if (p.weekday === 'Fri') return false; // جمعه تعطیل
  const h = parseInt(p.hour, 10);
  return h >= 11 && h < 20; // ۱۱ تا ۲۰ به وقت تهران
}
function watchdogArmed() {
  // روز تعطیل هیچ منبعی حرکت نمی‌کند، پس هشدار کاذب نمی‌دهد؛
  // اگر گلداب شبانه عنوانی را عوض کند، منبع دیگر امروز تغییر می‌کند و نگهبان مسلح می‌شود.
  const today = tehranDateStr();
  return states.deniz.lastChangeDate === today || states.hashemi.lastChangeDate === today;
}

function checkWatchdog() {
  if (!inMarketHours() || !watchdogArmed()) {
    ['deniz', 'hashemi'].forEach(id => {
      if (states[id].watchdogFired) { states[id].watchdogFired = false; states[id].watchdogReason = ''; }
    });
    return;
  }
  const now = Date.now();
  const d = states.deniz, h = states.hashemi;
  const ms = parseInt(watchdog.maxSpreadRial, 10);
  const maxSpread = isNaN(ms) ? null : ms;
  // اختلاف خرید مثقال دو منبع — فقط وقتی هر دو تا حالا قیمت مثقال گرفته‌اند
  const spread = (d.priceEverReceived.m && h.priceEverReceived.m)
    ? Math.abs(d.rawPrices.m_buy - h.rawPrices.m_buy) : null;

  ['deniz', 'hashemi'].forEach(id => {
    const st = states[id];
    let fire = null;
    // قانون کهنگی: اول اختلاف قیمت، بعد سکوت منبع مشکوک — هر دو باید برقرار باشند
    if (maxSpread !== null && spread !== null && spread > maxSpread
        && st.lastUpdateTs > 0 && (now - st.lastUpdateTs) > watchdog.staleMinutes[id] * 60000
        && st.marketStatus.molten) {
      fire = 'اختلاف قیمت و عدم به‌روزرسانی ' + (id === 'deniz' ? 'دنیز' : 'هاشمی');
    }
    // پشتیبان هر دو فریز: هیچ منبعی ۶۰ دقیقه به‌روز نشد
    else if (d.lastUpdateTs > 0 && h.lastUpdateTs > 0
        && (now - d.lastUpdateTs) > WATCHDOG_BOTH_FROZEN_MINUTES * 60000
        && (now - h.lastUpdateTs) > WATCHDOG_BOTH_FROZEN_MINUTES * 60000) {
      fire = 'هر دو منبع ثابت مانده‌اند';
    }
    if (fire) {
      st.watchdogFired = true;
      st.watchdogReason = fire;
    } else if (st.watchdogFired) {
      // بازیابی: منبع دوباره زنده شد → معاملات خودکار فعال می‌شود
      st.watchdogFired = false;
      st.watchdogReason = '';
    }
  });
}

// نمایش/مخفی کردن overlay بازار بسته (منبع فعلی)
function processMarketStatus(goldClosed, coinClosed) {
  const overlays = ['gold-status-overlay', 'mithqal-status-overlay'];
  overlays.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.style.opacity = goldClosed ? "1" : "0";
      el.style.pointerEvents = goldClosed ? "auto" : "none";
    }
  });

  for (let i = 1; i <= 3; i++) {
    const cOverlay = document.getElementById(`coin-status-overlay-${i}`);
    if (cOverlay) {
      cOverlay.style.opacity = coinClosed ? "1" : "0";
      cOverlay.style.pointerEvents = coinClosed ? "auto" : "none";
    }
  }
}

// محاسبه و نمایش قیمت نهایی — همیشه از منبع فعلی
function renderCalculatedPrices() {
  const st = states[currentSource];
  const comm = commissions[currentSource];
  let priceChanged = false;
  const update = (id, val) => {
    const el = document.getElementById(id);
    if (el && el.innerText !== val) {
      if (el.innerText !== "---" && val !== "---") priceChanged = true;
      el.innerText = val;
    }
  };

  const isAnyNetworkDown = !navigator.onLine || !st.serverConnected;
  const goldClosed = !st.marketStatus.molten || st.watchdogFired;
  const coinClosed = !st.marketStatus.coin || st.watchdogFired;
  processMarketStatus(goldClosed, coinClosed);

  // قیمت نهایی = قیمت خام + کمیسیون منبع فعلی
  // اگه: شبکه قطع، بازار بسته، آیتم بسته، هنوز قیمتی نیومده، یا قیمت ۰ → "---"
  const getFinalPrice = (rawPrice, commission, isClosed, itemStatus, everReceived) => {
    if (isAnyNetworkDown || isClosed || itemStatus !== 1 || !st.firstRealDataReceived || rawPrice === 0 || !everReceived) {
      return "---";
    }
    return formatAndPersianize(rawPrice + commission);
  };

  // گرم ۱۸ عیار
  update('gold_buy', getFinalPrice(st.rawPrices.g_buy, comm.g_buy, goldClosed, st.itemStatuses.g_buy, st.priceEverReceived.g));
  update('gold_sell', getFinalPrice(st.rawPrices.g_sell, comm.g_sell, goldClosed, st.itemStatuses.g_sell, st.priceEverReceived.g));

  // مثقال ۱۸ عیار
  update('mithqal_buy', getFinalPrice(st.rawPrices.m_buy, comm.m_buy, goldClosed, st.itemStatuses.m_buy, st.priceEverReceived.m));
  update('mithqal_sell', getFinalPrice(st.rawPrices.m_sell, comm.m_sell, goldClosed, st.itemStatuses.m_sell, st.priceEverReceived.m));

  // سکه تمام
  update('full_buy', getFinalPrice(st.rawPrices.f_buy, comm.f_buy, coinClosed, st.itemStatuses.f_buy, st.priceEverReceived.f));
  update('full_sell', getFinalPrice(st.rawPrices.f_sell, comm.f_sell, coinClosed, st.itemStatuses.f_sell, st.priceEverReceived.f));

  // نیم سکه — فقط قیمت واقعی از وب‌سوکت؛ اگر منبع نفرستد --- می‌ماند (بدون حدس و محاسبه)
  update('half_buy', getFinalPrice(st.rawPrices.h_buy, comm.h_buy, coinClosed, st.itemStatuses.h_buy, st.priceEverReceived.h));
  update('half_sell', getFinalPrice(st.rawPrices.h_sell, comm.h_sell, coinClosed, st.itemStatuses.h_sell, st.priceEverReceived.h));

  // ربع سکه — فقط قیمت واقعی از وب‌سوکت؛ اگر منبع نفرستد --- می‌ماند (بدون حدس و محاسبه)
  update('quarter_buy', getFinalPrice(st.rawPrices.q_buy, comm.q_buy, coinClosed, st.itemStatuses.q_buy, st.priceEverReceived.q));
  update('quarter_sell', getFinalPrice(st.rawPrices.q_sell, comm.q_sell, coinClosed, st.itemStatuses.q_sell, st.priceEverReceived.q));

  if (priceChanged) playChangeSound();
}

function calculatePassedTime() {
  const st = states[currentSource];
  const timerElement = document.getElementById('update-timer');
  if (!timerElement) return;

  if (!navigator.onLine) {
    timerElement.innerHTML = `آخرین بروزرسانی قیمت‌ها: <span style="color: #ff471a !important; text-shadow: 0 0 10px rgba(255, 71, 26, 0.5);">قطعی اینترنت</span>`;
    return;
  }

  if (!st.serverConnected || !st.socket || st.socket.readyState !== WebSocket.OPEN) {
    timerElement.innerHTML = `آخرین بروزرسانی قیمت‌ها: <span style="color: #ff471a !important; text-shadow: 0 0 10px rgba(255, 71, 26, 0.5);">قطعی سرور سوکت</span>`;
    return;
  }

  if (st.watchdogFired) {
    timerElement.innerHTML = `توقف معاملات — علت: <span style="color: #ff471a !important; text-shadow: 0 0 10px rgba(255, 71, 26, 0.5);">${st.watchdogReason}</span>`;
    return;
  }

  if (!st.firstRealDataReceived || st.lastUpdateTs === 0) {
    timerElement.innerHTML = `آخرین بروزرسانی قیمت‌ها: <span id="timer-status-text" style="color: #dfb76c;">در حال بررسی</span>`;
    return;
  }

  const diffSec = Math.floor((Date.now() - st.lastUpdateTs) / 1000);
  let timeText = "";

  if (diffSec < 1) {
    timeText = "هم اکنون";
  } else if (diffSec < 60) {
    timeText = `${formatAndPersianize(diffSec)} ثانیه پیش`;
  } else {
    const minutes = Math.floor(diffSec / 60);
    timeText = `${formatAndPersianize(minutes)} دقیقه پیش`;
  }

  timerElement.innerHTML = `آخرین بروزرسانی قیمت‌ها: <span style="color: #dfb76c;">${timeText}</span>`;
}

function updateClock() {
  const now = new Date();
  let h = now.getHours().toString().padStart(2, '0');
  let m = now.getMinutes().toString().padStart(2, '0');
  let s = now.getSeconds().toString().padStart(2, '0');

  const timeEl = document.getElementById('live-time');
  const dateEl = document.getElementById('live-date');
  const netDot = document.getElementById('internet-dot');

  if (timeEl) timeEl.innerText = `${toPersianDigits(h)}:${toPersianDigits(m)}:${toPersianDigits(s)}`;
  if (dateEl) dateEl.innerText = now.toLocaleDateString('fa-IR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  if (netDot) {
    netDot.style.backgroundColor = navigator.onLine ? '#2ed573' : '#ff4757';
  }
}

function applySizeToUi(key, val) {
  currentSizes[key] = Math.max(1, Math.min(25, parseFloat((currentSizes[key] + val).toFixed(1))));

  let cssKey = '';
  if (key === 'lgTitle') cssKey = '--lg-title-size';
  if (key === 'lgPrice') cssKey = '--lg-price-size';
  if (key === 'mqTitle') cssKey = '--mq-title-size';
  if (key === 'mqPrice') cssKey = '--mq-price-size';
  if (key === 'smTitle') cssKey = '--sm-title-size';
  if (key === 'smPrice') cssKey = '--sm-price-size';

  document.documentElement.style.setProperty(cssKey, currentSizes[key] + 'vh');
  const indicator = document.getElementById(`v-${key}`);
  if (indicator) indicator.innerText = currentSizes[key] + ' vh';
}

// ===== سوییچ منبع (دکمه‌های لوگودار بالای صفحه) =====
function setSource(id) {
  if (!SOURCES[id] || id === currentSource) return;
  currentSource = id;
  localStorage.setItem('szp_source', id);

  const st = states[id];
  const src = SOURCES[id];

  // دکمه فعال
  document.querySelectorAll('.source-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.source === id);
  });

  // عنوان کارت‌های سکه بر اساس منبع
  const setTitle = (elId, text) => {
    const el = document.getElementById(elId);
    if (el) el.innerText = text;
  };
  setTitle('coin-title-full', src.coinLabels.f);
  setTitle('coin-title-half', src.coinLabels.h);
  setTitle('coin-title-quarter', src.coinLabels.q);

  // وضعیت بازار و سوکت منبع جدید
  processMarketStatus(!st.marketStatus.molten, !st.marketStatus.coin);
  const sDot = document.getElementById('server-dot');
  if (sDot) sDot.style.backgroundColor = st.serverConnected ? '#2ed573' : '#ff4757';
  updateSocketStateLabel(st.serverConnected ? "CONNECTED" : "CLOSED", st.serverConnected ? "#2ed573" : "#ff4757");

  // عنوان پنل تنظیمات
  const settingsName = document.getElementById('settings-source-name');
  if (settingsName) settingsName.innerText = src.label;

  renderCalculatedPrices();
  calculatePassedTime();
}

function initSourceSwitch() {
  document.querySelectorAll('.source-btn').forEach(btn => {
    // اگر فایل لوگو نباشد، به‌جای عکس اسم منبع نشان داده می‌شود
    const img = btn.querySelector('img');
    const fallback = btn.querySelector('.source-fallback');
    if (img) {
      img.addEventListener('error', () => {
        img.style.display = 'none';
        if (fallback) fallback.style.display = 'inline';
      });
      if (img.complete && img.naturalWidth === 0) {
        img.style.display = 'none';
        if (fallback) fallback.style.display = 'inline';
      }
    }
    btn.addEventListener('click', () => setSource(btn.dataset.source));
  });

  // اعمال منبع ذخیره‌شده (بدون انیمیشن اضافه)
  const saved = localStorage.getItem('szp_source');
  const initial = (saved === 'hashemi' || saved === 'deniz') ? saved : 'deniz';
  currentSource = initial;
  document.querySelectorAll('.source-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.source === initial);
  });
  const src = SOURCES[initial];
  const setTitle = (elId, text) => {
    const el = document.getElementById(elId);
    if (el) el.innerText = text;
  };
  setTitle('coin-title-full', src.coinLabels.f);
  setTitle('coin-title-half', src.coinLabels.h);
  setTitle('coin-title-quarter', src.coinLabels.q);
  const settingsName = document.getElementById('settings-source-name');
  if (settingsName) settingsName.innerText = src.label;
}

function initSettingsSystem() {
  const panel = document.getElementById('inline-settings-panel');
  const btnToggle = document.getElementById('btn-toggle-config');
  const btnClose = document.getElementById('btn-close-config');
  const btnSave = document.getElementById('btn-save-config');
  const btnFs = document.getElementById('btn-toggle-fullscreen');

  if (!panel || !btnToggle) return;

  btnToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const comm = commissions[currentSource];
    document.getElementById('cfg-g-buy').value = comm.g_buy;
    document.getElementById('cfg-g-sell').value = comm.g_sell;
    document.getElementById('cfg-m-buy').value = comm.m_buy;
    document.getElementById('cfg-m-sell').value = comm.m_sell;
    document.getElementById('cfg-f-buy').value = comm.f_buy;
    document.getElementById('cfg-f-sell').value = comm.f_sell;
    document.getElementById('cfg-h-buy').value = comm.h_buy;
    document.getElementById('cfg-h-sell').value = comm.h_sell;
    document.getElementById('cfg-q-buy').value = comm.q_buy;
    document.getElementById('cfg-q-sell').value = comm.q_sell;
    const wdSpread = document.getElementById('cfg-wd-spread');
    if (wdSpread) wdSpread.value = watchdog.maxSpreadRial;
    const wdStale = document.getElementById('cfg-wd-stale');
    if (wdStale) wdStale.value = watchdog.staleMinutes[currentSource];
    const settingsName = document.getElementById('settings-source-name');
    if (settingsName) settingsName.innerText = SOURCES[currentSource].label;
    panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
  });

  if (btnClose) {
    btnClose.addEventListener('click', () => { panel.style.display = 'none'; });
  }

  if (btnSave) {
    btnSave.addEventListener('click', () => {
      const comm = commissions[currentSource];
      comm.g_buy = parseInt(document.getElementById('cfg-g-buy').value) || 0;
      comm.g_sell = parseInt(document.getElementById('cfg-g-sell').value) || 0;
      comm.m_buy = parseInt(document.getElementById('cfg-m-buy').value) || 0;
      comm.m_sell = parseInt(document.getElementById('cfg-m-sell').value) || 0;
      comm.f_buy = parseInt(document.getElementById('cfg-f-buy').value) || 0;
      comm.f_sell = parseInt(document.getElementById('cfg-f-sell').value) || 0;
      comm.h_buy = parseInt(document.getElementById('cfg-h-buy').value) || 0;
      comm.h_sell = parseInt(document.getElementById('cfg-h-sell').value) || 0;
      comm.q_buy = parseInt(document.getElementById('cfg-q-buy').value) || 0;
      comm.q_sell = parseInt(document.getElementById('cfg-q-sell').value) || 0;

      // کمیسیون فقط برای منبع فعلی ذخیره می‌شود
      localStorage.setItem('szp_commissions_' + currentSource, JSON.stringify(comm));

      // نگهبان قیمت: اختلاف سراسری، کهنگی برای منبع فعلی
      const wdSpreadEl = document.getElementById('cfg-wd-spread');
      if (wdSpreadEl) {
        watchdog.maxSpreadRial = wdSpreadEl.value.trim();
        localStorage.setItem('szp_watchdog_max_spread', watchdog.maxSpreadRial);
      }
      const wdStaleEl = document.getElementById('cfg-wd-stale');
      if (wdStaleEl) {
        let v = parseInt(wdStaleEl.value, 10);
        if (isNaN(v) || v < 1) v = 5;
        watchdog.staleMinutes[currentSource] = v;
        localStorage.setItem('szp_watchdog_stale_' + currentSource, String(v));
      }

      localStorage.setItem('szp_sizes', JSON.stringify(currentSizes));

      panel.style.display = 'none';
      renderCalculatedPrices();

      const toast = document.getElementById('toast-notif');
      if (toast) {
        toast.style.opacity = '1'; toast.style.transform = 'translateY(0)';
        setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateY(20px)'; }, 2500);
      }
    });
  }

  const setups = ['lgTitle', 'lgPrice', 'mqTitle', 'mqPrice', 'smTitle', 'smPrice'];
  setups.forEach(key => {
    const btnMinus = document.getElementById(`btn-${key}-minus`);
    const btnPlus = document.getElementById(`btn-${key}-plus`);
    if (btnMinus) btnMinus.addEventListener('click', (e) => { e.stopPropagation(); applySizeToUi(key, -0.2); });
    if (btnPlus) btnPlus.addEventListener('click', (e) => { e.stopPropagation(); applySizeToUi(key, 0.2); });
  });

  if (btnFs) {
    btnFs.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      else document.exitFullscreen();
    });
  }
}

function loadSavedConfig() {
  // مهاجرت: کمیسیون‌های قدیمی تک‌منبعه (szp_commissions) متعلق به دنیز گلد است
  const legacyComm = localStorage.getItem('szp_commissions');
  if (legacyComm && !localStorage.getItem('szp_commissions_deniz')) {
    try {
      const parsed = JSON.parse(legacyComm);
      if (parsed.m_sell !== undefined) {
        commissions.deniz = parsed;
        localStorage.setItem('szp_commissions_deniz', legacyComm);
      }
    } catch (e) {}
  }

  ['deniz', 'hashemi'].forEach(id => {
    const savedComm = localStorage.getItem('szp_commissions_' + id);
    if (savedComm) {
      try {
        const parsedComm = JSON.parse(savedComm);
        if (parsedComm.m_sell !== undefined) {
          commissions[id] = parsedComm;
        }
      } catch (e) {}
    } else {
      localStorage.setItem('szp_commissions_' + id, JSON.stringify(commissions[id]));
    }
  });

  const savedSizes = localStorage.getItem('szp_sizes');
  if (savedSizes) {
    currentSizes = JSON.parse(savedSizes);
  } else {
    localStorage.setItem('szp_sizes', JSON.stringify(currentSizes));
  }

  // نگهبان قیمت
  const savedSpread = localStorage.getItem('szp_watchdog_max_spread');
  watchdog.maxSpreadRial = (savedSpread === null) ? '' : savedSpread;
  ['deniz', 'hashemi'].forEach(id => {
    const savedStale = localStorage.getItem('szp_watchdog_stale_' + id);
    const v = parseInt(savedStale || '', 10);
    watchdog.staleMinutes[id] = (savedStale === null || isNaN(v) || v < 1) ? 5 : v;
  });

  Object.keys(currentSizes).forEach(k => applySizeToUi(k, 0));
}

loadSavedConfig();
initSourceSwitch();
initSettingsSystem();

renderCalculatedPrices();

connectSource(SOURCES.deniz);
connectSource(SOURCES.hashemi);
setInterval(calculatePassedTime, 1000);
setInterval(updateClock, 1000);
updateClock();
