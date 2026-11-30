import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import {
  block,
  clearError,
  goOffline,
  goOnline,
  joinRoom,
  leaveRoom,
  openThread,
  report,
  roomIdFor,
  say,
  sendDirect,
  setFocus,
  useCommunity,
  type ChatMessage,
  type Peer,
} from "../../lib/community";
import { NAME_PATTERN, openSignIn, saveCommunityName, useSession } from "../../lib/session";
import type { County, Product } from "../../types/api";
import { AppIcon } from "../AppIcon";
import { OnlineNow } from "../OnlineNow";

interface CommunityScreenProps {
  counties: County[];
  products: Product[];
}

const PROMISES = [
  { icon: "users", title: "Live, not stored", body: "You only talk with people online right now. Close the app and the conversation is gone." },
  { icon: "shield", title: "Verified members only", body: "Everyone has confirmed a phone number, so fake accounts are hard to make." },
  { icon: "lock", title: "Private chats are sealed", body: "Private messages are end-to-end encrypted. Not even Sarateal can read them." },
  { icon: "phone", title: "Your number stays hidden", body: "People see only your chosen name. Numbers typed in public rooms are hidden automatically." },
] as const;

function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function initials(name: string): string {
  return name
    .split("#")[0]
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function MessageList({ messages, empty }: { messages: ChatMessage[]; empty: string }) {
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  return (
    <div className="chat-log" role="log" aria-live="polite">
      {messages.length === 0 && <p className="chat-empty">{empty}</p>}
      {messages.map((message) =>
        message.notice ? (
          <p key={message.id} className="chat-notice">
            {message.text}
          </p>
        ) : (
          <div key={message.id} className={`chat-bubble${message.mine ? " is-mine" : ""}${message.failed ? " is-failed" : ""}`}>
            {!message.mine && <span className="chat-author">{message.from?.name}</span>}
            <p>{message.text}</p>
            <span className="chat-meta">
              {message.failed ? "Not delivered: they went offline" : timeOf(message.at)}
            </span>
          </div>
        ),
      )}
      <div ref={end} />
    </div>
  );
}

function Composer({ placeholder, onSend, maxLength }: { placeholder: string; onSend: (text: string) => unknown; maxLength: number }) {
  const [text, setText] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();

    if (!text.trim()) return;

    void onSend(text.trim());
    setText("");
  };

  return (
    <form className="chat-composer" onSubmit={submit}>
      <input
        value={text}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="submit" className="btn btn-primary" aria-label="Send" disabled={!text.trim()}>
        <AppIcon name="send" size={17} />
      </button>
    </form>
  );
}

function Gate() {
  return (
    <div className="community-gate">
      <div className="community-gate-copy">
        <p className="eyebrow">Farmer community</p>
        <h2>Talk with farmers and buyers, safely.</h2>
        <p>
          Ask about prices, find buyers for your harvest or share what's happening at your market. Sign in with your
          phone to join.
        </p>
        <button type="button" className="btn btn-primary" onClick={openSignIn}>
          <AppIcon name="phone" size={17} />
          Sign in with phone
        </button>
        <OnlineNow href={null} />
      </div>
      <ul className="community-promises">
        {PROMISES.map((promise) => (
          <li key={promise.title}>
            <span className="community-promise-icon">
              <AppIcon name={promise.icon} size={18} />
            </span>
            <div>
              <strong>{promise.title}</strong>
              <span>{promise.body}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GoOnline({ token, savedName }: { token: string; savedName: string }) {
  const { status, error } = useCommunity();
  const [name, setName] = useState(savedName);
  const [nameError, setNameError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();

    if (!NAME_PATTERN.test(name.trim())) {
      setNameError("Use 2–20 letters or numbers. Spaces, dots and dashes are fine.");
      return;
    }

    setNameError(null);
    void saveCommunityName(name).then(() => goOnline(token, name.trim()));
  };

  return (
    <form className="community-online-card" onSubmit={submit}>
      <span className="community-pulse" aria-hidden="true" />
      <h2>Go online to join the conversation</h2>
      <p>
        You'll see who's here right now. Messages aren't saved anywhere: when you go offline or close the app, they
        disappear.
      </p>
      <label className="signin-field">
        <span>Show me as</span>
        <input value={name} maxLength={20} placeholder="e.g. Mama Mboga" onChange={(event) => setName(event.target.value)} />
      </label>
      {(nameError || error) && (
        <p className="signin-error" role="alert">
          {nameError ?? error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={status === "connecting"}>
        {status === "connecting" ? "Connecting…" : "Go online"}
      </button>
    </form>
  );
}

function RoomPicker({ counties, products, onPick }: CommunityScreenProps & { onPick: (room: string) => void }) {
  const sortedCounties = useMemo(() => [...counties].sort((a, b) => a.name.localeCompare(b.name)), [counties]);
  const sortedProducts = useMemo(() => [...products].sort((a, b) => a.name.localeCompare(b.name)), [products]);

  return (
    <div className="room-picker">
      <button type="button" className="room-pick-general" onClick={() => onPick("general")}>
        <AppIcon name="users" size={16} />
        All of Kenya
      </button>
      <select
        aria-label="Join a county room"
        value=""
        onChange={(event) => event.target.value && onPick(roomIdFor("county", event.target.value))}
      >
        <option value="">County room…</option>
        {sortedCounties.map((county) => (
          <option key={county.code} value={county.code}>
            {county.name}
          </option>
        ))}
      </select>
      <select
        aria-label="Join a crop room"
        value=""
        onChange={(event) => event.target.value && onPick(roomIdFor("product", event.target.value))}
      >
        <option value="">Crop room…</option>
        {sortedProducts.map((product) => (
          <option key={product.id} value={product.id}>
            {product.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function PeopleList({ roomId, members, meId }: { roomId: string; members: Peer[]; meId: string }) {
  const others = members.filter((member) => member.id !== meId);

  return (
    <aside className="chat-people" aria-label="People online in this room">
      <h4>Online here · {others.length}</h4>
      {others.length === 0 && <p className="muted">Nobody else yet. Invite someone you trade with.</p>}
      <ul>
        {others.map((member) => (
          <li key={member.id}>
            <span className="chat-avatar" aria-hidden="true">
              {initials(member.name)}
            </span>
            <span className="chat-person-name">{member.name}</span>
            <button type="button" className="icon-button" title="Message privately" aria-label={`Message ${member.name} privately`} onClick={() => void openThread(member)}>
              <AppIcon name="lock" size={16} />
            </button>
            <button
              type="button"
              className="icon-button is-quiet"
              title="Report"
              aria-label={`Report ${member.name}`}
              onClick={() => {
                if (
                  window.confirm(
                    `Report ${member.name}? You won't see their messages any more, and if other members report them too they'll be muted in this room.`,
                  )
                ) {
                  report(roomId, member.id);
                }
              }}
            >
              <AppIcon name="flag" size={15} />
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export function CommunityScreen({ counties, products }: CommunityScreenProps) {
  const { session, name, ready } = useSession();
  const community = useCommunity();
  const [showPeople, setShowPeople] = useState(false);
  const [showSafety, setShowSafety] = useState(false);

  useEffect(() => {
    if (ready && !session && community.status !== "offline") {
      goOffline();
    }
  }, [ready, session, community.status]);

  if (!ready) {
    return null;
  }

  if (!session) {
    return <Gate />;
  }

  if (community.status !== "online" || !community.me) {
    return <GoOnline key={name} token={session.token} savedName={name} />;
  }

  const me = community.me;
  const joined = Object.values(community.joined);
  const threads = Object.values(community.threads);
  const focus = community.focus;
  const room = focus && !focus.startsWith("dm:") ? community.joined[focus] : undefined;
  const thread = focus?.startsWith("dm:") ? community.threads[focus.slice(3)] : undefined;
  const active = community.rooms.filter((summary) => summary.online > 0 && !community.joined[summary.id]);

  return (
    <div className={`community-live${room || thread ? " has-focus" : ""}`}>
      <aside className="community-side">
        <div className="community-me">
          <span className="chat-avatar is-me" aria-hidden="true">
            {initials(me.name)}
          </span>
          <div>
            <strong>{me.name}</strong>
            <span className="community-status">
              <span className="online-dot" aria-hidden="true" /> Online · {community.online} here now
            </span>
          </div>
          <button type="button" className="icon-button" title="Go offline" aria-label="Go offline" onClick={goOffline}>
            <AppIcon name="logout" size={17} />
          </button>
        </div>

        {community.error && (
          <p className="community-error" role="alert">
            {community.error}
            <button type="button" className="text-button" onClick={clearError}>
              Dismiss
            </button>
          </p>
        )}

        <section className="community-group">
          <h4>Your rooms</h4>
          {joined.length === 0 && <p className="muted">Join a room to start talking.</p>}
          {joined.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`community-item${focus === entry.id ? " is-active" : ""}`}
              onClick={() => setFocus(entry.id)}
            >
              <span className="community-item-label">{entry.label}</span>
              <span className="community-item-meta">{entry.members.length + 1} online</span>
              {entry.unread > 0 && <span className="community-unread">{entry.unread}</span>}
            </button>
          ))}
          <RoomPicker counties={counties} products={products} onPick={joinRoom} />
        </section>

        {active.length > 0 && (
          <section className="community-group">
            <h4>Busy right now</h4>
            {active.slice(0, 6).map((summary) => (
              <button key={summary.id} type="button" className="community-item" onClick={() => joinRoom(summary.id)}>
                <span className="community-item-label">{summary.label}</span>
                <span className="community-item-meta">{summary.online} online · Join</span>
              </button>
            ))}
          </section>
        )}

        <section className="community-group">
          <h4>
            <AppIcon name="lock" size={13} /> Private chats
          </h4>
          {threads.length === 0 && <p className="muted">Tap the lock next to someone in a room to message them privately.</p>}
          {threads.map((entry) => (
            <button
              key={entry.peer.id}
              type="button"
              className={`community-item${focus === `dm:${entry.peer.id}` ? " is-active" : ""}`}
              onClick={() => setFocus(`dm:${entry.peer.id}`)}
            >
              <span className="community-item-label">
                <span className={`online-dot${entry.online ? "" : " is-off"}`} aria-hidden="true" /> {entry.peer.name}
              </span>
              <span className="community-item-meta">{entry.online ? "Online" : "Offline"}</span>
              {entry.unread > 0 && <span className="community-unread">{entry.unread}</span>}
            </button>
          ))}
        </section>
      </aside>

      <section className="community-main">
        {!room && !thread && (
          <div className="community-placeholder">
            <AppIcon name="chat" size={28} />
            <h3>Pick a room or a private chat</h3>
            <p>County rooms are good for local prices and transport. Crop rooms connect growers and buyers of one product across Kenya.</p>
          </div>
        )}

        {room && (
          <div className={`chat-panel${showPeople ? " show-people" : ""}`}>
            <header className="chat-head">
              <button type="button" className="icon-button chat-back" aria-label="Back" onClick={() => setFocus(null)}>
                <AppIcon name="back" />
              </button>
              <div className="chat-title">
                <h3>{room.label}</h3>
                <span>{room.members.length + 1} online · messages vanish when you leave</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowPeople((value) => !value)} aria-pressed={showPeople}>
                <AppIcon name="users" size={15} />
                People
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => leaveRoom(room.id)}>
                Leave
              </button>
            </header>
            <div className="chat-body">
              <div className="chat-thread">
                <MessageList messages={room.messages} empty="It's quiet. Say hello, or ask what maize is going for today." />
                <Composer placeholder={`Message ${room.label}`} maxLength={500} onSend={(text) => say(room.id, text)} />
                <p className="chat-hint">Phone numbers are hidden in rooms. Share contacts in a private chat instead.</p>
              </div>
              <PeopleList roomId={room.id} members={room.members} meId={me.id} />
            </div>
          </div>
        )}

        {thread && (
          <div className="chat-panel">
            <header className="chat-head">
              <button type="button" className="icon-button chat-back" aria-label="Back" onClick={() => setFocus(null)}>
                <AppIcon name="back" />
              </button>
              <div className="chat-title">
                <h3>{thread.peer.name}</h3>
                <span className="chat-e2e">
                  <AppIcon name="lock" size={13} /> End-to-end encrypted · {thread.online ? "online" : "offline"}
                </span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowSafety((value) => !value)} aria-pressed={showSafety}>
                <AppIcon name="shield" size={15} />
                Safety code
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  if (window.confirm(`Block ${thread.peer.name}? They won't be able to message you or be seen by you this session.`)) {
                    block(thread.peer.id);
                  }
                }}
              >
                Block
              </button>
            </header>
            {showSafety && (
              <div className="safety-code">
                <strong>{thread.safetyCode}</strong>
                <p>
                  Ask {thread.peer.name.split("#")[0]} to read out their code (call them, or meet). If it matches yours,
                  nobody else can read this chat. It changes every time either of you goes online again.
                </p>
              </div>
            )}
            <MessageList
              messages={thread.messages}
              empty="Only you and they can read what you write here. Nothing is saved: closing the app clears it."
            />
            {thread.online ? (
              <Composer placeholder={`Private message to ${thread.peer.name}`} maxLength={2000} onSend={(text) => sendDirect(thread.peer.id, text)} />
            ) : (
              <p className="chat-offline">{thread.peer.name} is offline. You can only message people who are online.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
