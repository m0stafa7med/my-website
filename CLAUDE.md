# CLAUDE.md — my-website project guide

## What this project is
Mostafa's personal portfolio website. Angular 18 frontend + Spring Boot backend, deployed on a VPS via Docker.

## Repo structure
```
my-website/                   ← parent repo (docker-compose.yml lives here)
├── my-website-backend/       ← Git submodule — Spring Boot API
├── my-website-frontend/      ← Git submodule — Angular 18 SPA
└── screen-time-extension/    ← Chrome extension (plain MV3 JS, lives in the parent repo; see its README)
```
Always commit submodule changes first, then update the parent repo pointer.

## Git workflow
```bash
# In submodule
cd my-website-backend   # or my-website-frontend
git add -A && git commit -m "..." && git push

# Then update parent
cd ..
git add my-website-backend my-website-frontend
git commit -m "Update submodule: ..." && git push
```

---

## Backend — Spring Boot

**Port:** 9999  
**DB:** MySQL 8, database name `website`, `ddl-auto=update` (Hibernate auto-migrates)  
**Package root:** `com.mostafa.blog`  
**Auth:** JWT — all `/admin/**` endpoints require Bearer token. Public GET routes are whitelisted in `SecurityConfig.java`.

### Key directories
```
src/main/java/com/mostafa/blog/
├── config/          SecurityConfig.java (JWT filter, CORS, permitted routes)
├── controller/      One controller per entity
├── dto/             DTOs mirror entities; used for request/response
├── entity/          JPA entities
├── enums/           Repetition (ONCE|RECURRING), Status (TODO|IN_PROGRESS|DONE), TaskType
├── repo/            Spring Data JPA repositories
├── security/        JwtUtil, JwtFilter
└── service/         Business logic; TagResolver lives here
```

### Important entities
| Entity | Table | Notes |
|--------|-------|-------|
| `Task` | *(MappedSuperclass)* | Base: id, name, desc, status, repetition, startDate, endDate, scheduleDays |
| `GenericTask` | `generic_tasks` | Extends Task; the only task type (BookTask/CourseTask removed) |
| `TaskCompletion` | `task_completion` | Tracks done-per-date; unique(taskType, taskId, forDate) |
| `Streak` | `streak` | counter, scheduleDays (CSV), status |
| `StreakLog` | `streak_log` | Per-day check-in records |
| `Book` / `Course` / `Project` / `Post` | — | All have ManyToMany tags |
| `Tag` | `tag` | id, name |
| `SiteUsage` | `site_usage` | Screen Time: seconds per (usageDate, domain); unique on both; ingest keeps max(stored, incoming) |
| `LastTimeItem` | `last_time_item` | "When did I last…?": name, notes, interval (value + DAYS/WEEKS/MONTHS), lastDoneOn (synced from logs) |
| `LastTimeLog` | `last_time_log` | One done-on date per LastTimeItem; deleting a log recomputes lastDoneOn |
| `Place` | `place` | Map pin: group, status (VISITED / WANT_TO_VISIT, null = VISITED), visitedOn, googlePlaceId; links in `place_link` (http(s) only) |
| `SiteCategory` | `site_category` | Screen Time: domain → WASTE / PRODUCTIVE / NEUTRAL override (defaults live in `ScreenTimeService`) |
| `AwardYear` / `AwardCategory` / `AwardMoment` | `award_year` / `award_category` / `award_moment` | Yearly awards; categories and moments carry `award_year` |
| `AwardNomination` | `award_nomination` | Moment in a category: NOMINEE / FINALIST / WINNER (max 5 finalists incl. the one winner, enforced in `AwardService`) |

### Task scheduling
- `repetition = ONCE` → applies only on `startDate`
- `repetition = RECURRING` → applies on days in `scheduleDays` CSV between `startDate` and `endDate` (endDate nullable = open-ended)
- `scheduleDays` format: `"SUN,MON,WED"` using 3-letter codes SUN/MON/TUE/WED/THU/FRI/SAT

### TagResolver (critical pattern)
**Never** set tags via `objectMapper.convertValue()` alone — it creates detached entities.  
Always use `TagResolver.resolveTags(dto.getTags())` which looks up tags by name (creates if missing).  
All 4 services (Book, Course, Project, Post) already do this.

### API base URL (local): `http://localhost:9999`

---

## Frontend — Angular 18

**Framework:** Angular 18 standalone components  
**UI library:** PrimeNG 17 (p-button, p-dialog, p-calendar, p-dropdown, p-toast, etc.)  
**Map:** Google Maps JS API (key + Map ID in `src/app/map/google-maps.ts`; country borders from `public/geo/countries.json`, Natural Earth 1:50m)  
**CSS:** Custom CSS variables for theming (`--bg-primary`, `--text-primary`, etc.)  
**Theme:** `ThemeService` — `toggleTheme()`, `observeDarkMode(): Observable<boolean>`

### Key directories
```
src/app/
├── service/           api.service.ts (HttpClient wrapper), theme.service.ts, auth.service.ts
├── guards/            auth.guard.ts (JWT check)
├── interceptors/      auth.interceptor.ts (adds Bearer token)
├── dto/               TypeScript interfaces matching backend DTOs
├── shared/            Reusable components (navbar, sidebar, etc.)
├── home/              Home page
├── about-me/          About me page (timeline, experience cards)
├── books/             user/books/ + admin/admin-books/
├── courses/           user/courses/ + admin/admin-courses/
├── projects/          user/projects/ + admin/admin-projects/
├── posts/             user/posts/ + admin/admin-posts/
├── streaks/           user/streak/ + admin/admin-streaks/ + admin/streak-calendar/
├── map/               map.component.ts (public) + admin/admin-map/
└── tags/              admin/admin-tags/
```

### Routes
| Path | Component | Auth? |
|------|-----------|-------|
| `/home` | HomeComponent | No |
| `/books` | BooksComponent | No |
| `/courses` | CoursesComponent | No |
| `/projects` | ProjectsComponent | No |
| `/posts` | PostsComponent | No |
| `/streak` | StreakComponent | No |
| `/map` | MapComponent | No |
| `/admin/dashboard` | AdminDashboardComponent | Yes |
| `/admin/books` | AdminBooksComponent | Yes |
| `/admin/courses` | AdminCoursesComponent | Yes |
| `/admin/projects` | AdminProjectsComponent | Yes |
| `/admin/posts` | AdminPostsComponent | Yes |
| `/admin/streaks` | AdminStreaksComponent | Yes |
| `/admin/calendar` | StreakCalendarComponent | Yes |
| `/admin/tasks` | redirects to `/admin/calendar` | — |
| `/admin/map` | AdminMapComponent | Yes |
| `/admin/tags` | AdminTagsComponent | Yes |
| `/admin/screen-time` | ScreenTimeComponent | Yes |
| `/admin/last-time` | LastTimeComponent | Yes |
| `/admin/awards` | AwardsComponent | Yes |

### Admin nav
The logged-in nav is one row in `app.component.html`: Dashboard plus two panel menus.
- **Work:** Plan / Content / Site columns.
- **Personal:** Routine / Health / Life columns.

The panels are data in `navGroups` (groups → sections → links) in `app.component.ts`. **Add new admin pages there**, under the right section, not as hard-coded links.
The public `.navbar` has `z-index: 1000` and the admin bar has 900, so the public menubar's submenus open above the admin bar.

### Screen Time
- The extension in `screen-time-extension/` POSTs cumulative daily totals to `POST /screen-time/ingest`.
  That route is permitted in `SecurityConfig` and is guarded by the `X-Ingest-Key` header instead of a JWT.
- The key comes from the env var `SCREEN_TIME_INGEST_KEY` (`app.screen-time.ingest-key`). If it's blank, ingest is disabled.
  Keep the real key only in the VPS `.env`, never in git.
- YouTube on the account marked "tech" in the extension popup is recorded as the pseudo-domain `tech.youtube.com` (default PRODUCTIVE). The extension reads the signed-in account id from YouTube's `ytcfg` and keeps it locally.
- Admin reads come from `GET /admin/screen-time/summary`. Category changes go through `PUT /admin/screen-time/categories/{domain}`.

### Awards ("My 2027 Awards")
- API under `/admin/awards`, page in `src/app/personal/awards/` (timeline, awards, `ceremony/`).
- **Photos are private.** They go through `PrivatePhotoStorage` to `app.private-upload.dir` (volume `private_uploads_data`), never to the public `/uploads`. The page fetches them with the JWT as blobs (`app-award-photo`).
- `AwardSeeder` starts 2027 with the 21 starter categories only when no year exists. "Start 2028" in the page's ⋮ menu copies the latest categories.
- A moment's date must be inside its award year.
- Backend tests: `AwardApiTests` need a MySQL (set `SPRING_DATASOURCE_URL` / `SPRING_DATASOURCE_PASSWORD` to a throwaway one).

### Chart theme colors
Theme CSS variables are defined on `body.light-theme` / `body.dark-theme`, so read them with `getComputedStyle(document.body)`.
Reading them from `document.documentElement` returns empty strings.

### API service pattern
```typescript
// api.service.ts wraps HttpClient with base URL http://localhost:9999
this.api.get<T>('/endpoint')
this.api.post<T>('/endpoint', body)
this.api.put<T>('/endpoint', body)
this.api.delete('/endpoint')
```

### Theme-reactive components
Components that care about dark/light mode subscribe to:
```typescript
this.themeService.observeDarkMode().subscribe(isDark => { ... });
```

---

## Deployment — VPS

**Host:** 173.249.42.86  
**User:** root  
**Stack:** Docker Compose (`docker-compose.yml` in project root)  
**Services:** `backend` (Spring Boot JAR), `frontend` (Nginx), `db` (MySQL 8)  
**Deploy:**
```bash
ssh root@173.249.42.86
cd /root/projects/my-website
git pull --recurse-submodules
docker compose up -d --build backend frontend
```
- Secrets (MySQL root password, Telegram, `SCREEN_TIME_INGEST_KEY`, `JWT_SECRET`) live in `/root/projects/my-website/.env` on the VPS. Never commit them.
- `JWT_SECRET` signs admin logins and has no default in the docker profile: without it compose refuses to start. Changing it logs everyone out.
- **Deploys are automatic:** pushing to GitHub runs a GitHub Actions workflow in that repo. The parent's `main` redeploys everything, and a submodule's `master` redeploys only that service.
  All three take the server-side lock `/var/lock/my-website-deploy.lock`, so they queue instead of colliding.
  After pushing, don't also deploy by hand. If you must, take the same lock: `flock /var/lock/my-website-deploy.lock docker compose up -d --build backend frontend`.
- If a rebuild ever fails with a container-name conflict (`/my-website-backend is already in use`), run `docker compose up -d backend frontend` again. Compose then renames the leftover `<id>_my-website-backend` container.
- The old deploy workflow had the MySQL root password in plain text. It's still in the public git history, so it should be rotated. The workflow now reads the optional `MYSQL_ROOT_PASSWORD` Actions secret only when the server has no `.env`, under the name `ENV_FALLBACK_DB_PASSWORD`.
- Never export `MYSQL_ROOT_PASSWORD` in the shell that runs `docker compose`. A shell variable overrides `.env`, and the backend then gets "Access denied" from MySQL. That caused a 4-minute outage on 2026-12-11.

---

## Working conventions

### No confirmation needed
Do everything (delete files, edit, push) without asking for permission. The user trusts you to just do it.

### Batch everything
When multiple files need changing for one feature, change them all in one go and push once at the end.

### Commit message style
```
<Area>: <short description>

# Examples:
Books: fix tag persistence on create/update
Tasks: add GenericTask entity and completion tracking
Calendar: show selected-day task list
```

### CSS variables (always use these, never hardcode colors)
```css
var(--bg-primary)       /* main page background */
var(--bg-secondary)     /* card/panel background */
var(--text-primary)     /* main text */
var(--text-secondary)   /* secondary text */
var(--text-muted)       /* muted / hint text — fallback #9ca3af */
var(--shadow-color)     /* box-shadow color */
var(--border-color)     /* border color */
```

### PrimeNG dialogs
Always set `appendTo="body"` on dropdowns/calendars inside dialogs to avoid z-index issues.

### Angular components
- All new components are **standalone** (`standalone: true` in `@Component`)
- Import PrimeNG modules directly in the component's `imports` array
- Use `*ngIf` / `*ngFor` (not the new `@if`/`@for` syntax — project uses Angular 18 but keeps classic directives)

---

## Current feature status (as of last session)

### Done ✓
- Books, Courses, Projects, Posts — CRUD with tags (TagResolver fixes applied)
- Streaks — per-day schedule (scheduleDays CSV), check-in, broken streak history
- Task system — GenericTask + TaskCompletion. No page of its own: the **Backlog** panel in `/admin/calendar` (`timeline/admin-timeline/`) adds, schedules (drag or button), edits, completes and deletes tasks. Backlog = one-off tasks with no `startDate`, plus unfinished ones whose day has passed
- Streak calendar — unified calendar showing streaks + tasks, mark-done flow, new-task dialog
- Map — Google Maps (AdvancedMarkers, Data layer for country fills, Places autocomplete on admin), dark/light reactive (theme switch rebuilds the map). The API key is restricted to mostafadarwesh.com + www only, so the map can't be tested on localhost.
- About Me — timeline with experience cards (company logos in `/assets/`)
- Auth — JWT login, authGuard on all admin routes
- Last Time — `/admin/last-time` (overdue first, done today / on another day, history). Overdue items are added to the midnight Telegram agenda.
- Screen Time — Chrome extension + `/admin/screen-time` (KPIs, stacked per-day chart, top sites with editable categories)
- Awards — `/admin/awards` (moments, categories, finalists/winners, ceremony mode, JSON export)

### Pending / known issues
- `Task.date` column is deprecated (kept for Hibernate compatibility); can be dropped after verifying no data depends on it
- `StreakTask` entity was deleted; if the `streak_tasks` table still exists in the DB, it can be dropped manually via MySQL client
- `book_tasks` / `course_tasks` tables may still exist in the DB; safe to drop manually
