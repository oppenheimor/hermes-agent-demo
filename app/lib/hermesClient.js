"use client";

import { useCallback, useMemo, useRef, useState } from "react";

function uuid() {
  return crypto.randomUUID();
}

function nowISO() {
  return new Date().toISOString();
}

function eventTitle(type) {
  return String(type || "hermes.event").replaceAll(".", " / ");
}

function renderableText(value) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value
      .map((item) => renderableText(item))
      .filter(Boolean)
      .join("\n");
  }
  if (typeof value === "object") {
    if (typeof value.text === "string") return value.text;
    if (typeof value.output === "string") return value.output;
    if (typeof value.content === "string") return value.content;
    if (Array.isArray(value.content)) return renderableText(value.content);
    return JSON.stringify(value);
  }
  return String(value);
}

function messageFromResponse(data) {
  const output = Array.isArray(data?.output) ? data.output : [];
  const text = output
    .flatMap((item) => (Array.isArray(item.content) ? item.content : []))
    .filter((part) => part.type === "output_text" && part.text)
    .map((part) => part.text)
    .join("");

  if (text) return text;
  if (typeof data?.output_text === "string") return data.output_text;

  const choice = data?.choices?.[0]?.message?.content;
  if (typeof choice === "string") return choice;

  return "";
}

function eventsFromResponse(data) {
  const output = Array.isArray(data?.output) ? data.output : [];
  return output
    .filter((item) => item.type && item.type !== "message")
    .map((item) => ({
      uid: uuid(),
      id: item.call_id || item.id || uuid(),
      title: item.name || eventTitle(item.type),
      status: item.type === "function_call_output" ? "success" : "running",
      summary: renderableText(
        item.output ||
        item.arguments ||
        item.name ||
        eventTitle(item.type),
      ),
      raw: item,
      ts: nowISO(),
    }));
}

function parseSseChunk(buffer) {
  const events = [];
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() || "";

  for (const block of blocks) {
    const lines = block.split("\n");
    const event = lines
      .find((line) => line.startsWith("event:"))
      ?.slice("event:".length)
      .trim();
    const data = lines
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice("data:".length).trim())
      .join("\n");

    if (!data || data === "[DONE]") {
      events.push({ event: event || "done", data: null });
      continue;
    }

    try {
      events.push({ event: event || "message", data: JSON.parse(data) });
    } catch {
      events.push({ event: event || "message", data });
    }
  }

  return { events, rest };
}

function normalizeStreamEvent(frame) {
  const type = frame.event || frame.data?.type || "message";
  const data = frame.data;

  if (type === "done" || data === null) return { kind: "done" };

  if (type === "response.output_text.delta" && data?.delta) {
    return { kind: "delta", text: data.delta };
  }

  if (type === "response.output_item.added" && data?.item?.type !== "message") {
    return {
      kind: "event",
      event: {
        uid: uuid(),
        id: data.item.call_id || data.item.id || uuid(),
        title: data.item.name || eventTitle(data.item.type),
        status: "running",
        summary: renderableText(
          data.item.arguments || data.item.name || eventTitle(data.item.type),
        ),
        raw: data.item,
        ts: nowISO(),
      },
    };
  }

  if (type === "response.output_item.done" && data?.item?.type !== "message") {
    return {
      kind: "event",
      event: {
        uid: uuid(),
        id: data.item.call_id || data.item.id || uuid(),
        title: data.item.name || eventTitle(data.item.type),
        status: data.item.type === "function_call_output" ? "success" : "success",
        summary: renderableText(
          data.item.output || data.item.arguments || data.item.name || eventTitle(data.item.type),
        ),
        raw: data.item,
        ts: nowISO(),
      },
    };
  }

  if (type === "hermes.tool.progress") {
    return {
      kind: "event",
      event: {
        uid: uuid(),
        id: data?.id || uuid(),
        title: data?.name || "Tool progress",
        status: "running",
        summary: renderableText(data?.message || data?.name || "Hermes tool progress"),
        raw: data,
        ts: nowISO(),
      },
    };
  }

  if (type === "response.completed" && data?.response) {
    return { kind: "completed", response: data.response };
  }

  return null;
}

export function useHermesAgent({ mode = "chat", title = "Hermes Demo" } = {}) {
  const [messages, setMessages] = useState([]);
  const [events, setEvents] = useState([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("connected");
  const [error, setError] = useState(null);
  const [isThinking, setIsThinking] = useState(false);
  const conversationRef = useRef(`${mode}-${uuid()}`);

  const appendEvent = useCallback((event) => {
    setEvents((prev) =>
      [
        ...prev,
        {
          uid: event.uid || uuid(),
          ...event,
          title: renderableText(event.title) || "Hermes event",
          summary: renderableText(event.summary) || "No summary",
        },
      ].slice(-80),
    );
  }, []);

  const appendAssistantDelta = useCallback((id, delta) => {
    setMessages((prev) => {
      const idx = prev.findIndex((item) => item.id === id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], text: `${copy[idx].text || ""}${delta}` };
        return copy;
      }
      return [...prev, { id, role: "assistant", text: delta, ts: nowISO() }];
    });
  }, []);

  const sendMessage = useCallback(
    async (textOverride) => {
      const text = (textOverride ?? input).trim();
      if (!text || isThinking) return;

      const userMessage = {
        id: uuid(),
        role: "user",
        text,
        ts: nowISO(),
      };
      const assistantId = uuid();

      setInput("");
      setError(null);
      setStatus("connected");
      setIsThinking(true);
      setMessages((prev) => [...prev, userMessage]);

      try {
        const response = await fetch("/api/hermes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            input: text,
            mode,
            title,
            conversation: conversationRef.current,
            stream: mode === "tools",
          }),
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload.error || `Hermes API returned ${response.status}`);
        }

        if (!response.body || mode !== "tools") {
          const data = await response.json();
          const assistantText = messageFromResponse(data);
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: "assistant",
              text: assistantText || "(Hermes returned no assistant text.)",
              ts: nowISO(),
            },
          ]);
          eventsFromResponse(data).forEach(appendEvent);
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let rest = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          const parsed = parseSseChunk(rest + decoder.decode(value, { stream: true }));
          rest = parsed.rest;

          for (const frame of parsed.events) {
            const normalized = normalizeStreamEvent(frame);
            if (!normalized) continue;

            if (normalized.kind === "delta") {
              appendAssistantDelta(assistantId, normalized.text);
            } else if (normalized.kind === "event") {
              appendEvent(normalized.event);
            }
          }
        }
      } catch (err) {
        setStatus("error");
        setError(err.message);
        setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: "assistant",
            text: `Connection problem: ${err.message}`,
            ts: nowISO(),
          },
        ]);
      } finally {
        setIsThinking(false);
      }
    },
    [appendAssistantDelta, appendEvent, input, isThinking, mode, title],
  );

  const resetThread = useCallback(() => {
    setMessages([]);
    setEvents([]);
    setError(null);
    setStatus("connected");
    setIsThinking(false);
    conversationRef.current = `${mode}-${uuid()}`;
  }, [mode]);

  return useMemo(
    () => ({
      messages,
      events,
      input,
      setInput,
      status,
      error,
      setError,
      isThinking,
      sendMessage,
      resetThread,
    }),
    [error, events, input, isThinking, messages, resetThread, sendMessage, status],
  );
}
