document.addEventListener("click", (e) => {
  const link = e.target.closest("a");
  if (
    !link ||
    link.origin !== location.origin ||
    link.target ||
    link.hasAttribute("download")
  )
    return;
  if (link.pathname === location.pathname && link.hash) return;
  e.preventDefault();
  go(link.href).then(() => history.pushState({}, "", link.href));
});

window.addEventListener("popstate", () => go(location.href));

async function go(url) {
  const res = await fetch(url);
  if (!res.ok) {
    location.href = url;
    return;
  }
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  document.title = doc.title;
  document.querySelector("#page-css").href =
    doc.querySelector("#page-css").href;
  document.querySelector("main").replaceWith(doc.querySelector("main"));
  window.scrollTo(0, 0);
}
