// Silence "[API] ..." startup logs from src/services/api.ts during tests
const originalConsoleLog = console.log;
jest.spyOn(console, 'log').mockImplementation((...args) => {
  if (typeof args[0] === 'string' && args[0].startsWith('[API]')) return;
  originalConsoleLog(...args);
});

// Let in-flight React Query notifications settle inside act() before each test
// ends, so late state updates don't trigger "not wrapped in act(...)" warnings.
afterEach(async () => {
  const React = require('react');
  await React.act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

// Mock AsyncStorage
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// Mock react-native-safe-area-context
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  return {
    SafeAreaProvider: ({ children }) => children,
    SafeAreaConsumer: ({ children }) => children(inset),
    useSafeAreaInsets: () => inset,
    SafeAreaView: ({ children, style }) => {
      const { View } = require('react-native');
      return React.createElement(View, { style }, children);
    },
  };
});

// Mock expo-notifications
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  getPresentedNotificationsAsync: jest.fn(async () => []),
  dismissAllNotificationsAsync: jest.fn(async () => {}),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[mock-token-12345]' })),
  setNotificationChannelAsync: jest.fn(async () => {}),
  scheduleNotificationAsync: jest.fn(async () => 'mock-notification-id'),
  SchedulableTriggerInputTypes: {
    TIME_INTERVAL: 'timeInterval',
  },
  AndroidImportance: {
    MAX: 5,
    HIGH: 4,
    DEFAULT: 3,
  },
}));

// Mock expo-image
jest.mock('expo-image', () => {
  const React = require('react');
  const { Image } = require('react-native');
  const MockExpoImage = React.forwardRef((props, ref) =>
    React.createElement(Image, { ...props, ref })
  );
  MockExpoImage.clearMemoryCache = jest.fn(async () => true);
  MockExpoImage.clearDiskCache = jest.fn(async () => true);
  return { Image: MockExpoImage };
});

// Mock lucide-react-native
jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Icon = React.forwardRef((props, ref) =>
    React.createElement(View, { ...props, ref })
  );
  Icon.displayName = 'LucideIcon';
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') {
          return true;
        }
        return Icon;
      },
    }
  );
});

