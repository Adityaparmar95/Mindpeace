import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Bot, Sparkles, BookMarked } from 'lucide-react';
import MarkdownRenderer from './MarkdownRenderer.jsx';

function parseSseFrame(frame) {
  let event = 'message';
  const data = [];
  for (const line of frame.split(/\r?\n/)) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    if (line.startsWith('data:')) data.push(line.slice(5).trim());
  }
  if (!data.length) return null;
  try {
    return { event, payload: JSON.parse(data.join('\n')) };
  } catch {
    return null;
  }
}

export default function RezeChat({
  subject = 'Computer Science',
  language = '',
  mode = 'solution',
  starterPrompts = [],
  placeholder = 'Message Reze…',
  welcome = 'Hi! I’m Reze. Share what you’re working on and we’ll make progress together.',
  compact = false,
  autoStartPrompt = '',
}) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [accountUser, setAccountUser] = useState(null);\n  const [authLoaded, setAuthLoaded] = useState(false);
  const [chatSessionId, setChatSessionId] = useState('');
  const [savedNotes, setSavedNotes] = useState({});
  const endRef = useRef(null);
  const textareaRef = useRef(null);
  const abortRef = useRef(null);
  const autoStartedRef = useRef('');
  const bugHuntAwardedRef = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading, status]);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    let active = true;
    (async () => {
      const meResponse = await fetch('/api/auth/me', { credentials: 'same-origin' });
      const me = await meResponse.json().catch(() => ({}));
      if (!active) return;
      setAccountUser(me.user || null);
      if (me.user) {
        const savedResponse = await fetch('/api/tutor/stream', { credentials: 'same-origin' });
        const saved = await savedResponse.json().catch(() => ({}));
        if (active && saved.session) {
          setChatSessionId(saved.session.id || '');
          setMessages(Array.isArray(saved.session.messages) ? saved.session.messages : []);
        }
      }
      if (active) setAuthLoaded(true);
    })().catch(() => { if (active) { setAccountUser(null); setAuthLoaded(true); } });
    return () => { active = false; };
  }, []);

  async function saveResponseAsNote(message, index) {
    if (!accountUser || !message.content || savedNotes[index]) return;
    setSavedNotes(previous => ({ ...previous, [index]: 'saving' }));
    try {
      const title = (messages[index - 1]?.content || 'Reze study note').replace(/\\s+/g, ' ').slice(0, 100) || 'Reze study note';
      const response = await fetch('/api/account/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, subject, content: message.content }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not save this note.');
      setSavedNotes(previous => ({ ...previous, [index]: 'saved' }));
    } catch (caught) {
      setSavedNotes(previous => ({ ...previous, [index]: 'error' }));
      setError(caught.message || 'Could not save this note.');
    }
  }

  async function sendMessage(value) {
    const text = String(value || draft).trim();
    if (!text || loading) return;
    const conversation = [...messages, { role: 'user', content: text }];
    setMessages([...conversation, { role: 'assistant', content: '', streaming: true }]);
    setDraft('');
    setError('');
    setStatus('Reze is thinking…');
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const response = await fetch('/api/tutor/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({
          subject,
          language,
          mode,
          messages: conversation,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Reze could not start that response. Please try again.');
      }
      if (!response.body) throw new Error('Streaming is not available in this browser. Please refresh and try again.');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedText = false;
      let assistantResponseText = '';

      const applyFrame = frame => {
        const parsed = parseSseFrame(frame);
        if (!parsed) return;
        if (parsed.event === 'session' && typeof parsed.payload.id === 'string') {
          setChatSessionId(parsed.payload.id);
        } else if (parsed.event === 'token' && typeof parsed.payload.text === 'string') {
          receivedText = true;
          assistantResponseText += parsed.payload.text;
          setStatus('');
          setMessages(previous => {
            const next = [...previous];
            const last = next[next.length - 1];
            if (last?.role === 'assistant') next[next.length - 1] = { ...last, content: last.content + parsed.payload.text };
            return next;
          });
        } else if (parsed.event === 'status') {
          setStatus(parsed.payload.message || 'Reze is thinking…');
        } else if (parsed.event === 'error') {
          throw new Error(parsed.payload.message || 'Reze could not complete that answer. Please try again.');
        }
      };

      while (true) {
        const result = await reader.read();
        buffer += decoder.decode(result.value || new Uint8Array(), { stream: !result.done });
        let boundary;
        while ((boundary = buffer.search(/\r?\n\r?\n/)) >= 0) {
          const frame = buffer.slice(0, boundary);
          const delimiter = buffer.slice(boundary).match(/^\r?\n\r?\n/)[0];
          buffer = buffer.slice(boundary + delimiter.length);
          applyFrame(frame);
        }
        if (result.done) break;
      }
      if (buffer.trim()) applyFrame(buffer);
      if (!receivedText) throw new Error('Reze did not receive a complete answer. Please send that again.');
      if (mode === 'bug-hunt' && conversation.filter(item => item.role === 'user').length >= 2 && /\b(?:score|grade)\b[\s\S]{0,80}\b\d{1,3}\s*\/\s*100\b/i.test(assistantResponseText) && !bugHuntAwardedRef.current && accountUser) {
        bugHuntAwardedRef.current = true;
        try {
          const saved = await fetch('/api/progress', { credentials: 'same-origin' }).then(r => r.json());
          if (saved.progress) {
            const nextProgress = { ...saved.progress, xp: Math.min(1000000, Number(saved.progress.xp || 0) + 50) };
            await fetch('/api/progress', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nextProgress) });
            window.dispatchEvent(new Event('mindbridge-account-changed'));
          }
        } catch (xpError) { console.warn('[mindbridge] Bug Hunt XP could not be synced.', xpError); }
      }
      setMessages(previous => previous.map((message, index) => index === previous.length - 1
        ? { ...message, streaming: false }
        : message));
    } catch (caught) {
      const message = caught?.name === 'AbortError'
        ? 'That response was stopped. Send your message again whenever you’re ready.'
        : (caught?.message || 'Reze could not complete that answer. Please try again.');
      setError(message);
      setMessages(previous => {
        const next = [...previous];
        const last = next[next.length - 1];
        if (last?.role === 'assistant' && !last.content) next[next.length - 1] = { ...last, content: message, error: true, streaming: false };
        else if (last?.role === 'assistant') next[next.length - 1] = { ...last, streaming: false };
        return next;
      });
    } finally {
      setLoading(false);
      setStatus('');
      abortRef.current = null;
    }
  }

  useEffect(() => {
    if (!authLoaded) return;\n    if (!autoStartPrompt) {
      autoStartedRef.current = '';
      return;
    }
    if (autoStartedRef.current === autoStartPrompt) return;
    autoStartedRef.current = autoStartPrompt;
    bugHuntAwardedRef.current = false;
    sendMessage(autoStartPrompt);
  }, [autoStartPrompt, authLoaded]);

  function submit(event) {
    event?.preventDefault?.();
    sendMessage(draft);
  }

  return (
    <section className={'reze-chat' + (compact ? ' reze-chat-compact' : '')}>
      <div className="reze-chat-thread" role="log" aria-live="polite" aria-label="Conversation with Reze">
        {messages.length === 0 && (
          <div className="reze-chat-welcome">
            <div className="reze-chat-welcome-icon"><Bot size={22} /></div>
            <div><b>Reze is ready</b><p>{welcome}</p></div>
          </div>
        )}
        {messages.map((message, index) => (
          <div className={'reze-chat-message ' + (message.role === 'user' ? 'is-user' : 'is-assistant')} key={index}>
            {message.role === 'assistant' && <div className="reze-chat-avatar"><Sparkles size={15} /></div>}
            <div className="reze-chat-message-body">
              {message.role === 'assistant' && <div className="reze-chat-message-name">Reze <span>{message.error ? 'Note' : 'AI study companion'}</span></div>}
              <div className={'reze-chat-bubble ' + (message.role === 'user' ? 'user-bubble' : 'assistant-bubble')}>
                {message.role === 'assistant'
                  ? <MarkdownRenderer content={message.content || (message.streaming ? '' : ' ')} />
                  : <p>{message.content}</p>}
                {message.streaming && !message.content && <span className="reze-stream-cursor" aria-label="Reze is responding" />}
                {message.role === 'assistant' && accountUser && !message.streaming && message.content && <button type="button" className="reze-save-note" onClick={() => saveResponseAsNote(message, index)} disabled={savedNotes[index] === 'saving' || savedNotes[index] === 'saved'}><BookMarked size={12}/>{savedNotes[index] === 'saved' ? 'Saved to My Notes' : savedNotes[index] === 'saving' ? 'Saving…' : 'Save to My Notes'}</button>}
              </div>
            </div>
          </div>
        ))}
        {loading && status && <div className="reze-chat-status">{status}</div>}
        <div ref={endRef} />
      </div>

      {starterPrompts.length > 0 && (
        <div className="reze-starter-prompts" aria-label="Starter prompts">
          {starterPrompts.map(prompt => (
            <button type="button" key={prompt} disabled={loading} onClick={() => sendMessage(prompt)}>{prompt}</button>
          ))}
        </div>
      )}

      <form className="reze-chat-composer" onSubmit={submit}>
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              submit(event);
            }
          }}
          rows={2}
          disabled={loading}
          placeholder={placeholder}
          aria-label="Message Reze"
        />
        <button type="submit" disabled={!draft.trim() || loading} aria-label="Send message"><ArrowUp size={18} /></button>
        <span>Enter to send · Shift + Enter for a new line</span>
      </form>
      {error && <div className="reze-chat-error" role="status">{error}</div>}
    </section>
  );
}
