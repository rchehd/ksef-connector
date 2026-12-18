import type { Language } from '../../shared/language';

export const pagesCopy = {
  en: {
    authorize: 'Authorize KSeF Connector', requests: 'requests permission to read invoices and manage delivery confirmations. The connection returns to',
    ownerCode: 'Worker owner access code', allow: 'Allow', deny: 'Deny',
    signInFailed: 'Owner sign-in failed', signInFailedOAuth: 'Check your access code and restart the connection from your MCP client.',
    signInFailedInvoice: 'Check your access code and reopen the invoice link.', methodUnavailable: 'Method unavailable',
    supplier: 'Supplier', buyer: 'Buyer', issueDate: 'Issue date', paymentDue: 'Payment due', grossTotal: 'Gross total',
    lineItems: 'Line items', description: 'Description', quantity: 'Quantity', net: 'Net', gross: 'Gross', vat: 'VAT rate',
    downloadXml: 'Download original XML', openInvoice: 'Open KSeF invoice', openInvoiceButton: 'Open invoice',
    home: 'Connect an MCP client to the /mcp endpoint. Open KSeF Connector settings from the plugin to add a token or certificate.',
    unavailable: 'Page unavailable',
  },
  pl: {
    authorize: 'Autoryzacja KSeF Connector', requests: 'prosi o zgodę na odczyt faktur i zarządzanie potwierdzeniami dostarczenia. Po połączeniu nastąpi powrót do',
    ownerCode: 'Kod dostępu właściciela Workera', allow: 'Zezwól', deny: 'Odmów',
    signInFailed: 'Nie udało się zalogować właściciela', signInFailedOAuth: 'Sprawdź kod dostępu i uruchom połączenie ponownie z klienta MCP.',
    signInFailedInvoice: 'Sprawdź kod dostępu i otwórz link do faktury ponownie.', methodUnavailable: 'Metoda niedostępna',
    supplier: 'Sprzedawca', buyer: 'Nabywca', issueDate: 'Data wystawienia', paymentDue: 'Termin płatności', grossTotal: 'Razem brutto',
    lineItems: 'Pozycje faktury', description: 'Opis', quantity: 'Ilość', net: 'Netto', gross: 'Brutto', vat: 'Stawka VAT',
    downloadXml: 'Pobierz oryginalny plik XML', openInvoice: 'Otwórz fakturę KSeF', openInvoiceButton: 'Otwórz fakturę',
    home: 'Połącz klienta MCP z punktem /mcp. Aby dodać token lub certyfikat, otwórz ustawienia KSeF Connector we wtyczce.',
    unavailable: 'Strona niedostępna',
  },
  uk: {
    authorize: 'Авторизація KSeF Connector', requests: 'запитує дозвіл читати фактури та керувати підтвердженнями доставки. Після підключення відбудеться повернення на',
    ownerCode: 'Код доступу власника Worker', allow: 'Дозволити', deny: 'Відхилити',
    signInFailed: 'Не вдалося увійти як власник', signInFailedOAuth: 'Перевірте код доступу й запустіть підключення знову зі свого MCP-клієнта.',
    signInFailedInvoice: 'Перевірте код доступу й відкрийте посилання на фактуру ще раз.', methodUnavailable: 'Метод недоступний',
    supplier: 'Постачальник', buyer: 'Покупець', issueDate: 'Дата виставлення', paymentDue: 'Строк оплати', grossTotal: 'Разом брутто',
    lineItems: 'Позиції фактури', description: 'Опис', quantity: 'Кількість', net: 'Нетто', gross: 'Брутто', vat: 'Ставка ПДВ',
    downloadXml: 'Завантажити оригінальний XML', openInvoice: 'Відкрити фактуру KSeF', openInvoiceButton: 'Відкрити фактуру',
    home: 'Підключіть MCP-клієнт до точки /mcp. Щоб додати токен або сертифікат, відкрийте налаштування KSeF Connector у плагіні.',
    unavailable: 'Сторінку не знайдено',
  },
  ru: {
    authorize: 'Авторизация KSeF Connector', requests: 'запрашивает разрешение читать фактуры и управлять подтверждениями доставки. После подключения произойдёт возврат на',
    ownerCode: 'Код доступа владельца Worker', allow: 'Разрешить', deny: 'Отклонить',
    signInFailed: 'Не удалось войти как владелец', signInFailedOAuth: 'Проверьте код доступа и запустите подключение заново из своего MCP-клиента.',
    signInFailedInvoice: 'Проверьте код доступа и откройте ссылку на фактуру ещё раз.', methodUnavailable: 'Метод недоступен',
    supplier: 'Поставщик', buyer: 'Покупатель', issueDate: 'Дата выставления', paymentDue: 'Срок оплаты', grossTotal: 'Итого брутто',
    lineItems: 'Позиции фактуры', description: 'Описание', quantity: 'Количество', net: 'Нетто', gross: 'Брутто', vat: 'Ставка НДС',
    downloadXml: 'Скачать оригинальный XML', openInvoice: 'Открыть фактуру KSeF', openInvoiceButton: 'Открыть фактуру',
    home: 'Подключите MCP-клиент к точке /mcp. Чтобы добавить токен или сертификат, откройте настройки KSeF Connector в плагине.',
    unavailable: 'Страница недоступна',
  },
} satisfies Record<Language, Record<string, string>>;

export type PagesCopy = typeof pagesCopy.en;
