
const API_URL = 'https://script.google.com/macros/s/AKfycbxN_R6qZciLizddQiP3qv5LU4n1bPoAzwrc-uXQXZ0c0XTnnnNQs_wEfCVoGaFGvWe40Q/exec';

const DEVICE_ID_KEY = 'shulab_device_id';
const CONFIG_KEY = 'shulab_config';
const QUEUE_KEY = 'shulab_queue';

let config = { menus: [], colors: [] };
let selectedMenu = null;
let selectedColor1 = null;
let lang = 'ja';
let swRegistration = null;

const $ = id => document.getElementById(id);

const id = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : 's' + Date.now() + Math.random().toString(16).slice(2);

const deviceId = () => {
  let v = localStorage.getItem(DEVICE_ID_KEY);
  if (!v) {
    v = id();
    localStorage.setItem(DEVICE_ID_KEY, v);
  }
  return v;
};

function t(ja, en) {
  return lang === 'ja' ? (ja || en) : (en || ja);
}

function isActive(value) {
  return (
    value === true ||
    String(value) === 'true' ||
    String(value) === '1'
  );
}

function colorCount(menu) {
  return Number(menu?.color_count) === 2 ? 2 : 1;
}

function setNet() {
  $('net').textContent = navigator.onLine ? 'ONLINE' : 'OFFLINE';
  $('net').className = navigator.onLine ? 'online' : 'offline';
}

function toast(s) {
  const el = $('toast');
  el.textContent = s;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2500);
}

function cacheConfig() {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch (e) {
    console.error('Config cache error:', e);
  }
}

function readQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
  } catch (e) {
    return [];
  }
}

function writeQueue(q) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
  updateOfflineStatus();
}

function updateOfflineStatus() {
  const status = $('offlineStatus');
  if (!status) return;

  const menus = config.menus.filter(m => isActive(m.active));
  const imageCount = menus.filter(m => m.image_url).length;
  const pending = readQueue().length;

  status.textContent =
    `メニュー：${menus.length}件 / 写真：${imageCount}件 / 未送信履歴：${pending}件`;
}

async function apiGet(action, params = {}) {
  return new Promise((resolve, reject) => {
    const cb = 'cb_' + Math.random().toString(36).slice(2);
    const script = document.createElement('script');

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('通信タイムアウト'));
    }, 12000);

    function cleanup() {
      clearTimeout(timer);
      delete window[cb];
      script.remove();
    }

    window[cb] = data => {
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      cleanup();
      reject(new Error('通信できません'));
    };

    const q = new URLSearchParams({
      action,
      callback: cb,
      ...params
    });

    script.src = API_URL + '?' + q.toString();
    document.body.appendChild(script);
  });
}

async function apiPost(body) {
  const r = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(body)
  });

  return r.json();
}

async function loadConfig() {
  try {
    const d = await apiGet('config');

    if (d.ok) {
      config = d;
      cacheConfig();
      renderMenus();
      updateOfflineStatus();
      await syncQueue();
      toast('メニューを更新しました');
    }
  } catch (e) {
    renderMenus();
    updateOfflineStatus();
    toast('保存済みメニューで動作中');
  }
}

function renderMenus() {
  const grid = $('menuGrid');
  grid.innerHTML = '';

  config.menus
    .filter(m => isActive(m.active))
    .slice(0, 15)
    .forEach(m => {
      const b = document.createElement('button');
      b.className = 'menu-card';

      const img = document.createElement('img');
      img.src = m.image_url || 'balloon-placeholder.svg';
      img.alt = t(m.name_ja, m.name_en);
      img.loading = 'lazy';

      const name = document.createElement('strong');
      name.textContent = t(m.name_ja, m.name_en);

      b.append(img, name);
      b.onclick = () => showColors(m);
      grid.append(b);
    });

  $('heading').textContent =
    lang === 'ja'
      ? '好きな風船を選んでね！'
      : 'Choose your favorite balloon!';

  $('subheading').textContent =
    lang === 'ja'
      ? '写真を押して色を選んでください'
      : 'Tap a picture, then choose a color';

  $('colorHeading').textContent =
    lang === 'ja'
      ? '何色にしますか？'
      : 'Which color would you like?';

  $('backText').textContent =
    lang === 'ja'
      ? 'メニューに戻る'
      : 'Back to menu';

  updateOfflineStatus();
}

function updateColorHeading() {
  if (!selectedMenu) return;

  if (colorCount(selectedMenu) === 1) {
    $('colorHeading').textContent =
      lang === 'ja'
        ? '何色にしますか？'
        : 'Which color would you like?';

    return;
  }

  if (!selectedColor1) {
    $('colorHeading').textContent =
      lang === 'ja'
        ? '1色目を選んでください'
        : 'Choose your first color';

    return;
  }

  $('colorHeading').textContent =
    lang === 'ja'
      ? '2色目を選んでください'
      : 'Choose your second color';
}

function showColors(m, preserveSelection = false) {
  selectedMenu = m;

  if (!preserveSelection) {
    selectedColor1 = null;
  }

  $('selectedTitle').textContent = t(m.name_ja, m.name_en);

  updateColorHeading();

  const grid = $('colorGrid');
  grid.innerHTML = '';

  config.colors
    .filter(c => isActive(c.active))
    .forEach(c => {
      const b = document.createElement('button');
      b.className = 'color-card';

      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = c.hex || '#ccc';

      if ((c.hex || '').toUpperCase() === '#FFFFFF') {
        sw.style.border = '1px solid #bbb';
      }

      const name = document.createElement('strong');
      name.textContent = t(c.name_ja, c.name_en);

      b.append(sw, name);
      b.onclick = () => chooseColor(m, c);
      grid.append(b);
    });

  $('menuView').hidden = true;
  $('colorView').hidden = false;
}

function chooseColor(m, c) {
  // 2色メニューで、まだ1色目が選ばれていない場合
  if (colorCount(m) === 2 && !selectedColor1) {
    selectedColor1 = c;

    updateColorHeading();

    toast(
      lang === 'ja'
        ? `1色目：${c.name_ja || c.name_en}。続けて2色目を選んでね！`
        : `First color: ${c.name_en || c.name_ja}. Now choose your second color!`
    );

    return;
  }

  // 1色メニューなら選んだ色を1色目として扱う
  const firstColor = selectedColor1 || c;

  // 2色メニューなら今回選んだ色が2色目
  const secondColor =
    colorCount(m) === 2 ? c : null;

  const q = readQueue();

  q.push({
    selection_id: id(),
    timestamp: new Date().toISOString(),

    menu_id: m.id,
    menu_ja: m.name_ja,
    menu_en: m.name_en,

    color_id: firstColor.id,
    color_ja: firstColor.name_ja,
    color_en: firstColor.name_en,

    color2_id: secondColor ? secondColor.id : '',
    color2_ja: secondColor ? secondColor.name_ja : '',
    color2_en: secondColor ? secondColor.name_en : '',

    device_id: deviceId(),
    staff_id: ''
  });

  writeQueue(q);

  selectedColor1 = null;
  selectedMenu = null;

  toast(
    lang === 'ja'
      ? '選択を記録しました'
      : 'Selection recorded'
  );

  $('colorView').hidden = true;
  $('menuView').hidden = false;

  if (navigator.onLine) {
    syncQueue();
  }
}

async function syncQueue() {
  if (!navigator.onLine) return;

  let q = readQueue();
  if (!q.length) return;

  const remain = [];

  for (const item of q) {
    try {
      const r = await apiPost({
        action: 'recordSelection',
        ...item
      });

      if (!r.ok) {
        remain.push(item);
      }
    } catch (e) {
      remain.push(item);
    }
  }

  writeQueue(remain);

  if (remain.length === 0) {
    toast('選択データを同期しました');
  }
}

// オフライン準備：メニュー写真を端末に保存
async function prepareOffline() {
  if (!navigator.onLine) {
    toast('準備にはインターネット接続が必要です');
    return;
  }

  const button = $('offlinePrepare');
  button.disabled = true;
  button.textContent = '保存準備中...';

  try {
    // 最新のメニュー情報を取得
    const d = await apiGet('config');

    if (!d.ok) {
      throw new Error('メニュー情報を取得できませんでした');
    }

    config = d;
    cacheConfig();
    renderMenus();

    const urls = [
      ...new Set(
        config.menus
          .filter(m => isActive(m.active))
          .map(m => m.image_url)
          .filter(url =>
            typeof url === 'string' &&
            /^https?:\/\//i.test(url)
          )
      )
    ];

    if (!('serviceWorker' in navigator)) {
      throw new Error('このブラウザは対応していません');
    }

    swRegistration = await navigator.serviceWorker.ready;

    const worker =
      swRegistration.active ||
      swRegistration.waiting ||
      swRegistration.installing;

    if (!worker) {
      throw new Error('保存機能を起動できませんでした');
    }

    if (urls.length === 0) {
      $('offlineStatus').textContent =
        'メニュー写真は登録されていません';
      toast('保存する写真がありません');
      return;
    }

    // 結果通知を待つ
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        navigator.serviceWorker.removeEventListener(
          'message',
          listener
        );
        reject(new Error('写真の保存がタイムアウトしました'));
      }, 120000);

      function listener(event) {
        if (
          event.data &&
          event.data.type === 'CACHE_IMAGES_RESULT'
        ) {
          clearTimeout(timer);
          navigator.serviceWorker.removeEventListener(
            'message',
            listener
          );
          resolve(event.data);
        }
      }

      navigator.serviceWorker.addEventListener(
        'message',
        listener
      );

      worker.postMessage({
        type: 'CACHE_IMAGES',
        urls
      });
    });

    $('offlineStatus').textContent =
      `写真の保存結果：成功 ${result.success}件 / 失敗 ${result.failed}件 / 合計 ${result.total}件`;

    if (result.failed === 0) {
      toast('オフライン用の写真を保存しました');
    } else {
      toast('一部の写真を保存できませんでした');
    }

  } catch (e) {
    toast(e.message || 'オフライン準備に失敗しました');
  } finally {
    button.disabled = false;
    button.textContent = 'オフライン利用の準備';
    updateOfflineStatus();
  }
}

// 言語切り替え
$('lang').onclick = () => {
  lang = lang === 'ja' ? 'en' : 'ja';
  $('lang').textContent = lang === 'ja' ? 'EN' : '日本語';

  renderMenus();

  if (selectedMenu && !$('colorView').hidden) {
    showColors(selectedMenu, true);
  }
};

// 戻る
$('back').onclick = () => {
  $('colorView').hidden = true;
  $('menuView').hidden = false;

  selectedMenu = null;
  selectedColor1 = null;
};

// 管理画面
$('adminLink').onclick = () => {
  location.href = 'admin.html';
};

// オフライン準備ボタン
$('offlinePrepare').onclick = prepareOffline;

// 通信状態の変化
window.addEventListener('online', () => {
  setNet();
  loadConfig();
  syncQueue();
});

window.addEventListener('offline', setNet);

// 起動処理
(async () => {
  setNet();

  try {
    const c = JSON.parse(
      localStorage.getItem(CONFIG_KEY) || 'null'
    );

    if (c) {
      config = c;
      renderMenus();
    }
  } catch (e) {
    console.error('Saved config error:', e);
  }

  if ('serviceWorker' in navigator) {
    try {
      swRegistration = await navigator.serviceWorker.register('./sw.js');
    } catch (e) {
      console.error('Service Worker error:', e);
    }
  }

  await loadConfig();
  updateOfflineStatus();
})();
