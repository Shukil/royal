import { defineConfig } from 'vitest/config';

// בדיקות הלוגיקה של האתר (npm test). הבדיקות נמצאות ליד הקוד, בקבצים *.test.js.
// הן בודקות פונקציות בלבד ולא מציגות מסכים, אז אין צורך בדפדפן מדומה או בתוספים של vite.config.js
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
});
