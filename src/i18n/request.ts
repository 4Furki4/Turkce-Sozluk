import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing';

export default getRequestConfig(async ({ locale: explicitLocale, requestLocale }) => {
    // Prefer an explicit locale (passed by getMessages/getTranslations({ locale }))
    // before falling back to requestLocale, which reads headers() if setRequestLocale
    // has not populated the request cache yet (e.g. parallel ISR boundaries).
    let locale = explicitLocale ?? (await requestLocale);

    // Ensure that a valid locale is used
    if (!locale || !routing.locales.includes(locale as any)) {
        locale = routing.defaultLocale;
    }

    return {
        locale,
        messages: (await import(`../../messages/${locale}.json`)).default
    };
});
