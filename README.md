# Victor Owino — Portfolio

A personal portfolio for Victor Owino, a web developer and designer in Nairobi, Kenya. It also showcases software installation and laptop repair services.

## Pages

- **Home** (`index.html`) — introduction, services, GitHub profile details, and featured projects.
- **About** (`about.html`) — background and experience.
- **Projects** (`projects.html`) — public GitHub repositories.
- **Skills** (`skills.html`) — technologies and services.
- **Contact** (`contact.html`) — social links and a contact form.
- **404** (`404.html`) — custom not-found page.

## Built with

- HTML, CSS, and vanilla JavaScript
- GitHub REST API for live profile, repository, and language data
- Google Fonts (Archivo and Newsreader)

There is no build step or package installation required.

## Run locally

Serve the project directory with a local static web server, then open its local URL in a browser. For example, with Python installed:

```sh
python -m http.server 8000
```

Visit <http://localhost:8000>. A local server is recommended instead of opening the HTML files directly, since the site fetches data from GitHub and local JSON.

## Configuration

- **GitHub profile:** Pages use the `AudoWrld` username from their `data-github-user` attribute. The browser requests public GitHub data at runtime; live content may be unavailable if GitHub is unreachable or rate-limits requests.
- **Contact form:** `contact.html` uses Web3Forms. Replace the `YOUR_ACCESS_KEY` placeholder with a Web3Forms access key to enable submissions. Social links remain available without it.
- **Optional GitHub metadata:** `scripts/update-data.js` can generate `data/github.json` with the total repository count and profile achievements. It requires Node.js and a `PROFILE_TOKEN` environment variable; `GITHUB_USER` optionally overrides the default username. The GitHub Actions workflow runs this updater every six hours and requires `PROFILE_TOKEN` to be configured as a repository secret.

## Project structure

```text
assets/       Favicons and images
css/          Stylesheets for each page
js/app.js     Shared navigation and dynamic page behavior
scripts/      Optional GitHub metadata updater
*.html        Portfolio pages
```
