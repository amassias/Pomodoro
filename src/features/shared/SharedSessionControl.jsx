import Icon from '../../components/ui/Icon';
import { useToast } from '../../hooks/useToast';
import { useEffect, useState } from 'react';
import { useAskDialog } from '../../components/ui/useAskDialog';
import { useSharedSession } from '../../providers/SharedSessionProvider';

const SharedSessionControl = () => {
  const { isAvailable, error, roomId, isHost, participantCount, connectionStatus, expiresAt, createRoom, leaveRoom, shareUrl, participants, messages, roomLocked, isReady, sendMessage, sendReaction, toggleReady, toggleRoomLock, kickParticipant } = useSharedSession();
  const { ask, askDialog } = useAskDialog();
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState('');
  const [isPanelOpen, setIsPanelOpen] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      await ask({ title: 'Copy this focus-room link', input: { label: 'Room link', value: shareUrl, readOnly: true }, confirmLabel: 'Done', cancelLabel: null });
    }
  };

  const { toast } = useToast();
  useEffect(() => {
    if (!roomId && error) toast({ message: error, type: 'error' });
  }, [roomId, error, toast]);

  if (!roomId) {
    const connecting = connectionStatus === 'connecting';
    return (
      <button className="shared-session-create" disabled={!isAvailable || connecting}
        title={!isAvailable ? 'Shared sessions require an online account service' : undefined}
        onClick={createRoom}>
        {connecting ? 'Creating…' : 'Share session'}
      </button>
    );
  }

  return (
    <div className="shared-session" aria-label="Shared focus session">
      <span className={`shared-status ${connectionStatus}`}></span>
      <span role="status" className={connectionStatus === 'connected' && !error ? undefined : 'shared-problem'}>{connectionStatus === 'error' ? 'Connection unavailable' : connectionStatus === 'connecting' ? 'Connecting…' : error || 'Connected'}</span>
      <strong>{isHost ? 'Hosting' : 'Joined'}</strong>
      <span>{participantCount} {participantCount === 1 ? 'person' : 'people'}</span>
      {expiresAt && <span title="Invite links expire automatically after four hours">Temporary room</span>}
      <button onClick={copyLink}>{copied ? 'Copied' : 'Copy link'}</button>
      <button className="shared-session-details" onClick={() => setIsPanelOpen(open => !open)} aria-expanded={isPanelOpen} aria-controls="shared-session-panel">{isPanelOpen ? 'Close room' : 'Room'}</button>
      {isPanelOpen && <div id="shared-session-panel" className="shared-session-panel" role="dialog" aria-label="People and chat">
        <div className="shared-panel-heading"><strong>Room</strong><button className="close-btn" onClick={() => setIsPanelOpen(false)} aria-label="Close people and chat"><Icon name="close" /></button></div>
        <div className="shared-room-actions">
          <button onClick={toggleReady}>{isReady ? 'You are ready' : 'Mark ready'}</button>
          {isHost && <button onClick={toggleRoomLock}>{roomLocked ? 'Unlock room' : 'Lock room'}</button>}
          <button className="shared-leave" onClick={leaveRoom}>Leave</button>
        </div>
        <div className="shared-panel-heading"><strong>People</strong></div>
        <div className="participant-list">{participants.map(participant => <div key={`${participant.id}-${participant.phx_ref || participant.joinedAt}`}><span>{participant.avatar || '🙂'} {participant.name || 'Focus friend'} {participant.ready ? '· ready' : ''}</span>{isHost && participant.role !== 'host' && <button onClick={() => kickParticipant(participant.id)} aria-label={`Remove ${participant.name || 'participant'} and lock the room`} title="Also locks the room so they cannot rejoin">Remove</button>}</div>)}</div>
        <div className="shared-reactions"><button onClick={() => sendReaction('👏')}>👏</button><button onClick={() => sendReaction('💪')}>💪</button><button onClick={() => sendReaction('☕')}>☕</button></div>
        <div className="shared-messages" aria-live="polite">{messages.length === 0 ? <p className="shared-empty-history">No messages yet. Messages are stored while the room is active.</p> : messages.map(message => <p key={message.id}><span>{message.senderAvatar} {message.senderName}</span> {message.text}</p>)}</div>
        <form onSubmit={(event) => { event.preventDefault(); sendMessage(chatText); setChatText(''); }}><input value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder="Quiet message" maxLength="280" aria-label="Shared session message" /><button type="submit">Send</button></form>
      </div>}
      {askDialog}
    </div>
  );
};

export default SharedSessionControl;
