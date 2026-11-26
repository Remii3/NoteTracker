# Rozwiązywanie problemów

## Aplikacja zatrzymuje się na ekranie ładowania

1. Sprawdź konsolę i zakładkę Network w DevTools.
2. Potwierdź obecność `VITE_SUPABASE_URL` i
   `VITE_SUPABASE_PUBLISHABLE_KEY` w `.env.local`.
3. Po zmianie pliku env uruchom ponownie `pnpm dev`.
4. Sprawdź status usług Supabase oraz błędy Auth i REST w dashboardzie.

## Logowanie wraca na nieprawidłowy adres

Dodaj lokalny i produkcyjny URL do Site URL oraz Redirect URLs w konfiguracji
Supabase Auth. Sprawdź także, czy protokół, domena i port są identyczne z
adresem w przeglądarce.

## Zdjęcia zwracają 401

- wyloguj się i zaloguj ponownie, aby odświeżyć sesję;
- sprawdź, czy frontend wysyła nagłówek `Authorization: Bearer ...`;
- sprawdź `SUPABASE_URL` i `SUPABASE_PUBLISHABLE_KEY` w sekretach Workera;
- przejrzyj błędy:
  `pnpm --dir workers/topic-images exec wrangler tail notetracker-topic-images --status error`.

## Przeglądarka blokuje zdjęcia przez CORS

Dodaj dokładny origin, bez końcowego ukośnika i ścieżki, do sekretu
`ALLOWED_ORIGINS`. Wartości rozdziel przecinkami. Następnie wykonaj ponowny
deploy Workera.

```text
http://localhost:8080,http://127.0.0.1:8080,https://twoja-domena.example
```

Nie używaj `*`, ponieważ endpointy przyjmują uwierzytelnione żądania.

## Worker zwraca 429

To limit tempa chroniący koszty i endpointy, nie limit liczby plików. Odczekaj
do następnego okna limitu i sprawdź, czy frontend nie zapętla żądań. Aktualne
wartości znajdują się w `workers/topic-images/wrangler.jsonc`.

## Upload zwraca „Invalid image”

Worker przyjmuje WebP o dodatnich wymiarach i maksymalnie 10 MB na pojedyncze
żądanie. Liczba zdjęć użytkownika nie jest ograniczona. Sprawdź wynik
przetwarzania obrazu w `src/features/notes/lib/prepare-image.ts`.

## Brak zdarzeń w Sentry

`VITE_SENTRY_DSN` musi być dostępne podczas buildu, nie dopiero po wdrożeniu.
Po zmianie zmiennej wykonaj nowy deploy. Source mapy wymagają dodatkowo
`SENTRY_AUTH_TOKEN`, `SENTRY_ORG` i `SENTRY_PROJECT`. Szczegóły są w
[`monitoring.md`](monitoring.md).

## Szybka diagnostyka

```bash
pnpm test
pnpm lint
pnpm build
pnpm --filter notetracker-topic-images-worker typecheck
pnpm --filter notetracker-question-generator-worker typecheck
pnpm --dir workers/topic-images exec wrangler whoami
pnpm --dir workers/topic-images exec wrangler tail notetracker-topic-images --status error
```

Nie wklejaj do zgłoszeń tokenów JWT, zawartości `.env.local`, sekretów Workera
ani pełnej treści prywatnych notatek.

## PWA i aktualizacje

Jeśli po wdrożeniu aplikacja nadal pokazuje starą wersję, najpierw zamknij
wszystkie jej karty i uruchom ją ponownie. Następnie w narzędziach
deweloperskich wybierz `Application > Service Workers > Update`.

W środowisku testowym service worker można całkowicie usunąć przez
`Application > Service Workers > Unregister`, a jego pliki przez
`Application > Storage > Clear site data`. Usuwa to również lokalne szkice,
więc nie wykonuj tej operacji przed ich zapisaniem.

Jeśli przeglądarka nie oferuje instalacji, sprawdź kolejno:

- czy aplikacja działa po HTTPS;
- czy `/manifest.webmanifest` zwraca status 200 i typ
  `application/manifest+json`;
- czy `/sw.js` zwraca JavaScript zamiast fallbacku `index.html`;
- czy ikony 192×192 i 512×512 są dostępne;
- błędy w `Application > Manifest` i `Application > Service Workers`.

Jeśli zapisany moduł nie działa offline, sprawdź w `Application > IndexedDB >
notetracker-local`, czy istnieją magazyny `offline-modules` i `offline-images`.
Przeglądarka może usunąć dane typu best-effort przy braku miejsca. Ponowne
wybranie akcji „Synchronizuj” odbudowuje kopię i pobiera tylko zmienioną treść.

Jeśli wskaźnik synchronizacji pokazuje konflikt, otwórz go i porównaj wersję
lokalną z serwerową. „Zachowaj wersję lokalną” zastępuje wersję aktualnie
widoczną na serwerze, a „Użyj wersji serwerowej” usuwa lokalny szkic. Nie czyść
danych witryny przed rozstrzygnięciem konfliktu.

## Generowanie AI jest niedostępne

Sprawdź `VITE_QUESTION_GENERATOR_API_URL` z czasu buildu i odpowiedź
uwierzytelnionego `/config` Workera. W Cloudflare sprawdź obecność sekretów
`OPENAI_API_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` i ustawienia
`OPENAI_MODEL` oraz `ALLOWED_ORIGINS`. Brak klucza lub modelu i odrzucenie
klucza przez OpenAI mogą wyłączyć AI. Sprawdź konsolę aplikacji oraz logi:

```bash
pnpm --dir workers/question-generator exec wrangler tail notetracker-question-generator --status error
```

## Lokalny powrót z logowania trafia na inny port

`pnpm dev` uruchamia aplikację na porcie 8080. Lokalny Supabase ma ten sam
port w [config.toml](../supabase/config.toml). Dla hostowanego Supabase dodaj
`http://localhost:8080/login` i `http://localhost:8080/update-password`
do dozwolonych przekierowań. Sprawdź też adres wypisany przez Vite:
zajęty port może spowodować wybór innego.
