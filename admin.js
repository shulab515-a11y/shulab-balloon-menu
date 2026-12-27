
const API_URL = 'https://script.google.com/macros/s/AKfycbxN_R6qZciLizddQiP3qv5LU4n1bPoAzwrc-uXQXZ0c0XTnnnNQs_wEfCVoGaFGvWe40Q/exec';

const $ = id => document.getElementById(id);

let token = '';
let data = { menus: [], colors: [], logs: [] };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

function showError(message) {
  const el = $('loginError');
  if (el) el.textContent = message;
}

async function get(action, params = {}) {
  return new Promise((resolve, reject) => {
    const cb = 'cb_' + Math.random().toString(36).slice(2);
    const script = document.createElement('script');

    const timer = setTimeout(() => {
      clean();
      reject(new Error('通信がタイムアウトしました。GASの設定を確認してください。'));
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
      reject(new Error('GASとの通信に失敗しました。'));
    };

    const query = new URLSearchParams({
      action,
      callback: cb,
      ...params
    });

    script.src = API_URL + '?' + query.toString();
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

  if (!response.ok) {
    throw new Error('保存通信に失敗しました。');
  }

  return response.json();
}

async function login() {
  const password = $('password');

  if (!password || !password.value.trim()) {
    showError('パスワードを入力してください。');
    return;
  }

  const button = $('login');
  if (button) {
    button.disabled = true;
    button.textContent = '確認中...';
  }

  showError('');

  try {
    const result = await get('adminLogin', {
      password: password.value
    });

    if (!result || !result.ok) {
      throw new Error(result?.error || 'ログインできませんでした。');
    }

    if (!result.token) {
      throw new Error('認証トークンを取得できませんでした。');
    }

    token = result.token;

    $('loginPanel').hidden = true;
    $('dashboard').hidden = false;

    await refresh();

  } catch (error) {
    showError(error.message || 'ログインに失敗しました。');
    token = '';
    if ($('dashboard')) $('dashboard').hidden = true;
    if ($('loginPanel')) $('loginPanel').hidden = false;

  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = 'ログイン';
    }
  }
}

async function refresh() {
  const result = await get('adminData', { token });

  if (!result || !result.ok) {
    throw new Error(result?.error || '管理データを取得できません。');
  }

  data = {
    menus: result.menus || [],
    colors: result.colors || [],
    logs: result.logs || []
  };

  renderMenus();
  renderColors();
  renderStats();
}

function renderMenus() {
  const editor = $('menusEditor');
  if (!editor) return;

  editor.innerHTML = data.menus.map((menu, i) => `
    <article class="edit-row">
      <label>日本語
        <input data-k="name_ja" data-i="${i}" value="${esc(menu.name_ja)}">
      </label>
      <label>英語
        <input data-k="name_en" data-i="${i}" value="${esc(menu.name_en)}">
      </label>
      <label>写真URL
        <input data-k="image_url" data-i="${i}" value="${esc(menu.image_url)}" placeholder="https://...">
      </label>
      <label>表示順
        <input type="number" data-k="sort" data-i="${i}" value="${esc(menu.sort)}">
      </label>
      <label class="check">
        <input type="checkbox" data-k="active" data-i="${i}" ${menu.active === true || String(menu.active) === 'true' ? 'checked' : ''}>
        表示する
      </label>
      <button type="button" data-remove-menu="${i}" class="danger">削除</button>
    </article>
  `).join('');
}

function renderColors() {
  const editor = $('colorsEditor');
  if (!editor) return;

  editor.innerHTML = data.colors.map((color, i) => `
    <article class="edit-row color-edit">
      <label>日本語
        <input data-color-k="name_ja" data-i="${i}" value="${esc(color.name_ja)}">
      </label>
      <label>英語
        <input data-color-k="name_en" data-i="${i}" value="${esc(color.name_en)}">
      </label>
      <label>色コード
        <input data-color-k="hex" data-i="${i}" value="${esc(color.hex)}" type="color">
      </label>
      <label>表示順
        <input data-color-k="sort" data-i="${i}" type="number" value="${esc(color.sort)}">
      </label>
      <label class="check">
        <input type="checkbox" data-color-k="active" data-i="${i}" ${color.active === true || String(color.active) === 'true' ? 'checked' : ''}>
        表示する
      </label>
      <button type="button" data-remove-color="${i}" class="danger">削除</button>
    </article>
  `).join('');
}

function renderStats() {
  const logs = data.logs || [];

  if ($('statsSummary')) {
    const counts = {};

    logs.forEach(item => {
      const name = item.menu_ja || '不明';
      counts[name] = (counts[name] || 0) + 1;
    });

    $('statsSummary').textContent =
      `選択記録：${logs.length}件 ／ ` +
      Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .map(item => item[0] + ' ' + item[1] + '件')
        .join('、');
  }

  if ($('logsTable')) {
    $('logsTable').innerHTML =
      '<tr><th>日時</th><th>作品</th><th>色</th><th>端末</th></tr>' +
      logs.slice(-200).reverse().map(item => `
        <tr>
          <td>${esc(item.timestamp)}</td>
          <td>${esc(item.menu_ja)}</td>
          <td>${esc(item.color_ja)}</td>
          <td>${esc(item.device_id)}</td>
        </tr>
      `).join('');
  }
}

function bindEvents() {
  if ($('login')) {
    $('login').addEventListener('click', login);
  }

  if ($('password')) {
    $('password').addEventListener('keydown', event => {
      if (event.key === 'Enter') login();
    });
  }

  document.addEventListener('input', event => {
    const target = event.target;
    const i = Number(target.dataset.i);

    if (target.dataset.k && data.menus[i]) {
      data.menus[i][target.dataset.k] = target.value;
    }

    if (target.dataset.colorK && data.colors[i]) {
      data.colors[i][target.dataset.colorK] = target.value;
    }
  });

  document.addEventListener('change', event => {
    const target = event.target;
    const i = Number(target.dataset.i);

    if (target.dataset.k === 'active' && data.menus[i]) {
      data.menus[i].active = target.checked;
    }

    if (target.dataset.colorK === 'active' && data.colors[i]) {
      data.colors[i].active = target.checked;
    }
  });

  document.addEventListener('click', event => {
    const target = event.target;

    if (target.dataset.removeMenu !== undefined) {
      data.menus.splice(Number(target.dataset.removeMenu), 1);
      renderMenus();
    }

    if (target.dataset.removeColor !== undefined) {
      data.colors.splice(Number(target.dataset.removeColor), 1);
      renderColors();
    }
  });

  if ($('addMenu')) {
    $('addMenu').addEventListener('click', () => {
      data.menus.push({
        id: 'menu_' + Date.now(),
        name_ja: '新しいメニュー',
        name_en: 'New menu',
        description_ja: '',
        description_en: '',
        image_url: '',
        sort: data.menus.length + 1,
        active: true
      });
      renderMenus();
    });
  }

  if ($('addColor')) {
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
  }

  if ($('save')) {
    $('save').addEventListener('click', async () => {
      const status = $('saveStatus');

      try {
        status.textContent = '保存中...';

        const result = await post({
          action: 'adminSave',
          token,
          data: {
            menus: data.menus,
            colors: data.colors
          }
        });

        if (!result || !result.ok) {
          throw new Error(result?.error || '保存できませんでした。');
        }

        status.textContent = '保存しました。';
        await refresh();

      } catch (error) {
        status.textContent = '保存失敗：' + error.message;
      }
    });
  }

  document.querySelectorAll('.tabs button').forEach(button => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.tabs button').forEach(item => {
        item.classList.remove('active');
      });

      button.classList.add('active');

      ['menus', 'colors', 'stats'].forEach(key => {
        const tab = $(key + 'Tab');
        if (tab) tab.hidden = key !== button.dataset.tab;
      });
    });
  });

  if ($('refreshStats')) {
    $('refreshStats').addEventListener('click', async () => {
      try {
        await refresh();
      } catch (error) {
        alert(error.message);
      }
    });
  }

  if ($('csv')) {
    $('csv').addEventListener('click', () => {
      const rows = [
        ['日時', '作品', '色', '端末'],
        ...(data.logs || []).map(item => [
          item.timestamp,
          item.menu_ja,
          item.color_ja,
          item.device_id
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

      const link = document.createElement('a');
      link.href = url;
      link.download = 'SHULab_選択履歴.csv';
      link.click();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  if ($('logout')) {
    $('logout').addEventListener('click', () => {
      token = '';
      location.reload();
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  bindEvents();

  if ($('dashboard')) $('dashboard').hidden = true;
  if ($('loginPanel')) $('loginPanel').hidden = false;

  console.log('SHULab管理画面 JavaScript 読み込み完了');
});
