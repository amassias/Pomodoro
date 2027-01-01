import Icon from '../../components/ui/Icon';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useUserData } from '../../providers/UserDataProvider.jsx';
import { useAskDialog } from '../../components/ui/useAskDialog';
import { moveItem } from '../../lib/moveItem';
import { useDialogFocus } from '../../hooks/useDialogFocus';

// Extract YouTube video ID from various URL formats
const extractYouTubeId = (input) => {
  if (!input) return null;
  
  // Already a video ID (11 characters, alphanumeric with - and _)
  if (/^[a-zA-Z0-9_-]{11}$/.test(input.trim())) {
    return input.trim();
  }
  
  // YouTube URL patterns
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/.*[?&]v=([a-zA-Z0-9_-]{11})/,
  ];
  
  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match) return match[1];
  }
  
  return null;
};

const CitySelector = ({ currentCity, currentCityLabel, cities, onSelect, isLoading = false, error = null, validationFailed = false, videoOn = true, onToggleVideo, soundOn = false, onToggleSound }) => {
  const { favoriteCities, toggleFavorite, addCustomLocation, removeCustomLocation, settings, setSettings } = useUserData();

  const { ask, askDialog } = useAskDialog();
  const collections = Array.isArray(settings.atmosphereCollections) ? settings.atmosphereCollections : [];
  const [showAddModal, setShowAddModal] = useState(false);
  const [newLocationName, setNewLocationName] = useState('');
  const [newLocationUrl, setNewLocationUrl] = useState('');
  const [addError, setAddError] = useState('');
  const addDialogRef = useRef(null);
  const closeAddDialog = useCallback(() => setShowAddModal(false), []);
  useDialogFocus({ open: showAddModal, onClose: closeAddDialog, dialogRef: addDialogRef });

  const categories = useMemo(() => {
    if (!cities) return [];

    // Get unique categories from cities
    const allCats = [...new Set(Object.values(cities).map(c => c.category))];

    // If we have any favorites, prepend "Favorites" category
    if (favoriteCities && favoriteCities.length > 0) {
      return ['Favorites', ...allCats];
    }
    return allCats;
  }, [cities, favoriteCities]);

  const [activeCategory, setActiveCategory] = useState(
    (favoriteCities && favoriteCities.length > 0) ? 'Favorites' : 'Urban Night'
  );

  const [isExpanded, setIsExpanded] = useState(false);
  const [isMenuRendered, setIsMenuRendered] = useState(false);
  const expansionTimerRef = useRef(null);
  const effectiveActiveCategory = categories.includes(activeCategory)
    ? activeCategory
    : (categories[0] || '');

  const currentCityName = currentCityLabel || cities?.[currentCity]?.name || 'Select Location';

  const closeExpandedMenu = useCallback(() => {
    if (expansionTimerRef.current) {
      window.clearTimeout(expansionTimerRef.current);
    }
    setIsExpanded(false);
    expansionTimerRef.current = window.setTimeout(() => {
      setIsMenuRendered(false);
      expansionTimerRef.current = null;
    }, 280);
  }, []);

  const toggleExpandedMenu = useCallback(() => {
    if (expansionTimerRef.current) {
      window.clearTimeout(expansionTimerRef.current);
      expansionTimerRef.current = null;
    }

    if (isExpanded) {
      closeExpandedMenu();
      return;
    }

    setIsMenuRendered(true);
    const reveal = () => setIsExpanded(true);
    if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(reveal);
    else window.setTimeout(reveal, 0);
  }, [closeExpandedMenu, isExpanded]);

  useEffect(() => () => {
    if (expansionTimerRef.current) {
      window.clearTimeout(expansionTimerRef.current);
    }
  }, []);

  const updateCollections = (change) => setSettings(prev => ({ ...prev, atmosphereCollections: change(Array.isArray(prev.atmosphereCollections) ? prev.atmosphereCollections : []) }));

  const saveAtmosphere = async () => {
    const name = await ask({ title: 'Save current atmosphere', input: { label: 'Atmosphere name', maxLength: 24 }, confirmLabel: 'Save' });
    if (!name) return;
    const collection = { id: crypto.randomUUID(), name, city: currentCity, musicProvider: settings.musicProvider || 'lofi', createdAt: new Date().toISOString() };
    updateCollections(list => [...list, collection].slice(-8));
  };

  const moveAtmosphere = (id, offset) => updateCollections(list => moveItem(list, id, offset));

  const applyAtmosphere = (collection) => {
    if (cities?.[collection.city]) onSelect(collection.city);
    setSettings(prev => ({ ...prev, musicProvider: collection.musicProvider || 'lofi' }));
    closeExpandedMenu();
  };

  const handleAddLocation = () => {
    setAddError('');
    
    const name = newLocationName.trim();
    if (!name) {
      setAddError('Please enter a name for this location');
      return;
    }
    
    const videoId = extractYouTubeId(newLocationUrl);
    if (!videoId) {
      setAddError('Please enter a valid YouTube URL or video ID');
      return;
    }
    
    const key = addCustomLocation(name, videoId);
    setNewLocationName('');
    setNewLocationUrl('');
    setShowAddModal(false);
    setActiveCategory('Custom');
    onSelect(key);
  };

  const renderExpandedContent = () => {
    if (isLoading) return <div className="status-msg">Loading locations…</div>;
    // Only show full error if no cities available (validation failed AND no fallback)
    if (error && (!cities || Object.keys(cities).length === 0)) {
      return <div className="status-msg">Unable to load locations</div>;
    }
    if (!cities || Object.keys(cities).length === 0) return <div className="status-msg">No locations available</div>;

    const visibleCitiesEntry = Object.entries(cities).filter(([key, city]) => {
      if (effectiveActiveCategory === 'Favorites') {
        return favoriteCities.includes(key);
      }
      return city.category === effectiveActiveCategory;
    });

    if (visibleCitiesEntry.length === 0 && effectiveActiveCategory === 'Favorites') {
      // This can happen if user un-favorites the last item in the list
      return <div className="status-msg">No favorites yet</div>;
    }

    const isCustomCategory = effectiveActiveCategory === 'Custom';

    return (
      <div className="expanded-content">
        {validationFailed && (
          <div className="validation-warning">
            Some streams may be offline. Couldn't verify availability.
          </div>
        )}
        <div className="category-tabs">
          {categories.map(cat => (
            <button
              key={cat}
              className={`cat-btn ${effectiveActiveCategory === cat ? 'active' : ''}`}
              aria-pressed={effectiveActiveCategory === cat}
              onClick={(e) => {
                e.stopPropagation();
                setActiveCategory(cat);
              }}
            >
                  {cat}
            </button>
          ))}
        </div>

        <div className="city-grid">
          {visibleCitiesEntry.map(([key, city]) => {
            const isFav = favoriteCities.includes(key);
            const isCustom = key.startsWith('custom_');
            return (
              <div key={key} className={`city-btn ${currentCity === key ? 'active' : ''}`}>
                <div className="city-btn-inner">
                  <button type="button" className="city-select-button" aria-pressed={currentCity === key} onClick={() => { onSelect(key); closeExpandedMenu(); }}>{city.name}</button>
                  <div className="city-btn-actions">
                    {isCustom && <button type="button" className="delete-icon" aria-label={`Remove ${city.name}`} onClick={async () => { if (await ask({ title: `Remove “${city.name}” from your custom locations?`, confirmLabel: 'Remove', danger: true })) removeCustomLocation(key); }}><Icon name="trash" size={16} /></button>}
                    <button type="button" className={`fav-icon ${isFav ? 'liked' : ''}`} aria-label={`${isFav ? 'Remove' : 'Add'} ${city.name} ${isFav ? 'from' : 'to'} favorites`} aria-pressed={isFav} onClick={() => toggleFavorite(key)}><Icon name="heart" size={17} filled={isFav} /></button>
                  </div>
                </div>
              </div>
            )
          })}
          
          {/* Add Location Button - show in Custom category or when it's empty */}
          {(isCustomCategory || visibleCitiesEntry.length === 0) && (
            <button
              className="city-btn add-location-btn"
              onClick={(e) => {
                e.stopPropagation();
                setShowAddModal(true);
              }}
            >
              <div className="city-btn-inner">
                <Icon name="plus" size={16} /><span>Add a location</span>
              </div>
            </button>
          )}
        </div>

        <div className="scene-controls">
          <button type="button" aria-pressed={videoOn} onClick={onToggleVideo}><Icon name={videoOn ? 'video' : 'video-off'} size={16} /> Live video</button>
          <button type="button" aria-pressed={soundOn} disabled={!videoOn} onClick={onToggleSound}><Icon name={soundOn ? 'sound' : 'sound-off'} size={16} /> Scene sound</button>
        </div>
        <div className="location-footer">
          <div className="atmosphere-collections">
            <button className="save-atmosphere" onClick={saveAtmosphere}>Save current atmosphere</button>
            {collections.map((collection, index) => (
              <div key={collection.id}>
                {collections.length > 1 && <button aria-label={`Move ${collection.name} earlier`} disabled={index === 0} onClick={() => moveAtmosphere(collection.id, -1)}><Icon name="chevron-left" size={16} /></button>}
                <button onClick={() => applyAtmosphere(collection)}>{collection.name}</button>
                {collections.length > 1 && <button aria-label={`Move ${collection.name} later`} disabled={index === collections.length - 1} onClick={() => moveAtmosphere(collection.id, 1)}><Icon name="chevron-right" size={16} /></button>}
                <button aria-label={`Delete ${collection.name}`} onClick={() => updateCollections(list => list.filter(item => item.id !== collection.id))}><Icon name="close" size={14} /></button>
              </div>
            ))}
          </div>
          {!isCustomCategory && visibleCitiesEntry.length > 0 && (
            <button type="button" className="add-location-small-btn" onClick={(event) => { event.stopPropagation(); setShowAddModal(true); }}>
              <Icon name="plus" size={16} /> Add your own YouTube stream
            </button>
          )}
        </div>
        <p className="location-hint">Streams that go offline are hidden and checked again every 5 minutes.</p>
      </div>
    );
  };

  return (
    <>
      <footer className={`bottom-bar glass-panel location-menu-compact location-menu-low location-menu-curtain ${isExpanded || isMenuRendered ? 'expanded' : ''}`}>
        <button type="button" className="footer-header" aria-expanded={isExpanded} aria-controls={isMenuRendered ? 'location-options' : undefined} onClick={toggleExpandedMenu}>
          <p className="location-text">{isLoading ? 'Loading locations…' : currentCity && currentCityName ? `Studying ${cities?.[currentCity]?.category === 'Focus' ? 'with' : 'in'} ${currentCityName}` : error ? 'Unable to load locations' : 'No available locations'}</p>
          <span className="chevron"><Icon name="chevron-up" /></span>
        </button>
        {isMenuRendered && (
          <div className={`expanded-panel ${isExpanded ? 'is-open' : ''}`} id="location-options" aria-hidden={!isExpanded} inert={!isExpanded}>
            <div className="expanded-panel-inner">{renderExpandedContent()}</div>
          </div>
        )}
      </footer>

      {askDialog}

      {/* Add Location Modal */}
      {showAddModal && (
        <div className="add-modal-overlay" onClick={closeAddDialog}>
          <div ref={addDialogRef} className="add-modal glass-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="add-location-title">
            <div className="add-modal-header">
              <h3 id="add-location-title">Add Custom Location</h3>
              <button className="close-btn" onClick={closeAddDialog} aria-label="Close custom location dialog"><Icon name="close" /></button>
            </div>
            
            <div className="add-modal-body">
              <p className="add-modal-hint">
                Paste a YouTube video or livestream URL to use as your background.
              </p>
              
              <div className="add-modal-field">
                <label htmlFor="custom-location-name">Location Name</label>
                <input
                  type="text"
                  id="custom-location-name"
                  placeholder="e.g., My Cozy Cafe"
                  value={newLocationName}
                  onChange={(e) => setNewLocationName(e.target.value)}
                  autoFocus
                />
              </div>
              
              <div className="add-modal-field">
                <label htmlFor="custom-location-url">YouTube URL or Video ID</label>
                <input
                  type="text"
                  id="custom-location-url"
                  placeholder="e.g., https://youtube.com/watch?v=..."
                  value={newLocationUrl}
                  onChange={(e) => setNewLocationUrl(e.target.value)}
                />
              </div>
              
              {addError && <div className="add-modal-error">{addError}</div>}
              
              <button className="add-modal-submit" onClick={handleAddLocation}>
                Add Location
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .footer-header { width: 100%; color: var(--text-primary); background: transparent; font: inherit; }
        .scene-controls { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--glass-border); }
        .scene-controls button { display: inline-flex; align-items: center; gap: 0.45rem; min-height: 40px; padding: 0 0.95rem; border: 1px solid var(--glass-border); border-radius: 999px; background: transparent; color: var(--text-secondary); font-size: 0.82rem; }
        .scene-controls button:hover:not(:disabled) { background: rgba(255,255,255,0.08); color: #fff; }
        .scene-controls button[aria-pressed="true"] { border-color: rgba(255,113,107,0.55); background: var(--accent-soft); color: #fff; }
        .scene-controls button:disabled { opacity: 0.5; cursor: not-allowed; }
        .location-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem; margin-top: 1rem; }
        .atmosphere-collections { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
        .atmosphere-collections > div { display: flex; border: 1px solid var(--glass-border); border-radius: 999px; }
        .atmosphere-collections button { display: grid; place-items: center; min-width: 32px; min-height: 36px; padding: 0 0.6rem; border-radius: 999px; background: transparent; color: var(--text-secondary); font-size: 0.8rem; }
        .atmosphere-collections button:hover:not(:disabled) { background: rgba(255,255,255,0.08); color: #fff; }
        .atmosphere-collections .save-atmosphere, .add-location-small-btn { display: inline-flex; align-items: center; gap: 0.4rem; min-height: 36px; padding: 0 0.9rem; border: 1px dashed rgba(255,255,255,0.28); border-radius: 999px; background: transparent; color: var(--text-secondary); font-size: 0.8rem; }
        .add-location-small-btn:hover { background: rgba(255,255,255,0.08); color: #fff; }
        .location-hint { margin-top: 0.9rem; color: var(--text-secondary); font-size: 0.78rem; }
        .bottom-bar {
          position: fixed;
          bottom: 1rem;
          left: 50%;
          transform: translateX(-50%);
          width: auto;
          min-width: 200px;
          max-width: 90%;
          z-index: 100;
          transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease, opacity 0.2s ease;
          border-radius: 99px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        }

        .bottom-bar.location-menu-low,
        .bottom-bar.location-menu-low.expanded {
          bottom: max(0.75rem, env(safe-area-inset-bottom, 0px));
        }

        .bottom-bar.location-menu-low.expanded {
          max-height: min(62vh, calc(100vh - 3.5rem));
        }

        .bottom-bar.location-menu-curtain {
          transition: width 220ms cubic-bezier(0.16, 1, 0.3, 1), max-height 220ms cubic-bezier(0.16, 1, 0.3, 1), border-radius 180ms ease-out, box-shadow 180ms ease-out;
        }

        .bottom-bar.location-menu-curtain .expanded-panel {
          clip-path: inset(100% 0 0 0 round 0 0 18px 18px);
          transition: grid-template-rows 280ms cubic-bezier(0.16, 1, 0.3, 1), clip-path 220ms ease-out, opacity 180ms ease-out, border-color 180ms ease-out;
        }

        .bottom-bar.location-menu-curtain .expanded-panel.is-open {
          clip-path: inset(0 0 0 0 round 0 0 18px 18px);
          transition: grid-template-rows 280ms cubic-bezier(0.16, 1, 0.3, 1), clip-path 240ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease-out, border-color 180ms ease-out;
        }

        .bottom-bar.expanded {
          bottom: calc(1rem + 5.5rem);
          max-height: 70vh;
          overflow-y: auto;
          width: 90%;
          max-width: 900px;
          border-radius: 20px;
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
        }

        .bottom-bar.location-menu-compact {
          min-width: 180px;
          max-width: min(840px, 86vw);
        }

        .bottom-bar.location-menu-compact.expanded {
          width: min(840px, 86vw);
          max-width: min(840px, 86vw);
          max-height: 62vh;
          border-radius: 18px;
        }

        .bottom-bar.location-menu-compact.expanded .footer-header { padding: 0.6rem 1rem; }
        .bottom-bar.location-menu-compact.expanded .footer-header { border-radius: 18px 18px 0 0; }
        .bottom-bar.location-menu-compact .expanded-panel-inner { padding: 1rem 1.25rem 1.25rem; }
        .bottom-bar.location-menu-compact .status-msg { padding: 0.7rem; }
        .footer-header {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.4rem;
          padding: 0.5rem 1.2rem;
          cursor: pointer;
          user-select: none;
          transition: color 180ms ease-out, background-color 220ms ease-out, transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
          border-radius: inherit;
        }

        .footer-header:active { transform: scale(0.985); }

        .bottom-bar.expanded .footer-header {
          padding: 0.8rem 2rem;
          border-radius: 20px 20px 0 0;
        }

        .footer-header:hover {
          background: rgba(255, 255, 255, 0.05);
        }

        .location-text {
          margin: 0;
          font-size: 0.95rem;
          font-weight: 400;
        }

        .chevron {
          opacity: 0.7;
          transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1), color 180ms ease-out, opacity 180ms ease-out;
        }

        .footer-header[aria-expanded="true"] .chevron { transform: rotate(180deg); }

        @media (prefers-reduced-motion: reduce) {
          .footer-header,
          .footer-header .chevron {
            transition-duration: 1ms;
          }
        }

        .expanded-panel {
          display: grid;
          grid-template-rows: 0fr;
          opacity: 0;
          overflow: hidden;
          pointer-events: none;
          padding: 0;
          border-top: 0 solid transparent;
          transition: grid-template-rows 280ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease-out, border-color 180ms ease-out;
        }

        .expanded-panel.is-open {
          grid-template-rows: 1fr;
          opacity: 1;
          pointer-events: auto;
          border-top-width: 1px;
          border-top-color: rgba(255, 255, 255, 0.1);
        }

        .expanded-panel-inner {
          min-height: 0;
          overflow: hidden;
          padding: 1rem 2rem 2rem;
        }

        .expanded-content {
          width: 100%;
        }

        .category-tabs { display: flex; flex-wrap: wrap; gap: 0.25rem; margin-bottom: 0.9rem; }
        .cat-btn { min-height: 36px; padding: 0 0.9rem; border-radius: 999px; background: transparent; color: var(--text-secondary); font-size: 0.85rem; font-weight: 500; }
        .cat-btn:hover { background: rgba(255,255,255,0.08); color: #fff; }
        .cat-btn.active { background: #fff; color: #000; font-weight: 600; }
        .city-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr)); gap: 0.4rem; }
        .city-btn { min-width: 0; padding: 0.35rem 0.4rem 0.35rem 0.85rem; border: 1px solid transparent; border-radius: 10px; background: rgba(255,255,255,0.05); color: var(--text-secondary); font-size: 0.88rem; transition: background-color 150ms ease-out, border-color 150ms ease-out, color 150ms ease-out; }
        .city-btn:hover { background: rgba(255,255,255,0.1); color: #fff; }
        .city-btn.active {
          border-color: var(--accent-color);
          background: var(--accent-soft);
          color: white;
        }

        .city-select-button { flex: 1; min-width: 0; text-align: left; color: inherit; background: transparent; padding: 0; font-size: inherit; min-height: 36px; }
        .city-btn-actions button { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 8px; background: transparent; color: rgba(255,255,255,0.5); }
        .city-btn-actions button:hover { background: rgba(255,255,255,0.1); color: #fff; }
        .city-btn-actions .fav-icon.liked { color: var(--accent-color); }

        .city-btn-inner {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            width: 100%;
        }

        .status-msg {
          color: var(--text-secondary);
          padding: 1rem;
          text-align: center;
        }

        .validation-warning {
          background: rgba(255, 193, 7, 0.15);
          border: 1px solid rgba(255, 193, 7, 0.3);
          color: #ffc107;
          padding: 0.5rem 0.75rem;
          border-radius: 8px;
          font-size: 0.8rem;
          text-align: center;
          margin-bottom: 0.75rem;
        }

        @media (max-width: 768px) {
          .bottom-bar {
            width: 100%;
            margin: 0;
            bottom: 0px;
            border-radius: 24px 24px 0 0;
          }

          .bottom-bar.expanded {
            width: 100%;
            bottom: 0;
            height: 80vh; /* More height on mobile */
            max-height: 80vh;
            border-radius: 24px 24px 0 0;
          }

          .bottom-bar.location-menu-compact,
          .bottom-bar.location-menu-compact.expanded {
            width: 100%;
            max-width: 100%;
          }

          .bottom-bar.location-menu-compact.expanded {
            height: 80vh;
            max-height: 80vh;
            border-radius: 24px 24px 0 0;
          }

          .bottom-bar.location-menu-compact.expanded .footer-header {
            border-radius: 24px 24px 0 0;
          }

          .expanded-panel-inner { padding: 1rem 1rem calc(1.5rem + env(safe-area-inset-bottom, 0px)); }

          .footer-header {
            padding: 1rem 1.5rem;
          }

          .city-grid { grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr)); }
        }

        /* Add Location Modal Styles */
        .add-modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.6);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          backdrop-filter: blur(4px);
        }

        .add-modal {
          width: 90%;
          max-width: 400px;
          padding: 1.5rem;
          border-radius: 16px;
        }

        .add-modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 1rem;
        }

        .add-modal-header h3 {
          margin: 0;
          font-size: 1.1rem;
          font-weight: 600;
        }

        .add-modal-hint {
          font-size: 0.85rem;
          color: var(--text-secondary);
          line-height: 1.5;
          margin-bottom: 1rem;
        }

        .add-modal-field {
          margin-bottom: 1rem;
        }

        .add-modal-field label {
          display: block;
          font-size: 0.85rem;
          color: rgba(255, 255, 255, 0.8);
          margin-bottom: 0.4rem;
        }

        .add-modal-field input {
          width: 100%;
          min-height: 44px;
          padding: 0 0.75rem;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.08);
          color: var(--text-primary);
          font-size: 16px;
        }

        .add-modal-field input:focus {
          border-color: rgba(255, 255, 255, 0.4);
        }

        .add-modal-error {
          color: var(--accent-color);
          font-size: 0.85rem;
          margin-bottom: 1rem;
        }

        .add-modal-submit {
          width: 100%;
          padding: 0.8rem;
          border-radius: 999px;
          background: var(--accent-color);
          color: #1a0807;
          font-size: 0.95rem;
          font-weight: 600;
        }

        .add-modal-submit:hover {
          background: #ff837d;
        }

        .add-location-btn { border: 1px dashed rgba(255,255,255,0.28); background: transparent; }
        .add-location-btn .city-btn-inner { justify-content: flex-start; min-height: 36px; }

        .city-btn-actions {
          display: flex;
          gap: 0.3rem;
          align-items: center;
        }

      `}</style>
    </>
  );
};

export default CitySelector;
