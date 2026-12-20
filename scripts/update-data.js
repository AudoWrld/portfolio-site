const fs = require("fs");
const path = require("path");

const USER = process.env.GITHUB_USER || "AudoWrld";
const TOKEN = process.env.PROFILE_TOKEN;
const OUTPUT = path.join(__dirname, "..", "data", "github.json");
const USER_AGENT = "Mozilla/5.0 (compatible; portfolio-data-updater)";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function decode(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function parseAchievements(html, user) {
  const pattern = new RegExp(
    '<a href="/' +
      escapeRegex(user) +
      '\\?achievement=([a-z0-9-]+)&amp;tab=achievements"[^>]*>([\\s\\S]*?)</a>',
    "gi",
  );
  const found = new Map();
  let match;

  while ((match = pattern.exec(html))) {
    const slug = match[1].toLowerCase();
    if (found.has(slug)) continue;

    const inner = match[2];
    const src = inner.match(/<img[^>]*\ssrc="([^"]+)"/i);
    const alt = inner.match(/alt="Achievement:\s*([^"]+)"/i);
    const count = inner.match(/>\s*x(\d+)\s*</i);
    if (!src) continue;

    found.set(slug, {
      slug: slug,
      name: alt ? decode(alt[1]).trim() : slug,
      image: decode(src[1]),
      count: count ? Number(count[1]) : 1,
    });
  }

  return Array.from(found.values());
}

async function fetchTotalRepos() {
  if (!TOKEN) throw new Error("PROFILE_TOKEN is not set");

  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + TOKEN,
      "Content-Type": "application/json",
      "User-Agent": USER_AGENT,
    },
    body: JSON.stringify({
      query:
        "{ viewer { login repositories(ownerAffiliations: OWNER) { totalCount } } }",
    }),
  });

  if (!response.ok)
    throw new Error("GraphQL responded with " + response.status);

  const json = await response.json();
  const viewer = json.data && json.data.viewer;
  if (!viewer) throw new Error("GraphQL returned no viewer");
  if (viewer.login.toLowerCase() !== USER.toLowerCase()) {
    throw new Error("Token belongs to a different account");
  }

  return viewer.repositories.totalCount;
}

async function fetchAchievements() {
  const response = await fetch(
    "https://github.com/" + encodeURIComponent(USER),
    {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
    },
  );
  if (!response.ok)
    throw new Error("Profile page responded with " + response.status);

  const achievements = parseAchievements(await response.text(), USER);
  if (!achievements.length)
    throw new Error("No achievements found on the profile page");
  return achievements;
}

function readExisting() {
  try {
    return JSON.parse(fs.readFileSync(OUTPUT, "utf8"));
  } catch (e) {
    return {};
  }
}

async function main() {
  const previous = readExisting();
  const [repos, achievements] = await Promise.allSettled([
    fetchTotalRepos(),
    fetchAchievements(),
  ]);

  if (repos.status === "rejected")
    console.error("Repo count:", repos.reason.message);
  if (achievements.status === "rejected")
    console.error("Achievements:", achievements.reason.message);

  if (repos.status === "rejected" && achievements.status === "rejected") {
    process.exit(1);
  }

  const next = {
    user: USER,
    totalRepos:
      repos.status === "fulfilled"
        ? repos.value
        : (previous.totalRepos ?? null),
    achievements:
      achievements.status === "fulfilled"
        ? achievements.value
        : (previous.achievements ?? null),
  };

  const unchanged =
    previous.user === next.user &&
    previous.totalRepos === next.totalRepos &&
    JSON.stringify(previous.achievements) === JSON.stringify(next.achievements);

  if (unchanged) {
    console.log("No changes");
    return;
  }

  next.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, JSON.stringify(next, null, 2) + "\n");
  console.log("Updated", OUTPUT);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { parseAchievements };
