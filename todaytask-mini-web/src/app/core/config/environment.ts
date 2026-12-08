export interface EnvironmentConfig {
  readonly production: boolean;
  readonly apiBaseUrl: string;
  readonly useMockData: boolean;
}

export const environment: EnvironmentConfig = {
  production: false,
  apiBaseUrl: '/api',
  useMockData: false, // เปลี่ยนจาก true → false
};
