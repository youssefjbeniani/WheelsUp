import { lazy, Suspense, useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Briefcase, Send, X, Loader2, Sparkles, MessageSquare, Minimize2, Maximize2 } from 'lucide-react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import ReactMarkdown from 'react-markdown';
import { useLanguage } from '@/contexts/LanguageContext';
import { assistantPromptLimit, readAssistantHistory } from '../../supabase/functions/ai-assistant/conversation';
import type { AssistantExchange } from '../../supabase/functions/ai-assistant/conversation';
import type { AssistantTopic } from '../../supabase/functions/ai-assistant/questions';
import { parseAssistantAppRequest } from '@/lib/assistant-app';
import type { AssistantAppAction, AssistantAppReply } from '@/lib/assistant-app';
import { answerAssistantApp } from '@/lib/assistant-school';

const AssistantActionDialog = lazy(() => import('./AssistantActionDialog'));

interface Message {
  role: 'user' | 'assistant';
  content: string;
  app?: AssistantAppReply;
}

export function AIChatbot({ isAdmin = false }: { isAdmin?: boolean }) {
  const { language, dir } = useLanguage();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { 
      role: 'assistant',
      content: language === 'tn' 
        ? 'اسألني، لوّج على ملف، ولا اطلب منّي نحضّرلك عملية في WheelsUp.'
        : 'Posez une question, cherchez un dossier ou demandez-moi de préparer une action dans WheelsUp.'
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [review, setReview] = useState<{
    task: Exclude<AssistantAppAction, { kind: 'open' }>;
    label: string;
    key: string;
  } | null>(null);
  const [applied, setApplied] = useState<string[]>([]);
  const generalHistory = useRef<AssistantExchange[]>([]);
  const currentStudent = useRef<string>();
  const requestInFlight = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const viewport = scrollRef.current?.querySelector('[data-radix-scroll-area-viewport]');
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const sendMessage = async (value = input, topic?: AssistantTopic) => {
    const message = value.trim();
    if (!message || requestInFlight.current) return;
    requestInFlight.current = true;
    if (!topic) setInput('');
    setMessages(previous => [...previous, { role: 'user', content: message }]);
    setIsLoading(true);

    try {
      const appRequest = topic ? undefined : parseAssistantAppRequest(message, currentStudent.current);
      if (appRequest) {
        const result = await answerAssistantApp(appRequest, language, isAdmin);
        if (result.studentId || appRequest.area === 'students') currentStudent.current = result.studentId;
        setMessages(previous => [...previous, { role: 'assistant', content: result.reply, app: result }]);
        return;
      }
      const { data, error } = await supabase.functions.invoke<{ reply: string; source: 'school' | 'gemini' }>('ai-assistant', {
        body: { message, topic, language, mode: 'auto', history: topic ? undefined : generalHistory.current },
      });
      if (error) throw error;
      if (typeof data?.reply !== 'string' || !data.reply.trim()) throw new Error('Missing assistant reply');
      if (data.source === 'gemini') {
        generalHistory.current = readAssistantHistory([...generalHistory.current, { question: message, answer: data.reply }]);
      }
      setMessages(previous => [...previous, { role: 'assistant', content: data.reply }]);
    } catch (error) {
      let status = 0;
      let reason = '';
      if (error instanceof FunctionsHttpError) {
        status = error.context.status;
        const body = await error.context.json().catch(() => null);
        reason = body?.error ?? '';
      }
      let detail = language === 'tn' ? 'صار مشكل. عاود جرّب.' : 'Service indisponible. Réessayez.';
      if (status === 429) detail = language === 'tn' ? 'استنّى دقيقة وعاود.' : 'Patientez une minute avant de réessayer.';
      if (status === 401 || status === 403) detail = language === 'tn' ? 'راجع الدخول للحساب.' : 'Reconnectez-vous avec un compte autorisé.';
      if (reason === 'private_details') detail = language === 'tn' ? 'نحّي الأرقام والإيميلات قبل ما تبعث السؤال لـ Gemini.' : 'Retirez les numéros et les adresses email avant d’envoyer votre question à Gemini.';
      if (reason === 'ai_unconfigured') detail = language === 'tn' ? 'الأسئلة العامة موش متوفّرة توّا.' : 'Les questions générales sont indisponibles pour le moment.';
      if (reason === 'no_answer') detail = language === 'tn' ? 'ما نجّمتش نجاوب على السؤال هذا. جرّب صيغة أخرى.' : 'Gemini n’a pas pu répondre à cette question. Essayez de la reformuler.';
      if (!topic) setInput(message);
      setMessages(previous => [...previous, { role: 'assistant', content: detail }]);
    } finally {
      requestInFlight.current = false;
      setIsLoading(false);
    }
  };

  const runAction = (action: AssistantAppAction, label: string, key: string) => {
    if (action.kind === 'open') {
      navigate(action.path);
      close();
      return;
    }
    setReview({ task: action, label, key });
  };

  const quickQuestions = [
    { topic: 'students', label: language === 'tn' ? 'قداش عندنا تلميذ ناشط؟' : 'Combien d’élèves actifs ?' },
    { topic: 'month', label: language === 'tn' ? 'ملخص الشهر' : 'Résumé du mois' },
    { topic: 'exams', label: language === 'tn' ? 'الامتحانات الجاية' : 'Prochains examens' },
    { topic: 'payments', label: language === 'tn' ? 'الخلاص الباقي' : 'Paiements en attente' },
  ] satisfies { topic: AssistantTopic; label: string }[];

  return (
    <>
      {/* FAB */}
      {!isOpen && <Button
        ref={triggerRef}
        aria-label={language === "tn" ? "السكرتيرة" : "Ouvrir Secrétaire"}
        onClick={() => setIsOpen(true)}
        className={cn(
          "school-assistant-trigger fixed z-50 h-12 w-12 rounded-full shadow-lg",
          "bg-primary hover:bg-primary/90",
          dir === 'rtl' ? 'left-4' : 'right-4',
          "bottom-20 md:bottom-4"
        )}
        size="icon"
      >
        <Briefcase className="h-5 w-5" />
      </Button>}

      {/* Chat Panel */}
      {isOpen && <section aria-label={language === "tn" ? "السكرتيرة" : "Secrétaire"} onKeyDown={event => { if (event.key === "Escape") close(); }} className={cn(
        "fixed z-50 transition-all duration-200",
        dir === 'rtl' ? 'left-3 md:left-4' : 'right-3 md:right-4',
        "bottom-20 md:bottom-4",
        isExpanded 
          ? "w-[calc(100vw-24px)] md:w-[480px] h-[min(560px,calc(100dvh-6rem))]" 
          : "w-[calc(100vw-24px)] md:w-[380px] h-[min(440px,calc(100dvh-6rem))]"
      )}>
        <Card className="shadow-xl border overflow-hidden h-full flex flex-col">
          {/* Header */}
          <CardHeader className="bg-primary text-primary-foreground p-3 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-white/15">
                  <Briefcase className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-semibold">
                    {language === 'tn' ? 'السكرتيرة' : 'Secrétaire'}
                  </CardTitle>
                </div>
              </div>
              <div className="flex items-center gap-0.5">
                <Button variant="ghost" size="icon" aria-label={isExpanded
                  ? (language === 'tn' ? 'صغّر الشات' : 'Réduire')
                  : (language === 'tn' ? 'كبّر الشات' : 'Agrandir')} onClick={() => setIsExpanded(!isExpanded)} className="text-primary-foreground hover:bg-white/15 h-7 w-7 hidden md:flex">
                  {isExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </Button>
                <Button variant="ghost" size="icon" aria-label={language === "tn" ? "سكّر" : "Fermer"} onClick={close} className="text-primary-foreground hover:bg-white/15 h-7 w-7">
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </CardHeader>

          {/* Messages */}
          <ScrollArea className="min-h-0 flex-1 p-3" ref={scrollRef} role="log" aria-live="polite">
            <div className="space-y-3">
              {messages.map((msg, i) => (
                <div key={i} className={cn("flex gap-2", msg.role === 'user' ? "justify-end" : "justify-start")}>
                  {msg.role === 'assistant' && (
                    <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <Briefcase className="h-3.5 w-3.5 text-primary" />
                    </div>
                  )}
                  <div className={cn(
                    "min-w-0 max-w-[80%] break-words rounded-xl px-3 py-2 text-sm",
                    msg.role === 'user' 
                      ? "bg-primary text-primary-foreground" 
                      : "bg-muted"
                  )}>
                    {msg.app ? (
                      <>
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                        {msg.app.actions?.length ? <div className="mt-2 flex flex-wrap gap-1.5">
                          {msg.app.actions.map(item => {
                            const key = i + ':' + item.key;
                            return <Button key={item.key} type="button" variant="outline" size="sm"
                              className="h-auto min-h-8 whitespace-normal px-2 text-xs"
                              disabled={applied.includes(key)} onClick={() => runAction(item.action, item.label, key)}>
                              {item.label}
                            </Button>;
                          })}
                        </div> : null}
                      </>
                    ) : msg.role === 'assistant' ? (
                      <div className="prose prose-sm dark:prose-invert max-w-none [&>p]:m-0 [&>ul]:my-1">
                        <ReactMarkdown disallowedElements={['img']}>{msg.content}</ReactMarkdown>
                      </div>
                    ) : <span className="whitespace-pre-wrap">{msg.content}</span>}
                  </div>
                  {msg.role === 'user' && (
                    <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center shrink-0">
                      <MessageSquare className="h-3.5 w-3.5 text-primary-foreground" />
                    </div>
                  )}
                </div>
              ))}
              {isLoading && (
                <div className="flex gap-2 items-center">
                  <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center">
                    <Loader2 className="h-3.5 w-3.5 text-primary animate-spin" />
                  </div>
                  <div className="bg-muted rounded-xl px-3 py-2">
                    <span className="text-sm text-muted-foreground flex items-center gap-1.5">
                      <Sparkles className="h-3 w-3 animate-pulse" />
                      {language === 'tn' ? 'نفكر...' : 'Réflexion...'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Quick Questions */}
          <div className="px-3 pb-2 shrink-0 max-h-24 overflow-auto">
            <div className="flex flex-wrap gap-1">
              <Button type="button" variant="outline" size="sm" className="text-xs h-8" disabled={isLoading}
                onClick={() => { setInput(value => /^WheelsUp\s*:/i.test(value) ? value : 'WheelsUp : ' + value); inputRef.current?.focus(); }}>
                {language === 'tn' ? 'طلب في WheelsUp' : 'Action WheelsUp'}
              </Button>
              {quickQuestions.map(question => (
                <Button key={question.topic} variant="outline" size="sm" className="text-xs h-8" disabled={isLoading} onClick={() => void sendMessage(question.label, question.topic)}>
                  {question.label}
                </Button>
              ))}
            </div>
          </div>

          {/* Input */}
          <CardContent className="space-y-2 p-2.5 border-t shrink-0">
            <form onSubmit={(e) => { e.preventDefault(); void sendMessage(); }} className="flex items-end gap-2">
              <Textarea
                maxLength={assistantPromptLimit}
                aria-label={language === "tn" ? "سؤالك" : "Votre question"}
                aria-describedby="general-question-note"
                ref={inputRef}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
                  if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                  e.preventDefault();
                  if (!e.repeat) e.currentTarget.form?.requestSubmit();
                }}
                placeholder={language === 'tn' ? 'اكتب سؤالك...' : 'Votre question...'}
                readOnly={isLoading}
                className="min-h-12 flex-1 resize-none"
              />
              <Button type="submit" aria-label={language === "tn" ? "ابعث" : "Envoyer"} size="icon" disabled={isLoading || !input.trim()} className="h-11 w-11 shrink-0">
                <Send className="h-4 w-4" />
              </Button>
            </form>
            <p id="general-question-note" className="text-xs leading-4 text-muted-foreground">
              {language === 'tn'
                ? 'الأسئلة العامة تتبعث لـ Gemini. ما تكتبش معلومات شخصية ولا بيانات خاصة بالمدرسة.'
                : 'Les questions générales passent par Gemini. Évitez les données personnelles ou confidentielles.'}
            </p>
          </CardContent>
        </Card>
      </section>}
      {review && <Suspense fallback={<span role="status" className="sr-only">{language === 'tn' ? 'قاعد يتحمّل' : 'Chargement du formulaire'}</span>}>
        <AssistantActionDialog task={review.task} label={review.label} isAdmin={isAdmin}
          close={() => setReview(null)}
          saved={() => {
            if (review.task.kind === 'record' || (review.task.kind === 'form' && !review.task.id)) {
              setApplied(previous => [...previous, review.key]);
            }
            setReview(null);
            setMessages(previous => [...previous, { role: 'assistant', content: language === 'tn' ? 'العملية تسجّلت.' : 'Action enregistrée.' }]);
          }} />
      </Suspense>}
    </>
  );
}
