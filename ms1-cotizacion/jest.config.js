/** Pruebas unitarias: capa domain y application con repositorios simulados. */
module.exports = {
  displayName: 'unitarias',
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/unit/**/*.spec.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json', isolatedModules: true }] },
  moduleFileExtensions: ['ts', 'js', 'json'],
  collectCoverageFrom: ['src/domain/**/*.ts', 'src/application/**/*.ts'],
  coverageDirectory: '../docs/evidencias/ms1/coverage',
  coverageReporters: ['html', 'lcovonly', 'text', 'text-summary', 'json-summary'],
  coverageThreshold: {
    './src/domain/': { statements: 70, branches: 70, functions: 70, lines: 70 },
    './src/application/': { statements: 70, branches: 70, functions: 70, lines: 70 },
  },
};
