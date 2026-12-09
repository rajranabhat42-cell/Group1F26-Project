
# Mobile Driver Analytics System

## Project Overview

The Mobile Driver Analytics System is a mobile application designed to monitor and analyze driving behaviour using a smartphone, eliminating the need for a separate tracking device installed in a vehicle.

The application collects GPS coordinates, speed, and acceleration data during driving trips. After a trip, the system analyzes the recorded information, identifies driving events, calculates driving statistics, and generates a driving score out of 100 when sufficient data is available.

Drivers can review their trip history, visualize recorded routes on street maps, compare trips, and manage whether their driving information is shared with insurance companies.

Insurance administrators can access authorized customer driving information through a consent-based system.

The application has been implemented and tested on both an Android emulator and a physical Android device. A standalone Android APK has also been successfully built and installed.

## Course and Team Information

- **Course:** SENG71000 - Systems Analysis and Design
- **Project:** Mobile Driver Analytics System
- **Section:** 1
- **Group:** 1
- **Professor:** Akrem El-Ghazal
- **Status:** Implemented with post-submission improvements

### Group Members

- Jacob Stekelenburg
- Fabio Bustamante Romillo
- Kadeema Wakha
- Raj Bahadur Bhat

## Main Goals

The system was developed to:

- Record driving trips using a smartphone.
- Collect GPS coordinates, speed, and acceleration data.
- Calculate driving statistics and performance scores.
- Identify potentially unsafe driving behaviour.
- Display recorded routes using street maps.
- Allow drivers to compare their driving performance across trips.
- Give drivers control over insurance data-sharing consent.
- Restrict insurance administrators to authorized customer information.
- Provide an accessible alternative to dedicated vehicle tracking hardware.

## User Roles

### Driver

Drivers can:

- Register an account.
- Log in and log out.
- Access a personalized dashboard.
- Start and stop trip recordings.
- View previously recorded trips.
- Review driving statistics and scores.
- Visualize recorded GPS routes.
- Review detected driving events.
- Compare driving performance between trips.
- Grant and revoke insurance data-sharing consent.

### Insurance Administrator

Insurance administrators can:

- Log in and access a protected dashboard.
- View customers who have granted sharing consent.
- Search authorized customers.
- Review available customer driving scores.
- View authorized trip information and driving statistics.

Insurance administrators do not have unrestricted access to all registered drivers.

## Implemented Features

### Authentication and Authorization

- Account registration.
- Secure authentication through Supabase Auth.
- Persistent user sessions.
- Role-based dashboards.
- Protected application functionality.
- Logout functionality.

### Trip Recording

The application uses smartphone location services to record driving trips.

Recorded information includes:

- GPS latitude and longitude.
- GPS timestamps.
- Vehicle speed.
- Location accuracy.
- Calculated acceleration.
- Trip start and end times.
- Trip duration.
- Travelled distance.

Completed trips and their GPS measurements are stored in Supabase.

### Trip History

Drivers can access previously recorded trips and review:

- Trip dates.
- Trip durations.
- Travelled distances.
- Available driving scores.
- Individual trip details.

### Street Map Visualization

Recorded GPS routes are displayed using MapLibre and OpenStreetMap-based street maps.

The route visualization includes:

- Street names.
- Buildings where available.
- An orange line representing the recorded route.
- A navy blue starting marker.
- An orange ending marker.
- Automatic map positioning to display the entire route.
- The number of recorded GPS points.

The map is intentionally non-interactive to maintain a clean interface and prevent interference with screen scrolling.

### Driving Statistics

The application calculates and displays:

- Total trip distance.
- Trip duration.
- Average speed.
- Maximum speed.
- Detected driving events.
- Driving performance score when sufficient data is available.

### Driving Event Detection

The system analyzes recorded measurements to identify:

- Speeding.
- Harsh braking.
- Rapid acceleration.

Drivers can review detected events through a dedicated driving events screen containing event counts and a chronological event timeline.

### Driving Score

The application calculates a driving score between 0 and 100.

Each trip begins with 100 points. Deductions are applied based on detected driving events.

| Driving Event | Points Deducted per Event | Maximum Deduction |
|---|---:|---:|
| Speeding | 5 | 40 |
| Harsh braking | 4 | 30 |
| Rapid acceleration | 3 | 30 |

The final score is calculated as:

    Driving Score = 100 - Total Applied Deductions

The current event detection thresholds are:

| Event | Detection Threshold |
|---|---|
| Speeding | More than 10 km/h above the matched road speed limit |
| Harsh braking | Acceleration at or below -3 m/s² |
| Rapid acceleration | Acceleration at or above 3 m/s² |

For normal saved-trip scoring, at least 90% usable speed-limit coverage and sufficient valid driving measurements are required.

When insufficient information is available, the application displays an unavailable score rather than generating a misleading result.

The scoring rules are designed for this academic project and are not an established insurance or road-safety assessment standard.

### Road Speed-Limit Detection

The application uses Valhalla and OpenStreetMap road information to retrieve speed limits associated with recorded GPS coordinates.

This allows the system to compare recorded vehicle speeds against available road speed limits.

Automatic speed-limit analysis is enabled in both development and standalone release builds.

The availability and accuracy of speed-limit information depend on GPS accuracy, road matching, and available OpenStreetMap data.

### Trip Comparison

Drivers can select previously recorded trips and compare:

- Driving scores.
- Travelled distances.
- Trip durations.
- Average speeds.
- Maximum speeds.
- Driving event counts.

### Data-Sharing Consent

Drivers control whether their driving information is shared with insurance companies.

The system supports consent-based access and allows drivers to grant or revoke sharing permissions.

Insurance administrators can only access customer information permitted by active consent and database authorization policies.

### Test Trip Simulation

The application includes a simulation feature that analyzes professor-provided GPS data.

This feature allows the team to demonstrate and test route visualization, driving statistics, event detection, and scoring without requiring a physical driving trip.

## Technology Stack

| Area | Technology |
|---|---|
| Mobile application | React Native |
| Programming language | TypeScript |
| User interface | React |
| Backend services | Supabase |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| Location tracking | React Native Community Geolocation |
| Street map rendering | MapLibre React Native |
| Map provider | OpenFreeMap |
| Geographic data | OpenStreetMap |
| Speed-limit detection | Valhalla |
| Local session storage | AsyncStorage |
| Automated testing | Jest |
| Component testing | React Test Renderer |
| Code quality | ESLint and TypeScript |
| Android development | Android Studio |
| Build system | Gradle |
| Version control | Git and GitHub |

### Main Framework Versions

- React Native: 0.88.1
- React: 19.3.0
- MapLibre React Native: 11.5.2
- Node.js: 22.11 or newer

The implemented application communicates directly with Supabase. A separate Express backend is not required by the current architecture.

## System Architecture

The system follows a service-based architecture that separates the user interface, trip recording, data persistence, driving analysis, and database communication.

### Main Components

- Mobile user interface.
- Authentication and session management.
- GPS location tracking.
- Trip recording management.
- Trip persistence services.
- Driving statistics calculation.
- Driving event detection.
- Road speed-limit lookup.
- Driving score calculation.
- Consent management.
- Insurance administrator services.
- Street map visualization.

### High-Level Data Flow

    Smartphone GPS
          |
          v
    Trip Recording Manager
          |
          v
    Trip Persistence Service
          |
          v
    Supabase / PostgreSQL
          |
          v
    Driving Analysis Services
          |
          +-- Driving Statistics
          +-- Speed-Limit Lookup
          +-- Event Detection
          +-- Driving Score
          |
          v
    Driver Dashboard and Trip Details

External mapping services provide road speed-limit information and street map tiles.

## Database and Security

The application uses PostgreSQL through Supabase to manage application data.

The main data entities include:

- User profiles.
- Insurance companies.
- Sharing consent records.
- Recorded trips.
- GPS trip samples.
- Driving events.

Supabase Auth manages account authentication and user sessions. User passwords are not stored directly in application database tables.

Database access is controlled through:

- Authenticated user sessions.
- Row-level security policies.
- Role-based authorization.
- Ownership validation.
- Consent-based insurance access.
- Database RPC functions.

Driving scores and statistics are calculated using recorded trip information and analysis results.

## Application Screens

The implemented application includes:

### Authentication

- Login
- Registration

### Driver

- Driver Dashboard
- Active Trip
- Trip History
- Trip Details
- Driving Score Breakdown
- Driving Events
- Trip Comparison
- Sharing Settings
- Test Trip Simulation

### Insurance Administrator

- Consenting Customers
- Customer Driving Information

## Project Structure

    Group1F26-Project/
    |
    |-- android/
    |-- ios/
    |-- src/
    |   |-- components/
    |   |-- screens/
    |   |-- services/
    |   |-- hooks/
    |   |-- generated/
    |   |-- supabase.ts
    |
    |-- database/
    |-- docs/
    |-- test-data/
    |-- __tests__/
    |
    |-- App.tsx
    |-- package.json
    |-- package-lock.json
    |-- jest.config.js
    |-- jest.setup.js
    |-- README.md

| Directory or File | Purpose |
|---|---|
| `android/` | Android native configuration and application resources |
| `ios/` | iOS native project configuration |
| `src/components/` | Reusable user interface components |
| `src/screens/` | Application screens |
| `src/services/` | Business logic and data services |
| `src/hooks/` | Reusable React hooks |
| `src/generated/` | Generated simulation data |
| `database/` | Database scripts and functions |
| `docs/` | Technical documentation and development checkpoints |
| `test-data/` | GPS simulation datasets |
| `__tests__/` | Automated tests |
| `App.tsx` | Main application state and navigation |

## Getting Started

### Prerequisites

Before running the application, ensure that the following are installed:

- Node.js 22.11 or newer.
- npm.
- A compatible Java Development Kit.
- Android Studio.
- Android SDK.
- Git.
- An Android emulator or physical Android device.

An internet connection and access to the configured Supabase project are required for normal application functionality.

### Clone the Repository

    git clone https://github.com/rajranabhat42-cell/Group1F26-Project.git
    cd Group1F26-Project

To access the post-submission Android improvements:

    git checkout feature/android-device-polish

### Install Dependencies

    npm ci

### Start Metro

    npm start

### Run the Android Application

Open a separate terminal and execute:

    npm run android

The application will build and install on an available Android emulator or authorized physical Android device.

### Supabase Configuration

The Supabase client configuration is located in:

    src/supabase.ts

A separate deployment requires a Supabase project with the corresponding database schema, authentication configuration, database functions, and security policies.

Only the appropriate publishable client key should be used in the mobile application. Privileged service-role credentials must never be included in the client.

## Standalone Android Application

The application supports standalone Android deployment.

A standalone APK allows the application to operate independently without:

- Metro.
- An Android emulator.
- A connected development computer.
- A USB debugging connection.

### Build the Release APK

From the project root on Windows, execute:

    cd android
    .\gradlew assembleRelease

The generated APK will be located at:

    android/app/build/outputs/apk/release/app-release.apk

The APK can be transferred to a compatible Android device and installed using the Android package installer.

The application still requires an internet connection for authentication, database access, street maps, and road speed-limit analysis.

The current release build uses a debug signing key for personal and academic testing. Production distribution requires an appropriate release signing configuration and additional security and privacy validation.

## Testing and Quality Assurance

The project includes automated tests covering application components and business logic.

Testing areas include:

- Authentication and application state.
- Trip recording.
- Trip persistence.
- GPS data validation.
- Trip history.
- Driving statistics.
- Driving event detection.
- Driving score calculation.
- Road speed-limit analysis.
- Trip comparison.
- Consent management.
- Insurance administrator functionality.
- Street map configuration and route visualization.

### Run Automated Tests

    npm test -- --runInBand --silent

### TypeScript Validation

    npx tsc --noEmit

### Code Quality Validation

    npm run lint

### Production Dependency Security Audit

    npm audit --omit=dev

At the latest verification:

- All automated tests passed.
- TypeScript validation passed.
- ESLint validation passed.
- Android debug builds succeeded.
- Android release builds succeeded.
- Zero known npm production dependency vulnerabilities were reported.

Moderate vulnerabilities remain in development dependency chains. Further dependency updates should be evaluated carefully to avoid introducing compatibility issues.

## Physical Android Testing

The application has been successfully installed and tested on a physical Android device.

### Tested Device

| Property | Details |
|---|---|
| Device | Redmi Note 8 Pro |
| Operating system | Android 10 |
| Deployment | Standalone APK |

### Verified Functionality

- Application installation.
- Account authentication.
- Supabase connectivity.
- Driver dashboard.
- Saved trip retrieval.
- Street map visualization.
- Indoor trip recording and saving.
- Android system navigation spacing.
- Custom application name and icon.
- Standalone operation without Metro or USB connectivity.

Additional real-world driving tests are required to fully validate GPS accuracy, background recording, speed-limit coverage, and driving scores under actual road conditions.

iOS compatibility has not been validated.

## Application Branding

The application includes custom Android branding.

The visual identity uses:

- Navy blue.
- Orange.
- White.
- A custom speedometer and road-inspired launcher icon.

The interface follows a consistent visual design across driver and insurance administrator screens.

The official application display name is:

**Mobile Driver Analytics System**

## Privacy Considerations

The application processes potentially sensitive location and driving information.

GPS measurements and trip information are stored in Supabase. Road speed-limit analysis sends recorded GPS coordinates to Valhalla, while street map requests are processed through OpenFreeMap.

Drivers can manage insurance-sharing consent, and insurance administrator access is restricted through database authorization policies.

Insurance-sharing consent is separate from external mapping and road speed-limit processing.

The current implementation is intended for academic and personal testing. Additional privacy controls and explicit consent for external location processing should be implemented before public distribution.

## Current Limitations

- An internet connection is required for normal operation.
- Full offline functionality is not supported.
- Road speed-limit information may be unavailable for some locations.
- Driving scores require sufficient valid GPS and speed-limit data.
- GPS accuracy depends on the device and surrounding environment.
- Background GPS recording requires further physical-device validation.
- Real-world driving performance requires additional testing.
- iOS compatibility has not been validated.
- The application is not intended to provide certified insurance risk assessments.

## Development and Project Status

The project was developed through an iterative, sprint-based approach.

The development process progressed from requirements analysis and system design to implementation, integration, testing, and final project submission.

Following the original submission, additional improvements were implemented to enhance usability, security, and Android compatibility.

### Post-Submission Improvements

- Integrated MapLibre street maps.
- Improved Trip Details and Driving Events navigation.
- Fixed Android system navigation bar overlap.
- Added automated map visualization tests.
- Resolved reported npm production dependency vulnerabilities.
- Added a custom application name and launcher icon.
- Enabled speed-limit lookup in release builds.
- Verified functionality on a physical Android device.
- Successfully built and installed a standalone Android APK.

These improvements are maintained on:

    feature/android-device-polish

The original submitted version is preserved on the `main` branch.

The post-submission improvements are documented in [Pull Request #18](https://github.com/rajranabhat42-cell/Group1F26-Project/pull/18).

## Future Improvements

Potential future improvements include:

- Additional real-world driving tests.
- Improved background GPS recording reliability.
- More accurate road speed-limit matching.
- Improved location privacy controls.
- Additional physical-device compatibility testing.
- iOS deployment and validation.
- Production-ready Android signing and distribution.

## Acknowledgements

The Mobile Driver Analytics System was developed as part of the SENG71000 - Systems Analysis and Design course.

The project uses the following external technologies and services:

- React Native
- Supabase
- PostgreSQL
- MapLibre
- OpenFreeMap
- OpenStreetMap
- OpenMapTiles
- Valhalla

Map data is provided by OpenStreetMap contributors.

## Disclaimer

This application was developed for educational purposes. Its driving scores and detected events are based on project-defined analytical rules and should not be treated as certified assessments of driving safety, insurance eligibility, or driver risk.
