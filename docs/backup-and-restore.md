# Kopie zapasowe i odtwarzanie

Ten dokument opisuje procedurę do wdrożenia przez administratora. Repozytorium
nie zawiera workflowu wykonującego backup Supabase ani R2. Harmonogram poniżej
nie oznacza, że kopie są wykonywane. Status i dostępność backupów zarządzanych
przez Supabase trzeba sprawdzić w panelu projektu. Lokalny szkic ani moduł
offline nie zastępują kopii zapasowej serwera.

Backup bazy Supabase i plików R2 musi być wykonywany osobno. Backup bazy
zawiera metadane `topic_images`, ale nie zawiera obiektów z bucketa R2.

## Zalecany harmonogram

- baza danych: codzienny backup Supabase lub codzienny logiczny eksport dla
  planu Free;
- R2: codzienna kopia przyrostowa do prywatnego bucketa na innym koncie lub do
  innego dostawcy;
- test odtworzenia: raz na kwartał oraz przed ryzykowną migracją;
- retencja: minimum 7 kopii dziennych i 4 kopie tygodniowe.

Sekretów, dumpów i konfiguracji `rclone` nie wolno commitować do repozytorium.

## Backup Supabase

Na planach z automatycznymi backupami sprawdź w Supabase Dashboard:
`Database > Backups`, czy ostatnia kopia zakończyła się poprawnie.

Dla planu bez automatycznych kopii lub dodatkowej kopii poza Supabase połącz
CLI z projektem. Utwórz katalog docelowy poza repozytorium, dostępny tylko dla
administratora. W przykładzie zastąp `/bezpieczna/sciezka/backup` jego ścieżką.
Sprawdź zgodność opcji z zainstalowaną wersją CLI przez `supabase db dump --help`:

```bash
supabase login
supabase link --project-ref <PROJECT_REF>
supabase db dump --linked --file /bezpieczna/sciezka/backup/schema.sql
supabase db dump --linked --data-only --use-copy --file /bezpieczna/sciezka/backup/data.sql
supabase db dump --linked --role-only --file /bezpieczna/sciezka/backup/roles.sql
```

Po eksporcie zaszyfruj katalog i przenieś go poza komputer oraz poza konto
Supabase. Nie przechowuj hasła szyfrującego razem z backupem.

## Backup R2

Utwórz token R2 tylko z prawami odczytu dla `notetracker-images` i skonfiguruj
remote źródłowy oraz osobny remote docelowy w `rclone`. Kopiowanie nie powinno
usuwać danych z backupu:

```bash
rclone copy r2-source:notetracker-images r2-backup:notetracker-images \
  --fast-list --checkers 16 --transfers 8
rclone check r2-source:notetracker-images r2-backup:notetracker-images \
  --one-way
```

Nie używaj `rclone sync` bez wersjonowania po stronie celu, ponieważ usunięcie
obiektu w źródle zostałoby powielone w kopii.

`rclone copy` może nadpisać obiekt o tym samym kluczu. Samo kopiowanie nie
zapewnia historycznych wersji: retencja wymaga mechanizmu wersji lub osobnych
datowanych kopii. Zapisuj datę, wynik, projekt źródłowy i zakres każdego backupu.

## Odtwarzanie

1. Zablokuj zapisy do aplikacji i zanotuj czas rozpoczęcia awarii.
2. Odtwarzaj najpierw do oddzielnego projektu Supabase, nigdy od razu na
   produkcję.
3. Odtwórz role, schemat, a następnie dane zgodnie z procedurą właściwą dla
   wersji CLI i hostowanego Supabase. Sprawdź zakres dumpa, szczególnie konta
   Auth i elementy zarządzane przez dostawcę. Nie zakładaj, że eksport bazy
   odtwarza także konfigurację Auth, sekrety i ustawienia projektu.
4. Skopiuj obiekty R2 z backupu do nowego prywatnego bucketa poleceniem
   `rclone copy`.
5. Sprawdź zgodność `topic_images.storage_key` z kluczami w R2 oraz wykonaj test
   logowania, odczytu, dodawania i usuwania zdjęcia.
6. Dopiero po weryfikacji przełącz zmienne aplikacji i Workera na odtworzone
   zasoby.

Przy odtwarzaniu backupu zarządzanego przez Supabase projekt może być czasowo
niedostępny. Ustal okno serwisowe i poinformuj użytkowników przed operacją.
