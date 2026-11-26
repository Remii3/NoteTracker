# Wdrożenie

Frontend aplikacji, strona marketingowa i oba Workery są wdrażane niezależnie.
Zmiana adresu Workera lub originu frontendu wymaga aktualizacji klienta i CORS.
Domeny poniżej opisują konfigurację przyjętą w repozytorium; ustawienia usług
i ich aktywność należy potwierdzić w panelach dostawców.

## Przygotowanie

Używaj Node.js 24 (jak w CI) i pnpm w wersji wskazanej przez `packageManager`
w [package.json](../package.json). Komendy wykonuj z katalogu głównego,
chyba że przykład zawiera `cd`.

```bash
pnpm install --frozen-lockfile
```

Przed pierwszym wdrożeniem przygotuj bazę według
[database-setup.md](database-setup.md), skonfiguruj oba Workery według ich README,
a następnie ustaw ich adresy we frontendzie. Zmiany bazy sprawdź na stagingu,
wykonaj backup produkcji i dopiero wtedy zastosuj migracje produkcyjne.
Nie używaj archiwalnych skryptów z `supabase/manual` jako migracji.

## Frontend — Vercel

Skonfiguruj projekt jako Vite z katalogiem głównym repozytorium.

Produkcyjna domena aplikacji to `app.sylabio.com`. Strona marketingowa działa
jako osobny projekt Vercel z katalogu `marketing/` pod `sylabio.com`, a
`www.sylabio.com` przekierowuje do domeny bez `www`.

W ustawieniach środowiska dodaj:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_R2_IMAGES_API_URL
VITE_QUESTION_GENERATOR_API_URL
VITE_TURNSTILE_SITE_KEY
VITE_SENTRY_DSN                 # opcjonalne
VITE_SENTRY_RELEASE             # opcjonalne
SENTRY_AUTH_TOKEN               # opcjonalny sekret builda
SENTRY_ORG                      # wymagane do source map
SENTRY_PROJECT                  # wymagane do source map
```

Komenda instalacji to `pnpm install --frozen-lockfile`, komenda buildu to
`pnpm build`, a katalog wynikowy to `dist`.

Dla osobnego projektu marketingowego ustaw Root Directory na `marketing`,
framework Astro, build `pnpm build` i katalog wynikowy `dist`. Uwzględnij
w instalacji wspólny workspace i lockfile z katalogu głównego. Lokalna
weryfikacja strony z katalogu głównego to `pnpm marketing:build`.

Po zmianie zmiennych wykonaj nowy deploy — Vite wstawia wartości `VITE_*` w
czasie budowania. `vercel.json` zapewnia fallback SPA i nagłówki
bezpieczeństwa.

## Supabase Auth — adresy produkcyjne

W `Authentication > URL Configuration` ustaw:

```text
Site URL: https://app.sylabio.com

Redirect URLs:
https://app.sylabio.com/login
https://app.sylabio.com/update-password
http://localhost:8080/login
http://localhost:8080/update-password
```

Jeżeli korzystasz z deploymentów Preview Vercela, dodaj osobny, możliwie
wąski wildcard odpowiadający nazwie projektu i konta. Nie używaj ogólnego
`https://**.vercel.app/**`.

Szablon wiadomości potwierdzającej konto powinien korzystać z przekazanego
adresu `RedirectTo`, aby rejestracja wracała na `/login`. Link odzyskiwania
hasła wraca na `/update-password`; po poprawnym ustawieniu nowego hasła
użytkownik pozostaje zalogowany i trafia do aplikacji.

Build generuje również `manifest.webmanifest` oraz `sw.js`. Vercel nie może
długotrwale cache'ować tych dwóch plików; reguły w `vercel.json` wymuszają ich
rewalidację. Wersjonowane pliki z `/assets` mogą być cache'owane bezterminowo.

Aktualizacja service workera oczekuje na zgodę użytkownika. Po wdrożeniu nowej
wersji aplikacja pokazuje komunikat z akcją odświeżenia, dzięki czemu nie
przerywa automatycznie edycji notatki ani budowania planu egzaminu.

## Zdjęcia — Cloudflare Worker

Pierwsze wdrożenie wykonaj według
[`workers/topic-images/README.md`](../workers/topic-images/README.md). Przy
kolejnych zmianach:

```bash
pnpm --filter notetracker-topic-images-worker typecheck
pnpm --filter notetracker-topic-images-worker exec wrangler deploy --dry-run
pnpm --filter notetracker-topic-images-worker deploy
```

Nie uruchamiaj `wrangler types` w tym projekcie. Typy środowiska są utrzymywane
bez generowanego pliku przez `@cloudflare/workers-types` oraz interfejs `Env`
w kodzie Workera.

## Pytania i streszczenia AI — Cloudflare Worker

Pierwsze wdrożenie wykonaj według
[`workers/question-generator/README.md`](../workers/question-generator/README.md).
Klucz `OPENAI_API_KEY` musi być sekretem Cloudflare, a model i limit tematów
są zwykłymi zmiennymi w `wrangler.jsonc`. Następnie ustaw publiczny adres
Workera w `VITE_QUESTION_GENERATOR_API_URL` i przebuduj frontend. Ten sam
Worker i sekret `OPENAI_API_KEY` obsługują generowanie pytań oraz streszczeń.

```bash
pnpm --filter notetracker-question-generator-worker typecheck
pnpm --filter notetracker-question-generator-worker exec wrangler deploy --dry-run
pnpm --filter notetracker-question-generator-worker deploy
```

## Checklista przed wdrożeniem

- working tree zawiera wyłącznie zamierzone zmiany;
- `pnpm format:check`, `pnpm lint`, `pnpm test`, `pnpm test:workers`,
  `pnpm test:e2e`, `pnpm build` i `pnpm marketing:build` kończą się powodzeniem;
- przed pierwszym lokalnym E2E zainstalowano Chromium przez
  `pnpm exec playwright install chromium`;
- Worker przechodzi `pnpm --filter notetracker-topic-images-worker typecheck`
  i dry run;
- Worker generatora pytań przechodzi typecheck i dry run;
- nowe migracje przeszły `pnpm test:db` i smoke test na stagingu;
- wykonano backup przed zmianą schematu;
- `Authentication > URL Configuration` w Supabase zawiera
  `https://app.sylabio.com` jako `Site URL` oraz dokładne adresy `/login` i
  `/update-password` na liście `Redirect URLs`;
- widget Cloudflare Turnstile zawiera produkcyjną domenę frontendu, a jego
  secret i provider są skonfigurowane w
  `Authentication > Bot and Abuse Protection` w Supabase;
- `VITE_TURNSTILE_SITE_KEY` zawiera publiczny site key tego samego widgetu;
- `ALLOWED_ORIGINS` zawiera dokładny produkcyjny origin Vercel;
- bucket `notetracker-images` nie ma publicznego dostępu;
- sekrety nie znajdują się w repozytorium ani zmiennych `VITE_*`;
- `MAX_TOPICS_PER_GENERATION` ma oczekiwaną wartość dla aktualnego pakietu;

## Smoke test po wdrożeniu

Workflow [Production smoke](../.github/workflows/smoke.yml) ma harmonogram co
6 godzin oraz ręczne uruchomienie. Sprawdza HTML aplikacji, CORS, odrzucenie
żądań bez sesji przez oba Workery i endpoint zdrowia Supabase Auth. Nie testuje
logowania, zapisu danych, zdjęć ani generowania AI. Wykonanie harmonogramu
i wyniki potwierdź w GitHub Actions. Lokalnie:

```bash
pnpm test:smoke
```

Skrypt [smoke-production.mjs](../scripts/smoke-production.mjs) domyślnie celuje
w produkcję. Dla innego środowiska ustaw `SMOKE_APP_ORIGIN`,
`SMOKE_TOPIC_IMAGES_URL`, `SMOKE_QUESTION_GENERATOR_URL`, `SMOKE_SUPABASE_URL`
i `SMOKE_SUPABASE_PUBLISHABLE_KEY`.

W ustawieniach ochrony gałęzi `master` wymagaj przed scaleniem checków `checks`
z workflow `Quality` oraz `migrations-and-rls` z workflow `Database`.

1. Otwórz aplikację w prywatnym oknie i sprawdź Turnstile oraz rejestrację lub
   logowanie.
2. Otwórz bezpośrednio `/login`, `/register` i `/reset-password`, a następnie
   odśwież każdą stronę. Sprawdź też link potwierdzenia konta i pełny przepływ
   odzyskiwania hasła kończący się na `/update-password`.
3. Utwórz rozdział i temat, zapisz sformatowaną treść, odśwież stronę i sprawdź
   dane.
4. Dodaj, otwórz, przestaw i usuń zdjęcie.
5. Dodaj pytanie i ukończ krótką sesję nauki.
6. Wygeneruj pytania dla tematu, wykonaj reroll, usuń odpowiedź, zatwierdź
   partię i sprawdź podsumowanie pominiętych duplikatów.
7. Wygeneruj streszczenie kilku tematów, skopiuj je, wykonaj reroll i zapisz
   jako notatkę w rozdziale `Streszczenia AI`.
8. Sprawdź konsolę przeglądarki, Sentry oraz błędy Workerów w Cloudflare.
9. Potwierdź, że niezalogowane żądanie do Workera zwraca `401`, a origin spoza
   allowlisty nie otrzymuje nagłówka CORS.
10. Zainstaluj PWA, uruchom je w osobnym oknie i sprawdź ikonę oraz ekran
    startowy.
11. Oznacz moduł jako dostępny offline, odłącz sieć i sprawdź nawigację oraz
    odczyt jego tematów. Powtórz próbę z opcją zdjęć wyłączoną i włączoną.
12. Zmień notatkę offline, przywróć sieć i sprawdź automatyczny zapis oraz
    zachowanie szkicu w przypadku konfliktu z wersją serwerową. Wywołaj konflikt
    zmianą tej samej notatki w drugiej karcie i sprawdź obie decyzje w dialogu.
13. Wdróż kolejną wersję i sprawdź, że aplikacja proponuje aktualizację zamiast
    przeładować się automatycznie.

## Rollback

Frontend przywróć przez wybór ostatniego poprawnego deploymentu w Vercel.
Worker zdjęć można cofnąć interaktywnie:

```bash
cd workers/topic-images
pnpm exec wrangler versions list
pnpm exec wrangler rollback
```

Dla Workera AI wykonaj te same polecenia w `workers/question-generator`.
Marketing przywróć w jego osobnym projekcie Vercel. Cofnięcie aplikacji lub
Workera nie cofa migracji ani danych; sprawdź zgodność poprzedniej wersji
z aktualnym schematem.

Nie cofaj migracji SQL bez przygotowanego i przetestowanego skryptu odwrotnego.
W przypadku problemu z danymi użyj procedury z
[`backup-and-restore.md`](backup-and-restore.md).
