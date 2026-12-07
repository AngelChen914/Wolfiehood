# Wolfiehood , project
(based off hw4 readme structure)

A simulated stock-trading and investment making application, with **user accounts**, in **TypeScript**, and on
**PostgreSQL**. It is on a React client (Vite, now with
React Router) in front of an Express API.

Wolfiehood lets users explore stocks, track market data, create investment recommendation lists, share opinions, and simulate buying and selling stocks without using real money.

- Anybody can create an account: an email address, a password, and an avatar
  image that can be uploaded at sign-up or changed later. We manage the
  accounts ourselves; there is no single sign-on. Accounts support public or private portfolio visibility.
- Passwords are stored only as **bcrypt** hashes.
- Logging in hands the browser a **JSON Web Token** in an httpOnly cookie, and
  our own Express middleware, `authenticate`, checks it on every request for a
  user's data.
- Every user starts with **$100,000**. A user can buy/sell stocks, create recomendation lists where other users can comment and like, sees other investors's portfolios, their position on the leaderboard, and their portfolio that has their holdings, equity, and trade history. 
- Users can explore market data, stock details and overall trending stocks even as a guest. 
- The data lives in related tables, and the
  server talks to them in plain, parameterized SQL through `pg`.

## Running it

You need Node 20.19 or later and PostgreSQL 16 or later (the EDB installer for
Windows and macOS includes pgAdmin). Create the database once, in pgAdmin or
with `psql -U postgres`:

```sql
CREATE DATABASE wolfiehood ENCODING 'UTF8';
```

Then:

```
npm install                          # installs shared, server and client (npm workspaces)
copy server\.env.example server\.env # then put your postgres password and a JWT_SECRET in it
npm run migrate                      # runs database migrations
npm run seed                         # makes the tables, wipes them, and makes the example data
npm run dev                          # Express on 4000 and Vite on 9000, together
```

You may also run the following to popluate the data 
```
npm run universe                       # imports the stock and ETF universe
npm run prices                         # import the historical daily stock price data
npm run fundamentals                   # import the company financial data
npm run sampleData                     # load sample data
npm run resetData                      # reset app data
```
Open http://localhost:9000 to use Wolfiehood.

| Email | Password | Data |
|---|---|---|
| **joe@shmo.com** | **12345678** | tbd |
| **jane@doe.com** | **abcdefgh** | tbd |

Vite forwards every `/api` request to Express (`client/vite.config.ts`). The
browser only ever talks to port 9000, so the login cookie goes with every
request and the server needs no CORS setup.

The tables are made by **migrations**, numbered SQL files in
`server/migrations/`. The server runs any it has not run yet every time it
starts (`npm run migrate` does it on its own). To change the schema, add the
next numbered file; never edit one that has already run.

`npm run typecheck` checks both packages with `tsc`.

## Testing it

```
npm test            # server suite, then client suite (Vitest)
npm run test:e2e    # the whole stack in Chrome (Playwright)
npm run test:all    # typecheck, both suites, and the end to end tests
```

| Tier | Where | What runs |
|---|---|---|
| server unit | `server/tests/unit` | the rules, the DTOs, bcrypt, tokens and `authenticate`, no database |
| server integration | `server/tests/integration` | real HTTP (supertest agents that keep cookies) against the real app and a real PostgreSQL; also the schema itself |
| client unit | `client/tests/unit` | model, `api.ts`, hooks, small components |
| client integration | `client/tests/integration` | the real `<App />` and its routes in a `MemoryRouter`, against a fake server that stands in for `fetch` |
| end to end | `tests/e2e` | Chrome, Vite, Express and PostgreSQL together |

None of the tests touch your `wolfie_lists` database. The server and e2e tests
start a private PostgreSQL of their own with the `embedded-postgres` package
(real PostgreSQL programs shipped through npm), on ports 54200 and 54100, in a
throwaway folder; each server test file gets a fresh database on it.

The load bearing server file is `server/tests/integration/privacy.test.ts`:
one user can never see, open, change, delete or copy another user's list, and
a visitor without a valid token gets a 401 from every user route.

The server tests set `BCRYPT_ROUNDS=4` (in `server/tests/vitest.config.ts`),
the cheapest bcrypt allows, because they create hundreds of accounts. The real
server uses 10.

The e2e tests run one at a time (`workers: 1`) because they share one
database, which each test resets to the example accounts through a test-only
`POST /test/reset` route. That route exists only in
`server/scripts/e2e-server.ts`, never in the real server.

Current counts: 153 server, 311 client, 151 end to end.

## Layout

```
shared/                  the contract: shared DTO types and constants
  src/index.ts           API response types, ratings, sorting options and shared rules

server/                  the Express API, written in TypeScript
  migrations/            numbered SQL files that create and update the database
  src/db.ts              PostgreSQL connection pool, query() and withTransaction()
  src/migrate.ts         runs database migrations
  src/rules.ts           server-side validation and shared helpers
  src/controllers/       request handling and SQL queries
  src/routes/            maps API URLs to controllers
  src/dto/               maps database rows to API response objects
  src/auth/               password hashing and JWT handling
  src/middleware/        authentication, uploads, request logging and error handling
  src/types/             Express type declarations
  src/app.ts             middleware and route setup
  scripts/               seed and other server scripts
  tests/                 server unit and integration tests

client/                  the React application (Vite, React Router, TypeScript)
  src/App.tsx            every route and its layout
  src/layouts/           shared page layouts and route guards
  src/pages/             page components for each URL
  src/containers/        components that fetch data and manage page state
  src/components/        reusable and presentational components
  src/context/           shared application state, including session and modals
  src/hooks/             reusable React hooks
  src/lib/               API facade and utility functions
  src/model/             client-side data models and logic
  src/css/               application styles
  tests/                 client unit and integration tests

tests/e2e/               end-to-end tests and configuration
```

## The database?

## Pages
| URL | Component | Who may see it |
|---|---|---|
| `/` | `pages/SplashPage.tsx` | welcome page |
| `/register` | `pages/RegisterPage.tsx` | anybody not logged in |
| `/login` | `pages/LoginPage.tsx` | anybody not logged in |
| `/portfolio` | `pages/PortfolioPage.tsx` | a logged in user: see account equity, cash, holdings, and trade history |
| `/lists` | `pages/ListsPage.tsx` | recommendation lists |
| `/lists/:id` | `pages/ListPage.tsx` | one of their lists (`?new` selects the name) |
| `/investors` | `pages/InvestorsPage.tsx` | see all invesetors and their rankings |
| `/investors/:id` | `pages/InvestorPage.tsx` | individual investor's profile (if public) and portfolio info (any that's public) |
| `/markets` | `pages/MarketsPage.tsx` | overview stocks and search individual |
| `/stocks/:symbol` | `pages/StockPage.tsx` | individual stock info |
| `/trending` | `pages/TrendingPage.tsx` | top 25 trending stocks |
| `/account` | `pages/AccountPage.tsx` | a logged in user: change avatar, change password, change username |


## The API?

## Design patterns

**Component architecture: nested routes and layouts** (`client/src/App.tsx`).
With React Router the routes are components, and their nesting is the page
structure. `PublicLayout` and `AppLayout` are layout routes: they add nothing
to the URL, they wrap every page inside them, and each page appears at their
`<Outlet />`. That is where the two guards and the shared header live.

**Container / Presentational components** (`client/src/containers` and
`client/src/components`). A container owns data and side effects: it calls the
API, navigates, asks for confirmation. A presentational component receives
props and draws them.

**Layered MVC** (`server/src/controllsers, server/src/routes, and server/src/dto`). Routes → controllers where controllers run the backend logic and any SQL queries, then DTO maps database rows into API responses formatting we made in shared/ folder.

**DTOs** (`shared/src/index.ts and server/src/dto`). DTO maps database rows into API responses formatting we made in shared/ that the client then uses to dispay information.

**Facade** (`client/src/lib/api.ts`). The client only uses one central API to talk with the express server.

**Memento** (`useUndoRedo`) implements and maintains up to 100 snapshots of previous, current, and future states and uses a generic hook to support different data types.

**Chain of Responsibility** (`server/src/app.ts`). `requestLogger →
express.json() → cookieParser() → /api/auth → authenticate → /api/users →
/api/lists → notFound → errorHandler`. Everything after `authenticate` is
protected simply by its position. `uploadAvatar` is a link on one route only.

