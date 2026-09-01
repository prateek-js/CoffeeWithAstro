# CoffeeWithAstro Mobile App (React Native & Expo)

Cross-platform iOS and Android mobile app for **CoffeeWithAstro** Vedic & KP Astrology Prediction Engine.

## Tech Stack
- **Framework**: React Native with Expo SDK 52
- **Language**: TypeScript
- **Charts**: `react-native-svg` (High performance native rendering of North Indian diamond and South Indian box charts)
- **State & Navigation**: React Navigation 7 & Async Storage
- **Backend API**: Connects to the FastAPI microservice and Next.js proxy endpoints

## Directory Structure
```
mobile/
├── app.json                 # Expo configuration (bundle ID, app name, splash)
├── package.json             # Dependencies
├── App.tsx                  # Root application entry
├── src/
│   ├── components/          # Native chart renderers (North & South Indian)
│   ├── screens/             # Home, Kundli, Chart, KP, Rules, Predictions
│   ├── services/            # API client with offline calculation fallback
│   └── types/               # TypeScript interfaces
```

## Running Locally

1. **Install dependencies**:
   ```bash
   cd mobile
   npm install
   ```

2. **Start the Expo Dev Server**:
   ```bash
   npx expo start
   ```

3. **Run on Android Emulator or Physical Device**:
   - Press `a` in the terminal for Android emulator.
   - Scan the QR code with the **Expo Go** app on your iOS/Android phone.

## Production Build & Deployment (EAS Build)

1. **Install EAS CLI**:
   ```bash
   npm install -g eas-cli
   eas login
   ```

2. **Configure Project**:
   ```bash
   eas build:configure
   ```

3. **Build Android APK / AAB (Google Play Store)**:
   ```bash
   eas build --platform android --profile production
   ```

4. **Build iOS IPA (Apple App Store / TestFlight)**:
   ```bash
   eas build --platform ios --profile production
   ```
