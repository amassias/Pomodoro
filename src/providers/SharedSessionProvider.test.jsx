// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  SharedSessionProvider,
  useSharedSession,
} from "./SharedSessionProvider";
const backend = vi.hoisted(() => ({ calls: [], locked: false, ready: false, fail: null }));
vi.mock("../lib/supabase", () => ({
  supabase: {
    rpc: async (_name, args) => {
      backend.calls.push(args);
      if (backend.fail?.(args)) return { data: null, error: new Error(backend.failure) };
      if (args.p_action === "ready") backend.ready = args.p_payload.ready;
      if (args.p_action === "lock") backend.locked = args.p_payload.locked;
      return {
        data: {
          isHost: true,
          memberId: "me",
          locked: backend.locked,
          participants: [{ id: "me", name: "Me", ready: backend.ready }],
          messages: [],
          expiresAt: Date.now() + 10000,
        },
        error: null,
      };
    },
  },
}));
const Harness = () => {
  const r = useSharedSession();
  return (
    <>
      <button onClick={r.createRoom}>Create</button>
      <button onClick={r.toggleReady}>Ready</button>
      <button onClick={r.toggleRoomLock}>Lock</button>
      <button onClick={r.leaveRoom}>Leave</button>
      <button onClick={() => r.kickParticipant("other")}>Kick</button>
      <button onClick={() => r.publishTimerState({ mode: "focus", isActive: false, remainingMs: 1000 })}>Publish</button>
      <p>{r.roomId ? "In room" : "No room"}</p>
      <p>{r.error}</p>
      <p>{r.connectionStatus}</p>
      <p>{r.roomLocked ? "Locked" : "Open"}</p>
      <p>{r.isReady ? "Ready now" : "Not ready"}</p>
    </>
  );
};
beforeEach(() => {
  backend.calls = [];
  backend.locked = false;
  backend.ready = false;
  backend.fail = null;
  sessionStorage.clear();
  window.history.replaceState({}, "", "/");
});
afterEach(cleanup);
it("uses admitted server state for ready, locking and leaving", async () => {
  render(
    <SharedSessionProvider>
      <Harness />
    </SharedSessionProvider>,
  );
  fireEvent.click(screen.getByText("Create"));
  await screen.findByText("connected");
  fireEvent.click(screen.getByText("Ready"));
  await screen.findByText("Ready now");
  fireEvent.click(screen.getByText("Lock"));
  await screen.findByText("Locked");
  expect(
    backend.calls.some((c) => c.p_action === "lock" && c.p_payload.locked),
  ).toBe(true);
  fireEvent.click(screen.getByText("Leave"));
  expect(screen.getByText("idle")).toBeTruthy();
  expect(window.location.search).toBe("");
});

const openRoom = async () => {
  render(
    <SharedSessionProvider>
      <Harness />
    </SharedSessionProvider>,
  );
  fireEvent.click(screen.getByText("Create"));
  await screen.findByText("connected");
};
it("locks the room when someone is removed", async () => {
  await openRoom();
  fireEvent.click(screen.getByText("Kick"));
  await screen.findByText("Locked");
});
it("leaves a room that no longer admits this tab and says why", async () => {
  backend.failure = "Removed from this room";
  backend.fail = (args) => args.p_action === "join";
  window.history.replaceState({}, "", "/?room=abcdefgh&roomKey=abcdefghijklmnop");
  render(
    <SharedSessionProvider>
      <Harness />
    </SharedSessionProvider>,
  );
  await screen.findByText("No room");
  expect(screen.getByText("Removed from this room")).toBeTruthy();
  expect(window.location.search).toBe("");
});
it("sends the host timer again after a network failure", async () => {
  await openRoom();
  let attempts = 0;
  backend.failure = "Network down";
  backend.fail = (args) => args.p_action === "timer" && ++attempts === 1;
  fireEvent.click(screen.getByText("Publish"));
  await screen.findByText("Network down");
  await waitFor(() => expect(attempts).toBe(2), { timeout: 5000 });
}, 8000);

it("reports a failed creation without exposing a fetch error and lets the host retry", async () => {
  backend.failure = "TypeError: Failed to fetch";
  backend.fail = args => args.p_action === "create";
  render(<SharedSessionProvider><Harness /></SharedSessionProvider>);
  fireEvent.click(screen.getByText("Create"));
  await screen.findByText(/Couldn’t create a shared session/);
  expect(screen.queryByText(backend.failure)).toBeNull();
  expect(location.search).toBe("");
  backend.fail = null;
  fireEvent.click(screen.getByText("Create"));
  await screen.findByText("connected");
  expect(screen.queryByText(/Couldn’t create/)).toBeNull();
});
