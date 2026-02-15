import { useEffect, useMemo, useRef, useState } from "react";

const EMPTY_FORM = {
  name: "",
  username: "",
  bio: "",
  age: "",
  location: "",
  website: "",
  avatar: "",
};

function toFormState(user) {
  return {
    name: user?.name || "",
    username: user?.username || "",
    bio: user?.bio || "",
    age: user?.age ? String(user.age) : "",
    location: user?.location || "",
    website: user?.website || "",
    avatar: user?.avatar || "",
  };
}

function isImageUrl(value) {
  return /^https?:\/\//i.test(value) || /^data:image\//i.test(value) || /^blob:/i.test(value);
}

function initialsFromName(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "US";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function ProfileTab({
  user,
  postsCount,
  followersCount = 0,
  followingCount = 0,
  activity,
  onLogout,
  onUpdateProfile,
  readOnly = false,
  isFollowing = false,
  onToggleFollow,
  onUnfollow,
  onMessage,
  isBlocked = false,
  onToggleBlock,
  onUnblock,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(EMPTY_FORM);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareLabel, setShareLabel] = useState("Share profile link");
  const fileInputRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    setDraft(toFormState(user));
    setAvatarFile(null);
    setAvatarPreview("");
  }, [user]);

  useEffect(
    () => () => {
      if (avatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreview);
      }
    },
    [avatarPreview],
  );

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen]);

  const displayAvatar = useMemo(() => {
    if (isImageUrl(avatarPreview)) return avatarPreview;
    if (isImageUrl(draft.avatar)) return draft.avatar;
    if (isImageUrl(user?.avatar)) return user.avatar;
    return null;
  }, [avatarPreview, draft.avatar, user]);

  const displayInitials = useMemo(() => {
    if (displayAvatar) return "";
    return initialsFromName(user?.name);
  }, [displayAvatar, user]);

  const handleFieldChange = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const openAvatarPicker = () => {
    if (readOnly) return;
    fileInputRef.current?.click();
  };

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (readOnly) return;
    if (!user?.name || !user?.username) {
      setSaveError("Profile not loaded yet. Try again in a moment.");
      return;
    }
    if (avatarPreview.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setSaveError("");

    if (!isEditing) {
      setIsSaving(true);
      try {
        await onUpdateProfile?.({
          name: user.name,
          username: user.username,
          bio: user?.bio || "",
          age: user?.age ?? null,
          location: user?.location || "",
          website: user?.website || "",
          avatar: user?.avatar || "",
          avatarFile: file,
        });
      } catch (error) {
        setSaveError(error?.message || "Could not update profile picture.");
      } finally {
        setIsSaving(false);
      }
    }
  };

  const handleStartEdit = () => {
    if (readOnly) return;
    setSaveError("");
    setDraft(toFormState(user));
    setIsEditing(true);
  };

  const handleCancel = () => {
    setSaveError("");
    if (avatarPreview.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(null);
    setAvatarPreview("");
    setDraft(toFormState(user));
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (readOnly) return;
    setIsSaving(true);
    setSaveError("");
    if (!draft.name.trim() || !draft.username.trim()) {
      setSaveError("Name and username are required.");
      setIsSaving(false);
      return;
    }
    const payload = {
      name: draft.name.trim(),
      username: draft.username.trim().startsWith("@") ? draft.username.trim() : `@${draft.username.trim()}`,
      bio: draft.bio.trim(),
      age: draft.age ? Number(draft.age) : null,
      location: draft.location.trim(),
      website: draft.website.trim(),
      avatar: draft.avatar || user.avatar || initialsFromName(draft.name),
      avatarFile,
    };
    try {
      await onUpdateProfile?.(payload);
      setAvatarFile(null);
      setAvatarPreview("");
      setIsEditing(false);
    } catch (error) {
      setSaveError(error?.message || "Could not save profile.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleShareProfileLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareLabel("Link copied");
      setTimeout(() => setShareLabel("Share profile link"), 1200);
    } catch {
      setShareLabel("Copy failed");
      setTimeout(() => setShareLabel("Share profile link"), 1200);
    }
    setMenuOpen(false);
  };

  if (readOnly && isBlocked) {
    return (
      <section className="mt-2">
        <div className="rounded-2xl border border-black/10 bg-white p-5">
          <div className="relative flex justify-end" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="rounded-full border border-black/15 p-2 text-slate-600 transition hover:bg-black/[0.03] hover:text-slate-900"
              aria-label="Profile actions"
            >
              <MoreIcon />
            </button>
            {menuOpen ? (
              <div className="absolute z-20 mt-11 min-w-[150px] rounded-xl border border-black/10 bg-white p-1 shadow-[0_20px_45px_-30px_rgba(0,0,0,0.35)]">
                <MenuButton
                  label="Unblock"
                  onClick={() => {
                    onUnblock?.();
                    setMenuOpen(false);
                  }}
                />
              </div>
            ) : null}
          </div>

          <div className="mt-3 rounded-xl border border-black/10 bg-black/[0.02] px-4 py-10 text-center">
            <p className="text-sm font-medium text-slate-900">User is blocked.</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-2 space-y-4">
      <div className="rounded-2xl border border-black/10 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative">
              {displayAvatar ? (
                <img
                  src={draft.avatar || displayAvatar}
                  alt={user.name}
                  className="h-16 w-16 rounded-full border border-black/10 object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/10 text-lg font-semibold text-slate-900">
                  {displayInitials}
                </div>
              )}
              <button
                type="button"
                onClick={openAvatarPicker}
                className={`absolute -bottom-1 -right-1 rounded-full border border-black/15 bg-white p-1.5 text-slate-700 ${
                  readOnly ? "opacity-40" : "hover:bg-black/5"
                }`}
                aria-label="Change profile picture"
                title="Change profile picture"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current">
                  <path d="M15.232 5.232a2.5 2.5 0 013.536 3.536l-8.29 8.29a4 4 0 01-1.69 1.016l-2.87.957a.75.75 0 01-.95-.95l.957-2.87a4 4 0 011.016-1.69l8.29-8.289zm2.475 1.06a1 1 0 00-1.414 0l-.88.879 1.414 1.415.88-.88a1 1 0 000-1.414z" />
                </svg>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">{user.name}</h2>
              <p className="text-sm text-slate-500">{user.username}</p>
            </div>
          </div>

          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            {readOnly ? (
              <div ref={menuRef} className="relative ml-auto">
                {!isBlocked ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onMessage?.()}
                      className="mr-2 rounded-lg border border-black/15 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-black/[0.03]"
                    >
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isFollowing) onToggleFollow?.();
                      }}
                      className={`mr-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                        isFollowing
                          ? "cursor-default border-emerald-500/60 bg-emerald-50 text-emerald-700"
                          : "border-black/15 text-slate-700 hover:bg-black/[0.03]"
                      }`}
                    >
                      {isFollowing ? "Following" : "Follow"}
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                  className="rounded-full border border-black/15 p-2 text-slate-600 transition hover:bg-black/[0.03] hover:text-slate-900"
                  aria-label="Profile actions"
                >
                  <MoreIcon />
                </button>
                {menuOpen ? (
                  <div className="absolute right-0 top-11 z-20 min-w-[170px] rounded-xl border border-black/10 bg-white p-1 shadow-[0_20px_45px_-30px_rgba(0,0,0,0.35)]">
                    {isBlocked ? (
                      <MenuButton
                        label="Unblock"
                        onClick={() => {
                          onUnblock?.();
                          setMenuOpen(false);
                        }}
                      />
                    ) : (
                      <>
                        <MenuButton
                          label="Report"
                          onClick={() => {
                            setMenuOpen(false);
                          }}
                        />
                        <MenuButton
                          label={isFollowing ? "Unfollow" : "Follow"}
                          onClick={() => {
                            if (isFollowing) {
                              onUnfollow?.();
                            } else {
                              onToggleFollow?.();
                            }
                            setMenuOpen(false);
                          }}
                        />
                        <MenuButton
                          label="Block"
                          onClick={() => {
                            onToggleBlock?.();
                            setMenuOpen(false);
                          }}
                        />
                        <MenuButton label={shareLabel} onClick={handleShareProfileLink} />
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            ) : isEditing ? (
              <>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="rounded-lg bg-black px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  {isSaving ? "Saving..." : "Save"}
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={isSaving}
                  className="rounded-lg border border-black/15 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-black/[0.03]"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleStartEdit}
                className="rounded-lg border border-black/15 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-black/[0.03]"
              >
                Edit profile
              </button>
            )}
          </div>
        </div>

        {isEditing ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field
              label="Name"
              value={draft.name}
              onChange={(value) => handleFieldChange("name", value)}
            />
            <Field
              label="Username"
              value={draft.username}
              onChange={(value) => handleFieldChange("username", value)}
            />
            <Field
              label="Age"
              value={draft.age}
              type="number"
              onChange={(value) => handleFieldChange("age", value)}
            />
            <Field
              label="Location"
              value={draft.location}
              onChange={(value) => handleFieldChange("location", value)}
            />
            <Field
              label="Website"
              value={draft.website}
              onChange={(value) => handleFieldChange("website", value)}
            />
            <label className="sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                Bio
              </span>
              <textarea
                rows={3}
                value={draft.bio}
                onChange={(event) => handleFieldChange("bio", event.target.value)}
                className="w-full resize-none rounded-lg border border-black/10 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-black/40"
              />
            </label>
          </div>
        ) : (
          <>
            <p className="mt-4 text-sm text-slate-600">{user.bio}</p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
              {user.age ? <span>Age {user.age}</span> : null}
              {user.location ? <span>{user.location}</span> : null}
              {user.website ? <span>{user.website}</span> : null}
            </div>
          </>
        )}
        {saveError ? (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {saveError}
          </p>
        ) : null}

        {!isEditing && !(readOnly && isBlocked) ? (
          <div className="mt-5 grid grid-cols-3 gap-3">
            <StatCard label="Posts" value={postsCount} />
            <StatCard label="Followers" value={followersCount} />
            <StatCard label="Following" value={followingCount} />
          </div>
        ) : null}
      </div>

      {!isEditing && !(readOnly && isBlocked) ? (
        <div className="rounded-2xl border border-black/10 bg-white p-5">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Recent Activity</p>
          <div className="mt-3 space-y-2">
            {activity.length ? (
              activity.map((item) => (
                <div key={item.id} className="rounded-xl border border-black/10 bg-black/[0.03] px-3 py-2.5">
                  <p className="text-sm text-slate-700">{item.message}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.time}</p>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-black/10 bg-black/[0.02] px-3 py-4">
                <p className="text-sm font-medium text-slate-900">No activity yet.</p>
                <p className="mt-1 text-xs text-slate-600">Likes, comments, and follows will show up here.</p>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {!readOnly ? (
        <button
          type="button"
          onClick={onLogout}
          className="mt-1 w-fit rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 lg:hidden"
        >
          Log out
        </button>
      ) : null}
    </section>
  );
}

function Field({ label, value, onChange, type = "text" }) {
  return (
    <label>
      <span className="mb-1 block text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-black/10 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-black/40"
      />
    </label>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="rounded-xl border border-black/10 bg-black/[0.03] px-3 py-3 text-center">
      <p className="text-lg font-semibold text-slate-900">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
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
      onClick={onClick}
      className="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-black/5 hover:text-slate-900"
    >
      {label}
    </button>
  );
}
