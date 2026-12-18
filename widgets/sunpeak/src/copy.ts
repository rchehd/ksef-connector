import { useHostContext } from 'sunpeak';
import { clientLanguage, resolveLanguage } from '../../../shared/language';
import type { Language, LanguagePreference } from '../../../shared/language';

const en = {
  settings: 'KSeF Connector settings', demo: 'Synthetic KSeF test. Use demo credentials.', disconnected: 'KSeF is not connected.',
  connected: 'Connected to', expires: 'Certificate expires', checked: 'Connection checked', ownerCode: 'Worker owner access code',
  loadCompany: 'Load company settings', ownerLoaded: 'Owner settings loaded.', environment: 'KSeF environment',
  production: 'Production', nip: 'Company NIP', authMethod: 'Authentication method', token: 'KSeF token', certificate: 'Certificate',
  certificateFile: 'Certificate (.crt)', privateKey: 'Private key (.key)', password: 'Private key password',
  verifySave: 'Verify and save', credentialsSaved: 'KSeF credentials verified and saved.', checkSaved: 'Check saved connection',
  accessVerified: 'Invoice read access verified.', openSettings: 'Open settings from your KSeF Worker.',
  settingsError: 'KSeF Connector settings could not be updated.',
  language: 'Language', automatic: 'Automatic (client language)', saveLanguage: 'Save language', languageSaved: 'Language saved.',
  alerts: 'Invoice notifications', schedule: 'Set the schedule in Dot or Claude. New alerts start from the time you enable them.',
  alertsEnabled: 'Alerts enabled', alertsPaused: 'Alerts paused', lastCheck: 'Last check', syncError: 'Last sync error',
  pauseAlerts: 'Pause alerts', enableAlerts: 'Enable alerts', previewCheck: 'Preview alert check',
  previewCount: (count: number) => `Preview found ${count} new incoming ${count === 1 ? 'invoice' : 'invoices'}.`,
  disconnect: 'Disconnect KSeF', disconnectedSuccess: 'KSeF disconnected.', confirmDisconnect: 'Confirm disconnect', cancel: 'Cancel',
  working: 'Working…', invoice: 'KSeF invoice', grossTotal: 'Gross total', supplier: 'Supplier', buyer: 'Buyer',
  issueDate: 'Issue date', paymentDue: 'Payment due', lineItems: 'Line items', description: 'Description',
  quantity: 'Quantity', net: 'Net', gross: 'Gross', vat: 'VAT rate', openInBrowser: 'Open in browser', downloadXml: 'Download original XML',
  noNotifications: 'No confirmed notifications yet.', noInvoices: 'No invoices in this date range.', pages: 'Pages',
  previous: 'Previous', next: 'Next', loading: 'Loading…', invoiceError: 'KSeF could not load this view.',
  back: 'Back to results', history: 'Notification history', invoices: 'Invoices', direction: 'Direction',
  incoming: 'Incoming', outgoing: 'Outgoing', from: 'From', to: 'To', filter: 'Filter',
  moreInvoices: 'More invoices are available. Narrow the date range to see every result.',
};

const pl: typeof en = {
  settings: 'Ustawienia KSeF Connector', demo: 'Test KSeF na fikcyjnych danych. Użyj danych demonstracyjnych.', disconnected: 'KSeF nie jest połączony.',
  connected: 'Połączono z', expires: 'Certyfikat wygasa', checked: 'Sprawdzono połączenie', ownerCode: 'Kod dostępu właściciela Workera',
  loadCompany: 'Wczytaj ustawienia firmy', ownerLoaded: 'Wczytano ustawienia właściciela.', environment: 'Środowisko KSeF',
  production: 'Produkcja', nip: 'NIP firmy', authMethod: 'Metoda uwierzytelniania', token: 'Token KSeF', certificate: 'Certyfikat',
  certificateFile: 'Certyfikat (.crt)', privateKey: 'Klucz prywatny (.key)', password: 'Hasło klucza prywatnego',
  verifySave: 'Sprawdź i zapisz', credentialsSaved: 'Sprawdzono i zapisano dane uwierzytelniające KSeF.',
  checkSaved: 'Sprawdź zapisane połączenie', accessVerified: 'Potwierdzono dostęp do odczytu faktur.',
  openSettings: 'Otwórz ustawienia z poziomu Workera KSeF.', settingsError: 'Nie udało się zaktualizować ustawień KSeF Connector.',
  language: 'Język', automatic: 'Automatycznie (język klienta)', saveLanguage: 'Zapisz język', languageSaved: 'Zapisano język.',
  alerts: 'Powiadomienia o fakturach', schedule: 'Ustaw harmonogram w Dot lub Claude. Powiadomienia będą wysyłane od chwili ich włączenia.',
  alertsEnabled: 'Powiadomienia włączone', alertsPaused: 'Powiadomienia wstrzymane', lastCheck: 'Ostatnie sprawdzenie',
  syncError: 'Ostatni błąd synchronizacji', pauseAlerts: 'Wstrzymaj powiadomienia', enableAlerts: 'Włącz powiadomienia',
  previewCheck: 'Sprawdź podgląd', previewCount: count => `Liczba nowych faktur przychodzących w podglądzie: ${count}.`,
  disconnect: 'Odłącz KSeF', disconnectedSuccess: 'Odłączono KSeF.', confirmDisconnect: 'Potwierdź odłączenie', cancel: 'Anuluj',
  working: 'Przetwarzanie…', invoice: 'Faktura KSeF', grossTotal: 'Kwota brutto', supplier: 'Dostawca', buyer: 'Nabywca',
  issueDate: 'Data wystawienia', paymentDue: 'Termin płatności', lineItems: 'Pozycje faktury', description: 'Opis',
  quantity: 'Ilość', net: 'Netto', gross: 'Brutto', vat: 'Stawka VAT', openInBrowser: 'Otwórz w przeglądarce',
  downloadXml: 'Pobierz oryginalny XML', noNotifications: 'Brak potwierdzonych powiadomień.', noInvoices: 'Brak faktur w tym okresie.',
  pages: 'Strony', previous: 'Poprzednia', next: 'Następna', loading: 'Wczytywanie…', invoiceError: 'Nie udało się wczytać widoku KSeF.',
  back: 'Wróć do wyników', history: 'Historia powiadomień', invoices: 'Faktury', direction: 'Rodzaj',
  incoming: 'Przychodzące', outgoing: 'Wychodzące', from: 'Od', to: 'Do', filter: 'Filtruj',
  moreInvoices: 'Dostępnych jest więcej faktur. Zawęź zakres dat, aby zobaczyć wszystkie wyniki.',
};

const uk: typeof en = {
  settings: 'Налаштування KSeF Connector', demo: 'Тест KSeF на вигаданих даних. Використовуйте демонстраційні дані.',
  disconnected: 'KSeF не підключено.', connected: 'Підключено до', expires: 'Сертифікат дійсний до',
  checked: 'Підключення перевірено', ownerCode: 'Код доступу власника Worker', loadCompany: 'Завантажити налаштування компанії',
  ownerLoaded: 'Налаштування власника завантажено.', environment: 'Середовище KSeF', production: 'Виробниче',
  nip: 'NIP компанії', authMethod: 'Спосіб автентифікації', token: 'Токен KSeF', certificate: 'Сертифікат',
  certificateFile: 'Сертифікат (.crt)', privateKey: 'Приватний ключ (.key)', password: 'Пароль приватного ключа',
  verifySave: 'Перевірити й зберегти', credentialsSaved: 'Дані для входу в KSeF перевірено й збережено.',
  checkSaved: 'Перевірити збережене підключення', accessVerified: 'Доступ до читання фактур підтверджено.',
  openSettings: 'Відкрийте налаштування зі свого KSeF Worker.', settingsError: 'Не вдалося оновити налаштування KSeF Connector.',
  language: 'Мова', automatic: 'Автоматично (мова клієнта)', saveLanguage: 'Зберегти мову', languageSaved: 'Мову збережено.',
  alerts: 'Сповіщення про фактури', schedule: 'Налаштуйте розклад у Dot або Claude. Сповіщення надходитимуть з моменту ввімкнення.',
  alertsEnabled: 'Сповіщення ввімкнено', alertsPaused: 'Сповіщення призупинено', lastCheck: 'Остання перевірка',
  syncError: 'Остання помилка синхронізації', pauseAlerts: 'Призупинити сповіщення', enableAlerts: 'Увімкнути сповіщення',
  previewCheck: 'Тестова перевірка', previewCount: count => `Нових вхідних фактур під час тестової перевірки: ${count}.`,
  disconnect: 'Відключити KSeF', disconnectedSuccess: 'KSeF відключено.', confirmDisconnect: 'Підтвердити відключення',
  cancel: 'Скасувати', working: 'Виконується…', invoice: 'Фактура KSeF', grossTotal: 'Сума брутто', supplier: 'Постачальник',
  buyer: 'Покупець', issueDate: 'Дата виставлення', paymentDue: 'Термін оплати', lineItems: 'Позиції фактури',
  description: 'Опис', quantity: 'Кількість', net: 'Нетто', gross: 'Брутто', vat: 'Ставка ПДВ', openInBrowser: 'Відкрити в браузері',
  downloadXml: 'Завантажити оригінальний XML', noNotifications: 'Підтверджених сповіщень ще немає.',
  noInvoices: 'За цей період фактур немає.', pages: 'Сторінки', previous: 'Попередня', next: 'Наступна', loading: 'Завантаження…',
  invoiceError: 'Не вдалося завантажити дані KSeF.', back: 'Назад до результатів', history: 'Історія сповіщень',
  invoices: 'Фактури', direction: 'Напрямок', incoming: 'Вхідні', outgoing: 'Вихідні', from: 'З', to: 'По', filter: 'Застосувати фільтр',
  moreInvoices: 'Доступні й інші фактури. Звузьте діапазон дат, щоб переглянути всі результати.',
};

const ru: typeof en = {
  settings: 'Настройки KSeF Connector', demo: 'Тест KSeF на вымышленных данных. Используйте демонстрационные данные.',
  disconnected: 'KSeF не подключён.', connected: 'Подключено к', expires: 'Сертификат действует до',
  checked: 'Подключение проверено', ownerCode: 'Код доступа владельца Worker', loadCompany: 'Загрузить настройки компании',
  ownerLoaded: 'Настройки владельца загружены.', environment: 'Среда KSeF', production: 'Производственная',
  nip: 'NIP компании', authMethod: 'Способ аутентификации', token: 'Токен KSeF', certificate: 'Сертификат',
  certificateFile: 'Сертификат (.crt)', privateKey: 'Закрытый ключ (.key)', password: 'Пароль закрытого ключа',
  verifySave: 'Проверить и сохранить', credentialsSaved: 'Данные для входа в KSeF проверены и сохранены.',
  checkSaved: 'Проверить сохранённое подключение', accessVerified: 'Доступ к чтению фактур подтверждён.',
  openSettings: 'Откройте настройки из своего KSeF Worker.', settingsError: 'Не удалось обновить настройки KSeF Connector.',
  language: 'Язык', automatic: 'Автоматически (язык клиента)', saveLanguage: 'Сохранить язык', languageSaved: 'Язык сохранён.',
  alerts: 'Уведомления о фактурах', schedule: 'Настройте расписание в Dot или Claude. Уведомления будут приходить с момента включения.',
  alertsEnabled: 'Уведомления включены', alertsPaused: 'Уведомления приостановлены', lastCheck: 'Последняя проверка',
  syncError: 'Последняя ошибка синхронизации', pauseAlerts: 'Приостановить уведомления', enableAlerts: 'Включить уведомления',
  previewCheck: 'Пробная проверка', previewCount: count => `Новых входящих фактур при пробной проверке: ${count}.`,
  disconnect: 'Отключить KSeF', disconnectedSuccess: 'KSeF отключён.', confirmDisconnect: 'Подтвердить отключение',
  cancel: 'Отмена', working: 'Выполняется…', invoice: 'Фактура KSeF', grossTotal: 'Сумма брутто', supplier: 'Поставщик',
  buyer: 'Покупатель', issueDate: 'Дата выставления', paymentDue: 'Срок оплаты', lineItems: 'Позиции фактуры',
  description: 'Описание', quantity: 'Количество', net: 'Нетто', gross: 'Брутто', vat: 'Ставка НДС', openInBrowser: 'Открыть в браузере',
  downloadXml: 'Скачать оригинальный XML', noNotifications: 'Подтверждённых уведомлений пока нет.',
  noInvoices: 'За этот период фактур нет.', pages: 'Страницы', previous: 'Предыдущая', next: 'Следующая', loading: 'Загрузка…',
  invoiceError: 'Не удалось загрузить данные KSeF.', back: 'Назад к результатам', history: 'История уведомлений',
  invoices: 'Фактуры', direction: 'Направление', incoming: 'Входящие', outgoing: 'Исходящие', from: 'С', to: 'По', filter: 'Применить фильтр',
  moreInvoices: 'Доступны и другие фактуры. Сузьте диапазон дат, чтобы увидеть все результаты.',
};

export const copies = { en, pl, uk, ru };
export type Copy = typeof en;

export interface LanguageSettings {
  language?: LanguagePreference;
  clientLanguage?: Language;
}

export function useLanguage(settings: LanguageSettings | null | undefined) {
  const context = useHostContext();
  const browser = typeof navigator === 'undefined' ? undefined : navigator.language;
  const detected = clientLanguage(context?.locale) ?? clientLanguage(browser);
  const language = resolveLanguage(settings?.language, detected ?? settings?.clientLanguage ?? 'en');
  return { language, detected, copy: copies[language] };
}
