import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Sidebar } from "./components/Sidebar";
import { StoryStrip } from "./components/StoryStrip";
import { StoryViewer } from "./components/stories/StoryViewer";
import { CreatePostCard } from "./components/CreatePostCard";
import { PostCard } from "./components/PostCard";
import { RightPanel } from "./components/RightPanel";
import { PostDetailPage } from "./components/comments/PostDetailPage";
import { BookmarksTab } from "./components/tabs/BookmarksTab";
import { ExploreTab } from "./components/tabs/ExploreTab";
import { MessagesTab } from "./components/tabs/MessagesTab";
import { ProfileTab } from "./components/tabs/ProfileTab";
import { useAuth } from "./hooks/useAuth";
import { createComment, createPost, fetchFeed, fetchPostComments, uploadMedia } from "./api/postApi";
import { createStory, fetchStories, markStorySeen } from "./api/storyApi";
import { blockUser, fetchBlocks, unblockUser } from "./api/blockApi";
import { fetchFollows, followUser, unfollowUser } from "./api/followApi";
import {
  deleteConversation,
  fetchConversationMessages,
  fetchConversations,
  markConversationRead,
  searchMessageUsers,
  setConversationArchived,
  setConversationMuted,
  setConversationPinned,
  sendMessage,
} from "./api/messageApi";
import { createSocketClient } from "./api/socket";
import {
  mockActivity,
  mockExplorePeople,
  mockExploreTopics,
  mockPosts,
  mockUser,
} from "./data/mockData";

function parseRelativeTime(relative = "") {
  const match = String(relative).match(/(\d+)\s*([mhd])/i);
  if (!match) return new Date().toISOString();
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const deltaMs =
    unit === "m"
      ? amount * 60 * 1000
      : unit === "h"
        ? amount * 60 * 60 * 1000
        : amount * 24 * 60 * 60 * 1000;
  return new Date(Date.now() - deltaMs).toISOString();
}

function normalizeComment(comment) {
  return {
    id: comment.id,
    username: comment.username,
    avatar: comment.avatar,
    text: comment.text,
    createdAt: comment.createdAt || parseRelativeTime(comment.time),
    likes: comment.likes || 0,
    likedByUser: Boolean(comment.likedByUser),
    edited: Boolean(comment.edited),
    replies: (comment.replies || []).map((reply) => normalizeComment(reply)),
  };
}

function normalizePost(post) {
  return {
    ...post,
    authorId: String(post.authorId ?? post.user_id ?? post.userId ?? post.username ?? post.id),
    likes: post.likes || post.likes_count || 0,
    comments: post.comments || post.comments_count || 0,
    shares: post.shares || post.shares_count || 0,
    saves: post.saves || post.saves_count || 0,
    reposts: post.reposts || post.reposts_count || 0,
    time: post.time || parseRelativeTimeFromIso(post.created_at || post.createdAt),
    image: post.image || "",
    bookmarked: Boolean(post.bookmarked),
    liked: Boolean(post.liked),
    commented: Boolean(post.commented),
    shared: Boolean(post.shared),
    reposted: Boolean(post.reposted),
    commentsList: (post.commentsList || []).map((comment) => normalizeComment(comment)),
  };
}

function parseRelativeTimeFromIso(isoValue) {
  if (!isoValue) return "now";
  const time = new Date(isoValue).getTime();
  if (!time) return "now";
  const diffMs = Date.now() - time;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h ago`;
  const diffD = Math.floor(diffH / 24);
  return `${diffD}d ago`;
}

function normalizeStoryItem(item) {
  const safeUserId = item.userId === "me" ? "me" : String(item.userId);
  return {
    id: item.id,
    userId: safeUserId,
    mediaType: item.mediaType === "video" ? "video" : "image",
    mediaUrl: item.mediaUrl || "",
    createdAt: item.createdAt || new Date().toISOString(),
    seen: Boolean(item.seen),
    userName: item.userName || "",
    userAvatar: item.userAvatar || "",
  };
}

function normalizeBlockRelationship(item) {
  return {
    blockerId: String(item.blockerId ?? item.blocker_id ?? "me"),
    blockedId: String(item.blockedId ?? item.blocked_id ?? ""),
    blockedUsername: String(item.blockedUsername ?? item.blocked_username ?? "").trim(),
    createdAt: item.createdAt || item.created_at || new Date().toISOString(),
  };
}

function normalizeFollowRelationship(item) {
  return {
    followerId: String(item.followerId ?? item.follower_id ?? "me"),
    followingId: String(item.followingId ?? item.following_id ?? ""),
    followingUsername: String(item.followingUsername ?? item.following_username ?? "").trim(),
    createdAt: item.createdAt || item.created_at || new Date().toISOString(),
  };
}

function normalizeDmConversation(item) {
  return {
    id: String(item.id),
    participants: (item.participants || []).map((value) => String(value)),
    lastMessage: String(item.lastMessage || ""),
    updatedAt: item.updatedAt || new Date().toISOString(),
    unreadCount: Number(item.unreadCount || 0),
    muted: Boolean(item.muted),
    pinned: Boolean(item.pinned),
    archived: Boolean(item.archived),
    peer: item.peer
      ? {
          id: String(item.peer.id),
          name: item.peer.name,
          username: item.peer.username,
          avatar: item.peer.avatar,
        }
      : null,
    draftRecipientId: item.draftRecipientId ? String(item.draftRecipientId) : "",
    draftRecipientUsername: item.draftRecipientUsername || "",
  };
}

function normalizeDmMessage(item) {
  const seen = Boolean(item.seen);
  const status = item.status || (seen ? "seen" : "delivered");
  return {
    id: String(item.id),
    conversationId: String(item.conversationId || item.conversation_id),
    senderId: String(item.senderId || item.sender_id),
    text: String(item.text || item.content || ""),
    mediaUrl: String(item.mediaUrl || item.media_url || ""),
    mediaType: String(item.mediaType || item.media_type || ""),
    createdAt: item.createdAt || item.created_at || new Date().toISOString(),
    seen,
    status,
  };
}

async function markStorySeenApiSafe(storyId, token) {
  try {
    await markStorySeen(storyId, token);
  } catch {
    // Non-blocking; UI already updated.
  }
}

function extractUserKeys(ref) {
  if (ref == null) return [];
  if (typeof ref === "string" || typeof ref === "number") return [String(ref)];

  const values = [
    ref.authorId,
    ref.userId,
    ref.id,
    ref.username,
  ];

  return Array.from(
    new Set(
      values
        .map((value) => String(value || "").trim())
        .filter(Boolean),
    ),
  );
}

function primaryUserKey(ref) {
  if (ref == null) return "";
  if (typeof ref === "string" || typeof ref === "number") return String(ref);
  return String(ref.authorId || ref.userId || ref.id || ref.username || "").trim();
}

function isPersistedConversationId(value) {
  return /^\d+$/.test(String(value || ""));
}

const tabToRoute = {
  Home: "home",
  Explore: "explore",
  Bookmarks: "bookmarks",
  Profile: "profile",
  Messages: "messages",
};

const routeToTab = {
  home: "Home",
  explore: "Explore",
  bookmarks: "Bookmarks",
  profile: "Profile",
  messages: "Messages",
};

const STORY_USERS = [
  { id: "u_luna", name: "Luna", avatar: "LU" },
  { id: "u_ari", name: "Ari", avatar: "AR" },
  { id: "u_milo", name: "Milo", avatar: "MI" },
  { id: "u_nora", name: "Nora", avatar: "NO" },
];

const INITIAL_STORY_ITEMS = [
  {
    id: "story_1",
    userId: "u_luna",
    mediaType: "image",
    mediaUrl: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1080&q=80",
    createdAt: new Date(Date.now() - 1000 * 60 * 40).toISOString(),
    seen: false,
    userName: "Luna",
    userAvatar: "LU",
  },
  {
    id: "story_2",
    userId: "u_luna",
    mediaType: "video",
    mediaUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    seen: false,
    userName: "Luna",
    userAvatar: "LU",
  },
  {
    id: "story_3",
    userId: "u_ari",
    mediaType: "image",
    mediaUrl: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1080&q=80",
    createdAt: new Date(Date.now() - 1000 * 60 * 28).toISOString(),
    seen: false,
    userName: "Ari",
    userAvatar: "AR",
  },
  {
    id: "story_4",
    userId: "u_milo",
    mediaType: "image",
    mediaUrl: "https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1080&q=80",
    createdAt: new Date(Date.now() - 1000 * 60 * 16).toISOString(),
    seen: false,
    userName: "Milo",
    userAvatar: "MI",
  },
  {
    id: "story_5",
    userId: "u_nora",
    mediaType: "image",
    mediaUrl: "https://images.unsplash.com/photo-1484417894907-623942c8ee29?auto=format&fit=crop&w=1080&q=80",
    createdAt: new Date(Date.now() - 1000 * 60 * 8).toISOString(),
    seen: false,
    userName: "Nora",
    userAvatar: "NO",
  },
];

const INITIAL_DM_CONVERSATIONS = [
  {
    id: "conv_arim",
    participants: ["me", "@arim"],
    lastMessage: "I can help you with the new profile flow.",
    updatedAt: new Date(Date.now() - 1000 * 60 * 32).toISOString(),
    unreadCount: 2,
  },
  {
    id: "conv_noorcodes",
    participants: ["me", "@noorcodes"],
    lastMessage: "Looks clean. Ship the DM page next.",
    updatedAt: new Date(Date.now() - 1000 * 60 * 92).toISOString(),
    unreadCount: 0,
  },
];

const INITIAL_DM_MESSAGES = [
  {
    id: "msg_1",
    conversationId: "conv_arim",
    senderId: "@arim",
    text: "The comments flow is smooth now.",
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    seen: true,
  },
  {
    id: "msg_2",
    conversationId: "conv_arim",
    senderId: "me",
    text: "Thanks. I am tuning the mobile nav next.",
    createdAt: new Date(Date.now() - 1000 * 60 * 38).toISOString(),
    seen: true,
  },
  {
    id: "msg_3",
    conversationId: "conv_arim",
    senderId: "@arim",
    text: "I can help you with the new profile flow.",
    createdAt: new Date(Date.now() - 1000 * 60 * 32).toISOString(),
    seen: false,
  },
  {
    id: "msg_4",
    conversationId: "conv_noorcodes",
    senderId: "me",
    text: "Would you review the latest feed styling?",
    createdAt: new Date(Date.now() - 1000 * 60 * 110).toISOString(),
    seen: true,
  },
  {
    id: "msg_5",
    conversationId: "conv_noorcodes",
    senderId: "@noorcodes",
    text: "Looks clean. Ship the DM page next.",
    createdAt: new Date(Date.now() - 1000 * 60 * 92).toISOString(),
    seen: true,
  },
];

function App() {
  const { tab, postId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, token, updateProfile } = useAuth();
  const [feedTab, setFeedTab] = useState("For you");
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState(() => mockPosts.map((post) => normalizePost(post)));
  const [followRelationships, setFollowRelationships] = useState([
    {
      followerId: "me",
      followingId: String(mockPosts[0]?.authorId ?? mockPosts[0]?.user_id ?? mockPosts[0]?.username ?? ""),
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ]);
  const [blockRelationships, setBlockRelationships] = useState([]);
  const [storyItems, setStoryItems] = useState(() => INITIAL_STORY_ITEMS.map((item) => normalizeStoryItem(item)));
  const [storyViewer, setStoryViewer] = useState({
    open: false,
    userOrder: [],
    userIndex: 0,
    itemIndex: 0,
  });
  const [bookmarkCollections, setBookmarkCollections] = useState(["General"]);
  const [postCollectionMap, setPostCollectionMap] = useState({});
  const [activeBookmarkCollection, setActiveBookmarkCollection] = useState("All");
  const [dmConversations, setDmConversations] = useState(
    INITIAL_DM_CONVERSATIONS.map((row) => normalizeDmConversation(row)),
  );
  const [dmMessages, setDmMessages] = useState(
    INITIAL_DM_MESSAGES.map((row) => normalizeDmMessage(row)),
  );
  const [activeDmConversationId, setActiveDmConversationId] = useState(
    INITIAL_DM_CONVERSATIONS[0]?.id || "",
  );
  const [dmTypingByConversation, setDmTypingByConversation] = useState({});
  const [pendingDmQueue, setPendingDmQueue] = useState([]);
  const [feedError, setFeedError] = useState("");
  const socketRef = useRef(null);
  const joinedConversationRef = useRef("");
  const activeDmConversationRef = useRef("");
  const activeTab = routeToTab[(tab || "home").toLowerCase()];
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const selectedProfileKey = searchParams.get("profile");

  const trendingTags = useMemo(
    () => ["#buildinpublic", "#reactjs", "#uiinspiration", "#webdev", "#mysql"],
    [],
  );
  const blockedUserKeySet = useMemo(
    () => {
      const keys = new Set();
      blockRelationships
        .filter((entry) => entry.blockerId === "me")
        .forEach((entry) => {
          const blockedId = String(entry.blockedId || "").trim();
          const blockedUsername = String(entry.blockedUsername || "").trim();
          if (blockedId) keys.add(blockedId);
          if (blockedUsername) keys.add(blockedUsername);
        });
      return keys;
    },
    [blockRelationships],
  );
  const currentFollowerKeys = useMemo(() => {
    const keys = new Set(["me"]);
    if (user?.id != null) keys.add(String(user.id));
    if (user?.username) keys.add(String(user.username));
    return keys;
  }, [user]);
  const followedAuthorIds = useMemo(
    () =>
      new Set(
        followRelationships
          .filter((entry) => currentFollowerKeys.has(String(entry.followerId || "")))
          .map((entry) => String(entry.followingId)),
      ),
    [currentFollowerKeys, followRelationships],
  );
  const isBlocked = useCallback(
    (userRef) => extractUserKeys(userRef).some((key) => blockedUserKeySet.has(key)),
    [blockedUserKeySet],
  );
  const canViewUser = useCallback((userRef) => !isBlocked(userRef), [isBlocked]);
  const canInteractWithUser = useCallback((userRef) => !isBlocked(userRef), [isBlocked]);
  const activePost = useMemo(
    () => posts.find((post) => String(post.id) === String(postId) && canViewUser(post)),
    [canViewUser, posts, postId],
  );
  const visiblePosts = useMemo(
    () => posts.filter((post) => canViewUser(post)),
    [canViewUser, posts],
  );
  const bookmarkedPosts = useMemo(
    () =>
      visiblePosts.filter((post) => {
        if (!post.bookmarked) return false;
        if (activeBookmarkCollection === "All") return true;
        return (postCollectionMap[post.id] || "General") === activeBookmarkCollection;
      }),
    [activeBookmarkCollection, postCollectionMap, visiblePosts],
  );
  const followingFeedPosts = useMemo(
    () =>
      visiblePosts.filter((post) =>
        extractUserKeys(post).some((key) => followedAuthorIds.has(String(key))),
      ),
    [followedAuthorIds, visiblePosts],
  );

  const currentUser = useMemo(() => {
    if (!user) return mockUser;
    return {
      ...user,
      name: user.name,
      username: user.username,
      avatar: user.avatar,
      bio: user.bio || "New on Pulse.",
    };
  }, [user]);
  const currentUserId = user?.id != null ? String(user.id) : "";
  const profileDirectory = useMemo(() => {
    const map = new Map();
    posts.forEach((post) => {
      const profile = {
        authorId: String(post.authorId),
        name: post.name,
        username: post.username,
        avatar: post.avatar,
        bio: post.bio || `${post.name} on Pulse.`,
      };
      map.set(profile.authorId, profile);
      map.set(profile.username, profile);
    });

    map.set("me", {
      authorId: "me",
      name: currentUser.name,
      username: currentUser.username,
      avatar: currentUser.avatar,
      bio: currentUser.bio,
      age: currentUser.age,
      location: currentUser.location,
      website: currentUser.website,
    });
    map.set(currentUser.username, {
      authorId: "me",
      name: currentUser.name,
      username: currentUser.username,
      avatar: currentUser.avatar,
      bio: currentUser.bio,
      age: currentUser.age,
      location: currentUser.location,
      website: currentUser.website,
    });
    if (currentUserId) {
      map.set(currentUserId, {
        authorId: "me",
        name: currentUser.name,
        username: currentUser.username,
        avatar: currentUser.avatar,
        bio: currentUser.bio,
        age: currentUser.age,
        location: currentUser.location,
        website: currentUser.website,
      });
    }

    STORY_USERS.forEach((storyUser) => {
      const username = `@${String(storyUser.name || "").toLowerCase()}`;
      const profile = {
        authorId: String(storyUser.id),
        name: storyUser.name,
        username,
        avatar: storyUser.avatar,
        bio: `${storyUser.name} on Pulse.`,
      };
      map.set(profile.authorId, profile);
      map.set(profile.username, profile);
    });

    storyItems.forEach((item) => {
      const authorId = String(item.userId || "");
      if (!authorId || map.has(authorId)) return;
      const name = item.userName || "User";
      const username = item.username || `@${name.toLowerCase().replace(/\s+/g, "")}`;
      const profile = {
        authorId,
        name,
        username,
        avatar: item.userAvatar || "US",
        bio: `${name} on Pulse.`,
      };
      map.set(authorId, profile);
      map.set(username, profile);
    });

    dmConversations.forEach((conversation) => {
      const peer = conversation.peer;
      if (!peer) return;
      const profile = {
        authorId: String(peer.id || ""),
        name: peer.name || "User",
        username: peer.username || "",
        avatar: peer.avatar || "US",
        bio: `${peer.name || "User"} on Pulse.`,
      };
      if (profile.authorId) map.set(profile.authorId, profile);
      if (profile.username) map.set(profile.username, profile);
    });

    return map;
  }, [currentUser, currentUserId, dmConversations, posts, storyItems]);
  const activeProfile = useMemo(() => {
    if (!selectedProfileKey) return { ...currentUser, authorId: "me" };
    return profileDirectory.get(selectedProfileKey) || { ...currentUser, authorId: "me" };
  }, [currentUser, profileDirectory, selectedProfileKey]);
  const isPublicProfile = activeProfile.authorId !== "me" && activeProfile.username !== currentUser.username;
  const activeProfileBlocked = isPublicProfile && isBlocked(activeProfile);
  const activeProfileKeys = useMemo(() => {
    const keys = new Set();
    const pushKey = (value) => {
      const safe = String(value || "").trim();
      if (safe) keys.add(safe);
    };

    pushKey(activeProfile.authorId);
    pushKey(activeProfile.username);

    if (!isPublicProfile) {
      pushKey("me");
      pushKey(currentUserId);
      pushKey(currentUser.username);
    }

    return keys;
  }, [activeProfile.authorId, activeProfile.username, currentUser.username, currentUserId, isPublicProfile]);
  const activeProfileStats = useMemo(() => {
    const postsCount = posts.filter((post) => {
      const authorId = String(post.authorId || "");
      const username = String(post.username || "");
      return activeProfileKeys.has(authorId) || activeProfileKeys.has(username);
    }).length;

    const followersCount = followRelationships.filter((entry) =>
      activeProfileKeys.has(String(entry.followingId || "")),
    ).length;

    const followingCount = followRelationships.filter((entry) =>
      activeProfileKeys.has(String(entry.followerId || "")),
    ).length;

    return { postsCount, followersCount, followingCount };
  }, [activeProfileKeys, followRelationships, posts]);
  const dmSelfKeys = useMemo(() => {
    const keys = new Set(["me"]);
    if (currentUserId) keys.add(String(currentUserId));
    if (currentUser.username) keys.add(String(currentUser.username));
    return keys;
  }, [currentUser.username, currentUserId]);
  const resolveProfileFromRef = useCallback(
    (userRef) => {
      const keys = extractUserKeys(userRef);
      for (const key of keys) {
        const profile = profileDirectory.get(key);
        if (profile) {
          return {
            id: String(profile.authorId || key),
            name: profile.name || "User",
            username: profile.username || (String(key).startsWith("@") ? key : `@${key}`),
            avatar: profile.avatar || "US",
          };
        }
      }
      const fallback = String(userRef || "").trim();
      return {
        id: fallback || "unknown",
        name: fallback.startsWith("@") ? fallback.slice(1) : "User",
        username: fallback.startsWith("@") ? fallback : fallback ? `@${fallback}` : "@user",
        avatar: "US",
      };
    },
    [profileDirectory],
  );
  const getConversationPeerId = useCallback(
    (conversation) => {
      const participants = conversation?.participants || [];
      const peer = participants.find((participant) => !dmSelfKeys.has(String(participant)));
      return peer ? String(peer) : "";
    },
    [dmSelfKeys],
  );
  const dmConversationItems = useMemo(
    () =>
      dmConversations
        .map((conversation) => {
          const peerRef = conversation.peer || getConversationPeerId(conversation);
          const peerId = primaryUserKey(peerRef);
          if (!peerId || !canViewUser(peerRef)) return null;
          const resolvedPeer = conversation.peer
            ? {
                id: String(conversation.peer.id),
                name: conversation.peer.name,
                username: conversation.peer.username,
                avatar: conversation.peer.avatar,
              }
            : resolveProfileFromRef(peerRef);
          return {
            ...conversation,
            peerId,
            peer: resolvedPeer,
            typingName:
              String(dmTypingByConversation[String(conversation.id)] || "") &&
              String(dmTypingByConversation[String(conversation.id)]) !== "me"
                ? (profileDirectory.get(String(dmTypingByConversation[String(conversation.id)]))?.name || "Someone")
                : "",
          };
        })
        .filter(Boolean)
        .sort((a, b) => {
          if (a.pinned && !b.pinned) return -1;
          if (!a.pinned && b.pinned) return 1;
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        }),
    [canViewUser, dmConversations, dmTypingByConversation, getConversationPeerId, profileDirectory, resolveProfileFromRef],
  );
  const dmMessagesByConversation = useMemo(() => {
    const grouped = {};
    dmMessages.forEach((message) => {
      const conversationId = String(message.conversationId);
      if (!grouped[conversationId]) grouped[conversationId] = [];
      grouped[conversationId].push({
        ...message,
        isOwn: dmSelfKeys.has(String(message.senderId)),
      });
    });
    return grouped;
  }, [dmMessages, dmSelfKeys]);

  const storyProfiles = useMemo(() => {
    const profileByUser = {
      me: { id: "me", name: "You", avatar: currentUser.avatar, username: currentUser.username },
      ...Object.fromEntries(STORY_USERS.map((profile) => [profile.id, profile])),
    };

    storyItems.forEach((item) => {
      if (!profileByUser[item.userId]) {
        profileByUser[item.userId] = {
          id: item.userId,
          name: item.userName || item.username || "User",
          avatar: item.userAvatar || "US",
          username: item.username || "",
        };
      }
    });

    return profileByUser;
  }, [currentUser.avatar, currentUser.username, storyItems]);

  const getStoriesForUser = useCallback(
    (userId) =>
      storyItems
        .filter((item) => item.userId === userId)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
    [storyItems],
  );

  const storyUsers = useMemo(() => {
    const fallbackIds = STORY_USERS.map((profile) => profile.id);
    const dynamicIds = Array.from(new Set(storyItems.map((item) => String(item.userId))));
    const orderedIds = ["me", ...fallbackIds, ...dynamicIds.filter((id) => id !== "me" && !fallbackIds.includes(id))];
    return orderedIds
      .map((userId) => {
        const items = getStoriesForUser(userId);
        const profile = storyProfiles[userId];
        if (!profile || !items.length || !canViewUser(profile)) return null;
        return {
          id: profile.id,
          name: profile.name,
          avatar: profile.avatar,
          hasUnseen: items.some((item) => !item.seen),
          count: items.length,
        };
      })
      .filter(Boolean);
  }, [canViewUser, getStoriesForUser, storyItems, storyProfiles]);

  const currentStoryUserId = storyViewer.open
    ? storyViewer.userOrder[storyViewer.userIndex] || null
    : null;
  const currentStoryItems = useMemo(
    () => (currentStoryUserId ? getStoriesForUser(currentStoryUserId) : []),
    [currentStoryUserId, getStoriesForUser],
  );
  const activeStoryItem = currentStoryItems[storyViewer.itemIndex] || null;
  const activeStoryProfile = currentStoryUserId ? storyProfiles[currentStoryUserId] : null;

  const markStorySeenInState = useCallback(
    (userOrder, userIndex, itemIndex) => {
      const userId = userOrder[userIndex];
      if (!userId) return;
      const stories = getStoriesForUser(userId);
      const item = stories[itemIndex];
      if (!item || item.seen) return;

      setStoryItems((current) =>
        current.map((entry) => (entry.id === item.id ? { ...entry, seen: true } : entry)),
      );

      const numericStoryId = Number(item.id);
      if (token && Number.isFinite(numericStoryId)) {
        markStorySeenApiSafe(numericStoryId, token);
      }
    },
    [getStoriesForUser, token],
  );

  const syncCommentsForPost = useCallback(
    async (targetPostId) => {
      if (!token) return;

      const result = await fetchPostComments(targetPostId, token);
      setPosts((currentPosts) =>
        currentPosts.map((post) =>
          post.id === targetPostId
            ? {
                ...post,
                commentsList: result.commentsList,
                comments: result.totalCount,
              }
            : post,
        ),
      );
    },
    [token],
  );

  const loadStories = useCallback(async () => {
    if (!token) return;
    try {
      const rows = await fetchStories(token);
      setStoryItems(
        rows.map((row) =>
          normalizeStoryItem({
            id: row.id,
            userId: row.userId === user?.id ? "me" : row.userId,
            mediaType: row.mediaType,
            mediaUrl: row.mediaUrl,
            createdAt: row.createdAt,
            seen: row.seen,
            userName: row.userName,
            userAvatar: row.userAvatar,
            username: row.username,
          }),
        ),
      );
    } catch {
      // Keep local fallback stories.
    }
  }, [token, user?.id]);

  const loadBlocks = useCallback(async () => {
    if (!token) {
      setBlockRelationships([]);
      return;
    }
    try {
      const rows = await fetchBlocks(token);
      setBlockRelationships(rows.map((row) => normalizeBlockRelationship(row)));
    } catch {
      // Keep local fallback relationships.
    }
  }, [token]);
  const loadFollows = useCallback(async () => {
    if (!token) return;
    try {
      const rows = await fetchFollows(token);
      setFollowRelationships(rows.map((row) => normalizeFollowRelationship(row)));
    } catch {
      // Keep local fallback relationships.
    }
  }, [token]);
  const loadDmData = useCallback(async () => {
    if (!token) {
      setDmConversations(INITIAL_DM_CONVERSATIONS.map((row) => normalizeDmConversation(row)));
      setDmMessages(INITIAL_DM_MESSAGES.map((row) => normalizeDmMessage(row)));
      setActiveDmConversationId(String(INITIAL_DM_CONVERSATIONS[0]?.id || ""));
      return;
    }

    try {
      const rows = await fetchConversations(token);
      const normalized = rows.map((row) => normalizeDmConversation(row));
      setDmConversations(normalized);

      const preferredConversationId = String(normalized[0]?.id || "");
      setActiveDmConversationId((current) => current || preferredConversationId);

      if (preferredConversationId && isPersistedConversationId(preferredConversationId)) {
        const threadRows = await fetchConversationMessages(preferredConversationId, token);
        setDmMessages(threadRows.map((row) => normalizeDmMessage(row)));
      } else {
        setDmMessages([]);
      }
    } catch {
      // Fallback to local demo conversation state.
      setDmConversations(INITIAL_DM_CONVERSATIONS.map((row) => normalizeDmConversation(row)));
      setDmMessages(INITIAL_DM_MESSAGES.map((row) => normalizeDmMessage(row)));
      setActiveDmConversationId(String(INITIAL_DM_CONVERSATIONS[0]?.id || ""));
    }
  }, [token]);

  const loadFeed = useCallback(async () => {
    if (!token) return;

    try {
      const backendPosts = await fetchFeed(token, feedTab === "Following" ? "following" : "for-you");
      setPosts(backendPosts.map((post) => normalizePost(post)));
      setFeedError("");
    } catch (error) {
      setFeedError(error.message || "Could not load feed. Using local demo data.");
    }
  }, [feedTab, token]);

  const handleCreatePost = async ({ text, file }) => {
    const safeText = String(text || "").trim();
    if (!safeText && !file) return;

    try {
      if (token) {
        let mediaUrl = null;
        if (file) {
          const uploadResult = await uploadMedia(file, token);
          mediaUrl = uploadResult.url;
        }

        await createPost({ content: safeText, image: mediaUrl }, token);
        await loadFeed();
        return;
      }
    } catch {
      // Fallback to local-only post when backend is unavailable.
    }

    const newPost = normalizePost({
      id: Date.now(),
      authorId: "me",
      name: currentUser.name,
      username: currentUser.username,
      avatar: currentUser.avatar,
      time: "Just now",
      content: safeText,
      likes: 0,
      comments: 0,
      shares: 0,
      saves: 0,
      image: file ? URL.createObjectURL(file) : "",
      bookmarked: false,
      liked: false,
      commented: false,
      shared: false,
      commentsList: [],
    });

    setPosts((currentPosts) => [newPost, ...currentPosts]);
  };

  const handleToggleBookmark = (postId) => {
    let nextIsBookmarked = false;
    setPosts((currentPosts) =>
      currentPosts.map((post) => {
        if (post.id !== postId) return post;
        const nextBookmarked = !post.bookmarked;
        nextIsBookmarked = nextBookmarked;
        return {
          ...post,
          bookmarked: nextBookmarked,
          saves: Math.max(post.saves + (nextBookmarked ? 1 : -1), 0),
        };
      }),
    );

    setPostCollectionMap((currentMap) => {
      if (nextIsBookmarked) {
        return {
          ...currentMap,
          [postId]: currentMap[postId] || "General",
        };
      }
      const nextMap = { ...currentMap };
      delete nextMap[postId];
      return nextMap;
    });
  };

  const handleToggleLike = (postId) => {
    setPosts((currentPosts) =>
      currentPosts.map((post) => {
        if (post.id !== postId) return post;
        const nextLiked = !post.liked;
        return {
          ...post,
          liked: nextLiked,
          likes: Math.max(post.likes + (nextLiked ? 1 : -1), 0),
        };
      }),
    );
  };

  const handleComment = async (postId, text) => {
    if (!text?.trim()) return;

    if (token) {
      try {
        await createComment(postId, { content: text.trim(), parentCommentId: null }, token);
        await syncCommentsForPost(postId);
        return true;
      } catch {
        // Fallback to local-only comment below.
      }
    }

    setPosts((currentPosts) =>
      currentPosts.map((post) => {
        if (post.id !== postId) return post;

        const nextComment = {
          id: Date.now(),
          username: currentUser.username,
          avatar: currentUser.avatar,
          createdAt: new Date().toISOString(),
          text: text.trim(),
          likes: 0,
          likedByUser: false,
          replies: [],
        };

        return {
          ...post,
          comments: post.comments + 1,
          commented: true,
          commentsList: [...(post.commentsList || []), nextComment],
        };
      }),
    );
    return true;
  };

  const handleReplyComment = (postId, parentCommentId, text) => {
    if (!text?.trim()) return;

    setPosts((currentPosts) =>
      currentPosts.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          commentsList: (post.commentsList || []).map((comment) =>
            comment.id === parentCommentId
              ? {
                  ...comment,
                  replies: [
                    ...(comment.replies || []),
                    {
                      id: Date.now(),
                      username: currentUser.username,
                      avatar: currentUser.avatar,
                      createdAt: new Date().toISOString(),
                      text: text.trim(),
                      likes: 0,
                      likedByUser: false,
                    },
                  ],
                }
              : comment,
          ),
        };
      }),
    );
  };

  const handleToggleCommentLike = (postId, commentId, parentCommentId = null) => {
    setPosts((currentPosts) =>
      currentPosts.map((post) => {
        if (post.id !== postId) return post;

        if (parentCommentId == null) {
          return {
            ...post,
            commentsList: (post.commentsList || []).map((comment) => {
              if (comment.id !== commentId) return comment;
              const nextLiked = !comment.likedByUser;
              return {
                ...comment,
                likedByUser: nextLiked,
                likes: Math.max((comment.likes || 0) + (nextLiked ? 1 : -1), 0),
              };
            }),
          };
        }

        return {
          ...post,
          commentsList: (post.commentsList || []).map((comment) => {
            if (comment.id !== parentCommentId) return comment;
            return {
              ...comment,
              replies: (comment.replies || []).map((reply) => {
                if (reply.id !== commentId) return reply;
                const nextLiked = !reply.likedByUser;
                return {
                  ...reply,
                  likedByUser: nextLiked,
                  likes: Math.max((reply.likes || 0) + (nextLiked ? 1 : -1), 0),
                };
              }),
            };
          }),
        };
      }),
    );
  };

  const handleEditComment = (postId, commentId, text, parentCommentId = null) => {
    if (!text?.trim()) return;

    setPosts((currentPosts) =>
      currentPosts.map((post) => {
        if (post.id !== postId) return post;

        if (parentCommentId == null) {
          return {
            ...post,
            commentsList: (post.commentsList || []).map((comment) =>
              comment.id === commentId
                ? { ...comment, text: text.trim(), edited: true }
                : comment,
            ),
          };
        }

        return {
          ...post,
          commentsList: (post.commentsList || []).map((comment) =>
            comment.id === parentCommentId
              ? {
                  ...comment,
                  replies: (comment.replies || []).map((reply) =>
                    reply.id === commentId
                      ? { ...reply, text: text.trim(), edited: true }
                      : reply,
                  ),
                }
              : comment,
          ),
        };
      }),
    );
  };

  const handleDeleteComment = (postId, commentId, parentCommentId = null) => {
    setPosts((currentPosts) =>
      currentPosts.map((post) => {
        if (post.id !== postId) return post;

        if (parentCommentId == null) {
          const filtered = (post.commentsList || []).filter((comment) => comment.id !== commentId);
          return {
            ...post,
            commentsList: filtered,
            comments: Math.max(post.comments - 1, 0),
          };
        }

        return {
          ...post,
          commentsList: (post.commentsList || []).map((comment) =>
            comment.id === parentCommentId
              ? {
                  ...comment,
                  replies: (comment.replies || []).filter((reply) => reply.id !== commentId),
                }
              : comment,
          ),
        };
      }),
    );
  };

  const handleOpenComments = (targetPostId) => {
    const safeTab = (tab || "home").toLowerCase();
    navigate(`/app/${safeTab}/comments/${targetPostId}`);
  };

  const handleCloseComments = () => {
    const safeTab = (tab || "home").toLowerCase();
    navigate(`/app/${safeTab}`);
  };

  const handleOpenAuthorProfile = (post) => {
    const key = String(post?.authorId || post?.username || "");
    if (!key) return;
    navigate(`/app/profile?profile=${encodeURIComponent(key)}`);
  };
  const handleOpenUserProfile = useCallback(
    (userRef) => {
      const key = primaryUserKey(userRef);
      if (!key) return;
      navigate(`/app/profile?profile=${encodeURIComponent(key)}`);
    },
    [navigate],
  );
  const isShareableMediaForStory = (imageValue) => {
    const source = String(imageValue || "");
    if (!source) return false;
    if (source.startsWith("linear-gradient(")) return false;
    return true;
  };

  const inferMediaTypeFromUrl = (source) => {
    const lower = String(source || "").toLowerCase();
    if (
      lower.includes("/video/upload/") ||
      [".mp4", ".mov", ".webm", ".m4v", ".avi"].some((ext) => lower.includes(ext))
    ) {
      return "video";
    }
    return "image";
  };

  const handleShare = async (postId, destination = "Other") => {
    const targetPost = posts.find((post) => post.id === postId);
    if (!targetPost) return;

    if (destination === "Story") {
      if (!isShareableMediaForStory(targetPost.image)) return;

      const mediaType = inferMediaTypeFromUrl(targetPost.image);
      let storyId = `story_${Date.now()}`;

      if (token) {
        try {
          const result = await createStory(
            { mediaType, mediaUrl: targetPost.image },
            token,
          );
          storyId = result.id || storyId;
        } catch {
          // Fallback to local-only story.
        }
      }

      setStoryItems((current) => [
        ...current,
        normalizeStoryItem({
          id: storyId,
          userId: "me",
          mediaType,
          mediaUrl: targetPost.image,
          createdAt: new Date().toISOString(),
          seen: false,
          userName: "You",
          userAvatar: currentUser.avatar,
          username: currentUser.username,
        }),
      ]);
    }

    setPosts((currentPosts) =>
      currentPosts.map((post) =>
        post.id === postId
          ? { ...post, shares: post.shares + 1, shared: true }
          : post,
      ),
    );
  };

  const handleToggleRepost = (postId) => {
    setPosts((currentPosts) =>
      currentPosts.map((post) => {
        if (post.id !== postId) return post;
        const nextReposted = !post.reposted;
        return {
          ...post,
          reposted: nextReposted,
          reposts: Math.max((post.reposts || 0) + (nextReposted ? 1 : -1), 0),
        };
      }),
    );
  };

  const isFollowingAuthor = useCallback(
    (authorRef) =>
      extractUserKeys(authorRef).some((key) => followedAuthorIds.has(String(key))),
    [followedAuthorIds],
  );
  const isOwnAuthor = useCallback(
    (post) => {
      const authorId = String(post?.authorId ?? "");
      if (authorId === "me") return true;
      if (currentUserId && authorId === currentUserId) return true;
      return Boolean(post?.username && currentUser.username && post.username === currentUser.username);
    },
    [currentUser.username, currentUserId],
  );

  const handleToggleFollow = useCallback(async (authorRef) => {
    const safeAuthorId = primaryUserKey(authorRef);
    if (!safeAuthorId || safeAuthorId === "me") return;
    if (!canInteractWithUser(authorRef)) return;

    const followerKey = currentUserId || "me";
    const followingUsername = String(authorRef?.username || "").trim();
    let didFollow = false;
    setFollowRelationships((current) => {
      const exists = current.some(
        (entry) => currentFollowerKeys.has(String(entry.followerId || "")) && String(entry.followingId) === safeAuthorId,
      );
      if (exists) {
        didFollow = false;
        return current.filter(
          (entry) =>
            !(currentFollowerKeys.has(String(entry.followerId || "")) && String(entry.followingId) === safeAuthorId),
        );
      }
      didFollow = true;
      return [
        ...current,
        {
          followerId: followerKey,
          followingId: safeAuthorId,
          followingUsername,
          createdAt: new Date().toISOString(),
        },
      ];
    });

    if (!token) return;
    try {
      if (didFollow) {
        await followUser(
          {
            followingUserId: Number.isFinite(Number(safeAuthorId)) ? Number(safeAuthorId) : undefined,
            followingUsername: followingUsername || undefined,
          },
          token,
        );
      } else {
        const numericId = Number(safeAuthorId);
        if (Number.isFinite(numericId) && numericId > 0) {
          await unfollowUser(numericId, token);
        }
      }
      if (feedTab === "Following") {
        await loadFeed();
      }
    } catch {
      await loadFollows();
      if (feedTab === "Following") {
        await loadFeed();
      }
    }
  }, [canInteractWithUser, currentFollowerKeys, currentUserId, feedTab, loadFeed, loadFollows, token]);

  const handleUnfollow = useCallback(async (authorRef) => {
    const safeAuthorId = primaryUserKey(authorRef);
    if (!safeAuthorId || safeAuthorId === "me") return;
    setFollowRelationships((current) =>
      current.filter(
        (entry) =>
          !(currentFollowerKeys.has(String(entry.followerId || "")) && String(entry.followingId) === safeAuthorId),
      ),
    );

    if (!token) return;
    const numericId = Number(safeAuthorId);
    if (!Number.isFinite(numericId) || numericId <= 0) {
      await loadFollows();
      return;
    }
    try {
      await unfollowUser(numericId, token);
      if (feedTab === "Following") {
        await loadFeed();
      }
    } catch {
      await loadFollows();
      if (feedTab === "Following") {
        await loadFeed();
      }
    }
  }, [currentFollowerKeys, feedTab, loadFeed, loadFollows, token]);
  const handleToggleBlock = useCallback(async (userRef) => {
    const safeBlockedId = primaryUserKey(userRef);
    if (!safeBlockedId || safeBlockedId === "me") return;
    const nextBlockedKeys = new Set(extractUserKeys(userRef));
    let didBlock = false;

    setBlockRelationships((current) => {
      const exists = current.some(
        (entry) =>
          entry.blockerId === "me" &&
          extractUserKeys({
            id: entry.blockedId,
            username: entry.blockedUsername,
          }).some((key) => nextBlockedKeys.has(key)),
      );
      didBlock = !exists;
      if (exists) {
        return current.filter(
          (entry) =>
            !(
              entry.blockerId === "me" &&
              extractUserKeys({
                id: entry.blockedId,
                username: entry.blockedUsername,
              }).some((key) => nextBlockedKeys.has(key))
            ),
        );
      }
      return [
        ...current,
        normalizeBlockRelationship({
          blockerId: "me",
          blockedId: safeBlockedId,
          blockedUsername: userRef?.username || "",
          createdAt: new Date().toISOString(),
        }),
      ];
    });

    if (didBlock && storyViewer.open) {
      const activeStoryUserId = storyViewer.userOrder[storyViewer.userIndex];
      const activeStoryUserRef = storyProfiles[activeStoryUserId] || activeStoryUserId;
      const shouldCloseStory = extractUserKeys(activeStoryUserRef).some((key) =>
        nextBlockedKeys.has(key),
      );
      if (shouldCloseStory) {
        setStoryViewer({
          open: false,
          userOrder: [],
          userIndex: 0,
          itemIndex: 0,
        });
      }
    }

    if (didBlock) {
      setFollowRelationships((current) =>
        current.filter(
          (entry) =>
            !(
              currentFollowerKeys.has(String(entry.followerId || "")) &&
              nextBlockedKeys.has(String(entry.followingId))
            ),
        ),
      );
      setDmConversations((current) =>
        current.filter((conversation) => {
          const peerRef = conversation.peer || getConversationPeerId(conversation);
          return !extractUserKeys(peerRef).some((key) => nextBlockedKeys.has(key));
        }),
      );
      setDmMessages((current) =>
        current.filter((message) => {
          const senderKeys = extractUserKeys(message.senderId);
          return !senderKeys.some((key) => nextBlockedKeys.has(key));
        }),
      );
    }

    if (token) {
      try {
        if (didBlock) {
          await blockUser(userRef, token);
        } else {
          await unblockUser(userRef, token);
        }
        await Promise.all([loadBlocks(), loadDmData()]);
      } catch {
        // Keep optimistic local state if backend request fails.
      }
    }
  }, [currentFollowerKeys, getConversationPeerId, loadBlocks, loadDmData, storyProfiles, storyViewer, token]);
  const handleUnblock = useCallback(async (userRef) => {
    const safeBlockedId = primaryUserKey(userRef);
    if (!safeBlockedId) return;
    const targetKeys = new Set(extractUserKeys(userRef));
    setBlockRelationships((current) =>
      current.filter(
        (entry) =>
          !(
            entry.blockerId === "me" &&
            extractUserKeys({
              id: entry.blockedId,
              username: entry.blockedUsername,
            }).some((key) => targetKeys.has(key))
          ),
      ),
    );
    if (token) {
      try {
        await unblockUser(userRef, token);
        await Promise.all([loadBlocks(), loadDmData()]);
      } catch {
        // Keep optimistic local state if backend request fails.
      }
    }
  }, [loadBlocks, loadDmData, token]);
  const handleSelectDmConversation = useCallback(async (conversationId) => {
    const safeConversationId = String(conversationId || "");
    if (!safeConversationId) return;
    setActiveDmConversationId(safeConversationId);
    setDmConversations((current) =>
      current.map((conversation) =>
        conversation.id === safeConversationId
          ? { ...conversation, unreadCount: 0 }
          : conversation,
      ),
    );
    if (token && isPersistedConversationId(safeConversationId)) {
      try {
        const rows = await fetchConversationMessages(safeConversationId, token);
        setDmMessages((current) => {
          const other = current.filter(
            (item) => String(item.conversationId) !== safeConversationId,
          );
          return [...other, ...rows.map((row) => normalizeDmMessage(row))];
        });
        await loadDmData();
      } catch {
        // Keep current local thread state.
      }
    }
  }, [loadDmData, token]);
  const handleSearchDmUsers = useCallback(
    async (query) => {
      const safeQuery = String(query || "").trim();
      if (!safeQuery) return [];

      if (token) {
        try {
          return await searchMessageUsers(safeQuery, token);
        } catch {
          // Fallback below.
        }
      }

      const options = Array.from(profileDirectory.values());
      return options
        .filter((profile) => {
          if (!profile || profile.authorId === "me") return false;
          if (!canInteractWithUser(profile)) return false;
          const haystack = `${profile.name} ${profile.username}`.toLowerCase();
          return haystack.includes(safeQuery.toLowerCase());
        })
        .slice(0, 12)
        .map((profile) => ({
          id: profile.authorId,
          name: profile.name,
          username: profile.username,
          avatar: profile.avatar,
        }));
    },
    [canInteractWithUser, profileDirectory, token],
  );
  const handleStartDmConversation = useCallback(
    (targetUser) => {
      const safeUser = {
        id: String(targetUser?.id || ""),
        name: targetUser?.name || "User",
        username: targetUser?.username || "",
        avatar: targetUser?.avatar || "US",
      };
      if (!safeUser.id && !safeUser.username) return "";
      if (!canInteractWithUser(safeUser)) return "";

      const targetKeys = new Set(extractUserKeys(safeUser));
      const existing = dmConversations.find((conversation) =>
        extractUserKeys(conversation.peer || getConversationPeerId(conversation)).some((key) =>
          targetKeys.has(key),
        ),
      );
      if (existing) {
        setActiveDmConversationId(String(existing.id));
        return String(existing.id);
      }

      const draftId = `draft_${Date.now()}`;
      const newConversation = normalizeDmConversation({
        id: draftId,
        participants: ["me", safeUser.id || safeUser.username],
        lastMessage: "",
        updatedAt: new Date().toISOString(),
        unreadCount: 0,
        peer: safeUser,
        draftRecipientId: safeUser.id,
        draftRecipientUsername: safeUser.username,
      });

      setDmConversations((current) => [newConversation, ...current]);
      setActiveDmConversationId(draftId);
      return draftId;
    },
    [canInteractWithUser, dmConversations, getConversationPeerId],
  );
  const handleToggleMuteConversation = useCallback(
    async (conversationId) => {
      const safeConversationId = String(conversationId || "");
      if (!safeConversationId) return;

      let nextMuted = false;
      setDmConversations((current) =>
        current.map((item) => {
          if (String(item.id) !== safeConversationId) return item;
          nextMuted = !item.muted;
          return { ...item, muted: nextMuted };
        }),
      );

      if (token && isPersistedConversationId(safeConversationId)) {
        try {
          await setConversationMuted(Number(safeConversationId), nextMuted, token);
          await loadDmData();
        } catch {
          // Keep optimistic local state.
        }
      }
    },
    [loadDmData, token],
  );
  const handleTogglePinConversation = useCallback(
    async (conversationId) => {
      const safeConversationId = String(conversationId || "");
      if (!safeConversationId) return;
      let nextPinned = false;
      setDmConversations((current) =>
        current.map((item) => {
          if (String(item.id) !== safeConversationId) return item;
          nextPinned = !item.pinned;
          return { ...item, pinned: nextPinned };
        }),
      );
      if (token && isPersistedConversationId(safeConversationId)) {
        try {
          await setConversationPinned(Number(safeConversationId), nextPinned, token);
          await loadDmData();
        } catch {
          // Keep optimistic local state.
        }
      }
    },
    [loadDmData, token],
  );
  const handleArchiveDmConversation = useCallback(
    async (conversationId) => {
      const safeConversationId = String(conversationId || "");
      if (!safeConversationId) return;
      setDmConversations((current) =>
        current.filter((item) => String(item.id) !== safeConversationId),
      );
      if (token && isPersistedConversationId(safeConversationId)) {
        try {
          await setConversationArchived(Number(safeConversationId), true, token);
          await loadDmData();
        } catch {
          // Keep optimistic local state.
        }
      }
    },
    [loadDmData, token],
  );
  const handleDeleteDmConversation = useCallback(
    async (conversationId) => {
      const safeConversationId = String(conversationId || "");
      if (!safeConversationId) return;
      setDmConversations((current) =>
        current.filter((item) => String(item.id) !== safeConversationId),
      );
      setDmMessages((current) =>
        current.filter((item) => String(item.conversationId) !== safeConversationId),
      );
      setActiveDmConversationId((current) =>
        String(current) === safeConversationId ? "" : current,
      );

      if (token && isPersistedConversationId(safeConversationId)) {
        try {
          await deleteConversation(Number(safeConversationId), token);
          await loadDmData();
        } catch {
          // Keep optimistic local state.
        }
      }
    },
    [loadDmData, token],
  );
  const upsertPendingQueueItem = useCallback((queueItem) => {
    setPendingDmQueue((current) => {
      const without = current.filter((item) => item.id !== queueItem.id);
      return [...without, queueItem];
    });
  }, []);
  const removePendingQueueItem = useCallback((queueId) => {
    setPendingDmQueue((current) => current.filter((item) => item.id !== queueId));
  }, []);
  const markConversationReadInState = useCallback(
    (conversationId) => {
      const safeConversationId = String(conversationId || "");
      if (!safeConversationId) return;
      setDmConversations((current) =>
        current.map((conversation) =>
          String(conversation.id) === safeConversationId
            ? { ...conversation, unreadCount: 0 }
            : conversation,
        ),
      );
      setDmMessages((current) =>
        current.map((message) => {
          if (String(message.conversationId) !== safeConversationId) return message;
          if (message.isOwn || message.senderId === "me") return message;
          return { ...message, seen: true };
        }),
      );
    },
    [],
  );
  const handleMarkDmConversationRead = useCallback(
    async (conversationId) => {
      const safeConversationId = String(conversationId || "");
      if (!safeConversationId) return;
      markConversationReadInState(safeConversationId);
      if (token && isPersistedConversationId(safeConversationId)) {
        try {
          await markConversationRead(Number(safeConversationId), token);
          const rows = await fetchConversationMessages(safeConversationId, token);
          setDmMessages((current) => {
            const other = current.filter(
              (item) => String(item.conversationId) !== safeConversationId,
            );
            return [...other, ...rows.map((row) => normalizeDmMessage(row))];
          });
          await loadDmData();
        } catch {
          // Keep optimistic read state.
        }
      }
    },
    [loadDmData, markConversationReadInState, token],
  );
  const handleSendDmMessage = useCallback(
    async (conversationId, payloadInput) => {
      const safeConversationId = String(conversationId || "");
      const payload = typeof payloadInput === "string"
        ? { text: payloadInput }
        : (payloadInput || {});
      const safeText = String(payload.text || "").trim();
      const file = payload.file || null;
      const retryQueueId = String(payload.retryQueueId || "");
      if (!safeConversationId || (!safeText && !file)) return false;

      const conversation = dmConversations.find((item) => item.id === safeConversationId);
      if (!conversation) return false;

      const peerId = getConversationPeerId(conversation);
      if (!peerId || !canInteractWithUser(peerId)) return false;

      const createdAt = new Date().toISOString();
      const optimisticId = retryQueueId || `msg_${Date.now()}`;
      let optimisticMediaUrl = "";
      let optimisticMediaType = "";
      if (file) {
        optimisticMediaUrl = URL.createObjectURL(file);
        optimisticMediaType = file.type?.startsWith("video/") ? "video" : "image";
      }
      setDmMessages((current) => [
        ...current.filter((item) => item.id !== optimisticId),
        normalizeDmMessage({
          id: optimisticId,
          conversationId: safeConversationId,
          senderId: "me",
          text: safeText,
          mediaUrl: optimisticMediaUrl,
          mediaType: optimisticMediaType,
          createdAt,
          seen: false,
          status: "sending",
        }),
      ]);
      setDmConversations((current) =>
        current.map((item) =>
          item.id === safeConversationId
            ? {
                ...item,
                lastMessage: safeText || (optimisticMediaType === "video" ? "Video" : "Photo"),
                updatedAt: createdAt,
              }
            : item,
        ),
      );

      const queuePayload = {
        id: retryQueueId || optimisticId,
        conversationId: safeConversationId,
        text: safeText,
        file,
        draftRecipientId: conversation.draftRecipientId,
        draftRecipientUsername: conversation.draftRecipientUsername,
      };

      const attemptSend = async () => {
        if (!token) {
          return { success: true, persistedConversationId: safeConversationId };
        }
        let mediaUrl = "";
        let mediaType = "";
        if (file) {
          const uploadResult = await uploadMedia(file, token);
          mediaUrl = uploadResult.url;
          mediaType = uploadResult.resourceType === "video" ? "video" : optimisticMediaType || "image";
        }

        const numericRecipientId = Number(conversation.draftRecipientId);
        const apiPayload = isPersistedConversationId(safeConversationId)
          ? { conversationId: Number(safeConversationId), text: safeText, mediaUrl, mediaType }
          : {
              recipientId: Number.isFinite(numericRecipientId) ? numericRecipientId : undefined,
              recipientUsername: conversation.draftRecipientUsername,
              text: safeText,
              mediaUrl,
              mediaType,
            };
        const result = await sendMessage(apiPayload, token);
        const persistedMessage = normalizeDmMessage(result.data || {});
        const persistedConversationId = String(persistedMessage.conversationId || safeConversationId);
        setDmMessages((current) => {
          const filtered = current.filter((item) => item.id !== optimisticId);
          return [...filtered, { ...persistedMessage, conversationId: persistedConversationId, status: "delivered" }];
        });
        setDmConversations((current) =>
          current.map((item) =>
            item.id === safeConversationId
              ? {
                  ...item,
                  id: persistedConversationId,
                  updatedAt: persistedMessage.createdAt || createdAt,
                  lastMessage: safeText || (mediaType === "video" ? "Video" : "Photo"),
                }
              : item,
          ),
        );
        setActiveDmConversationId(persistedConversationId);
        await loadDmData();
        return { success: true, persistedConversationId };
      };

      try {
        await attemptSend();
        removePendingQueueItem(queuePayload.id);
      } catch {
        setDmMessages((current) =>
          current.map((item) =>
            item.id === optimisticId
              ? { ...item, status: "failed" }
              : item,
          ),
        );
        upsertPendingQueueItem(queuePayload);
      }
      return true;
    },
    [canInteractWithUser, dmConversations, getConversationPeerId, loadDmData, removePendingQueueItem, token, upsertPendingQueueItem],
  );
  const handleRetryDmMessage = useCallback(
    async (messageId) => {
      const queueItem = pendingDmQueue.find((item) => item.id === messageId);
      if (!queueItem) return;
      await handleSendDmMessage(queueItem.conversationId, {
        text: queueItem.text,
        file: queueItem.file,
        retryQueueId: queueItem.id,
      });
    },
    [handleSendDmMessage, pendingDmQueue],
  );
  const handleDmTyping = useCallback(
    (conversationId, isTyping) => {
      const safeConversationId = Number(conversationId);
      if (!Number.isFinite(safeConversationId)) return;
      if (!socketRef.current) return;
      socketRef.current.emit("dm:typing", { conversationId: safeConversationId, isTyping: Boolean(isTyping) });
    },
    [],
  );
  const handleMessageUser = useCallback(
    async (userRef) => {
      const conversationId = handleStartDmConversation(userRef);
      if (!conversationId) return;
      await handleSelectDmConversation(conversationId);
      navigate("/app/messages");
    },
    [handleSelectDmConversation, handleStartDmConversation, navigate],
  );

  const handleCreateStory = async (file) => {
    if (!file) return;
    const mediaType = file.type?.startsWith("video/") ? "video" : "image";
    let mediaUrl = URL.createObjectURL(file);
    let storyId = `story_${Date.now()}`;

    if (token) {
      try {
        const uploadResult = await uploadMedia(file, token);
        mediaUrl = uploadResult.url;
        const result = await createStory({ mediaType, mediaUrl }, token);
        storyId = result.id || storyId;
      } catch {
        // Fallback to local-only story.
      }
    }

    setStoryItems((current) => {
      const next = [
        ...current,
        normalizeStoryItem({
          id: storyId,
          userId: "me",
          mediaType,
          mediaUrl,
          createdAt: new Date().toISOString(),
          seen: false,
          userName: "You",
          userAvatar: currentUser.avatar,
          username: currentUser.username,
        }),
      ];
      return next;
    });
  };

  const handleOpenStory = (targetUserId) => {
    if (!canViewUser(targetUserId)) return;
    const usersWithStories = storyUsers.map((entry) => entry.id);
    if (!usersWithStories.length || !usersWithStories.includes(targetUserId)) return;

    const startAt = usersWithStories.indexOf(targetUserId);
    const userOrder = [...usersWithStories.slice(startAt), ...usersWithStories.slice(0, startAt)];
    const firstUserStories = getStoriesForUser(targetUserId);
    const firstUnseenIndex = firstUserStories.findIndex((item) => !item.seen);

    const nextViewerState = {
      open: true,
      userOrder,
      userIndex: 0,
      itemIndex: firstUnseenIndex >= 0 ? firstUnseenIndex : 0,
    };

    setStoryViewer(nextViewerState);
    markStorySeenInState(nextViewerState.userOrder, nextViewerState.userIndex, nextViewerState.itemIndex);
  };

  const handleCloseStory = useCallback(() => {
    setStoryViewer({
      open: false,
      userOrder: [],
      userIndex: 0,
      itemIndex: 0,
    });
  }, []);

  const handleAdvanceStory = useCallback(() => {
    setStoryViewer((currentViewer) => {
      if (!currentViewer.open) return currentViewer;

      const userId = currentViewer.userOrder[currentViewer.userIndex];
      const userStories = getStoriesForUser(userId);

      if (currentViewer.itemIndex + 1 < userStories.length) {
        const nextViewer = { ...currentViewer, itemIndex: currentViewer.itemIndex + 1 };
        markStorySeenInState(nextViewer.userOrder, nextViewer.userIndex, nextViewer.itemIndex);
        return nextViewer;
      }

      if (currentViewer.userIndex + 1 < currentViewer.userOrder.length) {
        const nextViewer = { ...currentViewer, userIndex: currentViewer.userIndex + 1, itemIndex: 0 };
        markStorySeenInState(nextViewer.userOrder, nextViewer.userIndex, nextViewer.itemIndex);
        return nextViewer;
      }

      return {
        open: false,
        userOrder: [],
        userIndex: 0,
        itemIndex: 0,
      };
    });
  }, [getStoriesForUser, markStorySeenInState]);

  const handleCreateCollection = (rawName) => {
    const normalized = String(rawName || "").trim();
    if (!normalized) return false;
    const exists = bookmarkCollections.some(
      (collection) => collection.toLowerCase() === normalized.toLowerCase(),
    );
    if (exists) return false;

    setBookmarkCollections((current) => [...current, normalized]);
    setActiveBookmarkCollection(normalized);
    return true;
  };

  const handleAssignCollection = (postId, collectionName) => {
    if (!collectionName) return;
    setPostCollectionMap((current) => ({
      ...current,
      [postId]: collectionName,
    }));
  };

  const getPostCollection = (postId) => postCollectionMap[postId] || "General";

  const handleTabChange = (nextTab) => {
    navigate(`/app/${tabToRoute[nextTab]}`);
  };

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const handleUpdateProfile = useCallback(
    async ({ avatarFile, ...profilePayload }) => {
      let nextAvatar = profilePayload.avatar;
      if (avatarFile && token) {
        const uploadResult = await uploadMedia(avatarFile, token);
        nextAvatar = uploadResult.url;
      }

      return updateProfile({
        ...profilePayload,
        avatar: nextAvatar,
      });
    },
    [token, updateProfile],
  );

  useEffect(() => {
    if (!activeTab) {
      navigate("/app/home", { replace: true });
      return undefined;
    }
    return undefined;
  }, [activeTab, navigate]);

  useEffect(() => {
    let cancelled = false;

    const bootFeed = async () => {
      setLoading(true);
      await Promise.all([loadFeed(), loadStories(), loadBlocks(), loadFollows(), loadDmData()]);
      if (!cancelled) setLoading(false);
    };

    bootFeed();
    return () => {
      cancelled = true;
    };
  }, [loadBlocks, loadDmData, loadFeed, loadFollows, loadStories]);

  useEffect(() => {
    if (!postId || !token) return;
    const timer = setTimeout(() => {
      syncCommentsForPost(Number(postId));
    }, 0);
    return () => clearTimeout(timer);
  }, [postId, token, syncCommentsForPost]);
  useEffect(() => {
    activeDmConversationRef.current = String(activeDmConversationId || "");
  }, [activeDmConversationId]);
  useEffect(() => {
    if (!token) return undefined;
    const socket = createSocketClient(token);
    socketRef.current = socket;

    socket.on("dm:new-message", (payload) => {
      const nextMessage = normalizeDmMessage(payload);
      setDmMessages((current) => {
        const exists = current.some((item) => item.id === nextMessage.id);
        if (exists) return current;
        return [...current, { ...nextMessage, status: nextMessage.seen ? "seen" : "delivered" }];
      });
      setDmConversations((current) =>
        current.map((conversation) =>
          String(conversation.id) === String(nextMessage.conversationId)
            ? {
                ...conversation,
                lastMessage: nextMessage.text || (nextMessage.mediaType === "video" ? "Video" : "Photo"),
                updatedAt: nextMessage.createdAt,
                unreadCount:
                  String(activeDmConversationRef.current) === String(nextMessage.conversationId)
                    ? conversation.unreadCount
                    : conversation.unreadCount + 1,
              }
            : conversation,
        ),
      );
    });

    socket.on("dm:conversation-updated", () => {
      loadDmData();
    });

    socket.on("dm:seen", ({ conversationId, seenByUserId }) => {
      const safeConversationId = String(conversationId || "");
      setDmMessages((current) =>
        current.map((message) =>
          String(message.conversationId) === safeConversationId &&
          String(message.senderId) === "me" &&
          String(seenByUserId) !== "me"
            ? { ...message, seen: true, status: "seen" }
            : message,
        ),
      );
    });

    socket.on("dm:typing", ({ conversationId, userId, isTyping }) => {
      const safeConversationId = String(conversationId || "");
      setDmTypingByConversation((current) => ({
        ...current,
        [safeConversationId]: isTyping ? String(userId) : "",
      }));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [loadDmData, token]);
  useEffect(() => {
    const safeConversationId = String(activeDmConversationId || "");
    if (!socketRef.current || !isPersistedConversationId(safeConversationId)) return;

    if (joinedConversationRef.current && joinedConversationRef.current !== safeConversationId) {
      socketRef.current.emit("conversation:leave", {
        conversationId: Number(joinedConversationRef.current),
      });
    }
    joinedConversationRef.current = safeConversationId;
    socketRef.current.emit("conversation:join", { conversationId: Number(safeConversationId) });
  }, [activeDmConversationId]);
  useEffect(() => {
    const onFocusOrVisible = () => {
      const safeConversationId = String(activeDmConversationId || "");
      if (document.hidden) return;
      if (activeTab !== "Messages" || !safeConversationId) return;
      handleMarkDmConversationRead(safeConversationId);
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [activeDmConversationId, activeTab, handleMarkDmConversationRead]);
  useEffect(() => {
    const onOnline = () => {
      pendingDmQueue.forEach((item) => {
        handleSendDmMessage(item.conversationId, {
          text: item.text,
          file: item.file,
          retryQueueId: item.id,
        });
      });
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [handleSendDmMessage, pendingDmQueue]);
  return (
    <div className="mx-auto flex min-h-screen max-w-[1320px] gap-5 overflow-x-hidden px-3 py-4 md:px-6 md:py-6">
      <Sidebar activeTab={activeTab || "Home"} onTabChange={handleTabChange} onLogout={handleLogout} />

      <main className="flex min-h-[calc(100vh-2rem)] flex-1 flex-col rounded-3xl border border-black/10 bg-white p-4 pb-24 shadow-[0_20px_70px_-45px_rgba(0,0,0,0.25)] md:p-6">
        <div className={`mx-auto w-full ${activeTab === "Messages" ? "max-w-5xl" : "max-w-3xl"}`}>
          {postId ? (
            activePost ? (
              <PostDetailPage
                post={activePost}
                currentUser={currentUser}
                onBack={handleCloseComments}
                onToggleLike={handleToggleLike}
                onOpenPost={handleOpenComments}
                onOpenAuthorProfile={handleOpenAuthorProfile}
                onShare={handleShare}
                onToggleRepost={handleToggleRepost}
                onToggleBookmark={handleToggleBookmark}
                isFollowing={!isOwnAuthor(activePost) && isFollowingAuthor(activePost)}
                onToggleFollow={handleToggleFollow}
                canFollow={!isOwnAuthor(activePost) && canInteractWithUser(activePost)}
                isBlocked={isBlocked(activePost)}
                onToggleBlock={handleToggleBlock}
                canBlock={!isOwnAuthor(activePost)}
                onAddComment={handleComment}
                canComment={canInteractWithUser(activePost)}
                onToggleCommentLike={handleToggleCommentLike}
                onReplyComment={handleReplyComment}
                onEditComment={handleEditComment}
                onDeleteComment={handleDeleteComment}
                onOpenUserProfile={handleOpenUserProfile}
              />
            ) : (
              <section className="rounded-2xl border border-black/10 bg-white p-6">
                <p className="text-sm font-semibold text-slate-900">Post not found</p>
                <button
                  onClick={handleCloseComments}
                  className="mt-3 rounded-lg border border-black/15 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-black/40 hover:text-slate-900"
                >
                  Back
                </button>
              </section>
            )
          ) : activeTab === "Home" ? (
            <>
              <StoryStrip
                stories={storyUsers}
                onOpenStory={handleOpenStory}
                onCreateStory={handleCreateStory}
                onOpenProfile={handleOpenUserProfile}
              />
              <CreatePostCard user={currentUser} onCreatePost={handleCreatePost} />
              {feedError ? (
                <p className="mt-3 rounded-xl border border-black/10 bg-black/[0.03] px-3 py-2 text-xs text-slate-600">
                  {feedError}
                </p>
              ) : null}

              <div className="sticky top-3 z-20 mt-6 flex items-center gap-2 rounded-2xl border border-black/10 bg-white/95 p-2 backdrop-blur">
                {["For you", "Following"].map((tabLabel) => {
                  const isActive = tabLabel === feedTab;
                  return (
                    <button
                      key={tabLabel}
                      onClick={() => setFeedTab(tabLabel)}
                      className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                        isActive
                          ? "bg-black text-white"
                          : "text-slate-500 hover:bg-black/5 hover:text-slate-800"
                      }`}
                    >
                      {tabLabel}
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 space-y-4">
                {feedTab === "Following" && !followingFeedPosts.length ? (
                  <section className="rounded-2xl border border-black/10 bg-white p-6">
                    <p className="text-sm font-semibold text-slate-900">No posts from people you follow yet</p>
                    <p className="mt-1 text-sm text-slate-600">
                      Follow creators to build your Following feed.
                    </p>
                    <button
                      onClick={() => navigate("/app/explore")}
                      className="mt-4 rounded-lg bg-black px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      Find people to follow
                    </button>
                  </section>
                ) : null}
                {!loading && feedTab === "For you" && !visiblePosts.length ? (
                  <section className="rounded-2xl border border-black/10 bg-white p-6">
                    <p className="text-sm font-semibold text-slate-900">No posts available</p>
                    <p className="mt-1 text-sm text-slate-600">
                      Content from blocked users is hidden. Unblock someone to see more posts.
                    </p>
                  </section>
                ) : null}
                {loading
                  ? [1, 2, 3].map((item) => (
                      <div
                        key={item}
                        className="h-44 animate-pulse rounded-2xl border border-black/10 bg-black/[0.03]"
                      />
                    ))
                  : (feedTab === "Following" ? followingFeedPosts : visiblePosts).map((post, index) => (
                      <div
                        key={post.id}
                        className="feed-reveal"
                        style={{ animationDelay: `${index * 60}ms` }}
                      >
                        <PostCard
                          post={post}
                          onToggleLike={handleToggleLike}
                          onOpenComments={handleOpenComments}
                          onOpenPost={handleOpenComments}
                          onOpenAuthorProfile={handleOpenAuthorProfile}
                          onShare={handleShare}
                          onToggleRepost={handleToggleRepost}
                          onToggleBookmark={handleToggleBookmark}
                          isFollowing={!isOwnAuthor(post) && isFollowingAuthor(post)}
                          onToggleFollow={handleToggleFollow}
                          canFollow={!isOwnAuthor(post) && canInteractWithUser(post)}
                          isBlocked={isBlocked(post)}
                          onToggleBlock={handleToggleBlock}
                          canBlock={!isOwnAuthor(post)}
                        />
                      </div>
                    ))}
              </div>
            </>
          ) : activeTab === "Explore" ? (
            <ExploreTab
              topics={mockExploreTopics}
              people={mockExplorePeople.filter((person) => canViewUser(person))}
              isFollowingAuthor={isFollowingAuthor}
              onToggleFollow={handleToggleFollow}
              canInteractWithUser={canInteractWithUser}
              onToggleBlock={handleToggleBlock}
              onOpenProfile={handleOpenUserProfile}
            />
          ) : activeTab === "Bookmarks" ? (
            <BookmarksTab
              posts={bookmarkedPosts}
              onToggleLike={handleToggleLike}
              onOpenComments={handleOpenComments}
              onOpenPost={handleOpenComments}
              onOpenAuthorProfile={handleOpenAuthorProfile}
              onShare={handleShare}
              onToggleRepost={handleToggleRepost}
              onToggleBookmark={handleToggleBookmark}
              isFollowingAuthor={(authorId, post) =>
                !isOwnAuthor(post) && isFollowingAuthor(post)
              }
              onToggleFollow={handleToggleFollow}
              canFollowAuthor={(post) => !isOwnAuthor(post) && canInteractWithUser(post)}
              isBlockedAuthor={(post) => isBlocked(post)}
              onToggleBlock={handleToggleBlock}
              collections={bookmarkCollections}
              activeCollection={activeBookmarkCollection}
              onSelectCollection={setActiveBookmarkCollection}
              onCreateCollection={handleCreateCollection}
              onAssignCollection={handleAssignCollection}
              getPostCollection={getPostCollection}
            />
          ) : activeTab === "Profile" ? (
            <ProfileTab
              user={activeProfile}
              postsCount={activeProfileStats.postsCount}
              followersCount={activeProfileStats.followersCount}
              followingCount={activeProfileStats.followingCount}
              activity={mockActivity}
              onLogout={handleLogout}
              onUpdateProfile={handleUpdateProfile}
              readOnly={isPublicProfile}
              isFollowing={isFollowingAuthor(activeProfile)}
              onToggleFollow={() => handleToggleFollow(activeProfile)}
              onUnfollow={() => handleUnfollow(activeProfile)}
              onMessage={() => handleMessageUser(activeProfile)}
              isBlocked={activeProfileBlocked}
              onToggleBlock={() => handleToggleBlock(activeProfile)}
              onUnblock={() => handleUnblock(activeProfile)}
            />
          ) : activeTab === "Messages" ? (
            <MessagesTab
              conversations={dmConversationItems}
              messages={dmMessagesByConversation}
              activeConversationId={activeDmConversationId}
              onSelectConversation={handleSelectDmConversation}
              onSendMessage={handleSendDmMessage}
              onSearchUsers={handleSearchDmUsers}
              onStartConversation={handleStartDmConversation}
              onToggleMuteConversation={handleToggleMuteConversation}
              onTogglePinConversation={handleTogglePinConversation}
              onArchiveConversation={handleArchiveDmConversation}
              onDeleteConversation={handleDeleteDmConversation}
              onToggleBlockUser={handleToggleBlock}
              onMarkConversationRead={handleMarkDmConversationRead}
              onRetryMessage={handleRetryDmMessage}
              onTyping={handleDmTyping}
              canInteractWithUser={canInteractWithUser}
              onOpenProfile={handleOpenUserProfile}
            />
          ) : (
            <section className="mt-6 rounded-2xl border border-black/10 bg-black/[0.02] p-6">
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">{activeTab}</p>
              <h2 className="mt-2 text-2xl font-semibold text-slate-900">Page coming next</h2>
              <p className="mt-2 text-sm text-slate-600">
                Frontend auth flow is now wired. Next we can build the full {activeTab.toLowerCase()} page UI.
              </p>
            </section>
          )}
        </div>
      </main>

      {activeTab === "Messages" ? null : (
        <RightPanel user={currentUser} trendingTags={trendingTags} />
      )}

      <StoryViewer
        key={activeStoryItem?.id || "story-viewer"}
        open={storyViewer.open}
        activeItem={activeStoryItem}
        currentUserName={activeStoryProfile?.name || ""}
        currentUserAvatar={activeStoryProfile?.avatar || ""}
        itemsForCurrentUser={currentStoryItems}
        currentItemIndex={storyViewer.itemIndex}
        onClose={handleCloseStory}
        onAdvance={handleAdvanceStory}
      />
    </div>
  );
}

export default App;
