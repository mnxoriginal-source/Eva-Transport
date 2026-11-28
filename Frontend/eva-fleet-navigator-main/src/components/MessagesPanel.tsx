import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCheck, Loader2, MessageSquare, Plus, Send, Users } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataState, { inputClass } from "@/components/common/DataState";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { api, errorMessage, qs } from "@/lib/api";
import { formatTime, timeAgo } from "@/lib/format";
import { hubSendMessage, onRealtime } from "@/lib/realtime";
import type { ContactDto, ConversationDto, MessageDto } from "@/lib/types";

const convTitle = (c: ConversationDto, me: string | undefined) =>
  c.title ?? (c.participants.filter((p) => p.userId !== me).map((p) => p.fullName).join(", ") || "—");

const NewConversation = ({ onCreated }: { onCreated: (c: ConversationDto) => void }) => {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const contacts = useQuery({ queryKey: ["contacts", search], queryFn: () => api.get<ContactDto[]>(`/api/conversations/contacts${qs({ search })}`), enabled: open });
  const create = useMutation({
    mutationFn: () => api.post<ConversationDto>("/api/conversations", { participantUserIds: selected, title: title || null }),
    onSuccess: (c) => { setOpen(false); setSelected([]); setTitle(""); onCreated(c); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <button onClick={() => setOpen(true)} className="p-2 rounded-lg bg-primary text-primary-foreground" title={t("chat.new")} aria-label={t("chat.new")}><Plus className="w-4 h-4" /></button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{t("chat.new")}</DialogTitle></DialogHeader>
          <input className={inputClass} placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
          <p className="text-xs text-muted-foreground">{t("chat.contacts")}</p>
          <div className="max-h-64 overflow-y-auto space-y-1">
            <DataState isLoading={contacts.isLoading} error={contacts.error} isEmpty={contacts.data?.length === 0}>
              {contacts.data?.map((c) => (
                <label key={c.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-secondary/60 cursor-pointer text-sm">
                  <input type="checkbox" checked={selected.includes(c.id)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))} />
                  <span className="flex-1">{c.fullName}</span>
                  <span className="text-xs text-muted-foreground">{c.role}{c.companyName ? ` · ${c.companyName}` : ""}</span>
                </label>
              ))}
            </DataState>
          </div>
          {selected.length > 1 && <input className={inputClass} placeholder={t("chat.groupTitle")} value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)} />}
          <button disabled={selected.length === 0 || create.isPending} onClick={() => create.mutate()} className="w-full py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50">
            {t("chat.start")}
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
};

const Thread = ({ conversation }: { conversation: ConversationDto }) => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const key = ["messages", conversation.id];
  const messages = useQuery({ queryKey: key, queryFn: () => api.get<MessageDto[]>(`/api/conversations/${conversation.id}/messages?take=100`) });

  // Mark as read when opened and whenever new messages arrive while open.
  const count = messages.data?.length ?? 0;
  useEffect(() => {
    api.post(`/api/conversations/${conversation.id}/read`).then(() => {
      qc.invalidateQueries({ queryKey: ["conversations"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    }).catch(() => undefined);
  }, [conversation.id, count, qc]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [count]);

  const send = useMutation({
    mutationFn: async (content: string) => {
      // Prefer the live hub connection; fall back to REST (both persist to SQL Server).
      const viaHub = await hubSendMessage(conversation.id, content).catch(() => null);
      return (viaHub as MessageDto | null) ?? api.post<MessageDto>(`/api/conversations/${conversation.id}/messages`, { content });
    },
    onSuccess: (m) => {
      qc.setQueryData<MessageDto[]>(key, (old) => (old && !old.some((x) => x.id === m.id) ? [...old, m] : old));
      qc.invalidateQueries({ queryKey: ["conversations"] });
      setText("");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const others = conversation.participants.filter((p) => p.userId !== user?.id);
  const readByOthers = (m: MessageDto) => others.length > 0 && others.every((p) => p.lastReadAt && new Date(p.lastReadAt) >= new Date(m.sentAt));

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-4 py-3 border-b border-border flex items-center gap-2">
        {conversation.isGroup ? <Users className="w-4 h-4 text-primary" /> : <MessageSquare className="w-4 h-4 text-primary" />}
        <div className="min-w-0">
          <p className="font-medium text-sm truncate">{convTitle(conversation, user?.id)}</p>
          <p className="text-[11px] text-muted-foreground truncate">{others.map((o) => o.role).join(", ")}</p>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
        <DataState isLoading={messages.isLoading} error={messages.error} isEmpty={count === 0} onRetry={() => messages.refetch()}>
          {messages.data?.map((m) => {
            const mine = m.senderUserId === user?.id;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground rounded-ee-sm" : "bg-secondary rounded-es-sm"}`}>
                  {!mine && conversation.isGroup && <p className="text-[11px] font-semibold opacity-80">{m.senderName}</p>}
                  <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  <p className={`text-[10px] mt-0.5 flex items-center gap-1 justify-end ${mine ? "opacity-80" : "text-muted-foreground"}`}>
                    {formatTime(m.sentAt, language)}
                    {mine && readByOthers(m) && <CheckCheck className="w-3 h-3" aria-label={t("chat.read")} />}
                  </p>
                </div>
              </div>
            );
          })}
        </DataState>
        <div ref={endRef} />
      </div>
      <form className="p-3 border-t border-border flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(text.trim()); }}>
        <input className={inputClass} placeholder={t("chat.placeholder")} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={!text.trim() || send.isPending} className="px-4 rounded-xl bg-primary text-primary-foreground disabled:opacity-50" aria-label={t("common.submit")}>
          {send.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </div>
  );
};

const MessagesPanel = ({ initialConversationId }: { initialConversationId?: number }) => {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<number | null>(initialConversationId ?? null);
  const conversations = useQuery({ queryKey: ["conversations"], queryFn: () => api.get<ConversationDto[]>("/api/conversations") });

  // Real-time: append incoming messages to open threads and refresh the list.
  useEffect(() => {
    const off1 = onRealtime<MessageDto>("message", (m) => {
      qc.setQueryData<MessageDto[]>(["messages", m.conversationId], (old) => (old && !old.some((x) => x.id === m.id) ? [...old, m] : old));
      qc.invalidateQueries({ queryKey: ["conversations"] });
    });
    const off2 = onRealtime("conversationRead", () => qc.invalidateQueries({ queryKey: ["conversations"] }));
    return () => { off1(); off2(); };
  }, [qc]);

  const active = useMemo(() => conversations.data?.find((c) => c.id === activeId) ?? null, [conversations.data, activeId]);

  return (
    <div className="glass-card overflow-hidden grid grid-cols-1 md:grid-cols-[280px_1fr] h-[calc(100vh-12rem)] min-h-[420px]">
      <div className={`border-e border-border flex flex-col min-h-0 ${active ? "hidden md:flex" : "flex"}`}>
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <h3 className="font-display font-semibold">{t("chat.title")}</h3>
          <NewConversation onCreated={(c) => { qc.invalidateQueries({ queryKey: ["conversations"] }); setActiveId(c.id); }} />
        </div>
        <div className="flex-1 overflow-y-auto">
          <DataState isLoading={conversations.isLoading} error={conversations.error} isEmpty={conversations.data?.length === 0} emptyText={t("chat.noConversations")} onRetry={() => conversations.refetch()}>
            {conversations.data?.map((c) => (
              <button key={c.id} onClick={() => setActiveId(c.id)} className={`w-full text-start px-4 py-3 border-b border-border/40 hover:bg-secondary/50 ${c.id === activeId ? "bg-primary/5" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-sm truncate ${c.unreadCount ? "font-semibold" : ""}`}>{convTitle(c, user?.id)}</p>
                  {c.unreadCount > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">{c.unreadCount}</span>}
                </div>
                <p className="text-xs text-muted-foreground truncate">{c.lastMessage ? `${c.lastMessage.senderUserId === user?.id ? t("chat.you") + ": " : ""}${c.lastMessage.content}` : "—"}</p>
                <p className="text-[10px] text-muted-foreground">{timeAgo(c.lastMessageAt ?? c.createdAt, language)}</p>
              </button>
            ))}
          </DataState>
        </div>
      </div>
      <div className={`min-h-0 ${active ? "flex flex-col" : "hidden md:flex md:flex-col"}`}>
        {active ? (
          <>
            <button onClick={() => setActiveId(null)} className="md:hidden text-xs text-primary px-4 pt-2 text-start">{t("feature.back")}</button>
            <Thread key={active.id} conversation={active} />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">{t("chat.select")}</div>
        )}
      </div>
    </div>
  );
};

export default MessagesPanel;
