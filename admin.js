
const API_URL = 'https://script.google.com/macros/s/AKfycbxN_R6qZciLizddQiP3qv5LU4n1bPoAzwrc-uXQXZ0c0XTnnnNQs_wEfCVoGaFGvWe40Q/exec';

const $ = id => document.getElementById(id);

let token = '';
let data = { menus: [], colors: [], logs: [] };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;',
  '"': '&quot;', "'": '&#39;'
}[c]));

async function get(action, params = {}) {
  return new Promise((resolve, reject) => {
    const cb = 'cb_' + Math.random().toString(36).slice(2);
    const script = document.createElement('script');

    const timer = setTimeout(() => {
      clean();
      reject(new Error('通信がタイムアウトしました'));
    }, 20000);

    function clean() {
      clearTimeout(timer);
      delete window[cb];
      script.remove();
    }

    window[cb] = result => {
      clean();
      resolve(result);
    };

    script.onerror = () => {
      clean();
      reject(new Error('GASとの通信に失敗しました'));
    };

    script.src = API_URL + '?' + new URLSearchParams({
      action, callback: cb, ...params
    });

    document.body.appendChild(script);
  });
}

async function post(body) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) throw new Error('通信に失敗しました');
  return response.json();
}

async function login() {
  const password = $('password').value.trim();

  if (!password) {
    $('loginError').textContent = 'パスワードを入力してください';
    return;
  }

  $('login').disabled = true;
  $('login').textContent = '確認中...';
  $('loginError').textContent = '';

  try {
    const result = await get('adminLogin', { password });

    if (!result.ok) throw new Error(result.error || 'ログインできません');

    token = result.token;
    $('loginPanel').hidden = true;
    $('dashboard').hidden = false;

    await refresh();

  } catch (error) {
    token = '';
    $('loginError').textContent = error.message;
    $('dashboard').hidden = true;
    $('loginPanel').hidden = false;

  } finally {
    $('login').disabled = false;
    $('login').textContent = 'ログイン';
  }
}

async function refresh() {
  const result = await get('adminData', { token });
  if (!result.ok) throw new Error(result.error || 'データ取得に失敗しました');

  data = {
    menus: (result.menus || []).map(m => ({
      ...m,
      color_count: Number(m.color_count) === 2 ? 2 : 1
    })),
    colors: result.colors || [],
    logs: result.logs || []
  };

  renderMenus();
  renderColors();
  renderStats();
}

function renderMenus() {
  $('menusEditor').innerHTML = data.menus.map((m, i) => `
    <article class="edit-row">
      <label>日本語
        <input data-k="name_ja" data-i="${i}" value="${esc(m.name_ja)}">
      </label>

      <label>英語
        <input data-k="name_en" data-i="${i}" value="${esc(m.name_en)}">
      </label>

      <label>表示順
        <input type="number" data-k="sort" data-i="${i}" value="${esc(m.sort)}">
      </label>

      <label>使用する色の数
        <select data-k="color_count" data-i="${i}">
          <option value="1" ${m.color_count === 1 ? 'selected' : ''}>1色</option>
          <option value="2" ${m.color_count === 2 ? 'selected' : ''}>2色</option>
        </select>
      </label>

      <label class="check">
        <input type="checkbox" data-k="active" data-i="${i}"
          ${m.active === true || String(m.active) === 'true' ? 'checked' : ''}>
        表示する
      </label>

      <div class="wide">
        <label>作品写真</label>
        <div class="photo-area">
          <img class="photo-preview"
            src="${esc(m.image_url || '')}"
            alt="作品写真"
            onerror="this.style.display='none'"
            onload="this.style.display='block'">

          <div class="photo-actions">
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif"
              data-upload-file="${i}" hidden>
            <button type="button" data-select-image="${i}">写真を選ぶ・変更</button>
            <button type="button" class="secondary" data-clear-image="${i}">写真を外す</button>
            <div class="upload-status" id="uploadStatus${i}"></div>
          </div>
        </div>

        <input type="hidden" data-k="image_url" data-i="${i}"
          value="${esc(m.image_url || '')}">
      </div>

      <button type="button" class="danger" data-remove-menu="${i}">作品を削除</button>
    </article>
  `).join('');
}

function renderColors() {
  $('colorsEditor').innerHTML = data.colors.map((c, i) => `
    <article class="edit-row">
      <label>日本語
        <input data-color-k="name_ja" data-i="${i}" value="${esc(c.name_ja)}">
      </label>

      <label>英語
        <input data-color-k="name_en" data-i="${i}" value="${esc(c.name_en)}">
      </label>

      <label>色コード
        <input data-color-k="hex" data-i="${i}" type="color" value="${esc(c.hex || '#ff6699')}">
      </label>

      <label>表示順
        <input data-color-k="sort" data-i="${i}" type="number" value="${esc(c.sort)}">
      </label>

      <label class="check">
        <input type="checkbox" data-color-k="active" data-i="${i}"
          ${c.active === true || String(c.active) === 'true' ? 'checked' : ''}>
        表示する
      </label>

      <button type="button" class="danger" data-remove-color="${i}">削除</button>
    </article>
  `).join('');
}

function renderStats() {
  const logs = data.logs || [];
  const counts = {};

  logs.forEach(x => {
    const name = x.menu_ja || '不明';
    counts[name] = (counts[name] || 0) + 1;
  });

  $('statsSummary').textContent =
    `選択記録：${logs.length}件 ／ ` +
    Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(x => x[0] + ' ' + x[1] + '件').join('、');

  $('logsTable').innerHTML =
    '<tr><th>日時</th><th>作品</th><th>1色目</th><th>2色目</th><th>端末</th></tr>' +
    logs.slice(-200).reverse().map(x => `
      <tr>
        <td>${esc(x.timestamp)}</td>
        <td>${esc(x.menu_ja)}</td>
        <td>${esc(x.color_ja)}</td>
        <td>${esc(x.color2_ja || '')}</td>
        <td>${esc(x.device_id)}</td>
      </tr>
    `).join('');
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.split(',')[1]);
    };

    reader.onerror = () => reject(new Error('写真を読み込めません'));
    reader.readAsDataURL(file);
  });
}

async function uploadImage(index, file) {
  const status = $('uploadStatus' + index);

  if (!file) return;

  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

  if (!allowed.includes(file.type)) {
    status.textContent = 'JPEG、PNG、WEBP、GIFを選択してください';
    return;
  }

  if (file.size > 3 * 1024 * 1024) {
    status.textContent = '写真は3MB以下にしてください';
    return;
  }

  status.textContent = '写真をアップロード中...';

  try {
    const base64 = await readFileAsBase64(file);

    const result = await post({
      action: 'uploadImage',
      token,
      fileName: file.name,
      mimeType: file.type,
      base64
    });

    if (!result.ok) {
      throw new Error(result.error || 'アップロードに失敗しました');
    }

    data.menus[index].image_url = result.imageUrl;

    renderMenus();

    const newStatus = $('uploadStatus' + index);
    if (newStatus) {
      newStatus.textContent = '写真を登録しました。最後に「変更を保存」を押してください。';
    }

  } catch (error) {
    status.textContent = '失敗：' + error.message;
  }
}

async function saveAll() {
  const status = $('saveStatus');
  status.textContent = '保存中...';

  try {
    const result = await post({
      action: 'adminSave',
      token,
      data: {
        menus: data.menus,
        colors: data.colors
      }
    });

    if (!result.ok) throw new Error(result.error || '保存に失敗しました');

    status.textContent = '保存しました！';

    await refresh();

  } catch (error) {
    status.textContent = '保存失敗：' + error.message;
  }
}

function saveColorsOnly() {
  saveAll().then(() => {
    $('colorSaveStatus').textContent = $('saveStatus').textContent;
  });
}

function downloadCSV() {
  const rows = [
    ['日時', '作品', '1色目', '2色目', '端末'],
    ...(data.logs || []).map(x => [
      x.timestamp,
      x.menu_ja,
      x.color_ja,
      x.color2_ja || '',
      x.device_id
    ])
  ];

  const csv = '\uFEFF' + rows.map(row =>
    row.map(value =>
      '"' + String(value ?? '').replace(/"/g, '""') + '"'
    ).join(',')
  ).join('\n');

  const url = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv;charset=utf-8' })
  );

  const a = document.createElement('a');
  a.href = url;
  a.download = 'SHULab_選択履歴.csv';
  a.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bindEvents() {
  $('login').addEventListener('click', login);

  $('password').addEventListener('keydown', e => {
    if (e.key === 'Enter') login();
  });

  document.addEventListener('input', e => {
    const i = Number(e.target.dataset.i);

    if (e.target.dataset.k && data.menus[i]) {
      data.menus[i][e.target.dataset.k] = e.target.value;
    }

    if (e.target.dataset.colorK && data.colors[i]) {
      data.colors[i][e.target.dataset.colorK] = e.target.value;
    }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    const i = Number(t.dataset.i);

    if (t.dataset.k === 'active' && data.menus[i]) {
      data.menus[i].active = t.checked;
    }

    if (t.dataset.k === 'color_count' && data.menus[i]) {
      data.menus[i].color_count = Number(t.value) === 2 ? 2 : 1;
    }

    if (t.dataset.colorK === 'active' && data.colors[i]) {
      data.colors[i].active = t.checked;
    }

    if (t.dataset.uploadFile !== undefined) {
      uploadImage(Number(t.dataset.uploadFile), t.files[0]);
      t.value = '';
    }
  });

  document.addEventListener('click', e => {
    const t = e.target;

    if (t.dataset.selectImage !== undefined) {
      const i = Number(t.dataset.selectImage);
      document.querySelector(`[data-upload-file="${i}"]`).click();
    }

    if (t.dataset.clearImage !== undefined) {
      const i = Number(t.dataset.clearImage);
      data.menus[i].image_url = '';
      renderMenus();
    }

    if (t.dataset.removeMenu !== undefined) {
      data.menus.splice(Number(t.dataset.removeMenu), 1);
      renderMenus();
    }

    if (t.dataset.removeColor !== undefined) {
      data.colors.splice(Number(t.dataset.removeColor), 1);
      renderColors();
    }
  });

  $('addMenu').addEventListener('click', () => {
    data.menus.push({
      id: 'menu_' + Date.now(),
      name_ja: '新しいメニュー',
      name_en: 'New menu',
      description_ja: '',
      description_en: '',
      image_url: '',
      sort: data.menus.length + 1,
      color_count: 1,
      active: true
    });

    renderMenus();
  });

  $('addColor').addEventListener('click', () => {
    data.colors.push({
      id: 'color_' + Date.now(),
      name_ja: '新しい色',
      name_en: 'New color',
      hex: '#ff6699',
      sort: data.colors.length + 1,
      active: true
    });

    renderColors();
  });

  $('save').addEventListener('click', saveAll);
  $('saveColors').addEventListener('click', saveColorsOnly);

  document.querySelectorAll('.tabs button').forEach(button => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
      button.classList.add('active');

      ['menus', 'colors', 'stats'].forEach(key => {
        $(key + 'Tab').hidden = key !== button.dataset.tab;
      });
    });
  });

  $('refreshStats').addEventListener('click', async () => {
    try {
      await refresh();
    } catch (error) {
      alert(error.message);
    }
  });

  $('csv').addEventListener('click', downloadCSV);

  $('logout').addEventListener('click', () => {
    token = '';
    location.reload();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  $('dashboard').hidden = true;
  $('loginPanel').hidden = false;
  console.log('SHULab管理画面 起動');
});
