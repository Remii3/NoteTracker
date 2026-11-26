# Sylabio

Sylabio to aplikacja do tworzenia hierarchicznych notatek i nauki na ich
podstawie. Użytkownik może organizować materiał w rozdziały i tematy, edytować
treść w TipTap, dodawać zdjęcia oraz korzystać z banku pytań i sesji nauki.
Statystyki modułowe i globalne pokazują aktywność, skuteczność, serie nauki,
słabe obszary oraz realizację celu tygodniowego.

Aplikację można zainstalować jako PWA na telefonie lub komputerze. Użytkownik
może oznaczyć wybrane moduły jako dostępne offline i opcjonalnie pobrać ich
zdjęcia. Dane są przechowywane w IndexedDB, synchronizowane różnicowo, a lokalne
szkice notatek są automatycznie wysyłane po odzyskaniu połączenia. Operacje inne
niż edycja treści notatki nadal wymagają internetu. Wskaźnik w nagłówku pokazuje
liczbę oczekujących zmian, ostatnią synchronizację i konflikty wymagające decyzji.

## Stos technologiczny

- React 19, TypeScript, Vite i Tailwind CSS;
- Supabase Auth, Postgres, REST API i RLS;
- Cloudflare Workers dla prywatnych zdjęć R2 i generowania pytań przez OpenAI;
- Vercel dla frontendu;
- Sentry i Cloudflare Observability dla monitoringu.

Opis granic systemu i przepływów danych znajduje się w
[`docs/architecture.md`](docs/architecture.md).

## Uruchomienie lokalne

Używaj Node.js 24 (jak w CI) i wersji pnpm wskazanej przez `packageManager`
w [package.json](package.json). Workspace obejmuje aplikację, stronę
marketingową i oba Workery. `pnpm dev` uruchamia aplikację na porcie 8080.

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

Uzupełnij w `.env.local`:

| Zmienna                           | Wymagana      | Znaczenie                               |
| --------------------------------- | ------------- | --------------------------------------- |
| `VITE_SUPABASE_URL`               | tak           | URL projektu Supabase                   |
| `VITE_SUPABASE_PUBLISHABLE_KEY`   | tak           | publiczny klucz klienta Supabase        |
| `VITE_R2_IMAGES_API_URL`          | tak dla zdjęć | URL Workera Cloudflare                  |
| `VITE_QUESTION_GENERATOR_API_URL` | tak dla AI    | URL Workera pytań i streszczeń          |
| `VITE_TURNSTILE_SITE_KEY`         | tak           | publiczny site key Cloudflare Turnstile |
| `VITE_SENTRY_DSN`                 | nie           | publiczny identyfikator projektu Sentry |
| `VITE_SENTRY_RELEASE`             | nie           | identyfikator wydania widoczny w Sentry |

Zmienne z prefiksem `VITE_` trafiają do kodu przeglądarki. Site key Turnstile
jest publiczny, ale jego secret należy skonfigurować wyłącznie w ustawieniach
Supabase Auth. Nie umieszczaj w zmiennych Vite `service_role`, prywatnych
kluczy ani tokenów administracyjnych.

Konfiguracja bazy jest opisana w
[`docs/database-setup.md`](docs/database-setup.md), a lokalne uruchomienie
Workerów w [`workers/topic-images/README.md`](workers/topic-images/README.md)
oraz
[`workers/question-generator/README.md`](workers/question-generator/README.md).

## Komendy

| Komenda             | Działanie                                         |
| ------------------- | ------------------------------------------------- |
| `pnpm dev`          | uruchamia frontend deweloperski                   |
| `pnpm build`        | sprawdza TypeScript i buduje produkcyjny frontend |
| `pnpm preview`      | uruchamia lokalny podgląd buildu                  |
| `pnpm test`         | wykonuje testy logiki, interakcji i błędów API    |
| `pnpm test:db`      | odtwarza bazę i testuje RLS w kontenerze Docker   |
| `pnpm test:e2e`     | uruchamia scenariusze aplikacji w Chromium        |
| `pnpm test:workers` | testuje oba Workery w lokalnym runtime Cloudflare |
| `pnpm test:smoke`   | sprawdza publiczne usługi produkcyjne             |
| `pnpm test:watch`   | uruchamia testy w trybie obserwowania             |
| `pnpm lint`         | uruchamia ESLint                                  |
| `pnpm format:check` | sprawdza formatowanie Prettierem                  |

Przed pierwszym lokalnym uruchomieniem testów E2E zainstaluj Chromium używane
przez Playwrighta:

```bash
pnpm exec playwright install chromium
```

Przed wysłaniem zmian uruchom:

```bash
pnpm test
pnpm test:workers
pnpm test:e2e
pnpm lint
pnpm format:check
pnpm build
```

Po zmianie Workera dodatkowo uruchom:

```bash
pnpm test:workers
pnpm --filter notetracker-topic-images-worker typecheck
pnpm --filter notetracker-topic-images-worker exec wrangler deploy --dry-run
pnpm --filter notetracker-question-generator-worker typecheck
pnpm --filter notetracker-question-generator-worker exec wrangler deploy --dry-run
```

Projekt używa `@cloudflare/workers-types`; nie generujemy i nie commitujemy
pliku `worker-configuration.d.ts`.

## Wdrożenie i utrzymanie

- [`docs/deployment.md`](docs/deployment.md) — konfiguracja Vercel, wdrożenie
  Workera, checklista i rollback;
- [`docs/monitoring.md`](docs/monitoring.md) — Sentry, logi i trace'y Workera;
- [`docs/backup-and-restore.md`](docs/backup-and-restore.md) — backup Supabase i
  R2 oraz procedura odtworzenia;
- [`docs/troubleshooting.md`](docs/troubleshooting.md) — typowe problemy i ich
  diagnostyka.

## Struktura repozytorium

```text
src/features/              funkcje biznesowe frontendu
src/lib/                   klienci usług i monitoring
supabase/migrations/       pełny, wersjonowany schemat bazy
supabase/tests/            testy odtwarzania i izolacji danych
supabase/manual/           archiwalne skrypty SQL
workers/topic-images/      Worker obsługujący prywatne zdjęcia R2
workers/question-generator/ Worker generujący propozycje pytań przez OpenAI
docs/                      dokumentacja operacyjna
```

Edytor zachowuje szkice lokalnie w IndexedDB, osobno dla konta i modułu,
z awaryjnym zapisem w sessionStorage. Szkice wracają po ponownym uruchomieniu
aplikacji. Zapis na serwer odbywa się po użyciu akcji zapisu oraz podczas
synchronizacji po odzyskaniu połączenia. Konflikt z wersją serwerową
zatrzymuje zapis i pozwala porównać obie wersje. Lokalny szkic i pobrany
moduł offline nie zastępują backupu serwera.

Po zmianie schematu uruchom również `pnpm test:db` (wymaga Dockera).
Testy `pnpm test` obejmują m.in. zapis podczas dalszej edycji, ochronę szkiców
przy wylogowaniu, wznawianie sesji i awarie API zdjęć.
