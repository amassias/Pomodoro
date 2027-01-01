import { useEffect, useRef, useState } from "react";
import { readJson, writeJson } from "../../lib/storage";
import {
  connectGoogle,
  connectOutlook,
  loadGoogleIdentity,
  readCalendars,
  readCalendarEvents,
  writeCalendarEvent,
} from "./calendarConnectors";
import "./ConnectedCalendars.css";

const PROVIDERS = {
  google: {
    name: "Google",
    defaultClientId: import.meta.env.VITE_GOOGLE_CALENDAR_CLIENT_ID,
    connect: connectGoogle,
    prepare: loadGoogleIdentity,
  },
  outlook: {
    name: "Outlook",
    defaultClientId: import.meta.env.VITE_MICROSOFT_CALENDAR_CLIENT_ID,
    connect: connectOutlook,
  },
};
// A quick retry reuses the same block so it cannot be saved twice; a later one starts from now.
const RETRY_WINDOW_MS = 5 * 60 * 1000;
const Provider = ({ provider, createEvent }) => {
  const { name, defaultClientId, connect: requestToken, prepare } = PROVIDERS[provider];
  const [clientId, setClientId] = useState(
    () =>
      readJson(`calendar-client:${provider}`, "") || defaultClientId || "",
  );
  const [token, setToken] = useState(null);
  const [calendars, setCalendars] = useState([]);
  const [selected, setSelected] = useState("");
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const transaction = useRef(null);
  useEffect(() => {
    prepare?.().catch(() =>
      setStatus(`${name} sign-in unavailable. Try reopening this section.`),
    );
  }, [name, prepare]);
  const connect = async () => {
    setBusy(true);
    setStatus("");
    try {
      const next = await requestToken(clientId);
      setToken(next);
      const list = await readCalendars(provider, next);
      setCalendars(list);
      setSelected(list[0]?.id || "");
      setStatus(
        list.length
          ? "Connected. Choose a calendar and refresh."
          : "No editable calendars found.",
      );
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  };
  const refresh = async () => {
    setBusy(true);
    try {
      setEvents(await readCalendarEvents(provider, token, selected));
      setStatus("Upcoming 7 days refreshed.");
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      const previous = transaction.current;
      if (previous && Date.now() - previous.event.start.getTime() > RETRY_WINDOW_MS)
        transaction.current = null;
      transaction.current ||= { id: crypto.randomUUID(), event: createEvent() };
      await writeCalendarEvent(
        provider,
        token,
        selected,
        transaction.current.event,
        transaction.current.id,
      );
      transaction.current = null;
      setStatus("Focus block saved.");
      try {
        setEvents(await readCalendarEvents(provider, token, selected));
      } catch {
        setStatus(
          "Focus block saved. Refresh events when the connection returns.",
        );
      }
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className="connected-calendar">
      <legend>{name}</legend>
      {!token ? (
        <>
          {!clientId && (
            <p>
              This calendar connection is not configured yet. The calendar links
              and ICS export remain available.
            </p>
          )}
          <details>
            <summary>Application setup</summary>
            <label>
              Application client ID
              <input
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value.trim());
                  writeJson(
                    `calendar-client:${provider}`,
                    e.target.value.trim(),
                  );
                }}
                autoComplete="off"
              />
            </label>
          </details>
          <button disabled={!clientId || busy} onClick={connect}>
            Connect {name}
          </button>
        </>
      ) : (
        <>
          <label>
            Calendar
            <select
              value={selected}
              onChange={(e) => {
                setSelected(e.target.value);
                setEvents([]);
                transaction.current = null;
              }}
            >
              {calendars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <button disabled={!selected || busy} onClick={refresh}>
            Refresh events
          </button>
          <button disabled={!selected || busy} onClick={save}>
            Save focus block
          </button>
          <button
            disabled={busy}
            onClick={() => {
              setToken(null);
              setEvents([]);
              transaction.current = null;
              setStatus("Disconnected from this tab.");
            }}
          >
            Disconnect
          </button>
          <ul>
            {events.map((event) => (
              <li key={event.id}>
                {event.allDay
                  ? new Date(event.start + "T00:00:00").toLocaleDateString()
                  : new Date(event.start).toLocaleString()}{" "}
                — {event.title}
              </li>
            ))}
          </ul>
        </>
      )}
      {status && <p role="status">{status}</p>}
    </fieldset>
  );
};
export default function ConnectedCalendars({ createEvent }) {
  const [hasOpened, setHasOpened] = useState(false);
  return (
    <details
      className="calendar-connections"
      onToggle={(event) => {
        if (event.currentTarget.open) setHasOpened(true);
      }}
    >
      <summary>Connect calendars</summary>
      <p>
        Read upcoming events and save focus blocks. Connection permissions are
        requested separately for each provider. Tokens stay in this tab.
      </p>
      {hasOpened && (
        <>
          <Provider provider="google" createEvent={createEvent} />
          <Provider provider="outlook" createEvent={createEvent} />
        </>
      )}
    </details>
  );
}
