import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowUpRight, Loader2, Send, Sparkles, X } from 'lucide-react';
import type { ThemeTokens } from '../data/themes';

export const GUIDED_INSIGHTS_PROMPTS = [
  'How can I get more visitors to my Bio Hub?',
  'How do I grow my followers?',
  'What should I post next?',
  'Which sources drive most clicks?',
  'How can I optimize my links?',
  'What do my visitors care about?',
  'How can I grow my audience?',
] as const;

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
}

interface AskAssistantDrawerProps {
  open: boolean;
  ownerToken: string;
  queuedPrompt: { id: number; text: string } | null;
  theme: ThemeTokens;
  darkMode: boolean;
  onOpen: () => void;
  onClose: () => void;
}

export function AskAssistantDrawer({
  open,
  ownerToken,
  queuedPrompt,
  theme,
  darkMode,
  onOpen,
  onClose,
}: AskAssistantDrawerProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      id: 'intro-welcome',
      role: 'assistant',
      text: 'Ask anything about Coco the Birb traffic sources, YouTube Shorts performance, or growing Flock email contacts.',
    },
  ]);

  const handledPromptIdRef = useRef<number | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const palette = darkMode ? theme.dark : theme.light;

  async function askQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    const userTurn: ChatTurn = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userTurn]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/assistant/ask', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ question: trimmed }),
      });

      const data = (await res.json()) as { ok?: boolean; answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'error',
            text:
              data.error ||
              'Unable to get an AI answer right now. Verify GEMINI_API_KEY in Settings > Secrets.',
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `asst-${Date.now()}`,
          role: 'assistant',
          text: data.answer!,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'error',
          text: 'Network error reaching the Ask Insights assistant endpoint.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  // Trigger prompt automatically when user clicks any guided card chip
  useEffect(() => {
    if (!queuedPrompt) return;
    if (handledPromptIdRef.current === queuedPrompt.id) return;
    handledPromptIdRef.current = queuedPrompt.id;
    void askQuestion(queuedPrompt.text);
  });

  useEffect(() => {
    if (!open) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, open, loading]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void askQuestion(input);
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={onOpen}
          className={`fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 border px-4 py-2.5 text-xs font-semibold shadow-lg transition-transform hover:-translate-y-0.5 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText} ${palette.border}`}
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Ask Insights</span>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-end bg-black/50 p-0 sm:p-5 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Ask Coco Creator Insights Assistant"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <div
            className={`flex h-[85vh] w-full flex-col overflow-hidden border shadow-2xl sm:h-[620px] sm:max-w-md ${palette.surface} ${palette.border} ${theme.radiusClass} ${theme.bodyFontClass}`}
          >
            {/* Header */}
            <div className={`flex items-center justify-between border-b px-5 py-4 ${palette.border}`}>
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-8 w-8 items-center justify-center ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className={`text-sm font-semibold ${palette.textPrimary}`}>
                    Ask Insights
                  </h2>
                  <p className={`text-[11px] ${palette.textSecondary}`}>
                    Creator advisor for @Coco_the_birb
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Ask Insights drawer"
                className={`border p-1.5 transition-colors ${palette.border} ${palette.textSecondary} ${theme.radiusClass}`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Suggested prompts */}
            <div className={`border-b px-4 py-3 ${palette.surfaceSubtle} ${palette.border}`}>
              <p className={`text-[11px] font-medium ${palette.textSecondary}`}>
                Quick-ask creator prompts
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {GUIDED_INSIGHTS_PROMPTS.slice(0, 4).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={loading}
                    onClick={() => void askQuestion(prompt)}
                    className={`inline-flex items-center gap-1 border px-2.5 py-1 text-[11px] font-medium text-left transition-colors disabled:opacity-50 ${palette.surface} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                  >
                    <span>{prompt}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>

            {/* Conversation */}
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {messages.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {turn.role === 'error' ? (
                    <div
                      role="alert"
                      className={`max-w-[92%] border border-rose-500/40 bg-rose-500/10 p-3 text-xs leading-relaxed text-rose-500 ${theme.radiusClass}`}
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{turn.text}</span>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`max-w-[88%] whitespace-pre-line border px-3.5 py-2.5 text-xs leading-relaxed ${theme.radiusClass} ${
                        turn.role === 'user'
                          ? `${palette.accentBg} ${palette.accentSolidText} border-transparent`
                          : `${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary}`
                      }`}
                    >
                      {turn.text}
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div
                    className={`inline-flex items-center gap-2 border px-3.5 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textSecondary} ${theme.radiusClass}`}
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Analyzing your hub metrics...</span>
                  </div>
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>

            {/* Input */}
            <form
              onSubmit={handleSubmit}
              className={`border-t p-3 ${palette.border} ${palette.surface}`}
            >
              <label htmlFor="ask-insights-input" className="sr-only">
                Ask a question about your creator insights
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="ask-insights-input"
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask about Shorts, clicks, or growth..."
                  className={`flex-1 border px-3 py-2 text-xs ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  aria-label="Send question"
                  className={`inline-flex items-center justify-center px-3.5 py-2 text-xs font-medium disabled:opacity-50 ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
