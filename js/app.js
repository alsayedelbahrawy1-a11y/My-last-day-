/**
 * Your Last Day — Main UI Controller
 * Manages:
 *   - Two-Step Daily Workflow (Plan -> End-of-Day Review)
 *   - Priority-weighted tasks, study pages, bonus tasks & daily reflections
 *   - Full Analytics Dashboard (KPIs, Heatmap, Weekly & Monthly Charts)
 *   - Searchable Study Journal, Day Inspector Modal, JSON Backup & Theme
 */
(function (global) {
  'use strict';

  const S = global.YLD.Storage;
  const C = global.YLD.Charts;

  const state = {
    store: S.loadStore(),
    activeView: 'today',
    selectedDate: S.getTodayKey(),
    activeStep: 'plan',
    analyticsWeekStart: S.getMondayOfWeek(S.getTodayKey()),
    analyticsMonthYear: new Date().getFullYear(),
    analyticsMonthIndex: new Date().getMonth(),
    inspectorDate: null,
  };

  /* ==================== HELPERS ==================== */
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 2700);
  }

  function formatUnitLabel(unit, count) {
    if (unit === 'none' || !unit) return '';
    if (count === 1) {
      const singular = {
        pages: 'page',
        lectures: 'lecture',
        questions: 'question',
        chapters: 'chapter',
        mins: 'min',
      };
      return singular[unit] || unit;
    }
    return unit;
  }

  function priorityLabel(p) {
    if (p === 'high') return 'High · 3×';
    if (p === 'low') return 'Low · 1×';
    return 'Medium · 2×';
  }

  function getCurrentDayData() {
    return S.getDay(state.store, state.selectedDate);
  }

  function commitDayData(dayData) {
    S.upsertDay(state.store, dayData);
    updateSidebarQuickStats();
  }

  /* ==================== THEME ==================== */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    S.saveTheme(theme);
    const label = document.getElementById('theme-toggle-label');
    if (label) {
      label.textContent = theme === 'dark' ? 'Vanilla Latte Mode' : 'Dark Teal Mode';
    }
  }

  /* ==================== SIDEBAR & NAVIGATION ==================== */
  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-overlay').classList.remove('visible');
  }

  function switchView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    const targetView = document.getElementById(`view-${viewName}`);
    if (targetView) targetView.classList.add('active');

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    closeMobileSidebar();
    C.hideTooltip();

    if (viewName === 'today') renderTodayView();
    if (viewName === 'analytics') renderAnalyticsView();
    if (viewName === 'history') renderHistoryView();
  }

  function updateSidebarQuickStats() {
    const todayMetrics = S.calculateDayMetrics(S.getDay(state.store, S.getTodayKey()));
    const streaks = S.calculateStreaks(state.store);
    const lifetime = S.getLifetimeStats(state.store);

    document.getElementById('sidebar-today-score').textContent = `${todayMetrics.finalScore}%`;
    document.getElementById('sidebar-streak-val').textContent = `${streaks.current}d`;
    document.getElementById('sidebar-pages-total').textContent = lifetime.totalPages.toLocaleString();
  }

  /* ==================== VIEW 1: DAILY WORKSPACE ==================== */
  function selectDate(dateKey, preferredStep) {
    state.selectedDate = dateKey;
    const day = getCurrentDayData();
    if (preferredStep) {
      state.activeStep = preferredStep;
    } else {
      state.activeStep = day.reviewed ? 'review' : 'plan';
    }
    renderTodayView();
  }

  function switchStep(step) {
    state.activeStep = step;
    document.getElementById('step-plan-btn').classList.toggle('active', step === 'plan');
    document.getElementById('step-review-btn').classList.toggle('active', step === 'review');
    document.getElementById('panel-plan').classList.toggle('active', step === 'plan');
    document.getElementById('panel-review').classList.toggle('active', step === 'review');

    if (step === 'plan') {
      renderPlanList();
    } else {
      renderReviewPanel();
    }
  }

  function updateMiniStats(day) {
    const m = S.calculateDayMetrics(day);
    document.getElementById('mini-planned-tasks').textContent = String(m.totalTasks);
    document.getElementById('mini-target-pages').textContent =
      m.plannedPages > 0 ? `${m.plannedPages} pg` : '—';
    document.getElementById('mini-total-weight').textContent = `${m.totalWeight} pts`;
    document.getElementById('mini-live-score').textContent = `${m.finalScore}%`;

    const badge = document.getElementById('day-status-badge');
    if (day.reviewed) {
      badge.textContent = `Reviewed · Grade ${m.grade}`;
      badge.classList.add('reviewed');
    } else if (day.tasks.length > 0) {
      badge.textContent = 'Planned · Awaiting Review';
      badge.classList.remove('reviewed');
    } else {
      badge.textContent = 'Planning';
      badge.classList.remove('reviewed');
    }
  }

  function renderTodayView() {
    const day = getCurrentDayData();
    document.getElementById('today-date-label').textContent = S.formatDisplayDate(state.selectedDate);
    document.getElementById('today-date-picker').value = state.selectedDate;

    updateMiniStats(day);
    switchStep(state.activeStep);
    updateSidebarQuickStats();
  }

  /* ---- STEP 1: PLAN LIST ---- */
  function renderPlanList() {
    const day = getCurrentDayData();
    const listEl = document.getElementById('plan-tasks-list');
    const emptyEl = document.getElementById('plan-empty-state');

    if (day.tasks.length === 0) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    listEl.innerHTML = day.tasks
      .map((task) => {
        const hasTarget = task.unit !== 'none' && Number(task.targetPages) > 0;
        const targetBadge = hasTarget
          ? `<span class="pages-badge">Target: ${task.targetPages} ${escapeHtml(formatUnitLabel(task.unit, task.targetPages))}</span>`
          : `<span class="pages-badge">Target: 0–100%</span>`;

        const subjectHtml = task.subject
          ? `<span class="subject-tag">${escapeHtml(task.subject)}</span>`
          : '';

        return `
          <div class="plan-task-item" data-task-id="${escapeHtml(task.id)}">
            <div class="task-main-col">
              <div class="task-title-line">
                <span class="task-title-text">${escapeHtml(task.title)}</span>
                ${subjectHtml}
              </div>
              <div class="task-meta-line">
                <span class="priority-badge priority-${escapeHtml(task.priority)}">${priorityLabel(task.priority)}</span>
                ${targetBadge}
              </div>
            </div>
            <div class="task-actions">
              <button class="delete-btn" data-action="delete-task" data-id="${escapeHtml(task.id)}" title="Remove task">Remove</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* ---- STEP 2: END-OF-DAY REVIEW ---- */
  function updateReviewHeroOnly(day) {
    const m = S.calculateDayMetrics(day);
    document.getElementById('review-score-value').textContent = `${m.finalScore}%`;
    document.getElementById('review-grade-badge').textContent = m.grade;
    document.getElementById('review-grade-label').textContent = m.gradeLabel;
    document.getElementById('review-score-bar').style.width = `${m.finalScore}%`;

    const pagesText =
      m.plannedPages > 0 || m.bonusPages > 0
        ? `${m.completedPlannedPages} / ${m.plannedPages} planned pages${m.bonusPages > 0 ? ` (+${m.bonusPages} bonus)` : ''}`
        : `${m.completedTasksCount} / ${m.totalTasks} tasks completed`;
    document.getElementById('review-pages-summary').textContent = pagesText;

    document.getElementById('review-score-breakdown').textContent =
      `Planned: ${m.plannedScore}% · Bonus Boost: +${m.bonusBoost}% (${m.bonusCount} bonus)`;

    updateMiniStats(day);
  }

  function renderReviewPanel() {
    const day = getCurrentDayData();
    updateReviewHeroOnly(day);

    const banner = document.getElementById('reviewed-banner');
    const saveBtn = document.getElementById('save-day-btn');
    if (day.reviewed) {
      banner.classList.remove('hidden');
      const timeStr = day.reviewedAt
        ? new Date(day.reviewedAt).toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })
        : '';
      document.getElementById('reviewed-timestamp').textContent = timeStr ? `Saved ${timeStr}` : '';
      saveBtn.textContent = 'Update Saved Review';
    } else {
      banner.classList.add('hidden');
      saveBtn.textContent = 'Lock In & Save Day';
    }

    const listEl = document.getElementById('review-tasks-list');
    const emptyEl = document.getElementById('review-empty-state');

    if (day.tasks.length === 0) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
    } else {
      emptyEl.classList.add('hidden');
      listEl.innerHTML = day.tasks
        .map((task) => {
          const pct = S.getTaskCompletionPct(task);
          const hasTarget = task.unit !== 'none' && Number(task.targetPages) > 0;
          const unitStr = formatUnitLabel(task.unit, task.targetPages);
          const subjectHtml = task.subject
            ? `<span class="subject-tag">${escapeHtml(task.subject)}</span>`
            : '';

          let progressControlsHtml = '';
          if (hasTarget) {
            const halfVal = Math.round(task.targetPages / 2);
            progressControlsHtml = `
              <div class="review-progress-controls">
                <div class="pages-done-group">
                  <label class="muted-small" style="margin:0;" for="done-${escapeHtml(task.id)}">Done:</label>
                  <input
                    id="done-${escapeHtml(task.id)}"
                    type="number"
                    min="0"
                    max="9999"
                    class="pages-done-input"
                    data-role="pages-done"
                    data-id="${escapeHtml(task.id)}"
                    value="${Number(task.completedPages) || 0}"
                  />
                  <span class="pages-badge">/ ${task.targetPages} ${escapeHtml(unitStr)}</span>
                </div>
                <div class="quick-pct-btns">
                  <button type="button" class="quick-chip" data-action="quick-pages" data-id="${escapeHtml(task.id)}" data-val="0">0</button>
                  <button type="button" class="quick-chip" data-action="quick-pages" data-id="${escapeHtml(task.id)}" data-val="${halfVal}">Half (${halfVal})</button>
                  <button type="button" class="quick-chip" data-action="quick-pages" data-id="${escapeHtml(task.id)}" data-val="${task.targetPages}">All (${task.targetPages})</button>
                </div>
              </div>
            `;
          } else {
            progressControlsHtml = `
              <div class="review-progress-controls">
                <div class="slider-wrap">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    data-role="pct-slider"
                    data-id="${escapeHtml(task.id)}"
                    value="${pct}"
                  />
                </div>
                <div class="quick-pct-btns">
                  <button type="button" class="quick-chip" data-action="quick-pct" data-id="${escapeHtml(task.id)}" data-val="0">0%</button>
                  <button type="button" class="quick-chip" data-action="quick-pct" data-id="${escapeHtml(task.id)}" data-val="50">50%</button>
                  <button type="button" class="quick-chip" data-action="quick-pct" data-id="${escapeHtml(task.id)}" data-val="100">100%</button>
                </div>
              </div>
            `;
          }

          return `
            <div class="review-task-card" data-review-card="${escapeHtml(task.id)}">
              <div class="review-task-header">
                <div class="task-main-col">
                  <div class="task-title-line">
                    <span class="task-title-text">${escapeHtml(task.title)}</span>
                    ${subjectHtml}
                  </div>
                  <div class="task-meta-line">
                    <span class="priority-badge priority-${escapeHtml(task.priority)}">${priorityLabel(task.priority)}</span>
                  </div>
                </div>
                <span class="review-pct-badge ${pct >= 100 ? 'complete' : ''}" data-role="pct-badge">${pct}%</span>
              </div>
              ${progressControlsHtml}
              <input
                type="text"
                class="task-note-input"
                data-role="actual-note"
                data-id="${escapeHtml(task.id)}"
                value="${escapeHtml(task.actualNote || '')}"
                placeholder="What did you actually accomplish on this task? (e.g., Finished up to p. 22, need to revise diagrams)"
              />
            </div>
          `;
        })
        .join('');
    }

    renderBonusList(day);
    document.getElementById('daily-reflection-input').value = day.reflection || '';
  }

  function renderBonusList(day) {
    const listEl = document.getElementById('bonus-tasks-list');
    if (day.bonusTasks.length === 0) {
      listEl.innerHTML = `<p class="hint-text" style="margin: 4px 0 0;">No bonus tasks logged yet.</p>`;
      return;
    }

    listEl.innerHTML = day.bonusTasks
      .map((b) => {
        const pagesPart = Number(b.pages) > 0 ? `<span class="pages-badge">+${b.pages} pages</span>` : '';
        const notePart = b.note ? `<div class="hint-text" style="margin-top:2px;">${escapeHtml(b.note)}</div>` : '';
        return `
          <div class="bonus-item">
            <div class="task-main-col">
              <div class="task-title-line">
                <span class="bonus-badge">+5% BONUS</span>
                <span class="task-title-text">${escapeHtml(b.title)}</span>
                ${pagesPart}
              </div>
              ${notePart}
            </div>
            <button class="delete-btn" data-action="delete-bonus" data-id="${escapeHtml(b.id)}">Remove</button>
          </div>
        `;
      })
      .join('');
  }

  /* ==================== VIEW 2: ANALYTICS DASHBOARD ==================== */
  function renderAnalyticsView() {
    const todayKey = S.getTodayKey();
    const todayDay = S.getDay(state.store, todayKey);
    const todayMetrics = S.calculateDayMetrics(todayDay);

    const currentWeekStart = S.getMondayOfWeek(todayKey);
    const thisWeek = S.getWeekStats(state.store, currentWeekStart);
    const prevWeek = S.getWeekStats(state.store, S.addDays(currentWeekStart, -7));

    const now = new Date();
    const thisMonth = S.getMonthStats(state.store, now.getFullYear(), now.getMonth());
    const streaks = S.calculateStreaks(state.store);
    const lifetime = S.getLifetimeStats(state.store);

    document.getElementById('kpi-today-score').textContent = `${todayMetrics.finalScore}%`;
    document.getElementById('kpi-today-sub').textContent = todayDay.reviewed
      ? `Grade ${todayMetrics.grade} · ${todayMetrics.totalPagesDone} pages`
      : todayMetrics.totalTasks > 0
      ? `${todayMetrics.totalTasks} tasks planned`
      : 'Not planned yet';

    document.getElementById('kpi-week-avg').textContent = `${thisWeek.avgScore}%`;
    let weekDeltaText = `${thisWeek.loggedCount}/7 days logged`;
    if (prevWeek.loggedCount > 0 && thisWeek.loggedCount > 0) {
      const diff = thisWeek.avgScore - prevWeek.avgScore;
      const sign = diff >= 0 ? '↑' : '↓';
      weekDeltaText += ` · ${sign}${Math.abs(diff)}% vs last wk`;
    }
    document.getElementById('kpi-week-sub').textContent = weekDeltaText;

    document.getElementById('kpi-month-avg').textContent = `${thisMonth.avgScore}%`;
    document.getElementById('kpi-month-sub').textContent = `${thisMonth.totalPages} pages · ${thisMonth.loggedCount}d logged`;

    document.getElementById('kpi-streak').textContent = `${streaks.current}d`;
    document.getElementById('kpi-streak-sub').textContent = `Best: ${streaks.best}d (≥50% score)`;

    document.getElementById('kpi-total-pages').textContent = lifetime.totalPages.toLocaleString();
    document.getElementById('kpi-total-pages-sub').textContent = `${lifetime.reviewedDays} reviewed days`;

    C.renderHeatmap(
      document.getElementById('heatmap-container'),
      state.store,
      (dateKey) => openDayInspector(dateKey)
    );

    renderSelectedWeekChart();
    renderSelectedMonthChart();
  }

  function renderSelectedWeekChart() {
    const stats = S.getWeekStats(state.store, state.analyticsWeekStart);
    document.getElementById('weekly-range-label').textContent =
      `${S.formatShortDate(stats.weekStartKey)} — ${S.formatShortDate(stats.weekEndKey)}`;

    C.renderWeeklyChart(
      document.getElementById('weekly-chart-container'),
      document.getElementById('weekly-summary-stats'),
      stats,
      (dateKey) => openDayInspector(dateKey)
    );
  }

  function renderSelectedMonthChart() {
    const stats = S.getMonthStats(state.store, state.analyticsMonthYear, state.analyticsMonthIndex);
    document.getElementById('monthly-range-label').textContent = stats.monthLabel;

    C.renderMonthlyChart(
      document.getElementById('monthly-chart-container'),
      document.getElementById('monthly-summary-stats'),
      document.getElementById('monthly-grade-distribution'),
      stats,
      (dateKey) => openDayInspector(dateKey)
    );
  }

  /* ==================== VIEW 3: STUDY JOURNAL / HISTORY ==================== */
  function populateHistoryMonthFilter() {
    const select = document.getElementById('history-month-filter');
    const prevValue = select.value;
    const months = new Set();

    Object.keys(state.store.days).forEach((dateKey) => {
      months.add(dateKey.slice(0, 7));
    });

    const sortedMonths = Array.from(months).sort().reverse();
    select.innerHTML =
      `<option value="all">All Months</option>` +
      sortedMonths
        .map((ym) => {
          const [y, m] = ym.split('-').map(Number);
          const label = new Date(y, m - 1, 1).toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
          });
          return `<option value="${ym}">${label}</option>`;
        })
        .join('');

    if (sortedMonths.includes(prevValue)) {
      select.value = prevValue;
    }
  }

  function renderHistoryView() {
    populateHistoryMonthFilter();

    const search = document.getElementById('history-search-input').value.trim().toLowerCase();
    const gradeFilter = document.getElementById('history-grade-filter').value;
    const monthFilter = document.getElementById('history-month-filter').value;

    const entries = Object.values(state.store.days)
      .map((day) => ({ day, metrics: S.calculateDayMetrics(day) }))
      .filter(({ day, metrics }) => {
        if (!metrics.hasActivity) return false;
        if (monthFilter !== 'all' && !day.date.startsWith(monthFilter)) return false;
        if (gradeFilter !== 'all') {
          if (gradeFilter === 'D') {
            if (metrics.grade !== 'D' && metrics.grade !== 'F') return false;
          } else if (metrics.grade !== gradeFilter) {
            return false;
          }
        }
        if (search) {
          const haystack = [
            day.date,
            day.reflection,
            ...day.tasks.map((t) => `${t.title} ${t.subject} ${t.actualNote}`),
            ...day.bonusTasks.map((b) => `${b.title} ${b.note}`),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => b.day.date.localeCompare(a.day.date));

    const listEl = document.getElementById('history-list');
    const emptyEl = document.getElementById('history-empty-state');

    if (entries.length === 0) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    listEl.innerHTML = entries
      .map(({ day, metrics }) => {
        const taskChips = day.tasks
          .slice(0, 4)
          .map((t) => {
            const pct = S.getTaskCompletionPct(t);
            return `<span class="history-task-chip">${escapeHtml(t.title)} (${pct}%)</span>`;
          })
          .join('');

        const extraChip =
          day.tasks.length > 4
            ? `<span class="history-task-chip">+${day.tasks.length - 4} more</span>`
            : '';

        const reflectionHtml = day.reflection.trim()
          ? `<p class="history-reflection-snippet">"${escapeHtml(day.reflection.trim())}"</p>`
          : '';

        return `
          <article class="history-card" data-inspect-date="${escapeHtml(day.date)}">
            <div class="history-card-top">
              <div>
                <div class="history-date">${S.formatDisplayDate(day.date)}</div>
                <span class="hint-text">${day.reviewed ? 'Reviewed' : 'Draft Plan'} · ${metrics.totalPagesDone} pages studied${metrics.bonusCount > 0 ? ` · +${metrics.bonusCount} bonus` : ''}</span>
              </div>
              <div class="history-metrics">
                <strong class="mono" style="font-size:17px;">${metrics.finalScore}%</strong>
                <span class="grade-pill">${metrics.grade}</span>
              </div>
            </div>
            <div class="history-tasks-preview">${taskChips}${extraChip}</div>
            ${reflectionHtml}
          </article>
        `;
      })
      .join('');
  }

  /* ==================== MODAL: DAY INSPECTOR ==================== */
  function openDayInspector(dateKey) {
    state.inspectorDate = dateKey;
    const day = S.getDay(state.store, dateKey);
    const m = S.calculateDayMetrics(day);

    document.getElementById('inspector-date-title').textContent = S.formatDisplayDate(dateKey);

    let tasksHtml = '<p class="hint-text">No planned tasks were logged on this day.</p>';
    if (day.tasks.length > 0) {
      tasksHtml = day.tasks
        .map((t) => {
          const pct = S.getTaskCompletionPct(t);
          const hasTarget = t.unit !== 'none' && Number(t.targetPages) > 0;
          const progressText = hasTarget
            ? `${t.completedPages || 0} / ${t.targetPages} ${formatUnitLabel(t.unit, t.targetPages)} (${pct}%)`
            : `${pct}%`;

          return `
            <div class="inspector-task-row">
              <div class="inspector-task-top">
                <span>${escapeHtml(t.title)} ${t.subject ? `<span class="subject-tag">${escapeHtml(t.subject)}</span>` : ''}</span>
                <span class="mono">${escapeHtml(progressText)}</span>
              </div>
              <div class="task-meta-line" style="margin-top:4px;">
                <span class="priority-badge priority-${escapeHtml(t.priority)}">${priorityLabel(t.priority)}</span>
              </div>
              ${t.actualNote ? `<p class="inspector-task-note">${escapeHtml(t.actualNote)}</p>` : ''}
            </div>
          `;
        })
        .join('');
    }

    let bonusHtml = '';
    if (day.bonusTasks.length > 0) {
      bonusHtml = `
        <div>
          <h4 class="inspector-section-title">Bonus / Unplanned Tasks</h4>
          ${day.bonusTasks
            .map(
              (b) => `
            <div class="inspector-task-row">
              <div class="inspector-task-top">
                <span>${escapeHtml(b.title)}</span>
                <span class="mono">${Number(b.pages) > 0 ? `+${b.pages} pages` : '+5% bonus'}</span>
              </div>
              ${b.note ? `<p class="inspector-task-note">${escapeHtml(b.note)}</p>` : ''}
            </div>
          `
            )
            .join('')}
        </div>
      `;
    }

    const reflectionHtml = day.reflection.trim()
      ? `<div><h4 class="inspector-section-title">End-of-Day Reflection</h4><p class="history-reflection-snippet" style="margin:0;">${escapeHtml(day.reflection.trim())}</p></div>`
      : '';

    document.getElementById('inspector-body').innerHTML = `
      <div class="inspector-summary-grid">
        <div class="inspector-stat">
          <span>Daily Score</span>
          <strong class="mono">${m.finalScore}% (${m.grade})</strong>
        </div>
        <div class="inspector-stat">
          <span>Pages Studied</span>
          <strong class="mono">${m.totalPagesDone}${m.plannedPages > 0 ? ` / ${m.plannedPages}` : ''}</strong>
        </div>
        <div class="inspector-stat">
          <span>Status</span>
          <strong>${day.reviewed ? 'Reviewed' : m.hasActivity ? 'Draft' : 'Unlogged'}</strong>
        </div>
      </div>
      <div>
        <h4 class="inspector-section-title">Planned Study Tasks</h4>
        ${tasksHtml}
      </div>
      ${bonusHtml}
      ${reflectionHtml}
    `;

    document.getElementById('day-inspector-modal').classList.remove('hidden');
  }

  function closeDayInspector() {
    document.getElementById('day-inspector-modal').classList.add('hidden');
  }

  /* ==================== MODAL: BACKUP & DATA ==================== */
  function openBackupModal() {
    const lifetime = S.getLifetimeStats(state.store);
    const bytes = new Blob([JSON.stringify(state.store)]).size;
    const kb = (bytes / 1024).toFixed(1);
    document.getElementById('storage-stats-text').textContent =
      `${lifetime.totalDaysStored} days stored (${lifetime.reviewedDays} reviewed) · ${lifetime.totalPages} total pages · ${kb} KB local storage`;
    document.getElementById('backup-modal').classList.remove('hidden');
  }

  function closeBackupModal() {
    document.getElementById('backup-modal').classList.add('hidden');
  }

  function handleExportJson() {
    const payload = S.buildExportPayload(state.store);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `your-last-day-backup-${S.getTodayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('JSON backup downloaded.');
  }

  function handleImportJson(file) {
    if (!file) return;
    const mode = document.getElementById('import-mode-select').value;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = S.importFromJson(state.store, reader.result, mode);
        state.store = result.store;
        closeBackupModal();
        refreshAllViews();
        showToast(`Imported ${result.importedCount} days (${mode}).`);
      } catch (err) {
        showToast(err.message || 'Import failed.');
      }
    };
    reader.readAsText(file);
  }

  function handleLoadDemoData() {
    const hasExisting = Object.keys(state.store.days).length > 0;
    if (hasExisting && !confirm('Load 95 days of demo study data? This will replace your current browser data.')) {
      return;
    }
    state.store = S.generateDemoStore();
    state.selectedDate = S.getTodayKey();
    state.activeStep = 'plan';
    closeBackupModal();
    refreshAllViews();
    showToast('95-day study demo loaded! Try the Analytics tab or review today.');
  }

  function handleClearAll() {
    if (!confirm('Permanently delete ALL saved study data in this browser?')) return;
    state.store = S.createEmptyStore();
    S.saveStore(state.store);
    closeBackupModal();
    refreshAllViews();
    showToast('All local data cleared.');
  }

  function refreshAllViews() {
    updateSidebarQuickStats();
    if (state.activeView === 'today') renderTodayView();
    if (state.activeView === 'analytics') renderAnalyticsView();
    if (state.activeView === 'history') renderHistoryView();
  }

  /* ==================== EVENT BINDINGS ==================== */
  function bindEvents() {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    document.getElementById('mobile-menu-btn').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
      document.getElementById('sidebar-overlay').classList.toggle('visible');
    });
    document.getElementById('sidebar-overlay').addEventListener('click', closeMobileSidebar);
    document.getElementById('mobile-backup-btn').addEventListener('click', openBackupModal);

    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    document.getElementById('open-backup-btn').addEventListener('click', () => {
      closeMobileSidebar();
      openBackupModal();
    });
    document.getElementById('backup-close-btn').addEventListener('click', closeBackupModal);
    document.getElementById('backup-modal').addEventListener('click', (e) => {
      if (e.target.id === 'backup-modal') closeBackupModal();
    });
    document.getElementById('export-json-btn').addEventListener('click', handleExportJson);
    document.getElementById('import-json-input').addEventListener('change', (e) => {
      handleImportJson(e.target.files[0]);
      e.target.value = '';
    });
    document.getElementById('load-demo-btn').addEventListener('click', handleLoadDemoData);
    document.getElementById('analytics-demo-btn').addEventListener('click', handleLoadDemoData);
    document.getElementById('clear-all-btn').addEventListener('click', handleClearAll);

    document.getElementById('prev-day-btn').addEventListener('click', () => {
      selectDate(S.addDays(state.selectedDate, -1));
    });
    document.getElementById('next-day-btn').addEventListener('click', () => {
      selectDate(S.addDays(state.selectedDate, 1));
    });
    document.getElementById('jump-today-btn').addEventListener('click', () => {
      selectDate(S.getTodayKey());
    });
    document.getElementById('today-date-picker').addEventListener('change', (e) => {
      if (e.target.value) selectDate(e.target.value);
    });

    document.getElementById('step-plan-btn').addEventListener('click', () => switchStep('plan'));
    document.getElementById('step-review-btn').addEventListener('click', () => switchStep('review'));
    document.getElementById('proceed-to-review-btn').addEventListener('click', () => switchStep('review'));
    document.getElementById('back-to-plan-btn').addEventListener('click', () => switchStep('plan'));

    document.getElementById('task-unit-select').addEventListener('change', (e) => {
      const pagesInput = document.getElementById('task-pages-input');
      if (e.target.value === 'none') {
        pagesInput.value = '';
        pagesInput.disabled = true;
        pagesInput.placeholder = 'N/A';
      } else {
        pagesInput.disabled = false;
        pagesInput.placeholder = 'e.g., 25';
      }
    });

    document.getElementById('add-task-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const titleInput = document.getElementById('task-title-input');
      const subjectInput = document.getElementById('task-subject-input');
      const pagesInput = document.getElementById('task-pages-input');
      const unitSelect = document.getElementById('task-unit-select');
      const prioritySelect = document.getElementById('task-priority-select');

      const title = titleInput.value.trim();
      if (!title) return;

      const unit = unitSelect.value;
      const targetPages = unit === 'none' ? 0 : Math.max(0, parseInt(pagesInput.value, 10) || 0);

      const day = getCurrentDayData();
      day.tasks.push({
        id: S.createId('task'),
        title,
        subject: subjectInput.value.trim(),
        priority: prioritySelect.value,
        unit: targetPages > 0 ? unit : 'none',
        targetPages,
        completedPages: 0,
        completionPct: 0,
        actualNote: '',
      });

      commitDayData(day);
      titleInput.value = '';
      pagesInput.value = '';
      titleInput.focus();

      updateMiniStats(day);
      renderPlanList();
      showToast('Task added to today’s plan.');
    });

    document.getElementById('plan-tasks-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="delete-task"]');
      if (!btn) return;
      const taskId = btn.dataset.id;
      const day = getCurrentDayData();
      day.tasks = day.tasks.filter((t) => t.id !== taskId);
      commitDayData(day);
      updateMiniStats(day);
      renderPlanList();
    });

    const reviewList = document.getElementById('review-tasks-list');

    reviewList.addEventListener('input', (e) => {
      const target = e.target;
      const taskId = target.dataset.id;
      if (!taskId) return;

      const day = getCurrentDayData();
      const task = day.tasks.find((t) => t.id === taskId);
      if (!task) return;

      const card = target.closest('[data-review-card]');
      const badge = card ? card.querySelector('[data-role="pct-badge"]') : null;

      if (target.dataset.role === 'pages-done') {
        task.completedPages = Math.max(0, parseInt(target.value, 10) || 0);
        task.completionPct = S.getTaskCompletionPct(task);
      } else if (target.dataset.role === 'pct-slider') {
        task.completionPct = Math.max(0, Math.min(100, parseInt(target.value, 10) || 0));
      } else if (target.dataset.role === 'actual-note') {
        task.actualNote = target.value;
      }

      commitDayData(day);
      const pct = S.getTaskCompletionPct(task);
      if (badge) {
        badge.textContent = `${pct}%`;
        badge.classList.toggle('complete', pct >= 100);
      }
      updateReviewHeroOnly(day);
    });

    reviewList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      const action = btn.dataset.action;
      const taskId = btn.dataset.id;
      const val = parseInt(btn.dataset.val, 10) || 0;
      const day = getCurrentDayData();
      const task = day.tasks.find((t) => t.id === taskId);
      if (!task) return;

      const card = btn.closest('[data-review-card]');

      if (action === 'quick-pages') {
        task.completedPages = val;
        task.completionPct = S.getTaskCompletionPct(task);
        const input = card.querySelector('[data-role="pages-done"]');
        if (input) input.value = val;
      } else if (action === 'quick-pct') {
        task.completionPct = val;
        const slider = card.querySelector('[data-role="pct-slider"]');
        if (slider) slider.value = val;
      }

      commitDayData(day);
      const pct = S.getTaskCompletionPct(task);
      const badge = card.querySelector('[data-role="pct-badge"]');
      if (badge) {
        badge.textContent = `${pct}%`;
        badge.classList.toggle('complete', pct >= 100);
      }
      updateReviewHeroOnly(day);
    });

    document.getElementById('add-bonus-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const titleEl = document.getElementById('bonus-title-input');
      const pagesEl = document.getElementById('bonus-pages-input');
      const noteEl = document.getElementById('bonus-note-input');

      const title = titleEl.value.trim();
      if (!title) return;

      const day = getCurrentDayData();
      day.bonusTasks.push({
        id: S.createId('bonus'),
        title,
        pages: Math.max(0, parseInt(pagesEl.value, 10) || 0),
        note: noteEl.value.trim(),
      });

      commitDayData(day);
      titleEl.value = '';
      pagesEl.value = '';
      noteEl.value = '';

      renderBonusList(day);
      updateReviewHeroOnly(day);
      showToast('Bonus work logged (+5% boost).');
    });

    document.getElementById('bonus-tasks-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="delete-bonus"]');
      if (!btn) return;
      const bonusId = btn.dataset.id;
      const day = getCurrentDayData();
      day.bonusTasks = day.bonusTasks.filter((b) => b.id !== bonusId);
      commitDayData(day);
      renderBonusList(day);
      updateReviewHeroOnly(day);
    });

    document.getElementById('daily-reflection-input').addEventListener('input', (e) => {
      const day = getCurrentDayData();
      day.reflection = e.target.value;
      commitDayData(day);
    });

    document.getElementById('save-day-btn').addEventListener('click', () => {
      const day = getCurrentDayData();
      if (day.tasks.length === 0 && day.bonusTasks.length === 0) {
        showToast('Add at least one planned or bonus task before saving the day.');
        return;
      }
      day.reviewed = true;
      day.reviewedAt = new Date().toISOString();
      commitDayData(day);
      const m = S.calculateDayMetrics(day);
      renderReviewPanel();
      showToast(`Day saved — ${m.finalScore}% (Grade ${m.grade})!`);
    });

    document.getElementById('reopen-day-btn').addEventListener('click', () => {
      const day = getCurrentDayData();
      day.reviewed = false;
      commitDayData(day);
      renderReviewPanel();
      showToast('Review reopened for editing.');
    });

    document.getElementById('weekly-prev-btn').addEventListener('click', () => {
      state.analyticsWeekStart = S.addDays(state.analyticsWeekStart, -7);
      renderSelectedWeekChart();
    });
    document.getElementById('weekly-next-btn').addEventListener('click', () => {
      state.analyticsWeekStart = S.addDays(state.analyticsWeekStart, 7);
      renderSelectedWeekChart();
    });
    document.getElementById('weekly-today-btn').addEventListener('click', () => {
      state.analyticsWeekStart = S.getMondayOfWeek(S.getTodayKey());
      renderSelectedWeekChart();
    });

    document.getElementById('monthly-prev-btn').addEventListener('click', () => {
      state.analyticsMonthIndex -= 1;
      if (state.analyticsMonthIndex < 0) {
        state.analyticsMonthIndex = 11;
        state.analyticsMonthYear -= 1;
      }
      renderSelectedMonthChart();
    });
    document.getElementById('monthly-next-btn').addEventListener('click', () => {
      state.analyticsMonthIndex += 1;
      if (state.analyticsMonthIndex > 11) {
        state.analyticsMonthIndex = 0;
        state.analyticsMonthYear += 1;
      }
      renderSelectedMonthChart();
    });
    document.getElementById('monthly-today-btn').addEventListener('click', () => {
      const now = new Date();
      state.analyticsMonthYear = now.getFullYear();
      state.analyticsMonthIndex = now.getMonth();
      renderSelectedMonthChart();
    });

    document.getElementById('history-search-input').addEventListener('input', renderHistoryView);
    document.getElementById('history-grade-filter').addEventListener('change', renderHistoryView);
    document.getElementById('history-month-filter').addEventListener('change', renderHistoryView);

    document.getElementById('history-list').addEventListener('click', (e) => {
      const card = e.target.closest('[data-inspect-date]');
      if (card) openDayInspector(card.dataset.inspectDate);
    });

    document.getElementById('inspector-close-btn').addEventListener('click', closeDayInspector);
    document.getElementById('day-inspector-modal').addEventListener('click', (e) => {
      if (e.target.id === 'day-inspector-modal') closeDayInspector();
    });
    document.getElementById('inspector-edit-btn').addEventListener('click', () => {
      if (!state.inspectorDate) return;
      const targetDate = state.inspectorDate;
      closeDayInspector();
      switchView('today');
      selectDate(targetDate);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDayInspector();
        closeBackupModal();
      }
    });
  }

  /* ==================== INIT ==================== */
  function init() {
    applyTheme(S.loadTheme());
    bindEvents();
    renderTodayView();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
