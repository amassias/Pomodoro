import Icon from '../../components/ui/Icon';
import React, { useRef } from 'react';
import { useDialogFocus } from '../../hooks/useDialogFocus';

const WelcomeModal = ({ onStartTour, onSkip }) => {
  const dialogRef = useRef(null);
  useDialogFocus({ open: true, onClose: onSkip, dialogRef });
  return (
    <div className="welcome-overlay" role="presentation">
      <div ref={dialogRef} className="welcome-modal glass-panel" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <h1 id="welcome-title">Welcome to World Focus</h1>
        <p className="welcome-description">
          A calm place to do one meaningful thing at a time. Set the timer, choose your atmosphere, and begin.
        </p>
        
        <div className="welcome-features">
          <div className="feature">
            <Icon name="timer" size={20} />
            <span><strong>Set your rhythm</strong><small>Focus sessions and intentional breaks</small></span>
          </div>
          <div className="feature">
            <Icon name="target" size={20} />
            <span><strong>Choose one task</strong><small>Keep your attention anchored</small></span>
          </div>
          <div className="feature">
            <Icon name="globe" size={20} />
            <span><strong>Shape the atmosphere</strong><small>Live places and ambient sound</small></span>
          </div>
        </div>

        <div className="welcome-actions">
          <button className="tour-btn" onClick={onStartTour} autoFocus>
            <span>Show me around</span>
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>
          <button className="skip-btn" onClick={onSkip}>
            Start without the tour
          </button>
        </div>

        <p className="welcome-hint">
          <span><kbd>Space</kbd> start or pause</span> <span><kbd>R</kbd> reset</span> <span><kbd>M</kbd> mute</span>
        </p>
      </div>

      <style>{`
        .welcome-overlay {
          position: fixed;
          inset: 0;
          background: rgba(5, 8, 17, 0.58);
          backdrop-filter: blur(16px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: 1rem;
          overflow-y: auto;
          animation: fadeIn 0.3s ease;
        }

        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        .welcome-modal {
          max-width: 500px;
          width: 100%;
          --inset: 2rem;
          padding: 0 var(--inset) 1.65rem;
          margin-block: auto;
          background: #10131d;
        }
        .welcome-modal::before {
          content: '';
          display: block;
          margin: 0 calc(-1 * var(--inset)) 1.5rem;
          aspect-ratio: 500 / 154;
          background: url('/dusk.svg') center / cover;
          border-radius: inherit;
          border-bottom-left-radius: 0;
          border-bottom-right-radius: 0;
          text-align: left;
          animation: slideUp 0.4s ease;
        }

        @keyframes slideUp {
          from { 
            opacity: 0; 
            transform: translateY(20px); 
          }
          to { 
            opacity: 1; 
            transform: translateY(0); 
          }
        }

        .welcome-modal h1 {
          font-size: clamp(1.7rem, 6vw, 2.3rem);
          font-weight: 600;
          line-height: 1.1;
          margin: 0 0 0.75rem;
          letter-spacing: -0.035em;
        }

        .welcome-description {
          color: var(--text-secondary);
          line-height: 1.6;
          margin: 0 0 1.5rem 0;
          font-size: 0.95rem;
        }

        .welcome-features {
          display: flex;
          flex-direction: column;
          gap: 1rem;
          margin-bottom: 2rem;
          text-align: left;
        }

        .feature { display: flex; align-items: center; gap: 1rem; }
        .feature .icon { color: var(--accent-color); }
        .feature > span { display: grid; gap: 0.1rem; }
        .feature strong { font-size: 0.95rem; font-weight: 600; }
        .feature small { color: var(--text-secondary); font-size: 0.82rem; }

        .welcome-actions {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }

        .tour-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          background: var(--accent-color);
          color: #1a0807;
          padding: 0.9rem 1.5rem;
          border-radius: 99px;
          font-weight: 600;
          font-size: 1rem;
        }

        .tour-btn:hover {
          background: #ff837d;
        }

        .welcome-modal .skip-btn {
          background: transparent;
          color: var(--text-secondary);
          padding: 0.75rem;
          font-size: 0.9rem;
          transition: color 0.2s;
        }

        .welcome-modal .skip-btn:hover {
          color: #fff;
        }

        .welcome-hint {
          margin-top: 1.5rem;
          font-size: 0.8rem;
          color: var(--text-secondary);
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 0.4rem 1.1rem;
        }

        @media (max-height: 700px) {
          .welcome-modal::before { max-height: 14vh; margin-bottom: 1rem; }
          .welcome-hint { display: none; }
        }
        @media (max-width: 480px) {
          .welcome-modal {
            --inset: 1.35rem;
          }

          .welcome-hint { display: none; }
        }
      `}</style>
    </div>
  );
};

export default WelcomeModal;
