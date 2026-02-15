import { useEffect, useMemo, useRef, useState } from "react";
import { MediaViewerModal } from "../MediaViewerModal";

export function MessagesTab({
  loading = false,
  conversations,
  messages,
  activeConversationId,
  onSelectConversation,
  onSendMessage,
  onSearchUsers,
  onStartConversation,
  onToggleMuteConversation,
  onTogglePinConversation,
  onArchiveConversation,
  onDeleteConversation,
  onToggleBlockUser,
  onMarkConversationRead,
  onRetryMessage,
  onTyping,
  canInteractWithUser,
  onOpenProfile,
}) {
  const [query, setQuery] = useState("");
  const [composerValue, setComposerValue] = useState("");
  const [sending, setSending] = useState(false);
  const [mobileThreadOpen, setMobileThreadOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeQuery, setComposeQuery] = useState("");
  const [composeResults, setComposeResults] = useState([]);
  const [composeLoading, setComposeLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState("");
  const [mediaViewer, setMediaViewer] = useState({ open: false, src: "", type: "image" });

  const filteredConversations = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return conversations;
    return conversations.filter((item) => {
      const hay = `${item.peer.name} ${item.peer.username} ${item.lastMessage || ""}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [conversations, query]);

  const skeletonRows = useMemo(() => Array.from({ length: 8 }).map((_, idx) => idx), []);

  const selectedConversation = useMemo(
    () =>
      filteredConversations.find((item) => item.id === activeConversationId) ||
      filteredConversations[0] ||
      null,
    [activeConversationId, filteredConversations],
  );
  const selectedConversationId = selectedConversation?.id || "";
  const selectedMessages = useMemo(() => {
    if (!selectedConversation) return [];
    return (messages[selectedConversation.id] || [])
      .slice()
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }, [messages, selectedConversation]);
  const canSend = selectedConversation
    ? canInteractWithUser?.(selectedConversation.peer.id ?? selectedConversation.peer.username)
    : false;
  const showMobileThread = Boolean(mobileThreadOpen && selectedConversation);
  const firstUnreadIncomingIndex = selectedMessages.findIndex(
    (message) => !message.isOwn && !message.seen,
  );
  const latestOutgoingMessageId = useMemo(() => {
    for (let index = selectedMessages.length - 1; index >= 0; index -= 1) {
      if (selectedMessages[index].isOwn) return selectedMessages[index].id;
    }
    return "";
  }, [selectedMessages]);

  useEffect(() => {
    setMenuOpen(false);
  }, [selectedConversation?.id]);
  useEffect(
    () => () => {
      if (attachmentPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(attachmentPreviewUrl);
      }
    },
    [attachmentPreviewUrl],
  );
  useEffect(() => {
    if (!selectedConversationId) return;
    // Prevent an effect loop caused by conversation object identity changing on each render.
    if (lastMarkedReadRef.current === selectedConversationId) return;
    lastMarkedReadRef.current = selectedConversationId;
    onMarkConversationRead?.(selectedConversationId);
  }, [onMarkConversationRead, selectedConversationId]);

  const submitMessage = async () => {
    const text = composerValue.trim();
    if (!selectedConversation || (!text && !attachmentFile) || !canSend || sending) return;
    setSending(true);
    const ok = await onSendMessage?.(selectedConversation.id, { text, file: attachmentFile });
    if (ok !== false) {
      setComposerValue("");
      if (attachmentPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(attachmentPreviewUrl);
      }
      setAttachmentFile(null);
      setAttachmentPreviewUrl("");
    }
    setSending(false);
  };

  const openMediaViewer = (src, type) => {
    setMediaViewer({ open: true, src: String(src || ""), type: type === "video" ? "video" : "image" });
  };
  const handleComposeSearch = async (value) => {
    setComposeQuery(value);
    const safeValue = String(value || "").trim();
    if (!safeValue) {
      setComposeResults([]);
      return;
    }

    setComposeLoading(true);
    try {
      const rows = await onSearchUsers?.(safeValue);
      setComposeResults(rows || []);
    } finally {
      setComposeLoading(false);
    }
  };
  const handleStartConversation = (targetUser) => {
    const conversationId = onStartConversation?.(targetUser);
    if (!conversationId) return;
    onSelectConversation?.(conversationId);
    setComposeOpen(false);
    setComposeQuery("");
    setComposeResults([]);
    setMobileThreadOpen(true);
  };

  return (
    <section className="mt-2 h-[calc(100dvh-9.5rem)] min-h-[560px] md:h-[calc(100dvh-7.5rem)]">
      <div className="h-full overflow-hidden rounded-2xl border border-black/10 bg-white">
        <div className="grid h-full md:grid-cols-[340px_1fr]">
          <aside className={`${showMobileThread ? "hidden md:flex" : "flex"} h-full flex-col border-r border-black/10`}>
            <div className="shrink-0 border-b border-black/10 px-4 py-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-base font-semibold text-slate-900">Messages</p>
                <button
                  type="button"
                  onClick={() => setComposeOpen(true)}
                  className="rounded-full border border-black/15 p-1.5 text-slate-700 transition hover:bg-black/[0.03]"
                  aria-label="New message"
                >
                  <ComposeIcon />
                </button>
              </div>
              <label className="mt-3 block">
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search Direct Messages"
                  className="h-10 w-full rounded-xl border border-black/15 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-black/40 focus:ring-2 focus:ring-black/10"
                />
              </label>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {loading ? (
                <div className="px-4 py-4">
                  <div className="h-10 w-full animate-pulse rounded-xl bg-black/10" />
                  <div className="mt-4 space-y-3">
                    {skeletonRows.map((row) => (
                      <div key={row} className="flex items-center gap-3 rounded-xl border border-black/5 px-2 py-2.5">
                        <div className="h-10 w-10 animate-pulse rounded-full bg-black/10" />
                        <div className="min-w-0 flex-1">
                          <div className="h-3 w-32 animate-pulse rounded bg-black/10" />
                          <div className="mt-2 h-3 w-52 max-w-full animate-pulse rounded bg-black/10" />
                        </div>
                        <div className="h-3 w-10 animate-pulse rounded bg-black/10" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : filteredConversations.length ? (
                filteredConversations.map((conversation) => {
                  const isActive = selectedConversation?.id === conversation.id;
                  return (
                    <div
                      key={conversation.id}
                      onClick={() => {
                        onSelectConversation?.(conversation.id);
                        setMobileThreadOpen(true);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onSelectConversation?.(conversation.id);
                          setMobileThreadOpen(true);
                        }
                      }}
                      className={`flex w-full items-center gap-3 border-b border-black/5 px-4 py-3 text-left transition ${
                        isActive ? "bg-black/[0.04]" : "hover:bg-black/[0.02]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onOpenProfile?.(conversation.peer);
                            }}
                            className="flex min-w-0 items-center gap-3 text-left transition hover:opacity-85"
                            aria-label={`Open ${conversation.peer.username} profile`}
                          >
                            <Avatar value={conversation.peer.avatar} name={conversation.peer.name} />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900 min-w-0">
                                {conversation.peer.name}
                              </p>
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-xs text-slate-500 min-w-0">
                                  {conversation.peer.username}
                                </p>
                                {conversation.muted ? (
                                  <span className="rounded-full border border-black/15 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.08em] text-slate-500">
                                    muted
                                  </span>
                                ) : null}
                                {conversation.archived ? (
                                  <span className="rounded-full border border-black/15 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.08em] text-slate-500">
                                    archived
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </button>
                          <div className="shrink-0 text-right">
                            <p className="text-[11px] text-slate-500">{formatDmTime(conversation.updatedAt)}</p>
                            {conversation.unreadCount > 0 ? (
                              <span className="mt-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-black px-1.5 text-[10px] font-semibold text-white">
                                {conversation.unreadCount > 9 ? "9+" : conversation.unreadCount}
                              </span>
                            ) : (
                              <span className="mt-1 inline-block h-5 min-w-5" />
                            )}
                          </div>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 min-w-0">
                          <p className="truncate text-xs text-slate-600 min-w-0">
                            {conversation.lastMessage || "No messages yet"}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="px-4 py-8">
                  <p className="text-sm font-semibold text-slate-900">No messages yet</p>
                  <p className="mt-1 text-xs text-slate-600">Start following people and open their profiles to connect.</p>
                </div>
              )}
            </div>
          </aside>

          <section className={`${showMobileThread ? "flex" : "hidden"} min-h-0 h-full flex-col md:flex`}>
            {loading ? (
              <div className="flex h-full flex-col">
                <header className="flex items-center justify-between border-b border-black/10 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 animate-pulse rounded-full bg-black/10" />
                    <div>
                      <div className="h-3 w-32 animate-pulse rounded bg-black/10" />
                      <div className="mt-2 h-3 w-24 animate-pulse rounded bg-black/10" />
                    </div>
                  </div>
                  <div className="h-8 w-8 animate-pulse rounded-full bg-black/10" />
                </header>
                <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 px-4 py-4">
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <div key={idx} className={`flex ${idx % 2 === 0 ? "justify-start" : "justify-end"}`}>
                      <div className="h-10 w-56 max-w-[84%] animate-pulse rounded-2xl bg-black/10" />
                    </div>
                  ))}
                </div>
                <footer className="border-t border-black/10 px-3 py-3">
                  <div className="flex items-center gap-2">
                    <div className="h-10 w-10 animate-pulse rounded-xl bg-black/10" />
                    <div className="h-10 flex-1 animate-pulse rounded-xl bg-black/10" />
                    <div className="h-10 w-20 animate-pulse rounded-xl bg-black/10" />
                  </div>
                </footer>
              </div>
            ) : selectedConversation ? (
              <>
                <header className="relative flex items-center justify-between border-b border-black/10 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setMobileThreadOpen(false)}
                      className="rounded-full border border-black/15 p-1.5 text-slate-700 transition hover:bg-black/[0.03] md:hidden"
                      aria-label="Back to conversations"
                    >
                      <BackArrowIcon />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(selectedConversation.peer)}
                      className="flex items-center gap-3 text-left transition hover:opacity-85"
                    >
                      <Avatar value={selectedConversation.peer.avatar} name={selectedConversation.peer.name} />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{selectedConversation.peer.name}</p>
                        <p className="text-xs text-slate-500">{selectedConversation.peer.username}</p>
                      </div>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((open) => !open)}
                    className="rounded-full p-2 text-slate-500 transition hover:bg-black/5 hover:text-slate-900"
                    aria-label="Conversation options"
                  >
                    <MoreIcon />
                  </button>
                  {menuOpen ? (
                    <div className="absolute right-4 top-12 z-30 min-w-[170px] rounded-xl border border-black/10 bg-white p-1 shadow-[0_20px_45px_-30px_rgba(0,0,0,0.35)]">
                      <MenuButton
                        label={selectedConversation.pinned ? "Unpin" : "Pin"}
                        onClick={() => {
                          onTogglePinConversation?.(selectedConversation.id);
                          setMenuOpen(false);
                        }}
                      />
                      <MenuButton
                        label={selectedConversation.muted ? "Unmute" : "Mute"}
                        onClick={() => {
                          onToggleMuteConversation?.(selectedConversation.id);
                          setMenuOpen(false);
                        }}
                      />
                      <MenuButton
                        label={canSend ? "Block" : "Unblock"}
                        onClick={() => {
                          onToggleBlockUser?.(selectedConversation.peer);
                          setMenuOpen(false);
                        }}
                      />
                      <MenuButton
                        label="Archive"
                        onClick={() => {
                          onArchiveConversation?.(selectedConversation.id);
                          setMenuOpen(false);
                        }}
                      />
                      <MenuButton
                        label="Delete chat"
                        onClick={() => {
                          onDeleteConversation?.(selectedConversation.id);
                          setMenuOpen(false);
                        }}
                      />
                    </div>
                  ) : null}
                </header>

                <div className="flex-1 space-y-2 overflow-y-auto bg-slate-50/70 px-4 py-4">
                  {selectedMessages.length ? (
                    selectedMessages.map((message, index) => {
                      const own = message.isOwn;
                      const showStatus = own && message.id === latestOutgoingMessageId;
                      return (
                        <div key={message.id}>
                          {index === firstUnreadIncomingIndex ? (
                            <div className="mb-2 flex items-center gap-2">
                              <span className="h-px flex-1 bg-black/10" />
                              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                                New messages
                              </span>
                              <span className="h-px flex-1 bg-black/10" />
                            </div>
                          ) : null}
                          <div className={`flex ${own ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[84%] rounded-2xl px-3.5 py-2 text-sm ${
                              own ? "bg-black text-white" : "border border-black/10 bg-white text-slate-800"
                            }`}
                          >
                            {message.text ? <p>{message.text}</p> : null}
                            {message.mediaUrl ? (
                              <MessageMedia
                                mediaUrl={message.mediaUrl}
                                mediaType={message.mediaType}
                                onOpen={openMediaViewer}
                              />
                            ) : null}
                            <p className={`mt-1 text-[10px] ${own ? "text-white/75" : "text-slate-500"} flex items-center gap-1.5`}>
                              <span>{formatMessageTime(message.createdAt)}</span>
                              {showStatus ? (
                                <span>
                                  {formatMessageStatus(message)}
                                </span>
                              ) : null}
                              {message.status === "failed" ? (
                                <button
                                  type="button"
                                  onClick={() => onRetryMessage?.(message.id)}
                                  className={`${own ? "text-white" : "text-slate-700"} underline underline-offset-2`}
                                >
                                  Failed • Tap to retry
                                </button>
                              ) : null}
                            </p>
                          </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-xl border border-black/10 bg-white px-4 py-5 text-sm text-slate-600">
                      No messages yet. Send a message to start this conversation.
                    </div>
                  )}
                </div>

                <footer className="border-t border-black/10 px-3 py-3">
                  {selectedConversation.typingName ? (
                    <div className="mb-2 flex items-center gap-2">
                      <span className="text-[11px] text-slate-500">{selectedConversation.typingName}</span>
                      <TypingBubble />
                    </div>
                  ) : null}
                  {attachmentPreviewUrl ? (
                    <div className="mb-2 flex items-center justify-between rounded-lg border border-black/10 bg-black/[0.02] px-2.5 py-2">
                      <p className="truncate pr-3 text-xs text-slate-600">Attachment ready</p>
                      <button
                        type="button"
                        onClick={() => {
                          if (attachmentPreviewUrl.startsWith("blob:")) {
                            URL.revokeObjectURL(attachmentPreviewUrl);
                          }
                          setAttachmentFile(null);
                          setAttachmentPreviewUrl("");
                        }}
                        className="text-xs text-slate-600"
                      >
                        Remove
                      </button>
                    </div>
                  ) : null}
                  {!canSend ? (
                    <p className="rounded-lg border border-black/10 bg-black/[0.02] px-3 py-2 text-xs text-slate-600">
                      Messaging unavailable for this user.
                    </p>
                  ) : (
                    <div className="flex items-center gap-2">
                      <label className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-black/15 bg-white text-slate-700 transition hover:bg-black/[0.03]">
                        <AttachmentIcon />
                        <input
                          type="file"
                          accept="image/*,video/*"
                          className="hidden"
                          disabled={sending}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            if (attachmentPreviewUrl.startsWith("blob:")) {
                              URL.revokeObjectURL(attachmentPreviewUrl);
                            }
                            setAttachmentFile(file);
                            setAttachmentPreviewUrl(URL.createObjectURL(file));
                            event.currentTarget.value = "";
                          }}
                        />
                      </label>
                      <input
                        value={composerValue}
                        onChange={(event) => setComposerValue(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            submitMessage();
                          }
                        }}
                        onFocus={() => onMarkConversationRead?.(selectedConversationId)}
                        onInput={() => onTyping?.(selectedConversation.id, true)}
                        onBlur={() => onTyping?.(selectedConversation.id, false)}
                        placeholder="Start a new message"
                        className="h-10 flex-1 rounded-xl border border-black/15 bg-white px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-black/40 focus:ring-2 focus:ring-black/10"
                      />
                      <button
                        type="button"
                        onClick={submitMessage}
                        disabled={sending}
                        className="h-10 rounded-xl bg-black px-4 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-black/30"
                      >
                        {sending ? "Sending..." : "Send"}
                      </button>
                    </div>
                  )}
                </footer>
              </>
            ) : (
              <div className="m-auto px-5 text-center">
                <p className="text-sm font-semibold text-slate-900">No conversation selected</p>
                <p className="mt-1 text-xs text-slate-600">Pick a thread from the list to start chatting.</p>
              </div>
            )}
          </section>
        </div>
      </div>

      {composeOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={() => setComposeOpen(false)}>
          <div
            className="w-full max-w-sm rounded-2xl border border-black/10 bg-white p-4 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.45)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-base font-semibold text-slate-900">New message</p>
                <p className="mt-1 text-xs text-slate-500">Search people to start a conversation.</p>
              </div>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="rounded-full p-1 text-slate-500 transition hover:bg-black/5 hover:text-slate-900"
                aria-label="Close compose modal"
              >
                <CloseIcon />
              </button>
            </div>

            <input
              value={composeQuery}
              onChange={(event) => handleComposeSearch(event.target.value)}
              placeholder="Search name or username"
              className="mt-3 h-10 w-full rounded-xl border border-black/15 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-black/40 focus:ring-2 focus:ring-black/10"
            />

            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {composeLoading ? (
                <p className="px-2 py-1 text-xs text-slate-500">Searching...</p>
              ) : composeResults.length ? (
                composeResults.map((person) => (
                  <button
                    key={person.id || person.username}
                    type="button"
                    onClick={() => handleStartConversation(person)}
                    className="flex w-full items-center gap-3 rounded-xl border border-black/10 bg-black/[0.02] px-3 py-2 text-left transition hover:bg-black/[0.05]"
                  >
                    <Avatar value={person.avatar} name={person.name} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{person.name}</p>
                      <p className="truncate text-xs text-slate-500">{person.username}</p>
                    </div>
                  </button>
                ))
              ) : (
                <p className="px-2 py-1 text-xs text-slate-500">
                  {composeQuery.trim() ? "No users found." : "Search to find someone."}
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {mediaViewer.open ? (
        <MediaViewerModal
          key={mediaViewer.src}
          src={mediaViewer.src}
          type={mediaViewer.type}
          onClose={() => setMediaViewer({ open: false, src: "", type: "image" })}
        />
      ) : null}
    </section>
  );
}

function Avatar({ value, name }) {
  if (isImageUrl(value)) {
    return <img src={value} alt={name} className="h-10 w-10 rounded-full border border-black/10 object-cover" />;
  }
  return (
    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-black/10 bg-slate-100 text-xs font-semibold text-slate-900">
      {initials(name, value)}
    </span>
  );
}

function formatDmTime(isoValue) {
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "now";
  if (diffMin < 60) return `${diffMin}m`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h`;
  return date.toLocaleDateString();
}

function formatMessageTime(isoValue) {
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function initials(name, fallback) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return String(fallback || "US").replace("@", "").slice(0, 2).toUpperCase();
}

function isImageUrl(value) {
  const lower = String(value || "").toLowerCase();
  return lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("data:image/") || lower.startsWith("blob:");
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current" aria-hidden="true">
      <circle cx="12" cy="5" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="12" cy="19" r="1.8" />
    </svg>
  );
}

function MenuButton({ label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-black/5 hover:text-slate-900"
    >
      {label}
    </button>
  );
}

function formatMessageStatus(message) {
  if (message.seen || message.status === "seen") return "Seen";
  if (message.status === "sending") return "Sending";
  if (message.status === "sent") return "Sent";
  return "Delivered";
}

function MessageMedia({ mediaUrl, mediaType, onOpen }) {
  if (!mediaUrl) return null;
  const isVideo = mediaType === "video";
  if (isVideo) {
    return (
      <video
        src={mediaUrl}
        controls
        className="mt-2 h-52 w-full rounded-xl border border-black/15 bg-black object-cover"
      />
    );
  }
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onOpen?.(mediaUrl, "image");
      }}
      className="mt-2 block w-full overflow-hidden rounded-xl border border-black/15"
      aria-label="Open image"
    >
      <img
        src={mediaUrl}
        alt="Message attachment"
        className="h-52 w-full object-cover"
        draggable="false"
      />
    </button>
  );
}

function ComposeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <path d="M12 5v14M5 12h14" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

function AttachmentIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <path d="M8 12.5l6.6-6.6a3.5 3.5 0 115 5L11.5 19.5a5 5 0 11-7-7L13 4" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function TypingBubble() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-black/[0.03] px-2 py-1">
      <span className="typing-dot" />
      <span className="typing-dot" style={{ animationDelay: "120ms" }} />
      <span className="typing-dot" style={{ animationDelay: "240ms" }} />
    </span>
  );
}

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <path d="M14.5 5.5L8 12l6.5 6.5" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
  const lastMarkedReadRef = useRef("");
