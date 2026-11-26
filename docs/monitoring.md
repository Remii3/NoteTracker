# Monitoring produkcji

## Sentry — frontend

1. Utwórz w Sentry projekt typu React.
2. W Vercel dodaj dla środowiska Production:

   ```text
   VITE_SENTRY_DSN=<DSN projektu>
   SENTRY_AUTH_TOKEN=<token do uploadu source map>
   SENTRY_ORG=<slug organizacji>
   SENTRY_PROJECT=<slug projektu>
   ```

3. Opcjonalnie ustaw `VITE_SENTRY_RELEASE` na identyfikator wdrożenia, np. SHA
   commita. `SENTRY_AUTH_TOKEN` jest sekretem builda i nie może mieć prefiksu
   `VITE_`.
4. Wykonaj nowy deploy Vercel. Plugin usunie source mapy z katalogu `dist` po
   wysłaniu ich do Sentry.
5. Zweryfikuj integrację przez kontrolowany błąd na środowisku testowym i usuń
   go po pojawieniu się zdarzenia w Sentry.

Bez `VITE_SENTRY_DSN` aplikacja działa normalnie, a paczka Sentry nie jest
ładowana w przeglądarce.

Zalecane alerty:

- nowy błąd o poziomie `error`;
- regresja wcześniej rozwiązanej sprawy;
- wzrost liczby zdarzeń ponad 10 w 5 minut;
- brak zdarzeń kontrolnych po wdrożeniu zmian monitoringu.

## Cloudflare Workers

Logi i trace'y są włączone w konfiguracjach obu Workerów:
[zdjęć](../workers/topic-images/wrangler.jsonc) i
[AI](../workers/question-generator/wrangler.jsonc). Logi mają
sampling 100%, a trace'y 5%. Konfiguracja zaczyna działać po deployu Workera.

W panelu Cloudflare wybierz odpowiedniego Workera i sekcję Observability.

Podgląd błędów na żywo:

```bash
pnpm --dir workers/topic-images exec wrangler tail notetracker-topic-images --status error --format pretty
pnpm --dir workers/question-generator exec wrangler tail notetracker-question-generator --status error --format pretty
```

Po każdym deployu sprawdź co najmniej: odpowiedzi 5xx, 429, błędy Supabase oraz
błędy operacji R2. Nie umieszczaj tokenów, pełnych nagłówków ani treści notatek
w logach.

## Dostępność i zadania w tle

Harmonogram i zakres testu `Production smoke` opisuje
[deployment.md](deployment.md#smoke-test-po-wdrożeniu). Sprawdzaj wyniki
w GitHub Actions. Test nie zastępuje operacji zalogowanego użytkownika.

Worker zdjęć ma godzinowy cron (`17 * * * *`) obsługujący czyszczenie kosza
oraz dokończenie usuwania zdjęć skasowanych kont. Po zmianie sekretu
`SUPABASE_SECRET_KEY` sprawdź również wykonania zaplanowane. Brak błędów HTTP
użytkowników nie potwierdza poprawnego działania zadań w tle.
