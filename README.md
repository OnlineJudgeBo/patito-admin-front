# Patito admin panel

English · [Español](README.es.md)

Frontend of the admin panel. It manages users, problems, contests, courses, topics, schedules and test files.

It is built with React and Vite. The base path is `/admin/`.

## Running it locally

You need Node.js 20 and npm.

```bash
cp .env.example .env
npm ci
npm run dev
```

The panel opens at <http://localhost:3002/admin/>.

## Dependencies

Only Node.js is needed to start the frontend and browse it. To log in and load data it needs:

1. MariaDB, which holds users, problems and contests.
2. [`onlinejudgebo-admin-api`](https://github.com/OnlineJudgeBo/onlinejudgebo-admin-api), which exposes the API.
3. [`patito-client-web`](https://github.com/OnlineJudgeBo/patito-client-web), because logging out goes back to the judge website.

[`patito-production-deploy`](https://github.com/OnlineJudgeBo/patito-production-deploy) already has that order configured. From there you can start everything with:

```bash
docker compose up -d --build
```

In that stack the panel is at <http://localhost:8083/admin/> and the API at <http://localhost:8088/api>.

`.env` defines the connection to the API:

```env
VITE_API_URL=http://localhost:8088/api
VITE_LOGOUT_URL=http://localhost:8082/oj/logout.php
VITE_SITE_ID=1
```

| Variable | What it is for | Required |
| --- | --- | --- |
| `VITE_API_URL` | Base URL of the API. Must include `/api`. | Yes |
| `VITE_LOGOUT_URL` | Logout path of the PHP website. | Yes |
| `VITE_SITE_ID` | Site used when the token has no `site_id`. | No, defaults to `1` |

`VITE_*` variables are baked into the build. For an image that is already built use `public/config.js`, which takes priority over `.env`.

## Deployment configuration

`public/config.js` lets you change the API URL without rebuilding the image:

```js
window.__APP_CONFIG__ = {
  API_URL: 'https://my-domain.com/api',
  SITE_ID: 1,
  LOGOUT_URL: 'https://my-domain.com/oj/logout.php'
};
```

Do not put keys or tokens there. The browser can read the whole file.

## Commands

```bash
npm run dev       # development
npm run lint      # ESLint
npm run build     # builds dist/
npm run preview   # serves the build locally
```

## Architecture

The app has no complex state layer. The usual path is:

```text
Routes.jsx
   └── PrivateRoute
       └── page
           └── apiService
               └── admin API
```

- `Routes.jsx` decides which page to show.
- `UseAuth` checks the session and `PrivateRoute` blocks private routes.
- Pages put together the forms and components of each module.
- `apiService.js` holds the HTTP calls, the token and the `SITE_ID`.
- `runtimeConfig` reads `public/config.js` first and then the Vite variables.

This way the API URL and token handling are not repeated on every page.

## Project structure

```text
.
├── public/
│   └── config.js        configuration changed at deploy time
├── src/
│   ├── assets/          images and resources
│   ├── components/      shared and UI components
│   ├── context/         shared state
│   ├── hooks/           authentication and custom hooks
│   ├── lib/             component helpers
│   ├── pages/           pages by module
│   ├── services/        API client
│   ├── utils/           configuration and utilities
│   ├── App.jsx          app entry point
│   └── Routes.jsx       routes and main layout
├── .env.example           development variables
├── Dockerfile             build and Nginx container
├── nginx.conf            /admin/ path and SPA fallback
├── package.json          dependencies and commands
└── vite.config.js        Vite configuration
```

Login uses the `accessToken` cookie. If the cookie exists, the same token is sent in the `Authorization` header.

## Docker

```bash
docker build -t patito-admin-ui .
docker run --rm -p 8080:80 patito-admin-ui
```

It is available at <http://localhost:8080/admin/>. To change `/admin/` you have to update `vite.config.js`, `nginx.conf` and the React routes.
