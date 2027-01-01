import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ALARM_SOUNDS, TICKING_SOUNDS } from '../../lib/sounds';
import { requestNotificationPermission, showNotification } from '../../lib/notifications';
import { emitFocusCompletion } from '../../lib/sessionEvents';
import { getModeMinutes } from '../../lib/timer';
import { clearTimerSession, readTimerSession, writeTimerSession } from '../../lib/timerSession';
import { startBackgroundInterval } from '../../lib/backgroundInterval';
import { useSharedSession } from '../../providers/SharedSessionProvider';
import CalendarActions from '../calendar/CalendarActions';

// A timer started before signing in follows the user into their account.
const readInitialSession = (userId) => {
  const options = { allowExpired: true };
  const own = readTimerSession(undefined, Date.now(), { ...options, userId });
  if (own || !userId) return own;
  const guest = readTimerSession(undefined, Date.now(), options);
  return guest?.isActive ? guest : null;
};

const Timer = ({ settings, updateSettings, userId = null }) => {
  const { roomId, isHost, remoteTimerState, publishTimerState, sendRoomEvent } = useSharedSession();
  const sharedLocked = Boolean(roomId && !isHost);
  const [initialSession] = useState(() => readInitialSession(userId));
  const initialRemainingMs = initialSession?.remainingMs ?? getModeMinutes('focus', settings) * 60 * 1000;
  const initialTotalSeconds = Math.ceil(initialRemainingMs / 1000);
  const [minutes, setMinutes] = useState(() => Math.floor(initialTotalSeconds / 60));
  const [seconds, setSeconds] = useState(() => initialTotalSeconds % 60);
  const [isActive, setIsActive] = useState(() => Boolean(initialSession?.isActive && initialRemainingMs > 0));
  const [mode, setMode] = useState(() => initialSession?.mode ?? 'focus');
  const optionsDialog = useRef(null);
  const pomodorosCompletedRef = useRef(initialSession?.completedFocusSessions ?? 0);

  const tickingAudioRef = useRef(null);
  const modeRef = useRef(mode);
  const settingsRef = useRef(settings);
  
  // Timestamp-based timing to prevent drift in background tabs
  const endAtRef = useRef(initialSession?.endAt ?? null);
  const remainingMsRef = useRef(initialRemainingMs);
  const configuredMinutesRef = useRef(getModeMinutes(initialSession?.mode ?? 'focus', settings));
  const lastSharedActivityRef = useRef(null);
  const durationMsRef = useRef(initialSession?.durationMs ?? getModeMinutes(initialSession?.mode ?? 'focus', settings) * 60 * 1000);
  const [durationMs, setDurationMs] = useState(() => initialSession?.durationMs ?? getModeMinutes(initialSession?.mode ?? 'focus', settings) * 60 * 1000);
  const transitionRef = useRef(null);
  const completionHandledRef = useRef(false);
  const followedSinceRef = useRef(null);
  const sharedLockedRef = useRef(sharedLocked);
  useEffect(() => { sharedLockedRef.current = sharedLocked; }, [sharedLocked]);
  useEffect(() => () => clearTimeout(transitionRef.current), []);

  useEffect(() => { if (userId) clearTimerSession(); }, [userId]);

  // Put the timer at the start of a phase, stopped. This also cancels a pending transition.
  const loadPhase = useCallback((nextMode, mins) => {
    clearTimeout(transitionRef.current);
    completionHandledRef.current = false;
    durationMsRef.current = mins * 60 * 1000;
    remainingMsRef.current = mins * 60 * 1000;
    endAtRef.current = null;
    setDurationMs(mins * 60 * 1000);
    setMode(nextMode);
    setIsActive(false);
    setMinutes(mins);
    setSeconds(0);
  }, []);

  // Keep refs in sync with state/props
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Reuse a single AudioContext to avoid hitting browser limits
  const audioContextRef = useRef(null);

  // Stable click sound callback
  const playClickSound = useCallback(() => {
    try {
      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const audioContext = audioContextRef.current;
      // Resume if suspended (e.g. after browser auto-suspend)
      if (audioContext.state === 'suspended') {
        audioContext.resume();
      }
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.frequency.value = 800;
      oscillator.type = 'sine';

      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.1);
    } catch {
      // Silently fail — click sound is non-critical
    }
  }, []);

  // Request notification permission on first interaction
  const notifPermissionRequested = useRef(false);

  // Keep timing side effects outside React state updaters (which may run twice).
  const toggleTimer = useCallback(() => {
    // A finished phase is waiting for its transition; starting it again would count it twice.
    if (sharedLocked || (!isActive && remainingMsRef.current <= 0)) return;
    playClickSound();
    // Ask for notification permission once on first start
    if (!notifPermissionRequested.current) {
      notifPermissionRequested.current = true;
      requestNotificationPermission();
    }
    if (!isActive) {
      clearTimeout(transitionRef.current);
      completionHandledRef.current = false;
      endAtRef.current = Date.now() + remainingMsRef.current;
    } else {
      remainingMsRef.current = Math.max(0, endAtRef.current - Date.now());
      endAtRef.current = null;
    }
    setIsActive(!isActive);
  }, [playClickSound, sharedLocked, isActive]);

  // Stable reset callback using refs to access current mode/settings
  const resetTimer = useCallback(() => {
    if (sharedLocked) return;
    loadPhase(modeRef.current, getModeMinutes(modeRef.current, settingsRef.current));
    clearTimerSession(undefined, userId);
  }, [sharedLocked, loadPhase, userId]);

  const addFiveMinutes = () => {
    if (remainingMsRef.current <= 0) return;
    const extra = 5 * 60 * 1000;
    durationMsRef.current += extra;
    setDurationMs(durationMsRef.current);
    remainingMsRef.current += extra;
    if (isActive && endAtRef.current) endAtRef.current += extra;
    const totalSeconds = Math.ceil(remainingMsRef.current / 1000);
    setMinutes(Math.floor(totalSeconds / 60));
    setSeconds(totalSeconds % 60);
  };

  const skipBreak = () => {
    if (mode === 'focus') return;
    setTimerMode('focus');
  };

  useEffect(() => {
    if (!isActive) return undefined;
    const confirmExit = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', confirmExit);
    return () => window.removeEventListener('beforeunload', confirmExit);
  }, [isActive]);

  useEffect(() => {
    window.addEventListener('timer-toggle', toggleTimer);
    window.addEventListener('timer-reset', resetTimer);

    return () => {
      window.removeEventListener('timer-toggle', toggleTimer);
      window.removeEventListener('timer-reset', resetTimer);
    };
  }, [toggleTimer, resetTimer]);

  const configuredMinutes = getModeMinutes(mode, settings);
  useEffect(() => {
    const mins = configuredMinutes;
    // Only a changed duration resets an idle timer. Pause and audio settings
    // must preserve the user's remaining time, including restored sessions.
    if (mins === configuredMinutesRef.current) return;
    configuredMinutesRef.current = mins;
    if (isActive || sharedLocked) return;
    durationMsRef.current = mins * 60 * 1000;
    remainingMsRef.current = mins * 60 * 1000;
    const timeoutId = setTimeout(() => {
      setDurationMs(mins * 60 * 1000);
      setMinutes(mins);
      setSeconds(0);
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [configuredMinutes, isActive, sharedLocked]);

  useEffect(() => {
    writeTimerSession({
      mode,
      isActive,
      endAt: endAtRef.current,
      remainingMs: remainingMsRef.current,
      durationMs: durationMsRef.current,
      completedFocusSessions: pomodorosCompletedRef.current,
    }, undefined, userId);
  }, [mode, isActive, minutes, seconds, userId]);

  useEffect(() => {
    if (!roomId || !isHost) return;
    publishTimerState({ mode, isActive, endAt: endAtRef.current, remainingMs: remainingMsRef.current, durationMs: durationMsRef.current, completedFocusSessions: pomodorosCompletedRef.current, sentAt: Date.now() });
  }, [roomId, isHost, mode, isActive, minutes, seconds, publishTimerState]);

  useEffect(() => {
    if (!roomId || !isHost) return;
    const state = `${mode}:${isActive}`;
    if (lastSharedActivityRef.current && lastSharedActivityRef.current !== state) {
      const label = isActive ? `started ${mode === 'focus' ? 'a focus session' : 'a break'}` : `paused ${mode === 'focus' ? 'the focus session' : 'the break'}`;
      sendRoomEvent({ type: 'activity', text: label });
    }
    lastSharedActivityRef.current = state;
  }, [roomId, isHost, mode, isActive, sendRoomEvent]);

  useEffect(() => {
    if (!sharedLocked || !remoteTimerState) return;
    const timeoutId = window.setTimeout(() => {
      const remaining = remoteTimerState.isActive && remoteTimerState.endAt
        ? Math.max(0, remoteTimerState.endAt - Date.now())
        : Math.max(0, Number(remoteTimerState.remainingMs) || 0);
      const totalSeconds = Math.ceil(remaining / 1000);
      if (remoteTimerState.isActive && remaining > 0 && (remoteTimerState.endAt !== endAtRef.current || remoteTimerState.mode !== modeRef.current)) {
        completionHandledRef.current = false;
      }
      if (remoteTimerState.mode !== 'focus') followedSinceRef.current = null;
      else if (remoteTimerState.isActive && remaining > 0) followedSinceRef.current ??= Date.now();
      setMode(remoteTimerState.mode);
      setIsActive(Boolean(remoteTimerState.isActive && remaining > 0));
      endAtRef.current = remoteTimerState.isActive ? remoteTimerState.endAt : null;
      remainingMsRef.current = remaining;
      if (Number.isFinite(remoteTimerState.durationMs) && remoteTimerState.durationMs > 0) {
        durationMsRef.current = remoteTimerState.durationMs;
        setDurationMs(remoteTimerState.durationMs);
      }
      if (Number.isInteger(remoteTimerState.completedFocusSessions) && remoteTimerState.completedFocusSessions >= 0) pomodorosCompletedRef.current = remoteTimerState.completedFocusSessions;
      setMinutes(Math.floor(totalSeconds / 60));
      setSeconds(totalSeconds % 60);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [remoteTimerState, sharedLocked]);

  // Helper to handle timer completion
  const handleTimerComplete = useCallback((endedAt = Date.now()) => {
    const currentSettings = settingsRef.current;
    let alarmFinished = false;

    const finishAlarm = () => {
      if (alarmFinished) return;
      alarmFinished = true;
      window.dispatchEvent(new Event('timer-alarm-end'));
    };
    
    // Play alarm sound with repeat
    const playAlarm = (times = 1, { fallback } = {}) => {
      if (times <= 0) {
        finishAlarm();
        return;
      }
      const resolvedUrl = ALARM_SOUNDS[currentSettings.sound] || ALARM_SOUNDS.bell;
      const audio = new Audio(resolvedUrl);
      audio.volume = (currentSettings.alarmVolume ?? 70) / 100;
      audio.onended = () => {
        if (times > 1) {
          setTimeout(() => playAlarm(times - 1), 200);
        } else {
          finishAlarm();
        }
      };
      audio.play().catch(e => {
        const fallbackUrl = fallback || ALARM_SOUNDS.bell;
        if (fallbackUrl && fallbackUrl !== resolvedUrl) {
          const retry = new Audio(fallbackUrl);
          retry.volume = (currentSettings.alarmVolume ?? 70) / 100;
          retry.onended = audio.onended;
          retry.play().catch(err => {
            console.warn('Audio play failed', err);
            finishAlarm();
          });
          return;
        }
        console.warn('Audio play failed', e);
        finishAlarm();
      });
    };

    window.dispatchEvent(new Event('timer-alarm-start'));
    playAlarm(currentSettings.alarmRepeat ?? 3);
    if (navigator.vibrate && currentSettings.vibrationEnabled !== false) navigator.vibrate([120, 80, 180]);

    // Browser notification (especially useful when tab is in background)
    if (modeRef.current === 'focus') {
      showNotification('Focus session complete! 🎯', {
        body: 'Great work! Time for a break.',
        tag: 'pomodoro-timer',
      });
    } else {
      showNotification('Break is over! ⏱️', {
        body: 'Ready to focus again?',
        tag: 'pomodoro-timer',
      });
    }

    // Emit pomodoro completion event
    if (modeRef.current === 'focus') {
      // Guests are credited for the part of the host's session they were present for.
      const attendedMs = sharedLockedRef.current && followedSinceRef.current
        ? Math.min(durationMsRef.current, Math.max(60_000, endedAt - followedSinceRef.current))
        : durationMsRef.current;
      followedSinceRef.current = null;
      emitFocusCompletion({ duration: Math.round(attendedMs / 60_000), sessionId: crypto.randomUUID(), endedAt });
    }

    // Guests follow host transitions; local controls cancel this delayed action.
    if (sharedLockedRef.current) return;
    transitionRef.current = setTimeout(() => {
      const currentMode = modeRef.current;
      const latestSettings = settingsRef.current;
      
      const finishedFocus = currentMode === 'focus';
      if (finishedFocus) pomodorosCompletedRef.current += 1;
      const nextMode = !finishedFocus ? 'focus' : pomodorosCompletedRef.current % 4 === 0 ? 'longBreak' : 'shortBreak';
      loadPhase(nextMode, getModeMinutes(nextMode, latestSettings));
      if (finishedFocus ? latestSettings.autoStartBreaks : latestSettings.autoStartPomodoros) {
        endAtRef.current = Date.now() + remainingMsRef.current;
        setIsActive(true);
      }
    }, 1000);
  }, [loadPhase]);

  useEffect(() => {
    if (!initialSession?.isActive || initialRemainingMs > 0) return;
    // Defer recovery so React's initial effect replay cannot duplicate it.
    const timeout = setTimeout(() => {
      if (completionHandledRef.current) return;
      completionHandledRef.current = true;
      handleTimerComplete(initialSession.endAt);
    }, 0);
    return () => clearTimeout(timeout);
  }, [initialSession, initialRemainingMs, handleTimerComplete]);

  // Track previous second for ticking sound
  const prevSecondRef = useRef(-1);

  useEffect(() => {
    if (!isActive) {
      document.title = 'World Focus · Pomodoro timer';
      prevSecondRef.current = -1;
      return;
    }

    const tick = () => {
      const now = Date.now();
      const remaining = Math.max(0, endAtRef.current - now);
      remainingMsRef.current = remaining;
      
      const totalSeconds = Math.ceil(remaining / 1000);
      const displayMinutes = Math.floor(totalSeconds / 60);
      const displaySeconds = totalSeconds % 60;
      
      setMinutes(displayMinutes);
      setSeconds(displaySeconds);
      
      // Update document title
      const timeString = `${String(displayMinutes).padStart(2, '0')}:${String(displaySeconds).padStart(2, '0')}`;
      const modeString = modeRef.current === 'focus' ? 'Focus' : 'Break';
      document.title = `${timeString} - ${modeString}`;
      
      // Play ticking sound if enabled (only when second changes)
      const currentSettings = settingsRef.current;
      if (displaySeconds !== prevSecondRef.current && remaining > 0) {
        prevSecondRef.current = displaySeconds;
        if (currentSettings.tickingSound && currentSettings.tickingSound !== 'none') {
          const soundUrl = TICKING_SOUNDS[currentSettings.tickingSound];
          if (soundUrl) {
            if (!tickingAudioRef.current || tickingAudioRef.current._soundKey !== currentSettings.tickingSound) {
              tickingAudioRef.current = new Audio(soundUrl);
              tickingAudioRef.current._soundKey = currentSettings.tickingSound;
            }
            tickingAudioRef.current.currentTime = 0;
            tickingAudioRef.current.volume = ((currentSettings.tickingVolume ?? 50) / 100) * 0.3;
            tickingAudioRef.current.play().catch(e => console.warn('Tick sound failed', e));
          }
        }
      }
      
      // Timer completed
      if (remaining <= 0 && !completionHandledRef.current) {
        completionHandledRef.current = true;
        const endedAt = endAtRef.current;
        setIsActive(false);
        endAtRef.current = null;
        setMinutes(0);
        setSeconds(0);
        handleTimerComplete(endedAt);
      }
    };

    // Run immediately, then every 100ms for accuracy
    tick();
    return startBackgroundInterval(tick, 100);
  }, [isActive, handleTimerComplete]);



  const setTimerMode = (newMode) => {
    loadPhase(newMode, getModeMinutes(newMode, settings));
    clearTimerSession(undefined, userId);
  };

  const applyPreset = (focusDuration, shortBreakDuration, longBreakDuration) => {
    updateSettings(prev => ({ ...prev, focusDuration, shortBreakDuration, longBreakDuration }));
    loadPhase('focus', focusDuration);
    optionsDialog.current.close();
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // Fullscreen can be unavailable in embedded browsers.
    }
  };

  const elapsed = Math.min(1, Math.max(0, 1 - ((minutes * 60 + seconds) * 1000) / durationMs));

  return (
    <div id="focus-timer" className={`timer-container glass-panel ${mode !== 'focus' ? `break-mode ${mode === 'longBreak' ? 'long-break' : 'short-break'}` : 'focus-mode'}`}>
      <div className="timer-heading" aria-live="polite">
        <span className={`status-dot ${isActive ? 'active' : ''}`}></span>
        {mode !== 'focus' && <strong className="phase-badge">Break</strong>}
        <span>{mode === 'focus'
          ? (isActive ? 'Focus in progress' : 'Ready when you are')
          : `${mode === 'longBreak' ? 'Long' : 'Short'} break ${isActive ? 'in progress' : 'paused'}`}</span>
      </div>
      <div className="timer-modes" role="group" aria-label="Timer mode">
        <button
          className={mode === 'focus' ? 'active' : ''}
          aria-pressed={mode === 'focus'}
          onClick={() => setTimerMode('focus')}
          disabled={sharedLocked}
        >
          Focus
        </button>
        <button
          className={mode === 'shortBreak' ? 'active' : ''}
          aria-pressed={mode === 'shortBreak'}
          onClick={() => setTimerMode('shortBreak')}
          disabled={sharedLocked}
        >
          Short break
        </button>
        <button
          className={mode === 'longBreak' ? 'active' : ''}
          aria-pressed={mode === 'longBreak'}
          onClick={() => setTimerMode('longBreak')}
          disabled={sharedLocked}
        >
          Long break
        </button>
      </div>
      <div className="session-options">
        <button type="button" className="session-options-toggle" aria-haspopup="dialog"
          onClick={() => optionsDialog.current.showModal()}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M3 7h5m5 0h8M3 17h10m5 0h3"/><circle cx="10.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>
          </svg>
          Session options
        </button>
        <dialog ref={optionsDialog} className="session-dialog" aria-labelledby="session-title"
          onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
          <div className="session-option-grid">
            <header>
              <h2 id="session-title">Session options</h2>
              <button aria-label="Close session options" onClick={() => optionsDialog.current.close()}>×</button>
            </header>
            <div className="option-row">
              <span className="option-row-label" id="preset-row-label">Focus length</span>
              <div className="timer-tools presets" role="group" aria-labelledby="preset-row-label">
                {[[25, 5, 15, 'Classic'], [50, 10, 20, 'Deep'], [90, 15, 30, 'Flow']].map(([focus, short, long, name]) => (
                  <button key={name} onClick={() => applyPreset(focus, short, long)} disabled={sharedLocked}
                    aria-pressed={settings.focusDuration === focus && settings.shortBreakDuration === short && settings.longBreakDuration === long}>
                    <strong>{focus} min</strong>{name}
                  </button>
                ))}
                {(Array.isArray(settings.customPresets) ? settings.customPresets : []).map(preset => (
                  <button key={preset.id} onClick={() => applyPreset(preset.focusDuration, preset.shortBreakDuration, preset.longBreakDuration)} disabled={sharedLocked}><strong>{preset.focusDuration} min</strong>{preset.name}</button>
                ))}
              </div>
            </div>
            <div className="option-row">
              <span className="option-row-label" id="calendar-row-label">Add to calendar</span>
              <CalendarActions labelledBy="calendar-row-label" />
            </div>
            <div className="option-row">
              <div className="timer-tools">
                <button onClick={() => { optionsDialog.current.close(); toggleFullscreen(); }}>
                  {document.fullscreenElement ? 'Exit full screen' : 'Full screen'}
                </button>
              </div>
            </div>
          </div>
        </dialog>
      </div>

      <ClockFace minutes={minutes} seconds={seconds} />
      <div className="timer-progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${elapsed})` }} />
        <i style={{ left: `${elapsed * 100}%` }} />
      </div>
      <p className="timer-caption">{sharedLocked ? 'Following the host timer.' : mode === 'focus' ? 'Protect this time. One thing at a time.' : 'Step away and let your attention reset.'}</p>

      <div className="timer-controls">
        <button className="primary-btn" onClick={toggleTimer} disabled={sharedLocked}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d={isActive ? 'M3 2h4v12H3zm6 0h4v12H9z' : 'M3 1.5v13L14 8z'} />
          </svg>
          {sharedLocked ? 'Host controls timer' : isActive ? 'Pause session' : mode === 'focus' ? 'Start focus' : 'Start break'}
        </button>
        <button className="reset-btn" onClick={resetTimer} disabled={sharedLocked}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M3 4v6h6M3 10a9 9 0 1 1 1 7" />
          </svg>
          Reset
        </button>
      </div>
      <div className="session-tools">
        <button onClick={addFiveMinutes} disabled={sharedLocked}>Add 5 min</button>
        {mode !== 'focus' && <button onClick={skipBreak} disabled={sharedLocked}>Skip break</button>}
      </div>

      <style>{`
        .timer-container {
          padding: clamp(1.5rem, 4vw, 2.5rem);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 1.4rem;
          min-width: 0;
          justify-content: center;
          background: linear-gradient(145deg, rgba(17,20,24,0.84), rgba(8,10,12,0.72));
          transition: background 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease;
        }
        .timer-container.break-mode {
          background: linear-gradient(145deg, rgba(8, 54, 53, 0.94), rgba(5, 29, 35, 0.9));
          border-color: rgba(84, 224, 196, 0.42);
          box-shadow: inset 0 1px 0 rgba(255,255,255,0.08), 0 18px 50px rgba(0, 25, 28, 0.3);
        }
        .timer-container.long-break {
          background: linear-gradient(145deg, rgba(40, 34, 83, 0.94), rgba(18, 24, 51, 0.9));
          border-color: rgba(151, 137, 255, 0.42);
        }
        .timer-heading { display: flex; align-items: center; gap: 0.5rem; color: var(--text-secondary); font-size: 0.75rem; letter-spacing: 0.04em; }
        .phase-badge { padding: 0.2rem 0.5rem; border-radius: 999px; background: rgba(84, 224, 196, 0.16); color: #8af3dd; font-size: 0.72rem; letter-spacing: 0.12em; text-transform: uppercase; }
        .long-break .phase-badge { background: rgba(151, 137, 255, 0.18); color: #c6bdff; }
        .status-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--text-muted); }
        .status-dot.active { background: var(--success-color); box-shadow: 0 0 12px var(--success-color); }
        .break-mode .status-dot.active { background: #54e0c4; box-shadow: 0 0 12px #54e0c4; }
        .long-break .status-dot.active { background: #9789ff; box-shadow: 0 0 12px #9789ff; }
        .timer-container { --phase: var(--accent-color); }
        .timer-container.short-break { --phase: #54e0c4; }
        .timer-container.long-break { --phase: #b6aaff; }
        .timer-container.focus-mode {
          background: radial-gradient(ellipse at top, #492b3666, transparent 70%), linear-gradient(145deg, #191b28eb, #090c14d9);
        }
        .timer-progress { position: relative; width: min(94%, 18rem); height: 14px; margin-top: -0.5rem; color: var(--phase); }
        .timer-progress::before, .timer-progress span {
          content: ''; position: absolute; inset: 0;
          background: currentColor;
          mask: repeating-linear-gradient(90deg, black 0 2px, transparent 2px 6px) center / 100% 50% no-repeat,
                repeating-linear-gradient(90deg, black 0 2px, transparent 2px 30px);
        }
        .timer-progress::before { color: #ffffff52; }
        .timer-progress span { transform-origin: left; mask: none; height: 2px; top: 6px; transition: transform 1s linear; }
        .timer-progress i { position: absolute; inset-block: -2px; width: 3px; border-radius: 4px; background: currentColor; transition: left 1s linear; }
        .timer-controls button { display: inline-flex; gap: .55rem; align-items: center; justify-content: center; }
        .clock-digit { display: inline-block; }
        @media (prefers-reduced-motion: no-preference) {
          .clock-digit { animation: digit-in 180ms ease-out; }
        }
        @keyframes digit-in { from { opacity: .48; transform: translateY(-.13em); } }
        .timer-caption { margin: -0.4rem 0 0; color: var(--text-muted); font-size: 0.78rem; text-align: center; }
        .timer-modes {
          display: flex;
          gap: 0.25rem;
          background: rgba(255,255,255,0.045);
          padding: 0.35rem;
          border-radius: 99px;
        }
        .timer-modes button {
          background: transparent;
          color: var(--text-secondary);
          padding: 0.65rem 0.8rem;
          border-radius: 99px;
          font-size: 0.8rem;
          font-weight: 500;
        }
        .timer-modes button.active {
          background: color-mix(in srgb, var(--phase) 16%, transparent);
          color: color-mix(in srgb, var(--phase) 66%, white);
          font-weight: 600;
        }
        .break-mode .timer-modes button.active { background: rgba(84, 224, 196, 0.2); color: #b8fff0; }
        .long-break .timer-modes button.active { background: rgba(151, 137, 255, 0.22); color: #ded9ff; }
        .session-dialog {
          width: min(30rem, 94vw); max-height: 88dvh; margin: auto; padding: 0;
          color: white; text-shadow: none; text-align: left; background: #171a25;
          border: 1px solid #ffffff24; border-radius: 22px; box-shadow: 0 28px 90px #0008;
          overscroll-behavior: contain;
        }
        .session-dialog::backdrop { background: #06081299; backdrop-filter: blur(7px); }
        .session-option-grid { padding: clamp(1rem, 4vw, 1.65rem); display: grid; gap: 1.35rem; grid-template-columns: minmax(0,1fr); }
        .session-option-grid header { display: flex; align-items: center; justify-content: space-between; }
        .session-option-grid h2 { font-size: 1.4rem; margin: 0; letter-spacing: -.03em; }
        .session-option-grid header button { background: #ffffff0d; color: white; border-radius: 50%; width: 36px; height: 36px; font-size: 1.4rem; }
        .option-row { display: grid; gap: .65rem; }
        .option-row-label { font-size: .92rem; color: #d3d5de; }
        .session-dialog .presets { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: .5rem; }
        .session-dialog .presets button { flex-direction: column; gap: .2rem; padding: .9rem .25rem; border-radius: 13px; overflow-wrap: anywhere; }
        .presets strong { font-size: 1.1rem; color: white; }
        .session-dialog .presets button[aria-pressed=true] { border-color: #ff8984; background: #ff716b18; color: #ffaaa5; }
        .session-dialog .calendar-actions > :is(a,button) { flex: 1 0 auto; border-radius: 10px; min-height: 42px; }
        .session-dialog .option-row:last-child { padding-top: 1rem; border-top: 1px solid #ffffff1a; }
        .session-dialog .option-row:last-child button { width: 100%; border-radius: 10px; min-height: 42px; }
        .timer-tools, .calendar-actions { display: flex; flex-wrap: wrap; gap: 0.35rem; }
        .timer-tools button, .calendar-actions a, .calendar-actions > button { min-height: 36px; display: inline-flex; align-items: center; justify-content: center; padding: 0.35rem 0.75rem; border: 1px solid var(--glass-border); border-radius: 999px; background: rgba(255,255,255,0.04); color: var(--text-secondary); text-decoration: none; font-size: 0.78rem; line-height: 1.2; }
        .timer-tools button:hover, .calendar-actions a:hover, .calendar-actions > button:hover { color: #fff; border-color: rgba(255,255,255,0.24); }
        @media (max-width: 420px) { .option-row { grid-template-columns: 1fr; gap: 0.15rem; } .option-row-label { line-height: 1.6; } }
        .time-display {
          font-size: clamp(4.5rem, 9vw, 7rem);
          font-weight: 300;
          letter-spacing: -0.035em;
          line-height: 1;
          font-variant-numeric: tabular-nums;
        }
        .timer-controls {
          display: flex;
          gap: 1.5rem;
          align-items: center;
        }
        .session-options { width: 100%; text-align: center; }
        .session-options-toggle { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; cursor: pointer; color: var(--text-secondary); background: transparent; border: 0; min-height: 36px; font-size: 0.8rem; padding: 0.5rem; border-radius: 8px; }
        .session-options-toggle:hover { color: #fff; }
        .session-tools { display: flex; gap: 0.55rem; margin: -0.8rem 0 -0.4rem; }
        .session-tools button { background: transparent; color: var(--text-muted); min-height: 36px; padding: 0.4rem 0.6rem; border-radius: 8px; text-decoration: underline; text-decoration-color: rgba(255,255,255,0.3); text-underline-offset: 4px; font-size: 0.75rem; }
        .session-tools button:hover { color: #fff; }
        .primary-btn {
          background: var(--accent-color);
          color: #1a0807;
          padding: 0.95rem 2rem;
          border-radius: 99px;
          font-weight: 600;
          letter-spacing: 0.01em;
          font-size: 1rem;
        }
        .break-mode .primary-btn { background: #54e0c4; color: #062d2c; }
        .long-break .primary-btn { background: #a99eff; color: #181535; }
        .primary-btn:hover {
          transform: translateY(-1px);
          background: #ff837d;
          box-shadow: 0 12px 30px rgba(255,113,107,0.24);
        }
        .break-mode .primary-btn:hover { background: #74ecd4; box-shadow: 0 12px 30px rgba(84,224,196,0.2); }
        .long-break .primary-btn:hover { background: #bbb2ff; box-shadow: 0 12px 30px rgba(151,137,255,0.22); }
        .primary-btn:active { transform: scale(0.98); }
        .reset-btn {
          background: transparent;
          color: var(--text-secondary);
          min-height: 44px;
          padding: 0 1rem;
          border: none;
          font-weight: 600;
          letter-spacing: 0.02em;
          font-size: 0.9rem;
          cursor: pointer;
          transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease, opacity 0.2s ease;
        }
        .reset-btn:hover {
          color: #fff;
          transform: translateY(-1px);
        }

        @media (max-width: 768px) {
          .timer-container {
            width: 100%;
            min-width: 0;
            padding: 1.5rem;
            gap: 1.25rem;
          }
          .time-display {
            font-size: clamp(3.5rem, 20vw, 6rem);
          }
          
          @media (max-width: 380px) {
            .time-display {
                font-size: 19vw;
            }
          }
          .timer-controls {
            width: 100%;
            gap: 0.75rem;
          }
          .primary-btn {
            flex: 1;
            padding: 0.9rem 1rem;
          }
        }

        @media (max-width: 420px) {
          .timer-controls {
            flex-direction: row;
            align-items: center;
          }
          .primary-btn {
            width: auto;
            letter-spacing: 0;
          }
          .reset-btn {
            padding: 0.75rem 0.5rem;
            background: transparent;
            border: none;
            color: var(--text-secondary);
          }
        }

        @media (min-width: 981px) {
          .main-grid #focus-timer {
            background: transparent;
            border: 0;
            box-shadow: none;
            backdrop-filter: none;
            -webkit-backdrop-filter: none;
            padding: 0;
            gap: clamp(.85rem, 2.45vh, 1.75rem);
            text-shadow: 0 2px 16px #03051099;
          }
          #focus-timer .timer-heading { font-size: .9rem; color: #eeeef5; }
          #focus-timer .status-dot:not(.active) { background: var(--phase); }
          #focus-timer .timer-modes {
            background: #0c0f1bbf;
            border: 1px solid #ffffff26;
            backdrop-filter: blur(20px);
          }
          #focus-timer .timer-modes button { font-size: .94rem; padding: .8rem 1.35rem; }
          #focus-timer .timer-modes .active { background: var(--phase); color: #16121c; }
          #focus-timer .time-display {
            font-size: clamp(8rem, min(13.5vw, 22vh), 12.5rem);
            font-weight: 350;
            letter-spacing: -.018em;
            text-shadow: 0 5px 40px #0005;
          }
          #focus-timer .time-display:has(:nth-child(6)) { font-size: min(11vw, 10rem); }
          #focus-timer .timer-progress { width: min(80%, 32vw, 26.5rem); margin-block: 0 .4rem; }
          #focus-timer .timer-progress::before { color: #ffffff80; }
          #focus-timer .timer-caption { color: #e2e3eb; font-size: .92rem; }
          #focus-timer .timer-controls { gap: .85rem; }
          #focus-timer .primary-btn { min-width: 13rem; min-height: 58px; font-size: 1.1rem; }
          #focus-timer .reset-btn {
            min-height: 56px;
            padding-inline: 1.5rem;
            border-radius: 99px;
            background: #101320ad;
            border: 1px solid #ffffff38;
            color: white;
          }
          #focus-timer .reset-btn:hover { background: #292e40; }
          #focus-timer .session-options { order: 1; }
          #focus-timer .session-tools { margin: 0 0 -1rem; }
          #focus-timer :is(.session-tools button,.session-options-toggle) { font-size: .88rem; color: #eeeef6; }
        }
        @media (min-width: 981px) and (max-height: 760px) {
          .main-grid #focus-timer { gap: .72rem; }
          #focus-timer .session-tools { margin-bottom: -.75rem; }
        }
      `}</style>
    </div>
  );
};

// Adapted from the per-digit approach of React Bits Counter for a fixed mm:ss clock.
// Only changed digits remount, so the minute field stays still during a tick.
function ClockFace({ minutes, seconds }) {
  const format = value => String(Math.max(0, Number(value) || 0)).padStart(2, '0');
  const time = `${format(minutes)}:${format(seconds)}`;
  return (
    <div className="time-display" role="timer" aria-label={time}>
      {Array.from(time, (digit, index) => (
        <span aria-hidden="true" className="clock-digit" key={`${index}-${digit}`}>{digit}</span>
      ))}
    </div>
  );
}

export default Timer;
