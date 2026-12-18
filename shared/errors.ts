import type { Language } from './language';

const translations = {
  owner_required: [
    'Wpisz kod dostępu właściciela Workera.', 'Введіть код доступу власника Worker.', 'Введите код доступа владельца Worker.',
  ],
  invalid_language: [
    'Wybierz język z listy.', 'Виберіть мову зі списку.', 'Выберите язык из списка.',
  ],
  widget_required: [
    'Otwórz ustawienia w widżecie KSeF Connector.', 'Відкрийте налаштування у віджеті KSeF Connector.', 'Откройте настройки в виджете KSeF Connector.',
  ],
  unknown_action: [
    'Nieznana operacja ustawień.', 'Невідома дія в налаштуваннях.', 'Неизвестное действие в настройках.',
  ],
  invalid_form: [
    'Sprawdź wymagane pola i wyślij formularz ponownie.',
    'Перевірте обов’язкові поля та надішліть форму ще раз.',
    'Проверьте обязательные поля и отправьте форму ещё раз.',
  ],
  invalid_file: [
    'Wybierz pliki certyfikatu i klucza. Każdy może mieć do 8 KB.',
    'Виберіть файли сертифіката й ключа. Розмір кожного — до 8 КБ.',
    'Выберите файлы сертификата и ключа. Размер каждого — до 8 КБ.',
  ],
  form_too_large: [
    'Formularz ustawień jest zbyt duży.', 'Форма налаштувань завелика.', 'Форма настроек слишком большая.',
  ],
  invalid_environment: [
    'Wybierz TEST, DEMO lub środowisko produkcyjne.',
    'Виберіть TEST, DEMO або виробниче середовище.',
    'Выберите TEST, DEMO или производственную среду.',
  ],
  invalid_nip: [
    'Wpisz 10-cyfrowy NIP firmy.', 'Введіть 10-значний NIP компанії.', 'Введите 10-значный NIP компании.',
  ],
  invalid_token: [
    'Wpisz token KSeF bez spacji.', 'Введіть токен KSeF без пробілів.', 'Введите токен KSeF без пробелов.',
  ],
  invalid_password: [
    'Wpisz hasło klucza prywatnego.', 'Введіть пароль приватного ключа.', 'Введите пароль закрытого ключа.',
  ],
  invalid_method: [
    'Wybierz uwierzytelnianie tokenem lub certyfikatem.',
    'Виберіть автентифікацію за токеном або сертифікатом.',
    'Выберите аутентификацию по токену или сертификату.',
  ],
  invalid_certificate: [
    'Wybierz prawidłowy certyfikat uwierzytelniający KSeF (.crt).',
    'Виберіть дійсний сертифікат автентифікації KSeF (.crt).',
    'Выберите действительный сертификат аутентификации KSeF (.crt).',
  ],
  certificate_expired: [
    'Certyfikat wygasł lub jeszcze nie jest ważny.',
    'Термін дії сертифіката минув або ще не почався.',
    'Срок действия сертификата истёк или ещё не начался.',
  ],
  unencrypted_key: [
    'Wybierz klucz prywatny PKCS#8 chroniony hasłem.',
    'Виберіть приватний ключ PKCS#8, захищений паролем.',
    'Выберите закрытый ключ PKCS#8, защищённый паролем.',
  ],
  invalid_key: [
    'Nie można odblokować klucza. Wybierz zaszyfrowany klucz PKCS#8 i sprawdź hasło.',
    'Не вдалося розблокувати ключ. Виберіть зашифрований ключ PKCS#8 і перевірте пароль.',
    'Не удалось разблокировать ключ. Выберите зашифрованный ключ PKCS#8 и проверьте пароль.',
  ],
  unsupported_key: [
    'Wybierz certyfikat KSeF z kluczem RSA lub EC.',
    'Виберіть сертифікат KSeF із ключем RSA або EC.',
    'Выберите сертификат KSeF с ключом RSA или EC.',
  ],
  key_mismatch: [
    'Certyfikat i klucz prywatny nie pasują do siebie.',
    'Сертифікат і приватний ключ не відповідають одне одному.',
    'Сертификат и закрытый ключ не соответствуют друг другу.',
  ],
  unconfigured: [
    'Otwórz ustawienia KSeF Connector i dodaj dane uwierzytelniające.',
    'Відкрийте налаштування KSeF Connector і додайте дані для входу.',
    'Откройте настройки KSeF Connector и добавьте данные для входа.',
  ],
  settings_changed: [
    'Połączenie zmieniło się. Odśwież ustawienia i spróbuj ponownie.',
    'Підключення змінилося. Оновіть налаштування та спробуйте ще раз.',
    'Подключение изменилось. Обновите настройки и попробуйте ещё раз.',
  ],
  invalid_notification_setting: [
    'Wybierz, czy włączyć powiadomienia.', 'Виберіть, чи вмикати сповіщення.', 'Выберите, включать ли уведомления.',
  ],
  alerts_paused: [
    'Włącz powiadomienia przed sprawdzeniem podglądu.',
    'Увімкніть сповіщення перед тестовою перевіркою.',
    'Включите уведомления перед пробной проверкой.',
  ],
  invalid_json: [
    'Prześlij prawidłowe dane JSON.', 'Надішліть коректні дані JSON.', 'Отправьте корректные данные JSON.',
  ],
  invalid_dates: [
    'Sprawdź daty. Wybierz zakres do 100 dni, rozpoczynający się najpóźniej dziś.',
    'Перевірте дати. Виберіть період до 100 днів, який починається не пізніше сьогодні.',
    'Проверьте даты. Выберите период до 100 дней, который начинается не позднее сегодняшнего дня.',
  ],
  invalid_reference: [
    'Wpisz prawidłowy numer KSeF faktury.', 'Введіть дійсний номер KSeF фактури.', 'Введите действительный номер KSeF фактуры.',
  ],
  unsupported_invoice: [
    'Ta faktura jest dostępna w oryginalnym pliku XML.',
    'Ця фактура доступна в оригінальному файлі XML.',
    'Эта фактура доступна в оригинальном файле XML.',
  ],
  authentication_failed: [
    'Uwierzytelnianie KSeF nie powiodło się. Sprawdź dane uwierzytelniające i NIP.',
    'Не вдалося увійти в KSeF. Перевірте дані для входу й NIP.',
    'Не удалось войти в KSeF. Проверьте данные для входа и NIP.',
  ],
  authentication_pending: [
    'KSeF nadal przetwarza logowanie. Spróbuj ponownie za chwilę.',
    'KSeF ще обробляє вхід. Спробуйте ще раз за хвилину.',
    'KSeF ещё обрабатывает вход. Попробуйте ещё раз через минуту.',
  ],
  token_encryption_failed: [
    'Nie można zaszyfrować tokenu. Sprawdź token i spróbuj ponownie.',
    'Не вдалося зашифрувати токен. Перевірте токен і спробуйте ще раз.',
    'Не удалось зашифровать токен. Проверьте токен и попробуйте ещё раз.',
  ],
  storage_key_required: [
    'Ustaw 32-bajtowy CREDENTIAL_KEY w sekretach Workera.',
    'Задайте 32-байтовий CREDENTIAL_KEY у секретах Worker.',
    'Задайте 32-байтовый CREDENTIAL_KEY в секретах Worker.',
  ],
  storage_key_invalid: [
    'Nie można odczytać danych uwierzytelniających. Sprawdź klucz szyfrowania Workera.',
    'Не вдалося прочитати дані для входу. Перевірте ключ шифрування Worker.',
    'Не удалось прочитать данные для входа. Проверьте ключ шифрования Worker.',
  ],
  ksef_unreachable: [
    'Brak połączenia z KSeF.', 'Не вдалося з’єднатися з KSeF.', 'Не удалось подключиться к KSeF.',
  ],
  invalid_response: [
    'KSeF zwrócił nieoczekiwaną odpowiedź.', 'KSeF повернув неочікувану відповідь.', 'KSeF вернул неожиданный ответ.',
  ],
  response_too_large: [
    'Odpowiedź KSeF przekracza limit rozmiaru.', 'Відповідь KSeF перевищує ліміт розміру.', 'Ответ KSeF превышает предел размера.',
  ],
  sync_query_limit: [
    'Osiągnięto limit zapytań KSeF.', 'Досягнуто ліміту запитів до KSeF.', 'Достигнут предел запросов к KSeF.',
  ],
  sync_page_limit: [
    'KSeF zwrócił zbyt wiele stron wyników.', 'KSeF повернув забагато сторінок результатів.', 'KSeF вернул слишком много страниц результатов.',
  ],
  sync_truncated: [
    'KSeF zwrócił niepełne wyniki. Zachowano ostatni punkt synchronizacji.',
    'KSeF повернув неповні результати. Збережено попередню точку синхронізації.',
    'KSeF вернул неполные результаты. Сохранена предыдущая точка синхронизации.',
  ],
  invalid_mock: [
    'Test lokalny wymaga środowiska DEMO i adresu lokalnego.',
    'Локальний тест потребує середовища DEMO й локальної адреси.',
    'Локальный тест требует среды DEMO и локального адреса.',
  ],
  invalid_cloudflare_token: [
    'To nie jest token dostępu Cloudflare. Utwórz go linkiem z kroku 2 i wklej ponownie.',
    'Це не токен доступу Cloudflare. Створіть його за посиланням із кроку 2 і вставте ще раз.',
    'Это не токен доступа Cloudflare. Создайте его по ссылке из шага 2 и вставьте ещё раз.',
  ],
  account_selection: [
    'Ogranicz token Cloudflare do jednego konta w Account Resources i spróbuj ponownie.',
    'Обмежте токен Cloudflare одним акаунтом у розділі Account Resources і спробуйте ще раз.',
    'Ограничьте токен Cloudflare одним аккаунтом в разделе Account Resources и попробуйте ещё раз.',
  ],
  invalid_release: [
    'Nie udało się zweryfikować pakietu KSeF Worker.', 'Не вдалося перевірити пакет KSeF Worker.', 'Не удалось проверить пакет KSeF Worker.',
  ],
  migration: [
    'Cloudflare nie potwierdził migracji bazy D1.', 'Cloudflare не підтвердив міграцію бази D1.', 'Cloudflare не подтвердил миграцию базы D1.',
  ],
  worker_not_found: [
    'Ten Worker nie jest na koncie Cloudflare tego tokenu. Utwórz token na koncie, na którym jest Worker.',
    'Цього Worker немає в акаунті Cloudflare для цього токена. Створіть токен в акаунті, де розміщено Worker.',
    'Этого Worker нет в аккаунте Cloudflare этого токена. Создайте токен в аккаунте, где размещён Worker.',
  ],
  update: [
    'Nie udało się zaktualizować Workera. Nadal działa poprzednia wersja.',
    'Не вдалося оновити Worker. Він і далі працює на попередній версії.',
    'Не удалось обновить Worker. Он продолжает работать на прежней версии.',
  ],
  deployment_unfinished: [
    'Wdrożenie nie zostało ukończone. Sprawdź panel Cloudflare przed ponowną próbą.',
    'Розгортання не завершилося. Перевірте панель Cloudflare перед повторною спробою.',
    'Развёртывание не завершилось. Проверьте панель Cloudflare перед повторной попыткой.',
  ],
  paid_in_invoice: [
    'Ta faktura jest już oznaczona jako opłacona w danych faktury.',
    'Ця фактура вже позначена оплаченою в даних фактури.',
    'Этот счёт уже отмечен оплаченным в данных фактуры.',
  ],
  demo_used: [
    'Okres próbny 30 dni dla tego konta Cloudflare został wykorzystany. Wpisz klucz licencji.',
    'Пробний період на 30 днів для цього акаунта Cloudflare вже використано. Введіть ключ ліцензії.',
    'Пробный период на 30 дней для этого аккаунта Cloudflare уже использован. Введите ключ лицензии.',
  ],
  license_required: [
    'To konto Cloudflare nie ma aktywnej licencji KSeF Connector. Wpisz klucz licencji.',
    'Цей акаунт Cloudflare не має активної ліцензії KSeF Connector. Введіть ключ ліцензії.',
    'У этого аккаунта Cloudflare нет активной лицензии KSeF Connector. Введите ключ лицензии.',
  ],
  license_invalid: [
    'Ten klucz licencji nie jest prawidłowy dla tego konta Cloudflare.',
    'Цей ключ ліцензії недійсний для цього акаунта Cloudflare.',
    'Этот ключ лицензии недействителен для этого аккаунта Cloudflare.',
  ],
  license_revoked: [
    'Ten klucz licencji został unieważniony.', 'Цей ключ ліцензії відкликано.', 'Этот ключ лицензии отозван.',
  ],
  license_expired: [
    'Ten klucz licencji wygasł. Wpisz nowy klucz.', 'Термін дії цього ключа ліцензії минув. Введіть новий ключ.', 'Срок действия этого ключа лицензии истёк. Введите новый ключ.',
  ],
  license_unavailable: [
    'Usługa licencji jest niedostępna. Spróbuj ponownie później.',
    'Служба ліцензій недоступна. Спробуйте пізніше.',
    'Служба лицензий недоступна. Попробуйте позже.',
  ],
  license_blocked: [
    'Licencja KSeF Connector nie jest aktywna. Wpisz klucz licencji w ustawieniach KSeF Connector.',
    'Ліцензія KSeF Connector неактивна. Введіть ключ ліцензії в налаштуваннях KSeF Connector.',
    'Лицензия KSeF Connector неактивна. Введите ключ лицензии в настройках KSeF Connector.',
  ],
  internal_error: [
    'KSeF Connector nie mógł wykonać operacji.', 'KSeF Connector не зміг виконати дію.', 'KSeF Connector не смог выполнить действие.',
  ],
} satisfies Record<string, [string, string, string]>;

const indexes = { pl: 0, uk: 1, ru: 2 } as const;
const httpMessages = { pl: 'KSeF zwrócił HTTP', uk: 'KSeF повернув HTTP', ru: 'KSeF вернул HTTP' };

export function translatedError(language: Language, code: string | undefined, fallback: string) {
  if (language === 'en' || !code) return fallback;
  const status = code.match(/^ksef_http_(\d{3})$/)?.[1];
  if (status) return `${httpMessages[language]} ${status}.`;
  if (Object.hasOwn(translations, code)) return translations[code as keyof typeof translations][indexes[language]];
  return fallback;
}
