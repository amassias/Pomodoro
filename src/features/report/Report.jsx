import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useUserData } from '../../providers/UserDataProvider.jsx';
import Achievements from './Achievements';
import ReflectionDialog from './ReflectionDialog';
import AuthMenu from '../auth/AuthMenu';
import { generateCSV, downloadFile } from '../../lib/export';
import { getLocalDateKey, parseLocalDateKey } from '../../lib/date';
import { useAskDialog } from '../../components/ui/useAskDialog';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { getProductivityPatterns, getWeekDays, getWeeklyComparison } from '../../lib/insights';
import { computeReportStats } from '../../lib/reportStats';
import './Report.css';
import { listenFocusCompletion } from '../../lib/sessionEvents';
import { createBackup, parseBackup } from '../../lib/backup';

const Report = () => {
  const [showReport, setShowReport] = useState(false);
  const [selectedDay, setSelectedDay] = useState(null);
  const reportModalRef = useRef(null);
  const { ask, askDialog } = useAskDialog();
  const closeReport = useCallback(() => {
    setShowReport(false);
    setSelectedDay(null);
  }, []);
  const [reflection, setReflection] = useState(null);
  const closeReflection = useCallback(() => setReflection(null), []);

  useDialogFocus({ open: showReport, onClose: closeReport, dialogRef: reportModalRef });

  const { pomodoroHistory, setPomodoroHistory, tasks, setTasks, activeTask, archivedTasks, setArchivedTasks, settings, setSettings, city, setCity, favoriteCities, setFavoriteCities, customLocations, setCustomLocations } = useUserData();
  const importInputRef = useRef(null);
  const handledSessionsRef = useRef(new Set());
  const stats = computeReportStats(pomodoroHistory, archivedTasks);
  const [timeRange, setTimeRange] = useState('week'); // week, month, year
  const weeklyComparison = useMemo(() => getWeeklyComparison(pomodoroHistory), [pomodoroHistory]);
  const weekDays = useMemo(() => getWeekDays(pomodoroHistory), [pomodoroHistory]);
  const weeklyGoal = settings.weeklyGoal || 600;
  const dailyShare = weeklyGoal / 7;
  const productivityPatterns = useMemo(() => getProductivityPatterns(pomodoroHistory), [pomodoroHistory]);
  const taskInsights = useMemo(() => {
    const summary = new Map();
    Object.values(pomodoroHistory || {}).forEach((sessions) => (sessions || []).forEach((session) => {
      if (!session.taskId && !session.taskName) return;
      const key = session.taskId || session.taskName;
      const current = summary.get(key) || { key, name: session.taskName || 'Untitled task', minutes: 0, sessions: 0, difficultyTotal: 0, difficultyCount: 0, interruptions: 0 };
      current.minutes += Number(session.duration) || 0;
      current.sessions += 1;
      current.interruptions += Number(session.interruptions) || 0;
      if (session.difficulty) { current.difficultyTotal += Number(session.difficulty); current.difficultyCount += 1; }
      summary.set(key, current);
    }));
    return [...summary.values()].sort((left, right) => right.minutes - left.minutes).slice(0, 6);
  }, [pomodoroHistory]);
  const heatmapDays = useMemo(() => Array.from({ length: 28 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (27 - index));
    const key = getLocalDateKey(date);
    const minutes = (pomodoroHistory[key] || []).reduce((sum, session) => sum + (Number(session.duration) || 0), 0);
    return { key, minutes, level: minutes >= 120 ? 4 : minutes >= 75 ? 3 : minutes >= 25 ? 2 : minutes > 0 ? 1 : 0 };
  }), [pomodoroHistory]);

  const savePomodoroData = useCallback((durationMinutes, { sessionId, taskId, taskName, result, difficulty, interruptions, notes, endedAt } = {}) => {
    // A session recovered after a reload belongs to the day it ended.
    const finishedAt = new Date(endedAt ?? Date.now());
    const today = getLocalDateKey(finishedAt);

    setPomodoroHistory((prevHistory) => {
      const history = prevHistory && typeof prevHistory === 'object' ? { ...prevHistory } : {};

      if (!history[today]) {
        history[today] = [];
      }

      if (sessionId && history[today].some((entry) => entry.sessionId === sessionId)) return history;

      const entry = {
        sessionId: sessionId || crypto.randomUUID(),
        duration: durationMinutes,
        timestamp: finishedAt.toISOString(),
        completed: true
      };

      if (taskId) entry.taskId = taskId;
      if (taskName) entry.taskName = taskName;
      if (result) entry.result = result;
      if (difficulty) entry.difficulty = difficulty;
      if (interruptions != null) entry.interruptions = interruptions;
      if (notes) entry.notes = notes;

      history[today] = [...history[today], entry];

      return history;
    });
  }, [setPomodoroHistory]);

  const handlePomodoroComplete = useCallback((event) => {
    const duration = event?.detail?.duration;
    if (!duration) return;
    const sessionId = event?.detail?.sessionId || crypto.randomUUID();
    const completedSession = {
      sessionId,
      duration,
      taskId: activeTask?.id || null,
      taskName: activeTask?.text || null,
      endedAt: event.detail.endedAt,
    };
    if (handledSessionsRef.current.has(sessionId)) return;
    handledSessionsRef.current.add(sessionId);
    savePomodoroData(duration, completedSession);
    if (completedSession.taskId) {
      setTasks(prev => prev.map(task => task.id === completedSession.taskId ? { ...task, completedPomodoros: (task.completedPomodoros || 0) + 1 } : task));
    }
    setReflection(completedSession);
  }, [activeTask, savePomodoroData, setTasks]);

  useEffect(() => {
    return listenFocusCompletion(handlePomodoroComplete);
  }, [handlePomodoroComplete]);

  useEffect(() => {
    const openReport = () => setShowReport(true);
    window.addEventListener('open-report', openReport);
    return () => window.removeEventListener('open-report', openReport);
  }, []);

  const selectRange = (range) => {
    setTimeRange(range);
    setSelectedDay(null);
  };

  const getDailyHoursMap = () => {
    const history = pomodoroHistory && typeof pomodoroHistory === 'object' ? pomodoroHistory : {};
    const dailyHours = {};

    Object.entries(history).forEach(([date, sessions]) => {
      const minutes = (sessions || []).reduce((sum, s) => sum + (s.duration || 25), 0);
      dailyHours[date] = minutes / 60;
    });

    return dailyHours;
  };

  const getChartData = () => {
    const today = new Date();
    const data = {};

    const dailyHours = getDailyHoursMap();

    if (timeRange === 'week') {
      const currentDay = today.getDay(); // 0 (Sun) to 6 (Sat)
      const distanceToMonday = currentDay === 0 ? 6 : currentDay - 1;
      const monday = new Date(today);
      monday.setDate(today.getDate() - distanceToMonday);

      for (let i = 0; i < 7; i++) {
        const date = new Date(monday);
        date.setDate(monday.getDate() + i);
        const dateStr = getLocalDateKey(date);
        const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
        const dayNum = date.getDate();
        data[dateStr] = {
          label: `${dayName}, ${dayNum}`,
          value: dailyHours[dateStr] || 0
        };
      }
    }

    if (timeRange === 'month') {
      // Last 4 weeks (28 days), grouped by week to keep the chart readable.
      const buckets = [0, 0, 0, 0];
      for (let daysAgo = 0; daysAgo < 28; daysAgo++) {
        const d = new Date(today);
        d.setDate(d.getDate() - daysAgo);
        const dateStr = getLocalDateKey(d);
        const bucketIndex = Math.floor((27 - daysAgo) / 7); // 0=oldest, 3=newest
        buckets[bucketIndex] += dailyHours[dateStr] || 0;
      }

      for (let i = 0; i < 4; i++) {
        const startDaysAgo = 27 - i * 7;
        const start = new Date(today);
        start.setDate(start.getDate() - startDaysAgo);
        const key = getLocalDateKey(start);
        const monthLabel = start.toLocaleDateString('en-US', { month: 'short' });
        const dayLabel = start.getDate();

        data[key] = {
          label: `Week of ${monthLabel} ${dayLabel}`,
          value: buckets[i]
        };
      }
    }

    if (timeRange === 'year') {
      // Last 12 months, grouped by month.
      const monthTotals = {};
      Object.entries(dailyHours).forEach(([dateStr, hours]) => {
        const monthKey = dateStr.slice(0, 7); // YYYY-MM
        monthTotals[monthKey] = (monthTotals[monthKey] || 0) + (hours || 0);
      });

      for (let offset = 11; offset >= 0; offset--) {
        const monthDate = new Date(today.getFullYear(), today.getMonth() - offset, 1);
        const year = monthDate.getFullYear();
        const month = String(monthDate.getMonth() + 1).padStart(2, '0');
        const monthKey = `${year}-${month}`;
        const key = `${monthKey}-01`;
        const label = monthDate.toLocaleDateString('en-US', { month: 'short' });

        data[key] = {
          label,
          value: monthTotals[monthKey] || 0
        };
      }
    }

    return data;
  };

  const ChartBar = timeRange === 'week' ? 'button' : 'div';
  const maxHours = Math.max(...Object.values(getChartData()).map(d => d.value), 1);
  const chartData = getChartData();

  const getTasksForDate = (dateStr) => {
    return stats.archivedTasks.filter(task => {
      if (!task.archivedAt) return false;
      return getLocalDateKey(new Date(task.archivedAt)) === dateStr;
    });
  };

  const renderTasks = () => {
    if (!selectedDay) return null;

    const tasksForDay = getTasksForDate(selectedDay.date);
    const dateObj = parseLocalDateKey(selectedDay.date);
    const formattedDate = dateObj.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

    return (
      <div className="daily-tasks-section">
        <h3>Tasks Completed on {formattedDate}</h3>
        {tasksForDay.length === 0 ? (
          <p className="no-tasks">No tasks completed on this day.</p>
        ) : (
          <ul className="completed-task-list">
            {tasksForDay.map(task => (
              <li key={task.id} className="completed-task-item">
                <span className="check-icon">✓</span>
                <span className="task-text">{task.text}</span>
                <span className="task-time">
                  {new Date(task.archivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  return (
    <>
      <button
        className="report-btn"
        onClick={() => setShowReport(true)}
        title="View statistics"
        aria-label="View statistics"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="20" x2="18" y2="10" />
          <line x1="12" y1="20" x2="12" y2="4" />
          <line x1="6" y1="20" x2="6" y2="14" />
        </svg>
        <span>Insights</span>
      </button>

      <AuthMenu />

      {showReport && (
        <div className="report-modal-overlay" onClick={closeReport}>
          <div ref={reportModalRef} className="report-modal glass-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="report-title">
            <div className="report-header">
              <h2 id="report-title">Insights</h2>
              <button className="close-btn" onClick={closeReport} aria-label="Close">✕</button>
            </div>

            <div className="report-cards">
              <div className="stat-card">
                <div className="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/></svg></div>
                <div className="stat-value">{stats.totalHours}h</div>
                <div className="stat-label">Total hours</div>
              </div>
              <div className="stat-card">
                <div className="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/></svg></div>
                <div className="stat-value">{stats.pomodorosCompleted}</div>
                <div className="stat-label">Focus sessions</div>
              </div>
              <div className="stat-card">
                <div className="stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.2 1 2 2 2.3C10.5 8.5 11 5.5 12 3Z"/></svg></div>
                <div className="stat-value">{stats.currentStreak}</div>
                <div className="stat-label">Day streak</div>
              </div>
            </div>
            <div className="weekly-insight" role="status">
              <div><span>This week</span><strong>{(weeklyComparison.currentMinutes / 60).toFixed(1)}h</strong></div>
              <div><span>Previous week</span><strong>{(weeklyComparison.previousMinutes / 60).toFixed(1)}h</strong></div>
              <p className={weeklyComparison.changePercent === null || weeklyComparison.changePercent === 0 ? 'neutral' : weeklyComparison.changePercent > 0 ? 'positive' : 'negative'}>
                {weeklyComparison.changePercent === null
                  ? 'No focus recorded last week'
                  : weeklyComparison.changePercent === 0
                  ? 'Same as last week'
                  : `${weeklyComparison.changePercent > 0 ? '↑' : '↓'} ${Math.abs(weeklyComparison.changePercent)}% versus last week`}
              </p>
            </div>
            <section className="weekly-goal" aria-labelledby="weekly-goal-title">
              <div><h3 id="weekly-goal-title">Weekly goal</h3><span>{(weeklyComparison.currentMinutes / 60).toFixed(1)}h of {(weeklyGoal / 60).toFixed(1)}h · {Math.round((weeklyComparison.currentMinutes / weeklyGoal) * 100)}%</span></div>
              <ol>
                {weekDays.map(day => (
                  <li key={day.key} className={day.isToday ? 'today' : undefined} aria-label={`${day.name}: ${day.minutes} minutes${day.minutes >= dailyShare ? ', daily share reached' : ''}`}>
                    <span className="weekly-goal-track" aria-hidden="true"><span className={day.minutes >= dailyShare ? 'reached' : undefined} style={{ height: `${Math.min(100, (day.minutes / dailyShare) * 100)}%` }} /></span>
                    <span aria-hidden="true">{day.name.slice(0, 3)}</span>
                    <strong aria-hidden="true">{day.minutes}m</strong>
                  </li>
                ))}
              </ol>
              <p>A full bar is one seventh of your weekly goal ({Math.round(dailyShare)} minutes).</p>
            </section>
            <section className="focus-heatmap"><div><h3>Focus consistency</h3><span>Last 28 days</span></div><div className="heatmap-grid">{heatmapDays.map(day => <span key={day.key} className={`heatmap-day level-${day.level}`} title={`${day.key}: ${day.minutes} minutes`} aria-label={`${day.key}: ${day.minutes} minutes`}></span>)}</div></section>
            {productivityPatterns.totalSessions > 0 && <section className="productivity-patterns" aria-label="Productivity patterns">
              <h3>Patterns to use</h3>
              <div className="pattern-grid">
                {productivityPatterns.bestHour && <p>Your strongest focus window is <strong>{String(productivityPatterns.bestHour.hour).padStart(2, '0')}:00–{String((productivityPatterns.bestHour.hour + 1) % 24).padStart(2, '0')}:00</strong>.</p>}
                {productivityPatterns.bestWeekday && <p><strong>{productivityPatterns.bestWeekday.day}</strong> is your most productive day.</p>}
                {productivityPatterns.completionRate !== null && <p><strong>{productivityPatterns.completionRate}%</strong> of reflected sessions were completed; {productivityPatterns.blocked} were blocked and {productivityPatterns.abandoned} were abandoned.</p>}
              </div>
            </section>}

            <div className="report-timerange">
              <button
                className={`range-btn ${timeRange === 'week' ? 'active' : ''}`}
                aria-pressed={timeRange === 'week'}
                onClick={() => selectRange('week')}
              >
                Week
              </button>
              <button
                className={`range-btn ${timeRange === 'month' ? 'active' : ''}`}
                aria-pressed={timeRange === 'month'}
                onClick={() => selectRange('month')}
              >
                Month
              </button>
              <button
                className={`range-btn ${timeRange === 'year' ? 'active' : ''}`}
                aria-pressed={timeRange === 'year'}
                onClick={() => selectRange('year')}
              >
                Year
              </button>
            </div>

            <div className="chart-container">
              <div className="chart">
                {Object.entries(chartData).map(([dateStr, data]) => (
                  <div key={dateStr} className="chart-bar-wrapper">
                    <div className="chart-bar-label">{data.label.split(',')[0]}</div>
                    <div className="chart-bar-container">
                      <ChartBar
                        type={timeRange === 'week' ? 'button' : undefined}
                        aria-label={timeRange === 'week' ? `${data.label}: ${data.value.toFixed(1)} hours` : undefined}
                        aria-pressed={timeRange === 'week' ? selectedDay?.date === dateStr : undefined}
                        className={`chart-bar ${(timeRange === 'week' && selectedDay?.date === dateStr) ? 'selected' : ''}`}
                        style={{ height: `${(data.value / maxHours) * 120}px` }}
                        title={`${data.value.toFixed(1)}h`}
                        onClick={() => {
                          if (timeRange !== 'week') return;
                          setSelectedDay({ date: dateStr });
                        }}
                      />
                    </div>
                    <div className="chart-bar-value">{data.value.toFixed(1)}h</div>
                  </div>
                ))}
              </div>
            </div>

            <Achievements history={pomodoroHistory} />

            {taskInsights.length > 0 && <section className="task-insights"><h3>Task history</h3>{taskInsights.map(task => <div key={task.key}><strong>{task.name}</strong><span>{task.sessions} sessions · {(task.minutes / 60).toFixed(1)}h · {task.interruptions} interruptions{task.difficultyCount ? ` · difficulty ${(task.difficultyTotal / task.difficultyCount).toFixed(1)}/5` : ''}</span></div>)}</section>}

            {renderTasks()}

            <div className="report-actions">
              <button className="export-btn" onClick={() => {
                const csv = generateCSV(pomodoroHistory);
                const dateStr = getLocalDateKey();
                downloadFile(csv, `pomodoro_history_${dateStr}.csv`, 'text/csv');
              }}>
                Export CSV
              </button>
              <button className="export-btn" onClick={() => {
                const backup = JSON.stringify(createBackup({ tasks, archivedTasks, pomodoroHistory, settings, city, favoriteCities, customLocations }), null, 2);
                downloadFile(backup, `world_focus_backup_${getLocalDateKey()}.json`, 'application/json');
              }}>Export JSON</button>
              <button className="export-btn" onClick={() => importInputRef.current?.click()}>Import JSON</button>
              <input ref={importInputRef} type="file" accept="application/json,.json" hidden onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                try {
                  const backup = parseBackup(await file.text());
                  if (!await ask({ title: 'Replace your data with this backup?', message: 'Current tasks, history and settings will be replaced.', confirmLabel: 'Replace', danger: true })) return;
                  if (typeof backup.city === 'string') setCity(backup.city);
                  if (backup.favoriteCities) setFavoriteCities(backup.favoriteCities);
                  if (backup.customLocations) setCustomLocations(backup.customLocations);
                  setTasks(backup.tasks);
                  setArchivedTasks(backup.archivedTasks);
                  setPomodoroHistory(backup.pomodoroHistory);
                  setSettings(prev => ({ ...prev, ...backup.settings, spotifyToken: prev.spotifyToken, spotifyRefreshToken: prev.spotifyRefreshToken, spotifyTokenExpiresAt: prev.spotifyTokenExpiresAt }));
                } catch {
                  await ask({ title: 'This backup cannot be imported', message: 'The file is invalid or unsupported.', confirmLabel: 'OK', cancelLabel: null });
                }
              }} />
              <button className="reset-btn" onClick={async () => {
                if (await ask({ title: 'Reset all data?', message: 'This deletes your tasks, archive and focus history. Export JSON first to keep a copy.', confirmLabel: 'Reset data', danger: true })) {
                  setPomodoroHistory({});
                  setTasks([]);
                  setArchivedTasks([]);
                }
              }}>
                Reset Data
              </button>
            </div>
          </div>
        </div>
      )}

      {askDialog}
      <ReflectionDialog reflection={reflection} onClose={closeReflection} />
    </>
  );
};

export default Report;
