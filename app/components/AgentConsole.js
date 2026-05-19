"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useHermesAgent } from "@/app/lib/hermesClient";

const TOOL_PROMPTS = [
  "列出当前项目的文件结构，并指出入口文件。",
  "检查这个 Next.js demo 目前有哪些页面。",
  "读取 package.json，说明这个项目怎么启动。",
];

function StatusBadge({ status }) {
  const label =
    status === "connected"
      ? "Ready"
      : status === "error"
        ? "Error"
        : "Working";

  return <span className={`statusBadge ${status}`}>{label}</span>;
}

function EmptyState({ mode }) {
  return (
    <div className="emptyState">
      <div className="emptyIcon">{mode === "tools" ? ">" : "#"}</div>
      <h2>{mode === "tools" ? "Tool-aware Hermes run" : "Plain Hermes chat"}</h2>
      <p>
        {mode === "tools"
          ? "Ask Hermes to inspect the local project. Tool and domain events will appear in the execution timeline."
          : "A minimal chat surface that sends user turns to Hermes and streams assistant text back."}
      </p>
    </div>
  );
}

function MessageBubble({ message }) {
  return (
    <article className={`message ${message.role}`}>
      <div className="messageMeta">{message.role === "user" ? "You" : "Hermes"}</div>
      <div className="messageText">{message.text}</div>
    </article>
  );
}

function ThinkingBubble() {
  return (
    <article className="message assistant thinking">
      <span />
      <span />
      <span />
    </article>
  );
}

function EventTimeline({ events }) {
  return (
    <aside className="timeline">
      <div className="timelineHeader">
        <span>Execution</span>
        <strong>{events.length}</strong>
      </div>
      <div className="timelineList">
        {events.length === 0 ? (
          <div className="timelineEmpty">Waiting for Hermes events</div>
        ) : (
          events.map((event) => (
            <details className={`timelineItem ${event.status || ""}`} key={event.uid}>
              <summary>
                <span className="timelineDot" />
                <span>
                  <strong>{event.title}</strong>
                  <em>{event.summary}</em>
                </span>
              </summary>
              {event.raw ? <pre>{JSON.stringify(event.raw, null, 2)}</pre> : null}
            </details>
          ))
        )}
      </div>
    </aside>
  );
}

export default function AgentConsole({ mode }) {
  const bottomRef = useRef(null);
  const agent = useHermesAgent({
    mode,
    title: mode === "tools" ? "Hermes Tool Demo" : "Hermes Chat Demo",
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [agent.messages, agent.events, agent.isThinking]);

  const pageTitle = mode === "tools" ? "Tools" : "Chat";
  const placeholder =
    agent.status === "connected"
      ? mode === "tools"
        ? "Ask Hermes to use tools against this project..."
        : "Message Hermes..."
      : "Waiting for Hermes...";

  const handleSubmit = (event) => {
    event.preventDefault();
    agent.sendMessage();
  };

  return (
    <main className={`appShell ${mode}`}>
      <nav className="topNav">
        <Link href="/" className="brand">
          Hermes Agent Demo
        </Link>
        <div className="navLinks">
          <Link href="/chat" className={mode === "chat" ? "active" : ""}>
            Chat
          </Link>
          <Link href="/tools" className={mode === "tools" ? "active" : ""}>
            Tools
          </Link>
        </div>
        <StatusBadge status={agent.status} />
      </nav>

      <section className="workspace">
        <section className="chatPanel">
          <header className="panelHeader">
            <div>
              <p>{mode === "tools" ? "Hermes as agent runtime" : "Hermes as chat backend"}</p>
              <h1>{pageTitle}</h1>
            </div>
            <button className="ghostButton" type="button" onClick={agent.resetThread}>
              New thread
            </button>
          </header>

          <div className="messages">
            {agent.messages.length === 0 ? <EmptyState mode={mode} /> : null}
            {agent.messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
            {agent.isThinking ? <ThinkingBubble /> : null}
            <div ref={bottomRef} />
          </div>

          {mode === "tools" ? (
            <div className="promptRail">
              {TOOL_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => agent.sendMessage(prompt)}
                  disabled={agent.status !== "connected"}
                >
                  {prompt}
                </button>
              ))}
            </div>
          ) : null}

          {agent.error ? (
            <div className="errorBar">
              <span>{agent.error}</span>
              <button type="button" onClick={() => agent.setError(null)}>
                Dismiss
              </button>
            </div>
          ) : null}

          <form className="composer" onSubmit={handleSubmit}>
            <textarea
              value={agent.input}
              onChange={(event) => agent.setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  agent.sendMessage();
                }
              }}
              placeholder={placeholder}
              disabled={agent.status !== "connected"}
              rows={1}
            />
            <button
              type="submit"
              disabled={agent.status !== "connected" || !agent.input.trim()}
            >
              Send
            </button>
          </form>
        </section>

        {mode === "tools" ? <EventTimeline events={agent.events} /> : null}
      </section>
    </main>
  );
}
