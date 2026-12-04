import { getAllowedOrigins } from './allowed-origins';

describe('getAllowedOrigins', () => {
  it('includes the Expo web development origin and configured app origins', () => {
    const origins = getAllowedOrigins(
      'https://student.example.com/app',
      'http://localhost:8081',
    );

    expect(origins).toContain('http://localhost:8081');
    expect(origins).toContain('https://student.example.com');
    expect(origins).toContain('https://exetatest.expo.app');
    expect(origins).toContain('https://exetatest.vercel.app');
  });

  it('deduplicates configured origins', () => {
    const origins = getAllowedOrigins(
      'http://localhost:8081',
      'http://localhost:8081/',
    );

    expect(
      origins.filter((origin) => origin === 'http://localhost:8081'),
    ).toHaveLength(1);
  });
});
