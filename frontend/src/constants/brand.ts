export const DEFAULT_SITE_NAME = 'Syncora'

// The previous settings form could persist the server default as a custom subtitle.
export function customSiteSubtitle(subtitle?: string): string {
  const value = subtitle?.trim() || ''
  return value === 'Subscription to API Conversion Platform' ? '' : value
}
