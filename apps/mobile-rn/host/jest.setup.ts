// Safe-area metrics are native: use the library's own Jest mock (its docs, "Testing").
import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);

// The blur is a native view (its docs give no Jest mock): a plain View that keeps the props, to read them.
jest.mock('@sbaiahmed1/react-native-blur', () => {
  const { View } = jest.requireActual('react-native');
  return { BlurView: View };
});
