(function () {
  const tg = window.Telegram && window.Telegram.WebApp;
  if (tg) {
    tg.ready();
    tg.expand();
  }

  const btn = document.getElementById('btn');
  const out = document.getElementById('out');
  const err = document.getElementById('err');

  function showError(msg) {
    err.textContent = msg || '';
    err.hidden = !msg;
  }

  function fmtTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
  }

  btn.addEventListener('click', async function () {
    showError('');
    out.hidden = true;

    const initData = tg && tg.initData ? tg.initData : '';
    if (!initData) {
      showError('Откройте приложение из Telegram (кнопка мини-приложения). В браузере без Telegram данные недоступны.');
      return;
    }

    btn.disabled = true;
    try {
      const res = await fetch('/api/ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initData }),
      });
      const data = await res.json().catch(function () {
        return {};
      });
      if (!res.ok || !data.ok) {
        showError(data.error || 'Ошибка сервера');
        return;
      }

      const n = data.number;
      const reused = data.reused;
      const cool = data.cooldownEndsAt;

      out.innerHTML =
        '<span>ВАШ ТАЛОН</span>' +
        '<span class="num">№ ' +
        String(n) +
        '</span>' +
        (reused
          ? '<span style="display:block;margin-top:12px;font-size:0.85rem;font-weight:500;opacity:0.85">Тот же номер до ' +
            fmtTime(cool) +
            '</span>'
          : '');
      out.hidden = false;

      if (tg && tg.HapticFeedback) {
        tg.HapticFeedback.notificationOccurred('success');
      }
    } catch (e) {
      showError('Нет сети или сервер недоступен');
    } finally {
      btn.disabled = false;
    }
  });
})();
