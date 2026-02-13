export const mockUser = {
  name: "Reflex Dev",
  username: "@reflex",
  avatar: "RD",
  bio: "Building Pulse with React + Tailwind and shipping daily.",
};

export const mockStories = [
  { id: 1, name: "Luna", avatar: "LU", active: true },
  { id: 2, name: "Ari", avatar: "AR", active: false },
  { id: 3, name: "Milo", avatar: "MI", active: true },
  { id: 4, name: "Nora", avatar: "NO", active: false },
  { id: 5, name: "Zane", avatar: "ZA", active: false },
];

export const mockPosts = [
  {
    id: 101,
    name: "Ari Mendez",
    username: "@arim",
    avatar: "AR",
    time: "12m ago",
    content:
      "Switched my feed cards to a glass layer + radial highlights. It finally feels premium on mobile too.",
    image: "",
    likes: 142,
    comments: 19,
    shares: 7,
    saves: 32,
    bookmarked: true,
    liked: false,
    commented: false,
    shared: false,
    commentsList: [
      {
        id: 1001,
        username: "@nora",
        avatar: "NO",
        time: "2h",
        text: "This UI feels very clean now.",
      },
      {
        id: 1002,
        username: "@sampark",
        avatar: "SP",
        time: "58m",
        text: "Love the post interactions layout.",
      },
      {
        id: 1003,
        username: "@kaidev",
        avatar: "KB",
        time: "31m",
        text: "The menu actions are super clear now.",
      },
      {
        id: 1004,
        username: "@leilacodes",
        avatar: "LC",
        time: "14m",
        text: "Bookmark count + comments page flow feels natural.",
      },
    ],
  },
  {
    id: 102,
    name: "Noor Rahman",
    username: "@noorcodes",
    avatar: "NR",
    time: "39m ago",
    content:
      "Today's target: finish auth screens and profile editor. Tomorrow API integration starts.",
    image:
      "linear-gradient(125deg, rgba(12,80,120,0.7), rgba(33,160,170,0.45), rgba(245,128,45,0.55))",
    likes: 89,
    comments: 14,
    shares: 5,
    saves: 11,
    bookmarked: false,
    liked: false,
    commented: false,
    shared: false,
    commentsList: [
      {
        id: 2001,
        username: "@arim",
        avatar: "AR",
        time: "1h",
        text: "Auth-first flow was a good call.",
      },
      {
        id: 2002,
        username: "@noravale",
        avatar: "NV",
        time: "44m",
        text: "Nice progress. Explore tab looks clean in light mode.",
      },
      {
        id: 2003,
        username: "@milo_ui",
        avatar: "MI",
        time: "19m",
        text: "Would love to see notifications next.",
      },
      {
        id: 2004,
        username: "@zanebuilds",
        avatar: "ZA",
        time: "8m",
        text: "Comments page is very close to Pulse app behavior now.",
      },
    ],
  },
];

export const mockExploreTopics = [
  { id: 1, title: "React Patterns", posts: "18.4k posts", trend: "+12%" },
  { id: 2, title: "Frontend Jobs", posts: "9.7k posts", trend: "+4%" },
  { id: 3, title: "MySQL Tips", posts: "6.2k posts", trend: "+9%" },
  { id: 4, title: "Tailwind UI", posts: "14.1k posts", trend: "+16%" },
];

export const mockExplorePeople = [
  { id: 1, name: "Nora Vale", username: "@noravale", avatar: "NV", niche: "UI Designer" },
  { id: 2, name: "Kai Brooks", username: "@kaidev", avatar: "KB", niche: "React Engineer" },
  { id: 3, name: "Sam Park", username: "@sampark", avatar: "SP", niche: "Product Builder" },
  { id: 4, name: "Leila Cruz", username: "@leilacodes", avatar: "LC", niche: "Full-stack Dev" },
];

export const mockActivity = [
  { id: 1, message: "Noor commented on your post", time: "2h ago" },
  { id: 2, message: "Ari started following you", time: "5h ago" },
  { id: 3, message: "3 people liked your latest update", time: "1d ago" },
];
