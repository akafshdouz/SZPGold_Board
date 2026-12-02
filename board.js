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
    moltenTitle: 'آبشده نقدی 24 ساعت', // مثقال ۱۸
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
    coinTitles: {
      f: ['تمام سکه طرح جدید'],
      h: ['نیم بهار آزادی'],
      q: ['ربع بهار آزادی']
    },
    coinLabels: { f: 'تمام سکه طرح جدید', h: 'نیم سکه بهار آزادی', q: 'ربع سکه بهار آزادی' }
  }
};

// نگاشت title به کلید داخلی، برای هر منبع جدا ساخته می‌شود
function buildTitleMaps(src) {
  const molten = { 'گرم طلا': { buy: 'g_buy', sell: 'g_sell' } };
  molten[src.moltenTitle] = { buy: 'm_buy', sell: 'm_sell' };
  const coin = {};
  ['f', 'h', 'q'].forEach(prefix => {
    src.coinTitles[prefix].forEach(title => {
      coin[title] = { buy: prefix + '_buy', sell: prefix + '_sell' };
    });
  });
  return { molten, coin };
}
Object.values(SOURCES).forEach(src => { src.maps = buildTitleMaps(src); });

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
    lastUpdateTs: 0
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
          if (src.id === currentSource) {
            calculatePassedTime();
            renderCalculatedPrices();
          }
        }
      }

      // === پکت ۲: instant_molten_price_updated (قیمت لحظه‌ای گرم طلا) ===
      else if (p_type === "instant_molten_price_updated") {
        addSocketLog(`[${src.label}] Received Event: instant_molten_price_updated`, "success");
        const m = msg.data?.molten;
        if (m && m.title) {
          const changed = handleInstantMolten(src, m);
          if (changed) {
            if (!st.firstRealDataReceived) st.firstRealDataReceived = true;
            st.lastUpdateTs = Date.now();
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

// پردازش پکت home_data
function handleHomeData(src, features, msgData) {
  const st = states[src.id];
  let priceChanged = false;

  // ۱. وضعیت کلی بازار — دفاعی: هم top-level هم features_data رو چک کن
  const moltenOpen = (features.molten_trade_status === true || features.molten_trade_status === 1)
                  || (msgData?.molten_trade_status === true || msgData?.molten_trade_status === 1);
  const coinOpen = (features.coin_trade_status === true || features.coin_trade_status === 1)
                || (msgData?.coin_trade_status === true || msgData?.coin_trade_status === 1);

  if (st.marketStatus.molten !== moltenOpen || st.marketStatus.coin !== coinOpen) {
    st.marketStatus.molten = moltenOpen;
    st.marketStatus.coin = coinOpen;
    if (src.id === currentSource) processMarketStatus(!moltenOpen, !coinOpen);
    priceChanged = true;
  }

  // ۲. آیتم‌های طلا (آبشده/مثقال، گرم)
  const moltenItems = features.molten || [];
  moltenItems.forEach(item => {
    const map = src.maps.molten[item.title];
    if (!map) return; // ناشناس، نادیده بگیر

    // قیمت به ریال مستقیم از سرور
    let p_buy = parseFloat(item.buy_price) || 0;
    let p_sell = parseFloat(item.sell_price) || 0;
    let b_stat = (item.buy_status === 1 || item.buy_status === true) ? 1 : 0;
    let s_stat = (item.sell_status === 1 || item.sell_status === true) ? 1 : 0;

    // فقط برای «گرم طلا» از gheram استفاده کن (خودِ buy_price هم بر حسب گرمه)
    // برای مثقال buy_price بر حسب مثقاله و نباید دستکاری بشه
    if (item.title === "گرم طلا" && (item.buy_price_gheram !== undefined || item.sell_price_gheram !== undefined)) {
      p_buy = parseFloat(item.buy_price_gheram) || p_buy;
      p_sell = parseFloat(item.sell_price_gheram) || p_sell;
    }

    if (setPrice(st, map.buy, map.sell, p_buy, p_sell, b_stat, s_stat)) {
      priceChanged = true;
    }
  });

  // ۳. آیتم‌های سکه
  const coinItems = features.coin || [];
  coinItems.forEach(item => {
    const map = src.maps.coin[item.title];
    if (!map) return; // ناشناس، نادیده بگیر (مثلاً طرح قدیم و تاریخ پایین در هاشمی نیک)

    let p_buy = parseFloat(item.buy_price) || 0;
    let p_sell = parseFloat(item.sell_price) || 0;
    let b_stat = (item.buy_status === 1 || item.buy_status === true) ? 1 : 0;
    let s_stat = (item.sell_status === 1 || item.sell_status === true) ? 1 : 0;

    if (setPrice(st, map.buy, map.sell, p_buy, p_sell, b_stat, s_stat)) {
      priceChanged = true;
    }
  });

  return priceChanged;
}

// پردازش پکت instant_molten_price_updated (لحظه‌ای - فقط گرم)
function handleInstantMolten(src, m) {
  const st = states[src.id];
  const map = src.maps.molten[m.title];
  if (!map) return false;

  let p_buy = parseFloat(m.buy_price) || 0;
  let p_sell = parseFloat(m.sell_price) || 0;
  let b_stat = (m.buy_status === 1 || m.buy_status === true) ? 1 : 0;
  let s_stat = (m.sell_status === 1 || m.sell_status === true) ? 1 : 0;

  return setPrice(st, map.buy, map.sell, p_buy, p_sell, b_stat, s_stat);
}

// تنظیم قیمت + وضعیت، برگشت true اگه تغییر کرده
// رندسازی عین دنیز گلد برای هر دو منبع: خرید سقف و فروش کف به ۱۰۰۰ ریال
function setPrice(st, keyBuy, keySell, buyVal, sellVal, buyStatus, sellStatus) {
  // گرد کردن به ۱۰۰۰ ریال (مثل قبل)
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
  const goldClosed = !st.marketStatus.molten;
  const coinClosed = !st.marketStatus.coin;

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
