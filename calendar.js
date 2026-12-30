(() => {
  const state = {
    events: [],
    eventsLoaded: false,
    eventsPromise: null,
    currentDate: new Date(),
    selectedDateKey: '',
  };

  const els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHTML(value) {
    return String(value || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseEventDate(str) {
    if (!str) return null;
    const m = String(str).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  async function loadEvents() {
    if (state.eventsLoaded) return;
    if (state.eventsPromise) return state.eventsPromise;
    state.eventsPromise = (async () => {
      try {
        const json = await readProjectJson('./bandori_events.json');
        if (Array.isArray(json?.events)) {
          state.events = json.events
            .map((item) => ({
              ...item,
              parsedDate: parseEventDate(item.date),
            }))
            .filter((item) => item.parsedDate instanceof Date && !Number.isNaN(item.parsedDate.getTime()));
          state.eventsLoaded = true;
        }
      } catch (error) {
        console.warn('活动数据加载失败', error);
      } finally {
        state.eventsPromise = null;
      }
    })();
    return state.eventsPromise;
  }

  async function openCalendar() {
    globalThis.__upgradeBandoriDialogs?.();
    const today = new Date();
    state.currentDate = new Date(today.getFullYear(), today.getMonth(), 1);
    state.selectedDateKey = formatDateKey(today);
    const loading = !state.eventsLoaded && loadEvents();
    renderCalendar();
    // Material 在注册时会接管已有的 open 状态，慢速网络下首次点击也能打开。
    els.calendarModal.open = true;
    if (loading) {
      await loading;
      renderCalendar();
    }
  }

  function closeDialog(modal) {
    if (!modal) return;
    if (typeof modal.close === 'function') modal.close();
    else modal.open = false;
  }

  function closeCalendar() {
    closeDialog(els.calendarModal);
  }

  function openPoster(eventData) {
    globalThis.__upgradeBandoriDialogs?.();
    els.eventPosterTitle.textContent = eventData.event || '活动详情';
    els.eventPosterText.textContent = eventData.raw_text || '';
    const imageFile = String(eventData.image || '').trim();
    if (imageFile) {
      const nextSrc = `./images/${imageFile}`;
      if (els.eventPosterImage.getAttribute('src') !== nextSrc) {
        els.eventPosterImage.removeAttribute('src');
        els.eventPosterImage.src = nextSrc;
      }
      els.eventPosterImage.hidden = false;
    } else {
      els.eventPosterImage.hidden = true;
      els.eventPosterImage.removeAttribute('src');
    }
    els.eventPosterModal.open = true;
  }

  function closePoster() {
    closeDialog(els.eventPosterModal);
  }

  function renderSelectedDayEvents(dateKey, eventMap) {
    const dayEvents = eventMap.get(dateKey) || [];
    if (!dayEvents.length) {
      const current = state.currentDate;
      const year = current.getFullYear();
      const month = current.getMonth();
      const monthEventCount = state.events.filter(
        (item) => item.parsedDate.getFullYear() === year && item.parsedDate.getMonth() === month
      ).length;
      els.calendarEventList.innerHTML = `<div class="calendar-empty">本月有${monthEventCount}个活动</div>`;
      return;
    }

    els.calendarEventList.innerHTML = dayEvents
      .map((item, index) => {
        const eventKey = encodeURIComponent(JSON.stringify({
          event: item.event || '',
          date: item.date || '',
          image: item.image || '',
          raw_text: item.raw_text || '',
        }));
        const official = Number(item.offical) === 1;
        return `
          <button class="calendar-event-item ${official ? 'official' : ''}" type="button" data-event-key="${eventKey}" data-date="${escapeHTML(dateKey)}">
            <md-ripple></md-ripple>
            <md-focus-ring></md-focus-ring>
            <div class="calendar-event-date">${escapeHTML(dateKey)}</div>
            <div class="calendar-event-name">${escapeHTML(item.event || '未命名活动')}</div>
            <div class="calendar-event-text">${escapeHTML(item.raw_text || '')}</div>
          </button>
        `;
      })
      .join('');
  }

  function renderCalendar() {
    const current = state.currentDate;
    const year = current.getFullYear();
    const month = current.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startWeekday = firstDay.getDay();
    const totalDays = lastDay.getDate();

    els.calendarTitle.textContent = `${year}年${month + 1}月 活动日历`;

    const eventMap = new Map();
    state.events.forEach((item) => {
      const key = formatDateKey(item.parsedDate);
      if (!eventMap.has(key)) eventMap.set(key, []);
      eventMap.get(key).push(item);
    });

    const weekLabels = ['日', '一', '二', '三', '四', '五', '六'];
    const cells = weekLabels.map((w) => `<div class="calendar-weekday">${w}</div>`);

    for (let i = 0; i < startWeekday; i += 1) {
      cells.push('<div class="calendar-cell empty"></div>');
    }

    const todayKey = formatDateKey(new Date());
    for (let day = 1; day <= totalDays; day += 1) {
      const date = new Date(year, month, day);
      const key = formatDateKey(date);
      const events = eventMap.get(key) || [];
      const officialCount = events.filter((item) => Number(item.offical) === 1).length;
      const normalCount = events.length - officialCount;
      const selected = state.selectedDateKey === key ? 'selected' : '';
      const todayClass = key === todayKey ? 'today' : '';
      const dotsHtml = (normalCount > 0 || officialCount > 0)
        ? `<span class="calendar-dot-row">
             ${normalCount > 0 ? `<span class="calendar-dot">${normalCount}</span>` : ''}
             ${officialCount > 0 ? `<span class="calendar-dot official-dot">${officialCount}</span>` : ''}
           </span>`
        : '';
      const ariaCurrent = todayClass ? ' aria-current="date"' : '';
      cells.push(`
        <button class="calendar-cell ${events.length ? 'has-event' : ''} ${selected} ${todayClass}" type="button" data-date="${key}" aria-pressed="${selected ? 'true' : 'false'}"${ariaCurrent}>
          <md-ripple></md-ripple>
          <md-focus-ring></md-focus-ring>
          <span class="calendar-day">${day}</span>
          ${dotsHtml}
        </button>
      `);
    }

    els.calendarGrid.innerHTML = cells.join('');

    if (!state.eventsLoaded) {
      const message = state.eventsPromise ? '正在加载活动数据…' : '活动数据加载失败，请重新打开日历重试。';
      els.calendarEventList.innerHTML = `<div class="calendar-empty">${message}</div>`;
      return;
    }

    const monthEvents = state.events.filter(
      (item) => item.parsedDate.getFullYear() === year && item.parsedDate.getMonth() === month
    );
    const monthHasAnyEvent = monthEvents.length > 0;

    if (!monthHasAnyEvent) {
      els.calendarEventList.innerHTML = '<div class="calendar-empty">本月暂无活动</div>';
      return;
    }

    const selectedIsCurrentMonth = state.selectedDateKey && state.selectedDateKey.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`);
    if (!selectedIsCurrentMonth) {
      state.selectedDateKey = '';
    }

    renderSelectedDayEvents(state.selectedDateKey, eventMap);
  }

  function bindEvents() {
    els.calendarToggleBtn?.addEventListener('click', openCalendar);
    els.calendarModalClose?.addEventListener('click', closeCalendar);

    els.calendarPrevBtn?.addEventListener('click', () => {
      state.currentDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth() - 1, 1);
      renderCalendar();
    });

    els.calendarNextBtn?.addEventListener('click', () => {
      state.currentDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth() + 1, 1);
      renderCalendar();
    });

    els.calendarEventList?.addEventListener('click', (e) => {
      const item = e.target.closest('.calendar-event-item');
      if (!item) return;
      const rawKey = item.getAttribute('data-event-key');
      if (!rawKey) return;
      let parsed;
      try {
        parsed = JSON.parse(decodeURIComponent(rawKey));
      } catch (err) {
        return;
      }
      const eventData = state.events.find((ev) =>
        (ev.event || '') === parsed.event &&
        (ev.date || '') === parsed.date &&
        (ev.image || '') === parsed.image &&
        (ev.raw_text || '') === parsed.raw_text
      );
      if (eventData) openPoster(eventData);
    });

    els.calendarGrid?.addEventListener('click', (e) => {
      const cell = e.target.closest('.calendar-cell');
      if (!cell) return;
      const dateKey = cell.getAttribute('data-date');
      if (!dateKey) return;
      state.selectedDateKey = dateKey;
      renderCalendar();
    });

    els.eventPosterClose?.addEventListener('click', closePoster);
    els.eventPosterImage?.addEventListener('error', () => {
      els.eventPosterImage.hidden = true;
    });
  }

  async function init() {
    els.calendarToggleBtn = $('calendarToggleBtn');
    els.calendarModal = $('calendarModal');
    els.calendarModalClose = $('calendarModalClose');
    els.calendarPrevBtn = $('calendarPrevBtn');
    els.calendarNextBtn = $('calendarNextBtn');
    els.calendarTitle = $('calendarTitle');
    els.calendarGrid = $('calendarGrid');
    els.calendarEventList = $('calendarEventList');
    els.eventPosterModal = $('eventPosterModal');
    els.eventPosterClose = $('eventPosterClose');
    els.eventPosterTitle = $('eventPosterTitle');
    els.eventPosterImage = $('eventPosterImage');
    els.eventPosterText = $('eventPosterText');

    bindEvents();
    globalThis.openBandoriCalendar = openCalendar;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
