/**
 * Your Last Day — Storage, Scoring Engine, Analytics Math & Demo Generator
 * Works offline via localStorage + full JSON Export/Import.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'your_last_day_data_v1';
  const THEME_KEY = 'your_last_day_theme_v1';
  const PRIORITY_WEIGHTS = { high: 3, medium: 2, low: 1 };
  const BONUS_POINTS_EACH = 5;
  const MAX_BONUS_BOOST = 20;

  /* ==================== DATE HELPERS (LOCAL TIME) ==================== */
  function formatDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function getTodayKey() {
    return formatDateKey(new Date());
  }

  function addDays(dateKey, delta) {
    const d = parseDateKey(dateKey);
    d.setDate(d.getDate() + delta);
    return formatDateKey(d);
  }

  function formatDisplayDate(dateKey) {
    const d = parseDateKey(dateKey);
    return d.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function formatShortDate(dateKey) {
    const d = parseDateKey(dateKey);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function getMondayOfWeek(dateKey) {
    const d = parseDateKey(dateKey);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return formatDateKey(d);
  }

  function createId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  /* ==================== STORE MANAGEMENT ==================== */
  function createEmptyStore() {
    return {
      version: 1,
      days: {},
    };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyStore();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || typeof parsed.days !== 'object') {
        return createEmptyStore();
      }
      return parsed;
    } catch (err) {
      console.error('Failed to read localStorage:', err);
      return createEmptyStore();
    }
  }

  function saveStore(store) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  }

  function createEmptyDay(dateKey) {
    return {
      date: dateKey,
      tasks: [],
      bonusTasks: [],
      reflection: '',
      reviewed: false,
      reviewedAt: null,
    };
  }

  function getDay(store, dateKey) {
    if (!store.days[dateKey]) {
      return createEmptyDay(dateKey);
    }
    return store.days[dateKey];
  }

  function upsertDay(store, dayData) {
    const isEmpty =
      dayData.tasks.length === 0 &&
      dayData.bonusTasks.length === 0 &&
      !dayData.reflection.trim() &&
      !dayData.reviewed;

    if (isEmpty) {
      delete store.days[dayData.date];
    } else {
      store.days[dayData.date] = dayData;
    }
    saveStore(store);
  }

  /* ==================== WEIGHTED SCORING & PAGES ENGINE ==================== */
  function getTaskCompletionPct(task) {
    const target = Number(task.targetPages) || 0;
    if (task.unit !== 'none' && target > 0) {
      const done = Math.max(0, Number(task.completedPages) || 0);
      return Math.min(100, Math.round((done / target) * 100));
    }
    return Math.max(0, Math.min(100, Math.round(Number(task.completionPct) || 0)));
  }

  function getGradeInfo(score, hasActivity) {
    if (!hasActivity) return { grade: '—', label: 'Unlogged' };
    if (score >= 90) return { grade: 'S', label: 'Mastery' };
    if (score >= 80) return { grade: 'A', label: 'Excellent' };
    if (score >= 65) return { grade: 'B', label: 'Solid' };
    if (score >= 50) return { grade: 'C', label: 'Steady' };
    if (score >= 1) return { grade: 'D', label: 'Needs Focus' };
    return { grade: 'F', label: 'Missed' };
  }

  function getHeatmapLevel(score, hasActivity) {
    if (!hasActivity || score <= 0) return 0;
    if (score < 40) return 1;
    if (score < 70) return 2;
    if (score < 90) return 3;
    return 4;
  }

  function calculateDayMetrics(day) {
    const tasks = Array.isArray(day.tasks) ? day.tasks : [];
    const bonusTasks = Array.isArray(day.bonusTasks) ? day.bonusTasks : [];

    let totalWeight = 0;
    let weightedProgressSum = 0;
    let plannedPages = 0;
    let completedPlannedPages = 0;
    let completedTasksCount = 0;

    tasks.forEach((task) => {
      const weight = PRIORITY_WEIGHTS[task.priority] || 2;
      const pct = getTaskCompletionPct(task);
      totalWeight += weight;
      weightedProgressSum += weight * pct;
      if (pct >= 100) completedTasksCount += 1;

      if (task.unit === 'pages' && Number(task.targetPages) > 0) {
        plannedPages += Number(task.targetPages) || 0;
        completedPlannedPages += Math.max(0, Number(task.completedPages) || 0);
      }
    });

    const bonusPages = bonusTasks.reduce((sum, b) => sum + Math.max(0, Number(b.pages) || 0), 0);
    const totalPagesDone = completedPlannedPages + bonusPages;

    const plannedScore = totalWeight > 0 ? weightedProgressSum / totalWeight : 0;
    let bonusBoost = 0;
    let finalScore = 0;

    if (tasks.length === 0 && bonusTasks.length > 0) {
      bonusBoost = Math.min(100, bonusTasks.length * 25);
      finalScore = bonusBoost;
    } else {
      bonusBoost = Math.min(MAX_BONUS_BOOST, bonusTasks.length * BONUS_POINTS_EACH);
      finalScore = Math.min(100, Math.round(plannedScore + bonusBoost));
    }

    const hasActivity = Boolean(day.reviewed || tasks.length > 0 || bonusTasks.length > 0);
    const gradeInfo = getGradeInfo(
      finalScore,
      day.reviewed || completedPlannedPages > 0 || bonusTasks.length > 0 || plannedScore > 0
    );

    return {
      totalTasks: tasks.length,
      completedTasksCount,
      bonusCount: bonusTasks.length,
      totalWeight,
      plannedPages,
      completedPlannedPages,
      bonusPages,
      totalPagesDone,
      plannedScore: Math.round(plannedScore),
      bonusBoost,
      finalScore,
      grade: gradeInfo.grade,
      gradeLabel: gradeInfo.label,
      hasActivity,
      isEvaluated: Boolean(day.reviewed || plannedScore > 0 || bonusTasks.length > 0),
    };
  }

  /* ==================== AGGREGATE ANALYTICS ==================== */
  function calculateStreaks(store) {
    const todayKey = getTodayKey();
    const evaluatedDays = Object.values(store.days)
      .filter((d) => {
        const m = calculateDayMetrics(d);
        return d.reviewed && m.finalScore >= 50;
      })
      .map((d) => d.date)
      .sort();

    const qualifyingSet = new Set(evaluatedDays);

    let current = 0;
    let cursor = qualifyingSet.has(todayKey) ? todayKey : addDays(todayKey, -1);
    while (qualifyingSet.has(cursor)) {
      current += 1;
      cursor = addDays(cursor, -1);
    }

    let best = 0;
    let run = 0;
    for (let i = 0; i < evaluatedDays.length; i++) {
      if (i === 0) {
        run = 1;
      } else {
        const expected = addDays(evaluatedDays[i - 1], 1);
        run = evaluatedDays[i] === expected ? run + 1 : 1;
      }
      if (run > best) best = run;
    }

    return { current, best };
  }

  function getWeekStats(store, weekStartKey) {
    const days = [];
    let scoreSum = 0;
    let loggedCount = 0;
    let totalPages = 0;
    let plannedPages = 0;
    let bestDay = null;

    for (let i = 0; i < 7; i++) {
      const key = addDays(weekStartKey, i);
      const day = getDay(store, key);
      const metrics = calculateDayMetrics(day);
      const entry = { date: key, day, metrics };
      days.push(entry);

      if (metrics.isEvaluated) {
        scoreSum += metrics.finalScore;
        loggedCount += 1;
        if (!bestDay || metrics.finalScore > bestDay.metrics.finalScore) {
          bestDay = entry;
        }
      }
      totalPages += metrics.totalPagesDone;
      plannedPages += metrics.plannedPages;
    }

    const avgScore = loggedCount > 0 ? Math.round(scoreSum / loggedCount) : 0;
    const gradeInfo = getGradeInfo(avgScore, loggedCount > 0);

    return {
      weekStartKey,
      weekEndKey: addDays(weekStartKey, 6),
      days,
      avgScore,
      loggedCount,
      totalPages,
      plannedPages,
      bestDay,
      grade: gradeInfo.grade,
      gradeLabel: gradeInfo.label,
    };
  }

  function getMonthStats(store, year, monthIndex) {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const days = [];
    let scoreSum = 0;
    let loggedCount = 0;
    let totalPages = 0;
    let plannedPages = 0;
    const grades = { S: 0, A: 0, B: 0, C: 0, D: 0, F: 0 };

    for (let d = 1; d <= daysInMonth; d++) {
      const key = formatDateKey(new Date(year, monthIndex, d));
      const day = getDay(store, key);
      const metrics = calculateDayMetrics(day);
      days.push({ date: key, dayNum: d, day, metrics });

      if (metrics.isEvaluated) {
        scoreSum += metrics.finalScore;
        loggedCount += 1;
        if (grades[metrics.grade] !== undefined) {
          grades[metrics.grade] += 1;
        }
      }
      totalPages += metrics.totalPagesDone;
      plannedPages += metrics.plannedPages;
    }

    const avgScore = loggedCount > 0 ? Math.round(scoreSum / loggedCount) : 0;
    const gradeInfo = getGradeInfo(avgScore, loggedCount > 0);

    return {
      year,
      monthIndex,
      monthLabel: new Date(year, monthIndex, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
      days,
      avgScore,
      loggedCount,
      totalPages,
      plannedPages,
      grades,
      grade: gradeInfo.grade,
      gradeLabel: gradeInfo.label,
    };
  }

  function getLifetimeStats(store) {
    const allDays = Object.values(store.days);
    let totalPages = 0;
    let reviewedDays = 0;

    allDays.forEach((d) => {
      const m = calculateDayMetrics(d);
      totalPages += m.totalPagesDone;
      if (d.reviewed) reviewedDays += 1;
    });

    return {
      totalDaysStored: allDays.length,
      reviewedDays,
      totalPages,
    };
  }

  /* ==================== JSON EXPORT / IMPORT ==================== */
  function buildExportPayload(store) {
    return {
      app: 'Your Last Day',
      version: 1,
      exportedAt: new Date().toISOString(),
      days: store.days,
    };
  }

  function importFromJson(currentStore, jsonText, mode) {
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      throw new Error('Invalid JSON file. Please select a valid backup.');
    }

    if (!parsed || typeof parsed !== 'object' || typeof parsed.days !== 'object') {
      throw new Error('Backup structure not recognized. Missing "days" object.');
    }

    const sanitizedDays = {};
    let importedCount = 0;

    Object.entries(parsed.days).forEach(([key, val]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !val || typeof val !== 'object') return;
      sanitizedDays[key] = {
        date: key,
        tasks: Array.isArray(val.tasks) ? val.tasks : [],
        bonusTasks: Array.isArray(val.bonusTasks) ? val.bonusTasks : [],
        reflection: typeof val.reflection === 'string' ? val.reflection : '',
        reviewed: Boolean(val.reviewed),
        reviewedAt: val.reviewedAt || null,
      };
      importedCount += 1;
    });

    if (importedCount === 0) {
      throw new Error('No valid daily records were found in this backup file.');
    }

    const nextStore =
      mode === 'replace'
        ? { version: 1, days: sanitizedDays }
        : { version: 1, days: { ...currentStore.days, ...sanitizedDays } };

    saveStore(nextStore);
    return { store: nextStore, importedCount };
  }

  /* ==================== REALISTIC 95-DAY STUDY DEMO DATA ==================== */
  function generateDemoStore() {
    const store = createEmptyStore();
    const todayKey = getTodayKey();

    const subjects = [
      { name: 'Neuroanatomy', topics: ['Cranial Nerves Pathways', 'Brainstem Cross-Sections', 'Cerebellum & Basal Ganglia', 'Limbic System Review'] },
      { name: 'Physiology', topics: ['Cardiac Cycle & ECG', 'Renal Filtration Dynamics', 'Respiratory Gas Exchange', 'Endocrine Feedback Loops'] },
      { name: 'Biochemistry', topics: ['Glycolysis & Krebs Cycle', 'Amino Acid Metabolism', 'Lipid Transport Pathways', 'Enzyme Kinetics Problems'] },
      { name: 'Pharmacology', topics: ['Autonomic Nervous Drugs', 'Antibiotics Mechanism Table', 'Cardiovascular Agents', 'CNS Sedatives & Analgesics'] },
      { name: 'Pathology', topics: ['Acute & Chronic Inflammation', 'Hemodynamic Disorders', 'Neoplasia Foundations', 'Tissue Repair & Healing'] },
    ];

    const reflections = [
      'Deep focus in the morning block. Keeping my phone in another room made page reading twice as fast.',
      'Slightly sluggish after lunch, but finished the high-priority chapters before evening.',
      'Great momentum today—active recall notes slowed my page count down, yet retention feels much stronger.',
      'Got distracted mid-afternoon; reset with a 25-minute timer and salvaged most of the daily target.',
      'Best study rhythm this week. Finished planned pages early and squeezed in extra practice questions.',
      'Low energy day, prioritized the high-weight chapters and left low-priority reading for tomorrow.',
      'Solid consistency. Reviewing yesterday’s flashcards before reading new pages really paid off.',
    ];

    const bonusPool = [
      { title: 'Reviewed 45 Anki spaced-repetition flashcards', pages: 0, note: 'High retention on autonomic drugs' },
      { title: 'Solved 2 past midterm question sets', pages: 12, note: 'Scored 86% timed' },
      { title: 'Summarized diagrams onto one-page cheat sheet', pages: 6, note: 'Ready for weekend revision' },
      { title: 'Watched condensed clinical case lecture', pages: 8, note: 'Clarified tricky mechanisms' },
    ];

    let seed = 4219;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    for (let offset = 95; offset >= 1; offset--) {
      const dateKey = addDays(todayKey, -offset);
      const dayOfWeek = parseDateKey(dateKey).getDay();

      if (rand() < (dayOfWeek === 0 ? 0.24 : 0.08) && offset > 7) {
        continue;
      }

      const taskCount = 3 + Math.floor(rand() * 2);
      const tasks = [];
      const dayEnergy = offset <= 10 ? 0.72 + rand() * 0.28 : 0.42 + rand() * 0.58;

      for (let t = 0; t < taskCount; t++) {
        const subj = subjects[(offset + t * 2) % subjects.length];
        const topic = subj.topics[(offset + t) % subj.topics.length];
        const priority = t === 0 ? 'high' : t === 1 ? 'medium' : rand() > 0.5 ? 'medium' : 'low';
        const targetPages = 14 + Math.floor(rand() * 22);
        const ratio = Math.min(1, Math.max(0.25, dayEnergy + (rand() - 0.45) * 0.35));
        const completedPages = Math.round(targetPages * ratio);

        tasks.push({
          id: createId('task'),
          title: `${topic}`,
          subject: subj.name,
          priority,
          unit: 'pages',
          targetPages,
          completedPages,
          completionPct: Math.round((completedPages / targetPages) * 100),
          actualNote:
            completedPages >= targetPages
              ? `Completed all ${targetPages} pages with summary highlights.`
              : `Finished ${completedPages}/${targetPages} pages; remaining ${targetPages - completedPages} pages moved to next session.`,
        });
      }

      const bonusTasks = [];
      if (rand() > 0.58) {
        const b = bonusPool[Math.floor(rand() * bonusPool.length)];
        bonusTasks.push({
          id: createId('bonus'),
          title: b.title,
          pages: b.pages,
          note: b.note,
        });
      }

      store.days[dateKey] = {
        date: dateKey,
        tasks,
        bonusTasks,
        reflection: reflections[offset % reflections.length],
        reviewed: true,
        reviewedAt: `${dateKey}T21:30:00.000Z`,
      };
    }

    store.days[todayKey] = {
      date: todayKey,
      tasks: [
        {
          id: createId('task'),
          title: 'Neuroanatomy — Cerebral Cortex & Functional Areas',
          subject: 'Neuroanatomy',
          priority: 'high',
          unit: 'pages',
          targetPages: 30,
          completedPages: 0,
          completionPct: 0,
          actualNote: '',
        },
        {
          id: createId('task'),
          title: 'Physiology — Renal Tubular Reabsorption',
          subject: 'Physiology',
          priority: 'medium',
          unit: 'pages',
          targetPages: 22,
          completedPages: 0,
          completionPct: 0,
          actualNote: '',
        },
        {
          id: createId('task'),
          title: 'Biochemistry — Practice Enzyme Kinetics Questions',
          subject: 'Biochemistry',
          priority: 'low',
          unit: 'questions',
          targetPages: 25,
          completedPages: 0,
          completionPct: 0,
          actualNote: '',
        },
      ],
      bonusTasks: [],
      reflection: '',
      reviewed: false,
      reviewedAt: null,
    };

    saveStore(store);
    return store;
  }

  /* ==================== THEME PERSISTENCE ==================== */
  function loadTheme() {
    return localStorage.getItem(THEME_KEY) || 'light';
  }

  function saveTheme(theme) {
    localStorage.setItem(THEME_KEY, theme);
  }

  /* ==================== EXPORT TO GLOBAL NAMESPACE ==================== */
  global.YLD = global.YLD || {};
  global.YLD.Storage = {
    PRIORITY_WEIGHTS,
    formatDateKey,
    parseDateKey,
    getTodayKey,
    addDays,
    formatDisplayDate,
    formatShortDate,
    getMondayOfWeek,
    createId,
    loadStore,
    saveStore,
    createEmptyStore,
    createEmptyDay,
    getDay,
    upsertDay,
    getTaskCompletionPct,
    getGradeInfo,
    getHeatmapLevel,
    calculateDayMetrics,
    calculateStreaks,
    getWeekStats,
    getMonthStats,
    getLifetimeStats,
    buildExportPayload,
    importFromJson,
    generateDemoStore,
    loadTheme,
    saveTheme,
  };
})(window);
