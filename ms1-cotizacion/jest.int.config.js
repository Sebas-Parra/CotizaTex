/** Pruebas de integración: MS1 completo (Nest + Prisma) contra PostgreSQL real (postgres-test). */
module.exports = {
  displayName: 'integracion',
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/integration/**/*.int-spec.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json', isolatedModules: true }] },
  moduleFileExtensions: ['ts', 'js', 'json'],
  globalSetup: '<rootDir>/test/integration/global-setup.ts',
  testTimeout: 30000,
};
