// Safe-area metrics are native: use the library's own Jest mock (its docs, "Testing").
import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);
