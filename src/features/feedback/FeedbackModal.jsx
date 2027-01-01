import Icon from '../../components/ui/Icon';
import React, { useCallback, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useToast } from '../../hooks/useToast';

const FeedbackModal = ({ open, onClose, currentStreamId, currentStreamName }) => {
  const { toast } = useToast();
  const [feedbackType, setFeedbackType] = useState('stream_bug');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const dialogRef = useRef(null);

  // stream_bug fields
  const [problemType, setProblemType] = useState('');
  const [sinceWhen, setSinceWhen] = useState('');
  const [bugMessage, setBugMessage] = useState('');

  // stream_suggestion fields
  const [youtubeLinks, setYoutubeLinks] = useState('');
  const [ambience, setAmbience] = useState('');
  const [city, setCity] = useState('');
  const [suggestionMessage, setSuggestionMessage] = useState('');

  // other fields
  const [otherTopic, setOtherTopic] = useState('');
  const [otherMessage, setOtherMessage] = useState('');

  const resetForm = useCallback(() => {
    setFeedbackType('stream_bug');
    setProblemType('');
    setSinceWhen('');
    setBugMessage('');
    setYoutubeLinks('');
    setAmbience('');
    setCity('');
    setSuggestionMessage('');
    setOtherTopic('');
    setOtherMessage('');
    setSubmitError(null);
  }, []);

  const handleClose = useCallback(() => {
    resetForm();
    onClose();
  }, [onClose, resetForm]);

  useDialogFocus({ open, onClose: handleClose, dialogRef });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      if (!supabase) throw new Error('Feedback requires an online account service. Please try again later.');
      const session = await supabase.auth.getSession();
      const userId = session?.data?.session?.user?.id || null;

      const metadata = {
        url: `${window.location.origin}${window.location.pathname}`,
        userAgent: navigator.userAgent,
      };

      let feedbackData = {
        user_id: userId,
        type: feedbackType,
        stream_id: currentStreamId || null,
        stream_name: currentStreamName || null,
        metadata,
        status: 'open',
      };

      if (feedbackType === 'stream_bug') {
        feedbackData = {
          ...feedbackData,
          problem_type: problemType || null,
          since_when: sinceWhen || null,
          message: bugMessage || null,
        };
      } else if (feedbackType === 'stream_suggestion') {
        const links = youtubeLinks
          .split('\n')
          .map((link) => link.trim())
          .filter(Boolean);

        feedbackData = {
          ...feedbackData,
          youtube_links: links.length > 0 ? links : null,
          ambience: ambience || null,
          city: city || null,
          message: suggestionMessage || null,
        };
      } else if (feedbackType === 'other') {
        feedbackData = {
          ...feedbackData,
          problem_type: otherTopic || null,
          message: otherMessage || null,
        };
      }

      const { error } = await supabase.from('feedback').insert([feedbackData]);

      if (error) {
        throw error;
      }

      setIsSubmitting(false);
      toast({ message: 'Thanks! Your feedback has been sent.', icon: <Icon name="check" size={20} />, type: 'success' });
      handleClose();
    } catch (err) {
      console.error('Feedback submission error:', err);
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit feedback');
      setIsSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="feedback-modal-overlay" onClick={handleClose}>
      <div ref={dialogRef} className="feedback-modal-content" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="feedback-title">
        <div className="feedback-modal-header">
          <h2 id="feedback-title">Send feedback</h2>
          <button
            className="close-btn"
            onClick={handleClose}
            title="Close"
            aria-label="Close feedback"
          >
            <Icon name="close" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="feedback-form">
          <div className="feedback-form-scroll">
          <fieldset className="form-group">
            <legend>Type of feedback</legend>
            <div className="radio-group">
              <label className="radio-label">
                <input
                  type="radio"
                  name="feedbackType"
                  value="stream_bug"
                  checked={feedbackType === 'stream_bug'}
                  onChange={(e) => {
                    setFeedbackType(e.target.value);
                    setProblemType('');
                    setSinceWhen('');
                  }}
                  disabled={isSubmitting}
                />
                A stream is not working
              </label>
              <label className="radio-label">
                <input
                  type="radio"
                  name="feedbackType"
                  value="stream_suggestion"
                  checked={feedbackType === 'stream_suggestion'}
                  onChange={(e) => {
                    setFeedbackType(e.target.value);
                    setYoutubeLinks('');
                    setAmbience('');
                    setCity('');
                  }}
                  disabled={isSubmitting}
                />
                Suggest a new stream
              </label>
              <label className="radio-label">
                <input
                  type="radio"
                  name="feedbackType"
                  value="other"
                  checked={feedbackType === 'other'}
                  onChange={(e) => {
                    setFeedbackType(e.target.value);
                    setOtherTopic('');
                  }}
                  disabled={isSubmitting}
                />
                Other
              </label>
            </div>
          </fieldset>

          {feedbackType === 'stream_bug' && (
            <>
              <div className="form-group">
                <label htmlFor="problemType">What is the issue?</label>
                <select
                  id="problemType"
                  value={problemType}
                  onChange={(e) => setProblemType(e.target.value)}
                  disabled={isSubmitting}
                  required
                >
                  <option value="">Select an issue…</option>
                  <option value="does_not_start">The stream does not start</option>
                  <option value="buffering_looping">The stream keeps buffering or looping</option>
                  <option value="no_sound">No sound / very low sound</option>
                  <option value="offline">Stream is offline</option>
                  <option value="other_issue">Other issue</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="sinceWhen">Since when?</label>
                <select
                  id="sinceWhen"
                  value={sinceWhen}
                  onChange={(e) => setSinceWhen(e.target.value)}
                  disabled={isSubmitting}
                  required
                >
                  <option value="">Select…</option>
                  <option value="just_now">Just now</option>
                  <option value="since_today">Since today</option>
                  <option value="several_days">For several days</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="bugMessage">Anything to add? (optional)</label>
                <textarea
                  id="bugMessage"
                  value={bugMessage}
                  onChange={(e) => setBugMessage(e.target.value)}
                  placeholder="Any additional details…"
                  rows={3}
                  disabled={isSubmitting}
                />
              </div>
            </>
          )}

          {feedbackType === 'stream_suggestion' && (
            <>
              <div className="form-group">
                <label htmlFor="youtubeLinks">YouTube links (one per line)</label>
                <textarea
                  id="youtubeLinks"
                  value={youtubeLinks}
                  onChange={(e) => setYoutubeLinks(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  rows={3}
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="ambience">Ambience</label>
                <select
                  id="ambience"
                  value={ambience}
                  onChange={(e) => setAmbience(e.target.value)}
                  disabled={isSubmitting}
                  required
                >
                  <option value="">Select ambience…</option>
                  <option value="city_skyline">City live / skyline</option>
                  <option value="bridge_river">Bridge / river</option>
                  <option value="rain_cozy">Rain / cozy weather</option>
                  <option value="lofi_study">Lofi / study mix</option>
                  <option value="nature_ocean">Nature / ocean</option>
                  <option value="other_ambience">Other</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="city">City / Country</label>
                <input
                  id="city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Tokyo, Paris, Rio de Janeiro…"
                  disabled={isSubmitting}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="suggestionMessage">Why do you recommend this stream? (optional)</label>
                <textarea
                  id="suggestionMessage"
                  value={suggestionMessage}
                  onChange={(e) => setSuggestionMessage(e.target.value)}
                  placeholder="Any details about why this stream would fit…"
                  rows={3}
                  disabled={isSubmitting}
                />
              </div>
            </>
          )}

          {feedbackType === 'other' && (
            <>
              <div className="form-group">
                <label htmlFor="otherTopic">Topic</label>
                <select
                  id="otherTopic"
                  value={otherTopic}
                  onChange={(e) => setOtherTopic(e.target.value)}
                  disabled={isSubmitting}
                  required
                >
                  <option value="">Select topic…</option>
                  <option value="general_bug">General bug</option>
                  <option value="feature_idea">Feature idea</option>
                  <option value="ui_design">UI / design issue</option>
                  <option value="other_topic">Other</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="otherMessage">Message</label>
                <textarea
                  id="otherMessage"
                  value={otherMessage}
                  onChange={(e) => setOtherMessage(e.target.value)}
                  placeholder="Tell us what's on your mind…"
                  rows={4}
                  disabled={isSubmitting}
                  required
                />
              </div>
            </>
          )}

          </div>

          {submitError && (
            <div className="feedback-error">
              Error: {submitError}
            </div>
          )}

          <div className="feedback-form-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Sending…' : 'Send feedback'}
            </button>
          </div>
        </form>

        <style>{`
          .feedback-modal-overlay {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.6);
            backdrop-filter: blur(5px);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 1000;
            padding: 1rem;
          }

          .feedback-modal-content {
            background: var(--glass-bg-strong);
            border: 1px solid var(--glass-border);
            border-radius: 20px;
            padding: 1.5rem 1.75rem;
            max-width: 500px;
            width: 100%;
            max-height: 90vh;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            color: #fff;
            box-shadow: var(--shadow-panel);
            backdrop-filter: blur(var(--glass-blur));
          }

          .feedback-modal-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 1.5rem;
          }

          .feedback-modal-header h2 {
            margin: 0;
            font-size: 1.4rem;
            font-weight: 600;
            letter-spacing: -0.02em;
          }

          .feedback-modal-content > .feedback-modal-header { flex: 0 0 auto; }
          .feedback-form {
            display: flex;
            flex-direction: column;
            min-height: 0;
            flex: 1 1 auto;
          }
          .feedback-form-scroll {
            flex: 1 1 auto;
            min-height: 0;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
            display: flex;
            flex-direction: column;
            gap: 1.5rem;
            padding-bottom: 1.25rem;
          }

          fieldset.form-group {
            border: 0;
            padding: 0;
            margin: 0;
            min-width: 0;
          }
          .form-group legend {
            padding: 0;
          }
          .form-group {
            display: flex;
            flex-direction: column;
            gap: 0.5rem;
          }

          .form-group textarea::placeholder, .form-group input::placeholder { color: var(--text-secondary); }
          .form-group label,
          .form-group legend {
            font-size: 0.9rem;
            font-weight: 500;
            color: #fff;
          }
          .form-group legend + .radio-group { margin-top: 0.5rem; }

          .radio-group {
            display: flex;
            flex-direction: column;
            gap: 0.15rem;
          }

          .radio-label {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            min-height: 36px;
            cursor: pointer;
            font-size: 0.95rem;
            color: var(--text-secondary);
            transition: color 0.2s;
          }

          .radio-label:hover {
            color: #fff;
          }

          .form-group .radio-label input[type='radio'] {
            appearance: none;
            width: 18px;
            height: 18px;
            padding: 0;
            border: 2px solid rgba(255, 255, 255, 0.4);
            border-radius: 50%;
            background: transparent;
            cursor: pointer;
          }
          .form-group .radio-label input[type='radio']:checked {
            border-color: var(--accent-color);
            background: radial-gradient(circle, var(--accent-color) 45%, transparent 50%);
          }
          .radio-label:has(input:checked) {
            color: #fff;
          }

          .form-group select,
          .form-group input,
          .form-group textarea {
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.2);
            color: #fff;
            padding: 0.75rem;
            border-radius: 8px;
            font-size: 0.95rem;
            font-family: inherit;
            transition: border-color 0.2s, background-color 0.2s;
          }

          .form-group select:focus,
          .form-group input:focus,
          .form-group textarea:focus {
            outline: none;
            border-color: rgba(255, 113, 107, 0.6);
            background: rgba(255, 255, 255, 0.12);
          }

          .form-group select:disabled,
          .form-group input:disabled,
          .form-group textarea:disabled {
            opacity: 0.6;
            cursor: not-allowed;
          }

          .form-group select option {
            background: #1a1a1a;
            color: #fff;
          }

          .feedback-error {
            background: rgba(255, 59, 48, 0.15);
            border: 1px solid rgba(255, 59, 48, 0.3);
            color: var(--accent-color);
            padding: 0.75rem;
            border-radius: 8px;
            font-size: 0.9rem;
          }

          .feedback-form-actions {
            flex: 0 0 auto;
            display: flex;
            gap: 1rem;
            justify-content: flex-end;
            margin-top: 0;
            padding-top: 1rem;
            border-top: 1px solid var(--glass-border);
          }

          .btn {
            min-height: 44px;
            padding: 0 1.4rem;
            border-radius: 999px;
            font-size: 0.92rem;
            font-weight: 600;
          }

          .btn:disabled {
            opacity: 0.6;
            cursor: not-allowed;
          }

          .btn-primary {
            background: var(--accent-color);
            color: #1a0807;
          }

          .btn-primary:hover:not(:disabled) {
            background: #ff837d;
          }

          .btn-secondary {
            background: rgba(255, 255, 255, 0.1);
            color: #fff;
            border: 1px solid rgba(255, 255, 255, 0.2);
          }

          .btn-secondary:hover:not(:disabled) {
            background: rgba(255, 255, 255, 0.15);
            border-color: rgba(255, 255, 255, 0.3);
          }

          @media (max-width: 600px) {
            .feedback-modal-content {
              padding: 1.5rem;
              max-height: 95vh;
            }

            .feedback-modal-header h2 {
              font-size: 1.25rem;
            }

            .feedback-form-actions {
              flex-direction: column-reverse;
            }

            .btn {
              width: 100%;
            }
          }
        `}</style>
      </div>
    </div>
  );
};

export default FeedbackModal;
