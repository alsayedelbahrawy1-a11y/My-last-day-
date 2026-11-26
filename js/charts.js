/**
 * Your Last Day — Zero-Dependency Interactive Visualizations
 * Renders:
 *   1. Rolling 52-week Consistency Heatmap (clickable cells + tooltips)
 *   2. Weekly Performance Bar Chart SVG (with 70% target line + tooltips)
 *   3. Monthly Trend Area/Line Chart SVG + Grade Distribution
 */
(function (global) {
  'use strict';

  const S = global.YLD.Storage;

  /* ==================== FLOATING TOOLTIP ==================== */
  function getTooltipEl() {
    return document.getElementById('chart-tooltip');
  }

  function showTooltip(evt, html) {
    const el = getTooltipEl();
    if (!el) return;
    el.innerHTML = html;
    el.classList.remove('hidden');

    const pad = 12;
    const rect = el.getBoundingClientRect();
    let left = evt.clientX + 14;
    let top = evt.clientY - rect.height - 10;

    if (left + rect.width + pad > window.innerWidth) {
      left = evt.clientX - rect.width - 14;
    }
    if (top < pad) {
      top = evt.clientY + 16;
    }

    el.style.left = `${Math.max(pad, left)}px`;
    el.style.top = `${Math.max(pad, top)}px`;
  }

  function hideTooltip() {
    const el = getTooltipEl();
    if (el) el.classList.add('hidden');
  }

  /* ==================== 1. CONSISTENCY HEATMAP ==================== */
  function renderHeatmap(container, store, onSelectDay) {
    const todayKey = S.getTodayKey();
    const todayDate = S.parseDateKey(todayKey);

    const endDate = new Date(todayDate);
    endDate.setDate(endDate.getDate() + (6 - endDate.getDay()));

    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - 52 * 7 + 1);

    const weeks = [];
    const monthLabels = [];
    let lastMonth = -1;

    const cursor = new Date(startDate);
    for (let w = 0; w < 52; w++) {
      const weekCells = [];
      for (let d = 0; d < 7; d++) {
        const key = S.formatDateKey(cursor);
        const isFuture = key > todayKey;
        const day = S.getDay(store, key);
        const metrics = S.calculateDayMetrics(day);
        const level = isFuture ? 0 : S.getHeatmapLevel(metrics.finalScore, metrics.isEvaluated);

        if (d === 0 && cursor.getMonth() !== lastMonth) {
          lastMonth = cursor.getMonth();
          monthLabels.push({
            weekIndex: w,
            label: cursor.toLocaleDateString('en-US', { month: 'short' }),
          });
        }

        weekCells.push({
          key,
          isFuture,
          isToday: key === todayKey,
          level,
          metrics,
        });
        cursor.setDate(cursor.getDate() + 1);
      }
      weeks.push(weekCells);
    }

    const rangeEl = document.getElementById('heatmap-range-label');
    if (rangeEl) {
      const startText = startDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      const endText = todayDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      rangeEl.textContent = `${startText} – ${endText} · Click any square to inspect tasks, pages, and reflections.`;
    }

    container.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'heatmap-wrapper';

    const monthsRow = document.createElement('div');
    monthsRow.className = 'heatmap-months';
    monthsRow.innerHTML = '<div></div><div class="heatmap-months-track"></div>';
    const monthsTrack = monthsRow.querySelector('.heatmap-months-track');

    monthLabels.forEach((m) => {
      const span = document.createElement('span');
      span.className = 'heatmap-month-label';
      span.textContent = m.label;
      span.style.left = `${m.weekIndex * 16}px`;
      monthsTrack.appendChild(span);
    });
    wrapper.appendChild(monthsRow);

    const body = document.createElement('div');
    body.className = 'heatmap-body';

    const weekdaysCol = document.createElement('div');
    weekdaysCol.className = 'heatmap-weekdays';
    ['', 'Mon', '', 'Wed', '', 'Fri', ''].forEach((label) => {
      const span = document.createElement('span');
      span.textContent = label;
      weekdaysCol.appendChild(span);
    });

    const grid = document.createElement('div');
    grid.className = 'heatmap-grid';

    weeks.forEach((week) => {
      const col = document.createElement('div');
      col.className = 'heatmap-week';

      week.forEach((cell) => {
        const div = document.createElement('div');
        div.className = `heatmap-cell lvl-${cell.level}`;
        if (cell.isToday) div.classList.add('is-today');
        if (cell.isFuture) div.classList.add('is-future');

        if (!cell.isFuture) {
          div.setAttribute('tabindex', '0');
          div.setAttribute('role', 'button');
          div.setAttribute('aria-label', `${S.formatShortDate(cell.key)}: ${cell.metrics.finalScore}%`);

          const tooltipHtml = cell.metrics.isEvaluated
            ? `<strong>${S.formatShortDate(cell.key)}</strong><br/>Score: <strong>${cell.metrics.finalScore}%</strong> (${cell.metrics.grade})<br/>Pages: ${cell.metrics.totalPagesDone} studied`
            : `<strong>${S.formatShortDate(cell.key)}</strong><br/>No review logged`;

          div.addEventListener('mouseenter', (e) => showTooltip(e, tooltipHtml));
          div.addEventListener('mousemove', (e) => showTooltip(e, tooltipHtml));
          div.addEventListener('mouseleave', hideTooltip);
          div.addEventListener('click', () => {
            hideTooltip();
            if (typeof onSelectDay === 'function') onSelectDay(cell.key);
          });
          div.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (typeof onSelectDay === 'function') onSelectDay(cell.key);
            }
          });
        }
        col.appendChild(div);
      });

      grid.appendChild(col);
    });

    body.appendChild(weekdaysCol);
    body.appendChild(grid);
    wrapper.appendChild(body);
    container.appendChild(wrapper);
  }

  /* ==================== 2. WEEKLY BAR CHART (SVG) ==================== */
  function renderWeeklyChart(container, summaryContainer, weekStats, onSelectDay) {
    const bestLabel = weekStats.bestDay
      ? `${S.parseDateKey(weekStats.bestDay.date).toLocaleDateString('en-US', { weekday: 'short' })} (${weekStats.bestDay.metrics.finalScore}%)`
      : '—';

    summaryContainer.innerHTML = `
      <span class="chart-summary-pill">Avg: <strong>${weekStats.avgScore}% (${weekStats.grade})</strong></span>
      <span class="chart-summary-pill">Logged: <strong>${weekStats.loggedCount}/7</strong></span>
      <span class="chart-summary-pill">Pages: <strong>${weekStats.totalPages}</strong></span>
      <span class="chart-summary-pill">Best: <strong>${bestLabel}</strong></span>
    `;

    const width = 460;
    const height = 220;
    const pad = { top: 22, right: 16, bottom: 36, left: 36 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('class', 'chart-svg');

    [0, 25, 50, 75, 100].forEach((val) => {
      const y = pad.top + plotH - (val / 100) * plotH;
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('x1', pad.left);
      line.setAttribute('x2', width - pad.right);
      line.setAttribute('y1', y);
      line.setAttribute('y2', y);
      line.setAttribute('class', 'chart-grid-line');
      svg.appendChild(line);

      const text = document.createElementNS(svgNS, 'text');
      text.setAttribute('x', pad.left - 8);
      text.setAttribute('y', y + 3.5);
      text.setAttribute('text-anchor', 'end');
      text.setAttribute('class', 'chart-axis-text');
      text.textContent = `${val}`;
      svg.appendChild(text);
    });

    const targetY = pad.top + plotH - 0.7 * plotH;
    const targetLine = document.createElementNS(svgNS, 'line');
    targetLine.setAttribute('x1', pad.left);
    targetLine.setAttribute('x2', width - pad.right);
    targetLine.setAttribute('y1', targetY);
    targetLine.setAttribute('y2', targetY);
    targetLine.setAttribute('class', 'chart-target-line');
    svg.appendChild(targetLine);

    const slotW = plotW / 7;
    const barW = Math.min(34, slotW * 0.56);

    weekStats.days.forEach((entry, idx) => {
      const cx = pad.left + slotW * idx + slotW / 2;
      const score = entry.metrics.isEvaluated ? entry.metrics.finalScore : 0;
      const barH = entry.metrics.isEvaluated ? Math.max(4, (score / 100) * plotH) : 4;
      const barY = pad.top + plotH - barH;

      const rect = document.createElementNS(svgNS, 'rect');
      rect.setAttribute('x', cx - barW / 2);
      rect.setAttribute('y', barY);
      rect.setAttribute('width', barW);
      rect.setAttribute('height', barH);
      rect.setAttribute('rx', 4);
      rect.setAttribute('class', entry.metrics.isEvaluated ? 'chart-bar' : 'chart-bar empty-bar');

      const dayName = S.parseDateKey(entry.date).toLocaleDateString('en-US', { weekday: 'short' });
      const tooltipHtml = entry.metrics.isEvaluated
        ? `<strong>${S.formatShortDate(entry.date)}</strong><br/>Goal: <strong>${score}%</strong> (${entry.metrics.grade})<br/>Pages: ${entry.metrics.totalPagesDone} studied`
        : `<strong>${S.formatShortDate(entry.date)}</strong><br/>Unlogged — Click to plan/review`;

      rect.addEventListener('mouseenter', (e) => showTooltip(e, tooltipHtml));
      rect.addEventListener('mousemove', (e) => showTooltip(e, tooltipHtml));
      rect.addEventListener('mouseleave', hideTooltip);
      rect.addEventListener('click', () => {
        hideTooltip();
        if (typeof onSelectDay === 'function') onSelectDay(entry.date);
      });
      svg.appendChild(rect);

      if (entry.metrics.isEvaluated) {
        const valText = document.createElementNS(svgNS, 'text');
        valText.setAttribute('x', cx);
        valText.setAttribute('y', barY - 6);
        valText.setAttribute('text-anchor', 'middle');
        valText.setAttribute('class', 'chart-axis-text');
        valText.textContent = `${score}%`;
        svg.appendChild(valText);
      }

      const xLabel = document.createElementNS(svgNS, 'text');
      xLabel.setAttribute('x', cx);
      xLabel.setAttribute('y', height - 12);
      xLabel.setAttribute('text-anchor', 'middle');
      xLabel.setAttribute('class', 'chart-axis-text');
      xLabel.textContent = dayName;
      svg.appendChild(xLabel);
    });

    container.innerHTML = '';
    container.appendChild(svg);
  }

  /* ==================== 3. MONTHLY TREND CHART (SVG) ==================== */
  function renderMonthlyChart(container, summaryContainer, gradesContainer, monthStats, onSelectDay) {
    const pageCompletionPct =
      monthStats.plannedPages > 0
        ? Math.round((monthStats.totalPages / monthStats.plannedPages) * 100)
        : 0;

    summaryContainer.innerHTML = `
      <span class="chart-summary-pill">Avg: <strong>${monthStats.avgScore}% (${monthStats.grade})</strong></span>
      <span class="chart-summary-pill">Days Logged: <strong>${monthStats.loggedCount}</strong></span>
      <span class="chart-summary-pill">Pages: <strong>${monthStats.totalPages}</strong>${monthStats.plannedPages > 0 ? ` (${pageCompletionPct}% of plan)` : ''}</span>
    `;

    const width = 460;
    const height = 220;
    const pad = { top: 20, right: 16, bottom: 34, left: 36 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('class', 'chart-svg');

    [0, 25, 50, 75, 100].forEach((val) => {
      const y = pad.top + plotH - (val / 100) * plotH;
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('x1', pad.left);
      line.setAttribute('x2', width - pad.right);
      line.setAttribute('y1', y);
      line.setAttribute('y2', y);
      line.setAttribute('class', 'chart-grid-line');
      svg.appendChild(line);

      const text = document.createElementNS(svgNS, 'text');
      text.setAttribute('x', pad.left - 8);
      text.setAttribute('y', y + 3.5);
      text.setAttribute('text-anchor', 'end');
      text.setAttribute('class', 'chart-axis-text');
      text.textContent = `${val}`;
      svg.appendChild(text);
    });

    const totalDays = monthStats.days.length;
    const xForIndex = (idx) =>
      totalDays > 1 ? pad.left + (idx / (totalDays - 1)) * plotW : pad.left + plotW / 2;
    const yForScore = (score) => pad.top + plotH - (score / 100) * plotH;

    monthStats.days.forEach((entry, idx) => {
      if (entry.dayNum === 1 || entry.dayNum % 5 === 0 || entry.dayNum === totalDays) {
        const text = document.createElementNS(svgNS, 'text');
        text.setAttribute('x', xForIndex(idx));
        text.setAttribute('y', height - 10);
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('class', 'chart-axis-text');
        text.textContent = String(entry.dayNum);
        svg.appendChild(text);
      }
    });

    const evaluatedPts = [];
    monthStats.days.forEach((entry, idx) => {
      if (entry.metrics.isEvaluated) {
        evaluatedPts.push({
          x: xForIndex(idx),
          y: yForScore(entry.metrics.finalScore),
          entry,
        });
      }
    });

    if (evaluatedPts.length >= 2) {
      const lineD = evaluatedPts
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
        .join(' ');

      const areaD = `${lineD} L ${evaluatedPts[evaluatedPts.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${evaluatedPts[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

      const areaPath = document.createElementNS(svgNS, 'path');
      areaPath.setAttribute('d', areaD);
      areaPath.setAttribute('class', 'chart-area');
      svg.appendChild(areaPath);

      const linePath = document.createElementNS(svgNS, 'path');
      linePath.setAttribute('d', lineD);
      linePath.setAttribute('class', 'chart-line');
      svg.appendChild(linePath);
    }

    evaluatedPts.forEach((pt) => {
      const circle = document.createElementNS(svgNS, 'circle');
      circle.setAttribute('cx', pt.x);
      circle.setAttribute('cy', pt.y);
      circle.setAttribute('r', 3.8);
      circle.setAttribute('class', 'chart-dot');

      const m = pt.entry.metrics;
      const tooltipHtml = `<strong>${S.formatShortDate(pt.entry.date)}</strong><br/>Score: <strong>${m.finalScore}%</strong> (${m.grade})<br/>Pages: ${m.totalPagesDone}`;

      circle.addEventListener('mouseenter', (e) => {
        circle.setAttribute('r', 5.5);
        showTooltip(e, tooltipHtml);
      });
      circle.addEventListener('mousemove', (e) => showTooltip(e, tooltipHtml));
      circle.addEventListener('mouseleave', () => {
        circle.setAttribute('r', 3.8);
        hideTooltip();
      });
      circle.addEventListener('click', () => {
        hideTooltip();
        if (typeof onSelectDay === 'function') onSelectDay(pt.entry.date);
      });

      svg.appendChild(circle);
    });

    if (evaluatedPts.length === 0) {
      const emptyText = document.createElementNS(svgNS, 'text');
      emptyText.setAttribute('x', width / 2);
      emptyText.setAttribute('y', pad.top + plotH / 2);
      emptyText.setAttribute('text-anchor', 'middle');
      emptyText.setAttribute('class', 'chart-axis-text');
      emptyText.textContent = 'No evaluated days in this month yet';
      svg.appendChild(emptyText);
    }

    container.innerHTML = '';
    container.appendChild(svg);

    const gradeLabels = [
      { key: 'S', desc: '90%+' },
      { key: 'A', desc: '80%+' },
      { key: 'B', desc: '65%+' },
      { key: 'C', desc: '50%+' },
      { key: 'D', desc: '<50%' },
    ];
    const dAndF = (monthStats.grades.D || 0) + (monthStats.grades.F || 0);

    gradesContainer.innerHTML = gradeLabels
      .map((g) => {
        const count = g.key === 'D' ? dAndF : monthStats.grades[g.key] || 0;
        return `<span class="grade-dist-chip"><strong>${g.key}</strong> <span>${count}d</span></span>`;
      })
      .join('');
  }

  global.YLD = global.YLD || {};
  global.YLD.Charts = {
    renderHeatmap,
    renderWeeklyChart,
    renderMonthlyChart,
    hideTooltip,
  };
})(window);
