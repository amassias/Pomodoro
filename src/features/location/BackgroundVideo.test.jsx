// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import BackgroundVideo from './BackgroundVideo';

const player = vi.hoisted(() => ({ mute: vi.fn(), unMute: vi.fn(), setVolume: vi.fn(), playVideo: vi.fn(), destroy: vi.fn() }));
vi.mock('../../lib/youtubePlayer', () => ({
  loadYouTubeIframeApi: async () => ({
    Player: function Player(_host, { events }) {
      setTimeout(() => events.onReady({ target: player }));
      return player;
    },
  }),
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('starts muted and follows the scene sound switch', async () => {
  const { rerender } = render(<BackgroundVideo videoId="abc" />);
  await waitFor(() => expect(player.playVideo).toHaveBeenCalled());
  expect(player.unMute).not.toHaveBeenCalled();
  rerender(<BackgroundVideo videoId="abc" soundOn />);
  expect(player.unMute).toHaveBeenCalled();
  player.mute.mockClear();
  rerender(<BackgroundVideo videoId="abc" soundOn={false} />);
  expect(player.mute).toHaveBeenCalled();
});

it('keeps the sound on when another scene loads', async () => {
  render(<BackgroundVideo videoId="abc" soundOn />);
  await waitFor(() => expect(player.playVideo).toHaveBeenCalled());
  expect(player.unMute).toHaveBeenCalled();
});
