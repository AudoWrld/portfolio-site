const GITHUB_USER = "AudoWrld";
const GITHUB_API = "https://api.github.com";
const BADGE_HOST = "https://github.githubassets.com/";
const CACHE_MS = 10 * 60 * 1000;
const DATA_FILE = "data/github.json";
const CHART_COLOR = "2330e8";
const DATA_IDS = [
  "stat-repos",
  "stat-followers",
  "stat-starred",
  "langs",
  "project-list",
  "chart",
  "achievements-block",
];

let navId = 0;
let currentPath = location.pathname;

document.addEventListener("click", (e) => {
  if (
    e.defaultPrevented ||
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey
  )
    return;
  const link = e.target.closest("a");
  if (
    !link ||
    link.origin !== location.origin ||
    link.target ||
    link.hasAttribute("download")
  )
    return;
  if (link.pathname === location.pathname) return;
  e.preventDefault();
  go(link.href, true);
});

window.addEventListener("popstate", () => go(location.href, false));

function loadCss(after, href) {
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => resolve(link);
    link.onerror = () => {
      link.remove();
      resolve(null);
    };
    after.after(link);
  });
}

async function go(url, push) {
  if (!push && location.pathname === currentPath) return;
  const id = ++navId;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    const newMain = doc.querySelector("main");
    const newCss = doc.querySelector("#page-css");
    if (!newMain || !newCss) throw new Error("not a page");

    const oldCss = document.querySelector("#page-css");
    let nextCss = null;
    if (oldCss.href !== newCss.href) {
      nextCss = await loadCss(oldCss, newCss.href);
    }
    if (id !== navId) {
      if (nextCss) nextCss.remove();
      return;
    }

    document.title = doc.title;
    document.querySelector("main").replaceWith(newMain);
    if (nextCss) {
      oldCss.remove();
      nextCss.id = "page-css";
    }
    if (push) history.pushState({}, "", url);
    currentPath = location.pathname;
    syncNav(doc);
    window.scrollTo(0, 0);
    loadGitHubData();
  } catch (err) {
    location.href = url;
  }
}

function syncNav(doc) {
  const links = document.querySelectorAll(".nav-links a");
  const current = doc.querySelector(".nav-links [aria-current]");
  links.forEach((a) => a.removeAttribute("aria-current"));
  if (!current) return;
  const match = Array.from(links).find(
    (a) => a.getAttribute("href") === current.getAttribute("href"),
  );
  if (match) match.setAttribute("aria-current", "page");
}

function setStatus(message) {
  const node = document.getElementById("status");
  if (!node) return;
  node.textContent = message;
  node.hidden = !message;
}

function readCache(key) {
  try {
    const cached = JSON.parse(sessionStorage.getItem(key));
    if (cached && Date.now() - cached.time < CACHE_MS) return cached.value;
  } catch (e) {}
  return null;
}

function writeCache(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ time: Date.now(), value }));
  } catch (e) {}
}

async function request(path) {
  const key = "gh:" + path;
  const cached = readCache(key);
  if (cached) return cached;

  const response = await fetch(GITHUB_API + path, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error("GitHub responded with " + response.status);

  const value = {
    data: await response.json(),
    link: response.headers.get("Link"),
  };
  writeCache(key, value);
  return value;
}

async function getProfile(user) {
  const result = await request("/users/" + user);
  return result.data;
}

async function getRepos(user, total) {
  const pages = Math.max(1, Math.ceil(total / 100));
  const repos = [];
  for (let page = 1; page <= pages; page++) {
    const result = await request(
      "/users/" + user + "/repos?per_page=100&sort=pushed&page=" + page,
    );
    repos.push(...result.data);
  }
  return repos;
}

async function getStarredCount(user) {
  try {
    const result = await request("/users/" + user + "/starred?per_page=1");
    const match =
      result.link && result.link.match(/[?&]page=(\d+)>;\s*rel="last"/);
    return match ? Number(match[1]) : result.data.length;
  } catch (e) {
    return null;
  }
}

async function getExtras() {
  const key = "extras:" + DATA_FILE;
  const cached = readCache(key);
  if (cached) return cached;

  try {
    const response = await fetch(DATA_FILE, { cache: "no-cache" });
    if (!response.ok) return null;
    const value = await response.json();
    writeCache(key, value);
    return value;
  } catch (e) {
    return null;
  }
}

function formatNumber(value) {
  return typeof value === "number" ? value.toLocaleString("en") : "-";
}

function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value;
}

function joinList(items) {
  if (items.length < 2) return items.join("");
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

function plural(count, word) {
  return count + " " + word + (count === 1 ? "" : "s");
}

function createNode(tag, text, attributes) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (attributes) {
    Object.keys(attributes).forEach((name) =>
      node.setAttribute(name, attributes[name]),
    );
  }
  return node;
}

function renderStats(profile, starred) {
  setText("stat-repos", formatNumber(profile.public_repos));
  setText("stat-followers", formatNumber(profile.followers));
  setText("stat-starred", formatNumber(starred));
}

function renderExtras(extras) {
  if (!extras) return;

  if (typeof extras.totalRepos === "number") {
    setText("stat-repos", formatNumber(extras.totalRepos));
  }

  const block = document.getElementById("achievements-block");
  const list = document.getElementById("badges");
  if (!block || !list || !Array.isArray(extras.achievements)) return;

  const badges = extras.achievements.filter(
    (item) =>
      item &&
      typeof item.image === "string" &&
      item.image.startsWith(BADGE_HOST),
  );
  if (!badges.length) return;

  list.textContent = "";
  badges.forEach((badge) => {
    const item = createNode("li");
    item.appendChild(
      createNode("img", "", {
        src: badge.image,
        alt: "",
        width: "64",
        height: "64",
        loading: "lazy",
      }),
    );
    const label =
      badge.count > 1 ? badge.name + " x" + badge.count : badge.name;
    item.appendChild(createNode("span", label));
    list.appendChild(item);
  });
  block.hidden = false;
}

function renderLanguages(repos) {
  const node = document.getElementById("langs");
  if (!node) return;

  const counts = {};
  repos.forEach((repo) => {
    if (!repo.fork && repo.language) {
      counts[repo.language] = (counts[repo.language] || 0) + 1;
    }
  });

  const names = Object.keys(counts)
    .sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))
    .slice(0, 6);

  if (!names.length) return;
  node.textContent = "Languages I work in: " + joinList(names) + ".";
  node.hidden = false;
}

function renderChart(user) {
  const container = document.getElementById("chart");
  if (!container) return;
  container.textContent = "";
  container.appendChild(
    createNode("img", "", {
      src: "https://ghchart.rshah.org/" + CHART_COLOR + "/" + user,
      alt: "GitHub contribution chart for " + user,
      loading: "lazy",
    }),
  );
}

function projectMeta(repo) {
  const parts = [];
  if (repo.homepage) parts.push("Live site");
  if (repo.language) parts.push(repo.language);
  if (
    repo.license &&
    repo.license.spdx_id &&
    repo.license.spdx_id !== "NOASSERTION"
  ) {
    parts.push(repo.license.spdx_id + " license");
  }
  if (repo.stargazers_count > 0)
    parts.push(plural(repo.stargazers_count, "star"));
  if (repo.forks_count > 0) parts.push(plural(repo.forks_count, "fork"));
  return parts.join(", ");
}

function projectLink(repo) {
  if (!repo.homepage) return repo.html_url;
  return /^https?:\/\//i.test(repo.homepage)
    ? repo.homepage
    : "https://" + repo.homepage;
}

let projectRepos = [];

function hasTopic(repo, names) {
  return (repo.topics || []).some((topic) => names.indexOf(topic) !== -1);
}

function matchesFilter(repo, filter) {
  const text = (repo.name + " " + (repo.description || "")).toLowerCase();
  if (filter === "web") {
    return (
      ["HTML", "CSS", "JavaScript", "TypeScript"].indexOf(repo.language) !==
        -1 || hasTopic(repo, ["web", "website", "django", "flask", "frontend"])
    );
  }
  if (filter === "mobile") {
    return (
      repo.language === "Dart" ||
      hasTopic(repo, ["mobile", "flutter", "android", "ios"])
    );
  }
  if (filter === "python") return repo.language === "Python";
  if (filter === "javascript") return repo.language === "JavaScript";
  if (filter === "security") {
    return (
      hasTopic(repo, [
        "security",
        "cybersecurity",
        "encryption",
        "cryptography",
        "infosec",
      ]) || /cybersec|secur|crypt|pgp|inject|custody|forensic|cipher/.test(text)
    );
  }
  return true;
}

function matchesQuery(repo, query) {
  if (!query) return true;
  const haystack = [
    repo.name,
    repo.description || "",
    repo.language || "",
    (repo.topics || []).join(" "),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.indexOf(query) !== -1;
}

function projectState() {
  const search = document.getElementById("project-search");
  const sort = document.getElementById("project-sort");
  const active = document.querySelector("[data-filter][aria-pressed='true']");
  return {
    query: search ? search.value.trim().toLowerCase() : "",
    sort: sort ? sort.value : "stars",
    filter: active ? active.dataset.filter : "all",
  };
}

function compareProjects(a, b, mode) {
  const recent = new Date(b.pushed_at) - new Date(a.pushed_at);
  if (mode === "recent") return recent;
  return (
    b.stargazers_count - a.stargazers_count ||
    b.forks_count - a.forks_count ||
    recent
  );
}

function drawProjects() {
  const list = document.getElementById("project-list");
  if (!list) return;

  const controls = document.getElementById("project-controls");
  if (controls) controls.hidden = false;

  const limit = Number(list.dataset.limit) || Infinity;
  const state = projectState();

  const projects = projectRepos
    .filter((repo) => !repo.fork && !repo.archived)
    .filter((repo) => matchesFilter(repo, state.filter))
    .filter((repo) => matchesQuery(repo, state.query))
    .sort((a, b) => compareProjects(a, b, state.sort))
    .slice(0, limit);

  list.textContent = "";

  if (!projects.length) {
    list.appendChild(
      createNode("li", "No projects match your search.", { class: "empty" }),
    );
    return;
  }

  projects.forEach((repo) => {
    const item = createNode("li");
    const head = createNode("div", "", { class: "project-head" });
    const title = createNode("h3");
    title.appendChild(createNode("a", repo.name, { href: projectLink(repo) }));
    head.appendChild(title);
    head.appendChild(createNode("span", projectMeta(repo), { class: "meta" }));
    item.appendChild(head);
    if (repo.description) item.appendChild(createNode("p", repo.description));
    list.appendChild(item);
  });
}

function renderProjects(repos) {
  projectRepos = repos;
  drawProjects();
}

document.addEventListener("input", (e) => {
  if (e.target.id === "project-search") drawProjects();
});

document.addEventListener("change", (e) => {
  if (e.target.id === "project-sort") drawProjects();
});

document.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-filter]");
  if (!chip) return;
  document
    .querySelectorAll("[data-filter]")
    .forEach((button) =>
      button.setAttribute("aria-pressed", String(button === chip)),
    );
  drawProjects();
});

function setProfileLinks(profile) {
  document.querySelectorAll("[data-github-link]").forEach((anchor) => {
    anchor.href = profile.html_url;
  });
}

function setYear() {
  setText("year", new Date().getFullYear());
}

async function loadGitHubData() {
  const user = GITHUB_USER;
  const needsData = DATA_IDS.some((id) => document.getElementById(id));
  if (!user || !needsData) return;

  renderChart(user);

  const extrasPromise = getExtras();

  try {
    const profile = await getProfile(user);
    const [repos, starred] = await Promise.all([
      getRepos(user, profile.public_repos),
      getStarredCount(user),
    ]);

    setProfileLinks(profile);
    renderStats(profile, starred);
    renderLanguages(repos);
    renderProjects(repos);
    setStatus("");
  } catch (error) {
    setStatus(
      "Live GitHub data could not be loaded right now. Please try again later or visit my GitHub profile.",
    );
  }

  extrasPromise.then(renderExtras);
}

document.addEventListener("submit", async (e) => {
  const form = e.target.closest("form[data-contact-form]");
  if (!form) return;
  e.preventDefault();

  const status = form.querySelector(".form-status");
  const button = form.querySelector('button[type="submit"]');
  const data = Object.fromEntries(new FormData(form));

  function show(state, message) {
    status.dataset.state = state;
    status.textContent = message;
  }

  if (!data.access_key || data.access_key.includes("YOUR_ACCESS_KEY")) {
    show(
      "error",
      "The contact form is not set up yet. Please message me on one of the links above.",
    );
    return;
  }

  button.disabled = true;
  show("pending", "Sending...");

  try {
    const response = await fetch(form.action, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(data),
    });
    const result = await response.json();

    if (response.ok && result.success) {
      form.reset();
      show(
        "success",
        "Thank you. Your message was sent and I will reply soon.",
      );
    } else {
      show(
        "error",
        "Your message could not be sent. Please try again or message me on one of the links above.",
      );
    }
  } catch (error) {
    show(
      "error",
      "Your message could not be sent. Please try again or message me on one of the links above.",
    );
  } finally {
    button.disabled = false;
  }
});

const warmed = new Set();

function warm(e) {
  const a = e.target.closest && e.target.closest("a");
  if (
    !a ||
    a.origin !== location.origin ||
    a.pathname === location.pathname ||
    warmed.has(a.href)
  )
    return;
  warmed.add(a.href);
  fetch(a.href)
    .then((r) => r.text())
    .then((html) => {
      const css = new DOMParser()
        .parseFromString(html, "text/html")
        .querySelector("#page-css");
      if (css) fetch(css.href);
    })
    .catch(() => {});
}

document.addEventListener("mouseover", warm);
document.addEventListener("touchstart", warm, { passive: true });

setYear();
loadGitHubData();
