import React, { Suspense, lazy, useEffect, useState } from 'react';
import Icon from '../components/ui/Icon';
import { Analytics } from '@vercel/analytics/react';
import BackgroundVideo from '../features/location/BackgroundVideo';
import Timer from '../features/timer/Timer';
import CitySelector from '../features/location/CitySelector';
import TaskList from '../features/tasks/TaskList';
import DailyProgress from '../features/location/DailyProgress';
import SharedSessionControl from '../features/shared/SharedSessionControl';
import { browserLocalStorage } from '../lib/browserStorage';
import { useUserData } from '../providers/UserDataProvider.jsx';
import { hasCompletedOnboarding, setOnboardingCompleted } from '../lib/storage.js';
import { useLiveLocations } from '../features/location/useLiveLocations';
import { useSpotifySession } from '../features/audio/useSpotifySession';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { startThirdPartyPerformanceMonitoring } from '../lib/performanceMonitoring';

const LofiPlayer = lazy(() => import('../features/audio/LofiPlayer'));
const SpotifyPlayer = lazy(() => import('../features/audio/SpotifyPlayer'));
const Report = lazy(() => import('../features/report/Report'));
const SettingsModal = lazy(() => import('../features/settings/SettingsModal'));
const FeedbackModal = lazy(() => import('../features/feedback/FeedbackModal'));
const WelcomeModal = lazy(() => import('../features/onboarding/WelcomeModal'));
const OnboardingTour = lazy(() => import('../features/onboarding/OnboardingTour'));

import AchievementWatcher from '../features/report/AchievementWatcher';
import './App.css';

const VIDEO_KEY = 'pomodoro-background-video';
// People who ask for less motion start with the video off; an explicit choice wins.
const isVideoInitiallyOn = () => {
  const saved = browserLocalStorage.getItem(VIDEO_KEY);
  return saved ? saved === 'on' : !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
};

const SYNC_LABELS = {
  local: 'Local',
  temporary: 'Temporary data',
  syncing: 'Syncing',
  synced: 'Synced',
  offline: 'Offline',
  queued: 'Offline · changes queued',
  error: 'Sync error',
};

function App() {
  const {
    loading: userDataLoading,
    userId,
    city,
    setCity,
    settings,
    setSettings,
    persistSpotifySecretsToLocalStorage,
    customLocations,
    syncStatus,
  } = useUserData();

  const [showSettings, setShowSettings] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showTour, setShowTour] = useState(false);
  const [videoOn, setVideoOn] = useState(isVideoInitiallyOn);
  // Browsers only allow sound after a click, so each visit starts muted.
  const [sceneSoundOn, setSceneSoundOn] = useState(false);

  const toggleVideo = () => {
    browserLocalStorage.setItem(VIDEO_KEY, videoOn ? 'off' : 'on');
    if (videoOn) setSceneSoundOn(false);
    setVideoOn(!videoOn);
  };
  useEffect(() => startThirdPartyPerformanceMonitoring(), []);

  // Once user data has loaded, show the welcome screen to each user who has not finished onboarding.
  const [onboardingCheckedFor, setOnboardingCheckedFor] = useState(undefined);
  if (!userDataLoading && onboardingCheckedFor !== userId) {
    setOnboardingCheckedFor(userId);
    if (!hasCompletedOnboarding(userId)) setShowWelcome(true);
  }

  const handleStartTour = () => {
    setShowWelcome(false);
    setShowTour(true);
  };

  const handleSkipOnboarding = () => {
    setShowWelcome(false);
    setOnboardingCompleted(userId, true);
  };

  const handleTourComplete = () => {
    setShowTour(false);
    setOnboardingCompleted(userId, true);
  };

  const handleRestartTour = () => {
    setShowSettings(false);
    setShowWelcome(true);
  };

  const { visibleCities, currentCity, isValidatingLocations, locationsError, validationFailed, handleVideoError } = useLiveLocations({ userId, userDataLoading, city, setCity, customLocations });
  const { spotifyProduct } = useSpotifySession({ userId, settings, setSettings, persistSpotifySecretsToLocalStorage });
  useKeyboardShortcuts({ settings, setSettings, showSettings, setShowSettings });


  return (
    <div className="app-container">
      {!videoOn ? <div className="still-background" aria-hidden="true" /> : currentCity?.id ? (
        <BackgroundVideo key={currentCity.id} videoId={currentCity.id} soundOn={sceneSoundOn} onVideoError={handleVideoError} />
      ) : null}

      <div className="overlay">
        <header className="focus-header">
          <div className="brand-block">
            <span className="brand-mark" aria-hidden="true"></span>
            <div>
              <h1>World Focus</h1>
              <span>Make this session count</span>
            </div>
          </div>
          <div className={`sync-indicator ${syncStatus}`} title={`Data status: ${SYNC_LABELS[syncStatus]}`}>{SYNC_LABELS[syncStatus]}</div>
          <div className="top-widget-area">
            <SharedSessionControl />
            <DailyProgress />
          </div>
        </header>
        <div className="ambient-label" aria-hidden="true">
          <span className="live-dot"></span>
          Live atmosphere
        </div>
        {syncStatus === 'temporary' && <p role="status" className="storage-notice">Browser storage is unavailable. Your changes stay in this tab; export JSON from Insights before closing it.</p>}
        <main className="main-content">
          <div className="main-grid">
            {userDataLoading ? <div className="timer-loading glass-panel" role="status">Loading your workspace…</div> : <Timer key={userId ?? 'guest'} userId={userId} settings={settings} updateSettings={setSettings} />}
            <TaskList />
          </div>
        </main>

        <CitySelector
          currentCity={city}
          currentCityLabel={currentCity?.name}
          cities={visibleCities}
          onSelect={setCity}
          isLoading={isValidatingLocations}
          error={locationsError}
          validationFailed={validationFailed}
          videoOn={videoOn}
          onToggleVideo={toggleVideo}
          soundOn={sceneSoundOn}
          onToggleSound={() => setSceneSoundOn(!sceneSoundOn)}
        />
      </div>

      <AchievementWatcher />

      <Suspense fallback={null}>
        <Report />
      </Suspense>
      <button
        className="settings-btn"
        onClick={() => setShowSettings(true)}
        title="Settings"
        aria-label="Settings"
      >
        <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.1a2 2 0 0 1-1-1.74v-.47a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></svg>
        <span>Settings</span>
      </button>

      <button
        className="recommend-btn"
        onClick={() => setShowFeedbackModal(true)}
        title="Send feedback or suggest a YouTube live view"
        aria-label="Send feedback or suggest a YouTube live view"
      >
        <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path><line x1="9" y1="9" x2="15" y2="9"></line><line x1="9" y1="13" x2="15" y2="13"></line></svg>
        <span>Feedback</span>
      </button>

      <Suspense fallback={null}>
        {settings.musicProvider === 'spotify' ? (
          <SpotifyPlayer
            token={settings.spotifyToken}
            isPremium={spotifyProduct === 'premium'}
            playing={false}
            uri={settings.spotifySelectedPlaylistUri}
          />
        ) : <LofiPlayer />}
      </Suspense>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        <button onClick={() => document.querySelector('#focus-timer')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}><Icon name="timer" size={20} />Timer</button>
        <button onClick={() => document.querySelector('#focus-tasks')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}><Icon name="list" size={20} />Tasks</button>
        <button onClick={() => window.dispatchEvent(new Event('open-report'))}><Icon name="chart" size={20} />Insights</button>
        <button onClick={() => setShowSettings(true)}><Icon name="settings" size={20} />Settings</button>
        <button onClick={() => setShowFeedbackModal(true)}><Icon name="message" size={20} />Feedback</button>
      </nav>

      {showSettings && (
        <Suspense fallback={null}>
          <SettingsModal
            settings={settings}
            updateSettings={setSettings}
            onClose={() => setShowSettings(false)}
            onRestartTour={handleRestartTour}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <FeedbackModal
          open={showFeedbackModal}
          onClose={() => setShowFeedbackModal(false)}
          currentStreamId={currentCity?.id}
          currentStreamName={currentCity?.name}
        />
      </Suspense>

      {showWelcome && (
        <Suspense fallback={null}>
          <WelcomeModal
            onStartTour={handleStartTour}
            onSkip={handleSkipOnboarding}
          />
        </Suspense>
      )}

      {showTour && (
        <Suspense fallback={null}>
          <OnboardingTour onComplete={handleTourComplete} />
        </Suspense>
      )}

      <Analytics />
    </div>
  );
}

export default App;
