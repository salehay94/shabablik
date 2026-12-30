/**
 * إعدادات متجر وتطبيق شببلك | SHABABLIK
 */
window.STORE_CONFIG = {
  APP_NAME: 'شببلك | SHABABLIK',
  SHORT_NAME: 'شببلك',
  // رابط Google Apps Script Web App
  API_URL: 'https://script.google.com/macros/s/AKfycbzxm0h4CRghZ7oacQeozrLz_SlgVZqT30FwG8blHJ9CQMaIi4tfVKHSiOeldlcH125G_A/exec',
  // رابط صورة اللوغو (ارفع صورة اللوغو بجانب الملفات باسم logo.jpg أو ضع رابطها)
  LOGO_URL: './logo.jpg',
  // خيارات ضغط الصور التلقائي (WebP)
  IMAGE_COMPRESS: {
    maxWidth: 1000,
    maxHeight: 1000,
    quality: 0.80, // جودة عالية بحجم خفيف (~50-120 كيلوبايت)
    format: 'image/webp'
  },
  // مفاتيح التخزين المحلي
  STORAGE_KEYS: {
    THEME: 'shabablik_theme',
    CART: 'shabablik_cart',
    CUSTOMER: 'shabablik_customer'
  }
};