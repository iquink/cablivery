/**
 * Конфигурация внешних ссылок для юридических документов Cablivery.
 *
 * Если перед публикацией в сторах задать публичные HTTPS-адреса вместо `null`,
 * модальное окно `LegalDocumentModal` автоматически покажет кнопку перехода к полной веб-версии,
 * сохраняя встроенный локализованный текст (`RU / EN`) для офлайн-просмотра.
 */
export const LEGAL_DOCUMENT_URLS: {
  readonly privacyPolicyUrl: string | null;
  readonly termsOfUseUrl: string | null;
} = {
  privacyPolicyUrl: null,
  termsOfUseUrl: null,
};
